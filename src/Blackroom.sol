// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, ebool, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title Blackroom — an encrypted call-auction dark pool
///
/// @notice Orders (side, price, size) are submitted as FHE ciphertexts. After an
///         epoch's submission window closes, anyone may cross pairs of orders:
///         the contract computes fills, the executed notional and the transfers
///         entirely on ciphertexts. Each trader decrypts only their own fills and
///         balances; nobody — not even this contract — ever holds a plaintext
///         price, size or fill.
///
///      What is PUBLIC by design (leak surface, see JUDGING.md):
///        owner addresses, order side, order ids, the plaintext budget (max
///        notional — the trader's own declaration), submission/crossing timing,
///        epoch open/close, attempt counters, the range caps.
///      What stays SEALED: prices, sizes, fills, executed amounts, escrows,
///        balances, the funded-validity flag.
///
///      HCU design note (measured with the fhevm-forge test stack, see JUDGING.md):
///        the protocol caps dependent-operation depth at 5,000,000 HCU and the
///        whole transaction at 20,000,000. Every handle stored from a submission
///        carries its creation depth into later transactions, so this contract:
///          - keeps all cross-time inputs shallow (raw prices/sizes, immutable
///            `funded` flags fixed at submission depth),
///          - computes notional as mul + plaintext-div (1.31M HCU) instead of
///            mulDiv (2.91M HCU), bounded by SIZE_MAX * PRICE_MAX < 2^64,
///          - guarantees solvency BY CONSTRUCTION at submission, so crossing
///            needs no notional gate — nothing deep feeds back,
///          - bounds each order to MAX_CROSS crossings, keeping every handle,
///            including the refund path, under the depth ceiling.
///
///        Measured (fhevm-forge, protocol caps enforced): submit depth 1.71M,
///        crossings at 3.07M / 3.66M / 4.26M, refund-after-three at 4.42M —
///        all under the 5M ceiling; worst tx total 3.28M of the 20M cap.
///        (The earlier gated design measured 7.49M depth on crossing two and
///        could not cross the same order twice at all.)
///
///      Slice-1 seam: depositQuote/depositBase seed the internal encrypted
///      ledger from client-encrypted amounts. Slice 2 replaces the seeding with
///      ERC-7984 confidential-token escrow (credit what the transfer returned).
contract Blackroom is ZamaMultiChainConfig {
    // ---------------------------------------------------------------- types

    struct Order {
        address owner;
        uint64 epoch;
        bool isBuy;
        bool active;
        euint64 price; // quote per base, 6 dp — SEALED
        euint64 size; // base units, 6 dp — SEALED
        euint64 filled; // base units filled so far — owner-sealed
        euint64 escrow; // remaining lock: quote for buys, base for sells — owner-sealed
        uint64 budget; // buy only: max quote the trader commits — PUBLIC
        ebool funded; // sealed submit-time validity: within caps and fully locked
    }

    // --------------------------------------------------------------- state

    Order[] public orders;
    mapping(address => euint64) public quoteBalance;
    mapping(address => euint64) public baseBalance;
    // Attempt counters — public metadata, plaintext, no FHE cost.
    mapping(uint256 => mapping(uint256 => uint8)) public pairAttempts; // per (buy, sell) pair
    mapping(uint256 => uint8) public crossCount; // per order

    uint64 public currentEpoch;
    uint64 public openEpochId; // 0 = no open window
    mapping(uint64 => uint64) public epochCloseAt; // 0 = epoch never opened

    address public owner;

    // ----------------------------------------------------------- constants

    uint64 public constant DEC = 1e6; // price and size both use 6 decimals
    uint64 public constant MIN_EPOCH = 1 minutes;
    uint64 public constant MAX_EPOCH = 1 days;
    /// @notice Size cap. With PRICE_MAX this keeps `fill * price` strictly
    ///         below 2^64, so the notional multiplication can never overflow.
    ///         16,000.000000 base units.
    uint64 public constant SIZE_MAX = 16_000 * 1e6;
    /// @notice Price cap. 1,000.000000 quote units per base unit. Bounds the
    ///         midpoint addition as well as the notional product.
    uint64 public constant PRICE_MAX = 1_000 * 1e6;
    /// @notice Crossings allowed per order. Measured: the third crossing leaves
    ///         every handle — fills, escrows, balances and the refund path —
    ///         under the protocol's 5M-HCU depth ceiling. An order typically
    ///         completes against three counterparties within this bound.
    uint8 public constant MAX_CROSS = 3;

    // -------------------------------------------------------------- events
    // Events carry plaintext metadata only (see leak surface above).

    event EpochOpened(uint64 indexed epoch, uint64 closeAt);
    event OrderSubmitted(
        uint256 indexed orderId, uint64 indexed epoch, address indexed owner, bool isBuy, uint64 budget
    );
    event OrderCancelled(uint256 indexed orderId);
    event OrderRefunded(uint256 indexed orderId);
    /// @notice A pair was offered to the crossing engine. The resulting fill is
    ///         encrypted and discoverable only by the two traders.
    event PairCrossed(uint256 indexed buyId, uint256 indexed sellId);

    // --------------------------------------------------------- constructor

    constructor() {
        owner = msg.sender;
    }

    // ------------------------------------------------------------- epochs

    /// @notice Open a submission window. Anyone may open the next epoch once
    ///         the previous window has closed; no admin, time decides.
    function openEpoch(uint64 duration) external returns (uint64 epoch) {
        require(duration >= MIN_EPOCH && duration <= MAX_EPOCH, "duration");
        require(openEpochId == 0 || block.timestamp >= epochCloseAt[openEpochId], "window open");

        epoch = ++currentEpoch;
        uint64 closeAt = uint64(block.timestamp) + duration;
        epochCloseAt[epoch] = closeAt;
        openEpochId = epoch;

        emit EpochOpened(epoch, closeAt);
    }

    function isWindowOpen(uint64 epoch) public view returns (bool) {
        return epoch != 0 && epoch == openEpochId && block.timestamp < epochCloseAt[epoch];
    }

    function isCrossable(uint64 epoch) public view returns (bool) {
        uint64 closeAt = epochCloseAt[epoch];
        return closeAt != 0 && block.timestamp >= closeAt;
    }

    // ----------------------------------------------------------- deposits

    /// @dev Slice-1 seam: seeds the internal ledger from a client-encrypted
    ///      amount. Replaced in slice 2 by an ERC-7984 `confidentialTransferFrom`
    ///      pull, where the pool credits what the token says was received —
    ///      never what the client claimed.
    function depositQuote(externalEuint64 amount, bytes calldata proof) external {
        euint64 value = FHE.fromExternal(amount, proof);
        quoteBalance[msg.sender] = FHE.add(quoteBalance[msg.sender], value);
        FHE.allowThis(quoteBalance[msg.sender]);
        FHE.allow(quoteBalance[msg.sender], msg.sender);
    }

    /// @dev Slice-1 seam, see depositQuote.
    function depositBase(externalEuint64 amount, bytes calldata proof) external {
        euint64 value = FHE.fromExternal(amount, proof);
        baseBalance[msg.sender] = FHE.add(baseBalance[msg.sender], value);
        FHE.allowThis(baseBalance[msg.sender]);
        FHE.allow(baseBalance[msg.sender], msg.sender);
    }

    // -------------------------------------------------------------- orders

    /// @notice Submit an encrypted limit order into the open epoch.
    /// @param budget Buy only: the maximum quote notional to lock, in plaintext.
    ///        The trader declares it themselves (they know their own size and
    ///        price); it is public metadata, like an order's notional on a
    ///        conventional venue. The UI defaults it to size * price, and the
    ///        submission is only valid if the lock covers the full order at the
    ///        declared limit price — so a low budget can only hurt the trader
    ///        who declared it.
    ///
    /// @dev Solvency is guaranteed HERE, on raw price/size handles, so crossing
    ///      never needs a notional gate (which would poison every later
    ///      transaction with the multiplication's HCU depth):
    ///        caps  = size <= SIZE_MAX and price <= PRICE_MAX
    ///        lock  = min(balance, budget) for buys, size for sells
    ///        needed = size * price / DEC (buys only)
    ///        funded = caps and lock >= needed
    ///      An order whose funded flag is false can never fill: the crossing
    ///      engine multiplies fill by zero. Nothing is locked for it either.
    function submitOrder(
        bool isBuy,
        externalEuint64 price,
        bytes calldata priceProof,
        externalEuint64 size,
        bytes calldata sizeProof,
        uint64 budget
    ) external returns (uint256 orderId) {
        require(isWindowOpen(openEpochId), "no window");
        require(!isBuy || budget > 0, "budget");

        // Stored raw: fromExternal carries zero depth, which keeps every later
        // crossing chain shallow. Validity math runs once, here, on raw inputs.
        euint64 p = FHE.fromExternal(price, priceProof);
        euint64 s = FHE.fromExternal(size, sizeProof);

        euint64 escrow;
        ebool funded;
        if (isBuy) {
            (escrow, funded) = _validateBuy(budget, p, s);
        } else {
            (escrow, funded) = _validateSell(p, s);
        }

        orderId = orders.length;
        orders.push(
            Order({
                owner: msg.sender,
                epoch: openEpochId,
                isBuy: isBuy,
                active: true,
                price: p,
                size: s,
                filled: FHE.asEuint64(0),
                escrow: escrow,
                budget: isBuy ? budget : 0,
                funded: funded
            })
        );

        Order storage o = orders[orderId];
        FHE.allowThis(o.price);
        FHE.allowThis(o.size);
        FHE.allowThis(o.filled);
        FHE.allowThis(o.escrow);
        FHE.allowThis(o.funded);
        FHE.allow(o.price, o.owner);
        FHE.allow(o.size, o.owner);
        FHE.allow(o.filled, o.owner);
        FHE.allow(o.escrow, o.owner);
        FHE.allow(o.funded, o.owner);

        emit OrderSubmitted(orderId, o.epoch, o.owner, o.isBuy, o.budget);
    }

    /// @notice Cancel an open-epoch order; the full lock returns to the caller.
    function cancelOrder(uint256 orderId) external {
        Order storage o = orders[orderId];
        require(o.owner == msg.sender, "not owner");
        require(o.active, "inactive");
        require(isWindowOpen(o.epoch), "window closed");
        _release(o);
        o.active = false;
        emit OrderCancelled(orderId);
    }

    /// @notice After the window closes, return the remaining lock to the owner.
    ///         Ends the order: it can no longer cross.
    function refund(uint256 orderId) external {
        Order storage o = orders[orderId];
        require(o.owner == msg.sender, "not owner");
        require(o.active, "inactive");
        require(isCrossable(o.epoch), "window open");
        _release(o);
        o.active = false;
        emit OrderRefunded(orderId);
    }

    // ----------------------------------------------------------- crossing

    /// @notice Cross one buy against one sell, entirely under encryption.
    ///
    /// @dev  fill     = min(remaining buy, remaining sell) if buyPrice >= sellPrice
    ///                  and both orders validated at submission, else 0
    ///        mid      = (buyPrice + sellPrice) / 2 — the uniform clearing
    ///                  price; both sides improve on their own limit and the
    ///                  surplus is split between them (classic call-auction
    ///                  rule, computed on raw price handles)
    ///        notional = fill * mid / DEC — what the buyer pays, what the
    ///                  seller receives (one mul + one plaintext div)
    ///
    ///        No solvency gate runs here — by construction a funded order's
    ///        lock covers every possible fill (see submitOrder), so escrow
    ///        subtraction cannot underflow and the pool cannot be shorted.
    ///        Skipping the gate is what keeps the multiplication's depth out
    ///        of the fill counters, which is what allows a SECOND crossing of
    ///        the same order at all (measured: gate design hit 7.5M depth on
    ///        crossing two, over the protocol's 5M ceiling).
    ///
    ///        Anyone may call this for any closed epoch. One attempt per pair
    ///        (a single crossing computes the full min-fill), MAX_CROSS per
    ///        order (measured depth bound). Refunds never read the fill chain,
    ///        so funds stay recoverable regardless.
    function crossPair(uint256 buyId, uint256 sellId) external {
        Order storage buy = orders[buyId];
        Order storage sell = orders[sellId];

        require(buy.active && sell.active, "inactive");
        require(buy.isBuy && !sell.isBuy, "sides");
        require(buy.epoch == sell.epoch, "epoch mismatch");
        require(isCrossable(buy.epoch), "window open");
        require(pairAttempts[buyId][sellId] == 0, "attempts");
        require(crossCount[buyId] < MAX_CROSS && crossCount[sellId] < MAX_CROSS, "capped");

        // Shallow inputs: raw sizes, raw prices, submission-depth flags.
        euint64 remBuy = FHE.sub(buy.size, buy.filled);
        euint64 remSell = FHE.sub(sell.size, sell.filled);
        ebool canFill = FHE.ge(buy.price, sell.price);
        ebool tradeable = FHE.and(canFill, FHE.and(buy.funded, sell.funded));
        euint64 fill = FHE.select(tradeable, FHE.min(remBuy, remSell), FHE.asEuint64(0));

        // Uniform clearing price: the midpoint of the two limits.
        euint64 mid = FHE.shr(FHE.add(buy.price, sell.price), 1);

        // What the buyer pays at the clearing price. mul + plaintext div:
        // the deepest op in this function, and an output — it feeds only
        // escrow and balance handles, never the fill counters.
        euint64 notional = FHE.div(FHE.mul(fill, mid), DEC);

        buy.escrow = FHE.sub(buy.escrow, notional);
        sell.escrow = FHE.sub(sell.escrow, fill);
        buy.filled = FHE.add(buy.filled, fill);
        sell.filled = FHE.add(sell.filled, fill);
        quoteBalance[sell.owner] = FHE.add(quoteBalance[sell.owner], notional);
        baseBalance[buy.owner] = FHE.add(baseBalance[buy.owner], fill);

        unchecked {
            ++pairAttempts[buyId][sellId];
            ++crossCount[buyId];
            ++crossCount[sellId];
        }

        _allowOrder(buy);
        _allowOrder(sell);
        FHE.allowThis(quoteBalance[sell.owner]);
        FHE.allow(quoteBalance[sell.owner], sell.owner);
        FHE.allowThis(baseBalance[buy.owner]);
        FHE.allow(baseBalance[buy.owner], buy.owner);

        emit PairCrossed(buyId, sellId);
    }

    // ------------------------------------------------------------- views

    function orderCount() external view returns (uint256) {
        return orders.length;
    }

    function balances(address account) external view returns (euint64 quote, euint64 base) {
        return (quoteBalance[account], baseBalance[account]);
    }

    // ------------------------------------------------------------ internal

    /// @dev Buy validation on raw handles (see submitOrder). The full-size
    ///      notional uses one mul + plaintext div: 1.31M HCU instead of
    ///      2.91M for mulDiv — the difference between one crossing per
    ///      transaction and three.
    function _validateBuy(uint64 budget, euint64 p, euint64 s)
        internal
        returns (euint64 escrow, ebool funded)
    {
        euint64 lock = FHE.select(
            FHE.ge(quoteBalance[msg.sender], FHE.asEuint64(budget)), FHE.asEuint64(budget), quoteBalance[msg.sender]
        );
        euint64 needed = FHE.div(FHE.mul(s, p), DEC);
        funded = FHE.and(FHE.and(FHE.le(s, SIZE_MAX), FHE.le(p, PRICE_MAX)), FHE.ge(lock, needed));
        escrow = FHE.select(funded, lock, FHE.asEuint64(0));
        quoteBalance[msg.sender] = FHE.sub(quoteBalance[msg.sender], escrow);
        FHE.allowThis(quoteBalance[msg.sender]);
        FHE.allow(quoteBalance[msg.sender], msg.sender);
    }

    /// @dev Sell validation on raw handles. Sells lock the full size or
    ///      nothing: the crossing engine decrements the sell escrow by fills
    ///      measured in the same units.
    function _validateSell(euint64 p, euint64 s) internal returns (euint64 escrow, ebool funded) {
        funded = FHE.and(FHE.and(FHE.le(s, SIZE_MAX), FHE.le(p, PRICE_MAX)), FHE.ge(baseBalance[msg.sender], s));
        escrow = FHE.select(funded, s, FHE.asEuint64(0));
        baseBalance[msg.sender] = FHE.sub(baseBalance[msg.sender], escrow);
        FHE.allowThis(baseBalance[msg.sender]);
        FHE.allow(baseBalance[msg.sender], msg.sender);
    }

    function _release(Order storage o) internal {
        if (o.isBuy) {
            quoteBalance[o.owner] = FHE.add(quoteBalance[o.owner], o.escrow);
            FHE.allowThis(quoteBalance[o.owner]);
            FHE.allow(quoteBalance[o.owner], o.owner);
        } else {
            baseBalance[o.owner] = FHE.add(baseBalance[o.owner], o.escrow);
            FHE.allowThis(baseBalance[o.owner]);
            FHE.allow(baseBalance[o.owner], o.owner);
        }
        o.escrow = FHE.asEuint64(0);
        FHE.allowThis(o.escrow);
        FHE.allow(o.escrow, o.owner);
    }

    function _allowOrder(Order storage o) internal {
        FHE.allowThis(o.price);
        FHE.allowThis(o.size);
        FHE.allowThis(o.filled);
        FHE.allowThis(o.escrow);
        FHE.allowThis(o.funded);
        FHE.allow(o.filled, o.owner);
        FHE.allow(o.escrow, o.owner);
        FHE.allow(o.funded, o.owner);
    }
}
