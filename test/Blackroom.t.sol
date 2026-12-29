// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {TestFhevm} from "@fhevm/forge/TestFhevm.sol";
import {FhevmHCUMeter} from "@fhevm/forge/IFhevm.sol";
import {console} from "forge-std/console.sol";
import {ebool, euint64, externalEuint64} from "encrypted-types/EncryptedTypes.sol";
import {Blackroom} from "../src/Blackroom.sol";

contract BlackroomTest is TestFhevm {
    Blackroom internal pool;
    address internal alice;
    address internal bob;
    address internal carol;

    uint64 internal constant DEC = 1e6;

    function setUp() public override {
        super.setUp();
        pool = new Blackroom();
        alice = makeAddr("alice");
        bob = makeAddr("bob");
        carol = makeAddr("carol");
    }

    // ------------------------------------------------------------- helpers

    function _depositQuote(address who, uint64 amount) internal {
        (externalEuint64 v, bytes memory proof) = encryptUint64(amount, address(pool), who);
        vm.prank(who);
        pool.depositQuote(v, proof);
    }

    function _depositBase(address who, uint64 amount) internal {
        (externalEuint64 v, bytes memory proof) = encryptUint64(amount, address(pool), who);
        vm.prank(who);
        pool.depositBase(v, proof);
    }

    /// @dev Buys declare budget = price * size (the UI default); sells lock size.
    function _submit(address who, bool isBuy, uint64 price, uint64 size) internal returns (uint256 id) {
        uint64 budget = isBuy ? (price * size) / DEC : 0;
        return _submitWithBudget(who, isBuy, price, size, budget);
    }

    function _submitWithBudget(address who, bool isBuy, uint64 price, uint64 size, uint64 budget)
        internal
        returns (uint256 id)
    {
        (externalEuint64 p, bytes memory pp) = encryptUint64(price, address(pool), who);
        (externalEuint64 s, bytes memory sp) = encryptUint64(size, address(pool), who);
        vm.prank(who);
        id = pool.submitOrder(isBuy, p, pp, s, sp, budget);
    }

    function _open(uint64 duration) internal {
        pool.openEpoch(duration);
    }

    function _close() internal {
        vm.warp(pool.epochCloseAt(pool.openEpochId()));
    }

    function _order(uint256 id) internal view returns (Blackroom.Order memory) {
        (
            address o,
            uint64 e,
            bool ib,
            bool act,
            euint64 pr,
            euint64 sz,
            euint64 fl,
            euint64 es,
            uint64 bud,
            ebool fu
        ) = pool.orders(id);
        return Blackroom.Order(o, e, ib, act, pr, sz, fl, es, bud, fu);
    }

    // ------------------------------------------------------------- deposits

    function test_depositSeedsEncryptedLedger() public {
        _depositQuote(alice, 5000 * DEC);
        _depositBase(bob, 10 * DEC);

        assertEq(decrypt(pool.quoteBalance(alice), address(pool), "alice"), 5000 * DEC);
        assertEq(decrypt(pool.baseBalance(bob), address(pool), "bob"), 10 * DEC);
    }

    // --------------------------------------------------------------- orders

    function test_submitFullyFundedLocksDeclaredBudget() public {
        _open(120);
        _depositQuote(alice, 5000 * DEC);

        uint256 id = _submit(alice, true, 100 * DEC, 10 * DEC);
        Blackroom.Order memory o = _order(id);

        assertEq(o.owner, alice);
        assertEq(o.epoch, 1);
        assertTrue(o.isBuy);
        assertTrue(o.active);
        assertEq(o.budget, 1000 * DEC);
        assertTrue(decrypt(o.funded, address(pool), "alice"));
        // 10 base @ 100 quote = 1000 quote locked, balance drops accordingly.
        assertEq(decrypt(o.escrow, address(pool), "alice"), 1000 * DEC);
        assertEq(decrypt(pool.quoteBalance(alice), address(pool), "alice"), 4000 * DEC);
        // Price and size stay sealed: only the owner can ever read them.
        assertEq(decrypt(o.size, address(pool), "alice"), 10 * DEC);
    }

    function test_submitNothingLockedWhenBalanceShort() public {
        _open(120);
        _depositQuote(alice, 400 * DEC); // lock would be 400, full order needs 1000

        uint256 id = _submit(alice, true, 100 * DEC, 10 * DEC);
        Blackroom.Order memory o = _order(id);

        // Not funded: nothing is locked, the balance is untouched, and the
        // crossing engine will refuse to fill it (funded flag is false).
        assertFalse(decrypt(o.funded, address(pool), "alice"));
        assertEq(decrypt(o.escrow, address(pool), "alice"), 0);
        assertEq(decrypt(pool.quoteBalance(alice), address(pool), "alice"), 400 * DEC);
    }

    function test_submitNothingLockedWhenBudgetBelowFullOrder() public {
        _open(120);
        _depositQuote(alice, 5000 * DEC);

        // Budget 500 cannot cover 10 @ 100 = 1000: the declared budget must
        // cover the full order at the limit price, or the order never validates.
        uint256 id = _submitWithBudget(alice, true, 100 * DEC, 10 * DEC, 500 * DEC);
        Blackroom.Order memory o = _order(id);

        assertFalse(decrypt(o.funded, address(pool), "alice"));
        assertEq(decrypt(o.escrow, address(pool), "alice"), 0);
        assertEq(decrypt(pool.quoteBalance(alice), address(pool), "alice"), 5000 * DEC);
    }

    function test_revertSubmitZeroBudgetForBuy() public {
        _open(120);
        _depositQuote(alice, 5000 * DEC);

        (externalEuint64 p, bytes memory pp) = encryptUint64(100 * DEC, address(pool), alice);
        (externalEuint64 s, bytes memory sp) = encryptUint64(1 * DEC, address(pool), alice);
        vm.prank(alice);
        vm.expectRevert(bytes("budget"));
        pool.submitOrder(true, p, pp, s, sp, 0);
    }

    function test_cancelDuringOpenRestoresBalance() public {
        _open(120);
        _depositQuote(alice, 5000 * DEC);
        uint256 id = _submit(alice, true, 100 * DEC, 10 * DEC);

        vm.prank(alice);
        pool.cancelOrder(id);

        Blackroom.Order memory o = _order(id);
        assertFalse(o.active);
        assertEq(decrypt(o.escrow, address(pool), "alice"), 0);
        assertEq(decrypt(pool.quoteBalance(alice), address(pool), "alice"), 5000 * DEC);

        // A cancelled order cannot cross later.
        _depositBase(bob, 10 * DEC);
        _submit(bob, false, 90 * DEC, 6 * DEC);
        _close();
        vm.expectRevert(bytes("inactive"));
        pool.crossPair(id, 1);
    }

    // ------------------------------------------------------------- crossing

    function test_crossClearsAtMidpointUnderEncryption() public {
        // Alice buys 10 @ 100; Bob sells 6 @ 90. Clearing: fill 6 @ mid 95.
        // Both sides improve on their own limit: buyer pays 95 not 100,
        // seller receives 95 not 90. The surplus is split by the auction rule.
        _open(120);
        _depositQuote(alice, 5000 * DEC);
        _depositBase(bob, 10 * DEC);
        uint256 buyId = _submit(alice, true, 100 * DEC, 10 * DEC);
        uint256 sellId = _submit(bob, false, 90 * DEC, 6 * DEC);
        _close();

        pool.crossPair(buyId, sellId);

        Blackroom.Order memory buy = _order(buyId);
        Blackroom.Order memory sell = _order(sellId);

        // Both sides see their own fill; nothing is public.
        assertEq(decrypt(buy.filled, address(pool), "alice"), 6 * DEC);
        assertEq(decrypt(sell.filled, address(pool), "bob"), 6 * DEC);

        // Buyer: paid 1000 escrow upfront; 570 consumed (6 @ mid 95), 430 locked.
        assertEq(decrypt(buy.escrow, address(pool), "alice"), 430 * DEC);
        assertEq(decrypt(pool.quoteBalance(alice), address(pool), "alice"), 4000 * DEC);
        assertEq(decrypt(pool.baseBalance(alice), address(pool), "alice"), 6 * DEC);

        // Seller: delivered 6 base, received 570 quote (6 @ mid 95), 4 base left.
        assertEq(decrypt(sell.escrow, address(pool), "bob"), 0);
        assertEq(decrypt(pool.baseBalance(bob), address(pool), "bob"), 4 * DEC);
        assertEq(decrypt(pool.quoteBalance(bob), address(pool), "bob"), 570 * DEC);

        // Value conserved: 570 quote moved buyer -> seller, 6 base seller -> buyer.
        assertEq(
            decrypt(pool.quoteBalance(alice), address(pool), "alice")
                + decrypt(pool.quoteBalance(bob), address(pool), "bob"),
            4570 * DEC
        );
        assertEq(
            decrypt(pool.baseBalance(alice), address(pool), "alice")
                + decrypt(pool.baseBalance(bob), address(pool), "bob"),
            10 * DEC
        );
        assertEq(pool.pairAttempts(buyId, sellId), 1);
        assertEq(pool.crossCount(buyId), 1);
        assertEq(pool.crossCount(sellId), 1);
    }

    function test_crossWhenPricesDoNotCrossFillsNothing() public {
        _open(120);
        _depositQuote(alice, 5000 * DEC);
        _depositBase(bob, 10 * DEC);
        uint256 buyId = _submit(alice, true, 80 * DEC, 10 * DEC);
        uint256 sellId = _submit(bob, false, 90 * DEC, 6 * DEC);
        _close();

        pool.crossPair(buyId, sellId);

        Blackroom.Order memory buy = _order(buyId);
        Blackroom.Order memory sell = _order(sellId);
        assertEq(decrypt(buy.filled, address(pool), "alice"), 0);
        assertEq(decrypt(sell.filled, address(pool), "bob"), 0);
        assertEq(decrypt(buy.escrow, address(pool), "alice"), 800 * DEC);
        assertEq(decrypt(sell.escrow, address(pool), "bob"), 6 * DEC);
        assertEq(decrypt(pool.quoteBalance(bob), address(pool), "bob"), 0);
    }

    function test_unfundedOrderNeverFills() public {
        // Alice's buy does not validate (balance 400 < needed 1000): the
        // crossing engine zeroes the fill for both sides — her order cannot
        // extract anything, and the seller's lock stays fully intact.
        _open(120);
        _depositQuote(alice, 400 * DEC);
        _depositBase(bob, 10 * DEC);
        uint256 buyId = _submitWithBudget(alice, true, 100 * DEC, 10 * DEC, 1000 * DEC);
        uint256 sellId = _submit(bob, false, 90 * DEC, 6 * DEC);
        _close();

        pool.crossPair(buyId, sellId);

        Blackroom.Order memory buy = _order(buyId);
        Blackroom.Order memory sell = _order(sellId);
        assertEq(decrypt(buy.filled, address(pool), "alice"), 0);
        assertEq(decrypt(sell.filled, address(pool), "bob"), 0);
        assertEq(decrypt(buy.escrow, address(pool), "alice"), 0);
        assertEq(decrypt(sell.escrow, address(pool), "bob"), 6 * DEC);
        assertEq(decrypt(pool.baseBalance(bob), address(pool), "bob"), 4 * DEC);
        assertEq(decrypt(pool.quoteBalance(bob), address(pool), "bob"), 0);
        assertEq(decrypt(pool.quoteBalance(alice), address(pool), "alice"), 400 * DEC);

        // The seller can recover the full lock after the window.
        vm.prank(bob);
        pool.refund(sellId);
        assertEq(decrypt(pool.baseBalance(bob), address(pool), "bob"), 10 * DEC);
    }

    function test_oneAttemptPerPair() public {
        _open(120);
        _depositQuote(alice, 5000 * DEC);
        _depositBase(bob, 10 * DEC);
        uint256 buyId = _submit(alice, true, 100 * DEC, 10 * DEC);
        uint256 sellId = _submit(bob, false, 90 * DEC, 4 * DEC);
        _close();

        pool.crossPair(buyId, sellId);
        Blackroom.Order memory buy = _order(buyId);
        // fill 4 @ mid 95 = 380; escrow 1000 - 380 = 620.
        assertEq(decrypt(buy.filled, address(pool), "alice"), 4 * DEC);
        assertEq(decrypt(buy.escrow, address(pool), "alice"), 620 * DEC);
        assertEq(decrypt(pool.quoteBalance(bob), address(pool), "bob"), 380 * DEC);

        // One crossing computes the full min-fill; offering the same pair a
        // second time is refused early — before any FHE operation runs.
        vm.expectRevert(bytes("attempts"));
        pool.crossPair(buyId, sellId);

        // And no double spend happened in between.
        buy = _order(buyId);
        assertEq(decrypt(buy.filled, address(pool), "alice"), 4 * DEC);
        assertEq(decrypt(buy.escrow, address(pool), "alice"), 620 * DEC);
    }

    function test_orderCappedAtThreeCrossings() public {
        // One buy of 15 meets four sells of 5. Three crossings are allowed
        // (the measured depth bound); the fourth is refused before any FHE op.
        _open(120);
        _depositQuote(alice, 5000 * DEC);
        _depositBase(bob, 20 * DEC);
        uint256 buyId = _submit(alice, true, 100 * DEC, 15 * DEC);
        uint256 s1 = _submit(bob, false, 90 * DEC, 5 * DEC);
        uint256 s2 = _submit(bob, false, 91 * DEC, 5 * DEC);
        uint256 s3 = _submit(bob, false, 92 * DEC, 5 * DEC);
        uint256 s4 = _submit(bob, false, 93 * DEC, 5 * DEC);
        _close();

        pool.crossPair(buyId, s1);
        pool.crossPair(buyId, s2);
        pool.crossPair(buyId, s3);

        Blackroom.Order memory buy = _order(buyId);
        assertEq(decrypt(buy.filled, address(pool), "alice"), 15 * DEC);
        assertEq(pool.crossCount(buyId), 3);

        vm.expectRevert(bytes("capped"));
        pool.crossPair(buyId, s4);
    }

    function test_refundAfterCloseReturnsUnfilledEscrow() public {
        _open(120);
        _depositQuote(alice, 5000 * DEC);
        _depositBase(bob, 10 * DEC);
        uint256 buyId = _submit(alice, true, 100 * DEC, 10 * DEC);
        uint256 sellId = _submit(bob, false, 90 * DEC, 6 * DEC);
        _close();

        pool.crossPair(buyId, sellId); // fills 6 @ 95, escrow left 430

        vm.prank(alice);
        pool.refund(buyId);

        Blackroom.Order memory buy = _order(buyId);
        assertFalse(buy.active);
        assertEq(decrypt(buy.escrow, address(pool), "alice"), 0);
        // 4000 free + 430 returned = 4430. Alice paid 570 for 6 base (6 @ 95).
        assertEq(decrypt(pool.quoteBalance(alice), address(pool), "alice"), 4430 * DEC);
        assertEq(decrypt(pool.baseBalance(alice), address(pool), "alice"), 6 * DEC);

        // Refunded order is dead.
        vm.expectRevert(bytes("inactive"));
        pool.crossPair(buyId, sellId);
    }

    // ----------------------------------------------------------- caps

    function test_oversizeOrderNeverValidates() public {
        _open(120);
        _depositQuote(alice, 5000 * DEC);
        _depositBase(bob, 10 * DEC);

        // Beyond SIZE_MAX: the funded flag stays false, nothing locks, and
        // the order can never fill — the caps are enforced on ciphertexts.
        uint256 buyId = _submitWithBudget(alice, true, 100 * DEC, pool.SIZE_MAX() + 1, 1);
        uint256 sellId = _submit(bob, false, 90 * DEC, 6 * DEC);
        Blackroom.Order memory buy = _order(buyId);
        assertFalse(decrypt(buy.funded, address(pool), "alice"));
        assertEq(decrypt(buy.escrow, address(pool), "alice"), 0);
        _close();

        pool.crossPair(buyId, sellId);
        Blackroom.Order memory sell = _order(sellId);
        assertEq(decrypt(buy.filled, address(pool), "alice"), 0);
        assertEq(decrypt(sell.filled, address(pool), "bob"), 0);
        assertEq(decrypt(sell.escrow, address(pool), "bob"), 6 * DEC);
    }

    // --------------------------------------------------------------- epochs

    function test_secondEpochOpensAfterFirstCloses() public {
        _open(120);
        _depositQuote(alice, 5000 * DEC);
        _submit(alice, true, 100 * DEC, 10 * DEC);
        _close();

        uint64 next = pool.openEpoch(300);
        assertEq(next, 2);
        assertTrue(pool.isWindowOpen(2));
        assertFalse(pool.isWindowOpen(1));
        assertTrue(pool.isCrossable(1));

        // New submissions land in epoch 2.
        uint256 id = _submit(alice, false, 95 * DEC, 1 * DEC);
        assertEq(_order(id).epoch, 2);
    }

    // --------------------------------------------------------------- reverts

    function test_revertSubmitWithoutWindow() public {
        (externalEuint64 p, bytes memory pp) = encryptUint64(100 * DEC, address(pool), alice);
        (externalEuint64 s, bytes memory sp) = encryptUint64(1 * DEC, address(pool), alice);
        vm.prank(alice);
        vm.expectRevert(bytes("no window"));
        pool.submitOrder(true, p, pp, s, sp, 100 * DEC);
    }

    function test_revertSubmitAfterWindowCloses() public {
        _open(120);
        _depositQuote(alice, 5000 * DEC);
        _close();

        (externalEuint64 p, bytes memory pp) = encryptUint64(100 * DEC, address(pool), alice);
        (externalEuint64 s, bytes memory sp) = encryptUint64(1 * DEC, address(pool), alice);
        vm.prank(alice);
        vm.expectRevert(bytes("no window"));
        pool.submitOrder(true, p, pp, s, sp, 100 * DEC);
    }

    function test_revertCrossBeforeWindowCloses() public {
        _open(120);
        _depositQuote(alice, 5000 * DEC);
        _depositBase(bob, 10 * DEC);
        uint256 buyId = _submit(alice, true, 100 * DEC, 10 * DEC);
        uint256 sellId = _submit(bob, false, 90 * DEC, 6 * DEC);

        vm.expectRevert(bytes("window open"));
        pool.crossPair(buyId, sellId);
    }

    function test_revertCrossWrongSidesAndSelf() public {
        _open(120);
        _depositQuote(alice, 5000 * DEC);
        _depositBase(bob, 10 * DEC);
        uint256 buyId = _submit(alice, true, 100 * DEC, 10 * DEC);
        uint256 sellId = _submit(bob, false, 90 * DEC, 6 * DEC);
        _close();

        vm.expectRevert(bytes("sides"));
        pool.crossPair(sellId, buyId);

        // An order cannot cross against itself: it fails the side check first.
        vm.expectRevert(bytes("sides"));
        pool.crossPair(buyId, buyId);
    }

    function test_revertCrossEpochMismatch() public {
        _open(120);
        _depositQuote(alice, 5000 * DEC);
        _depositBase(bob, 10 * DEC);
        uint256 buyId = _submit(alice, true, 100 * DEC, 10 * DEC);
        _close();
        _open(300);
        uint256 sellId = _submit(bob, false, 90 * DEC, 6 * DEC);
        _close();

        vm.expectRevert(bytes("epoch mismatch"));
        pool.crossPair(buyId, sellId);
    }

    function test_revertCancelByStrangerOrAfterClose() public {
        _open(120);
        _depositQuote(alice, 5000 * DEC);
        uint256 id = _submit(alice, true, 100 * DEC, 10 * DEC);

        vm.prank(bob);
        vm.expectRevert(bytes("not owner"));
        pool.cancelOrder(id);

        _close();
        vm.prank(alice);
        vm.expectRevert(bytes("window closed"));
        pool.cancelOrder(id);
    }

    function test_revertRefundWhileWindowOpen() public {
        _open(120);
        _depositQuote(alice, 5000 * DEC);
        uint256 id = _submit(alice, true, 100 * DEC, 10 * DEC);

        vm.prank(alice);
        vm.expectRevert(bytes("window open"));
        pool.refund(id);
    }

    function test_revertOpenEpochWithBadDurationOrWhileOpen() public {
        vm.expectRevert(bytes("duration"));
        pool.openEpoch(30); // below 1 minute

        pool.openEpoch(120);
        vm.expectRevert(bytes("window open"));
        pool.openEpoch(120);
    }

    // ---------------------------------------------------- HCU diagnostics
    // The suite above runs under the protocol's real caps (20M HCU/tx,
    // 5M depth): every passing test is proof the call fits. This test lifts
    // the depth cap only to LOG the exact numbers for JUDGING.md.

    function test_diagMeasureHCU() public {
        _open(120);
        _depositQuote(alice, 5000 * DEC);
        _depositBase(bob, 20 * DEC);

        disableHCUDepthLimit();

        resetHCU();
        uint256 buyId = _submit(alice, true, 100 * DEC, 15 * DEC);
        FhevmHCUMeter memory sub = lastHCU();
        console.log("submitBuy(tx, depth):", sub.transaction, sub.maxHandle);

        uint256 s1 = _submit(bob, false, 90 * DEC, 5 * DEC);
        uint256 s2 = _submit(bob, false, 91 * DEC, 5 * DEC);
        uint256 s3 = _submit(bob, false, 92 * DEC, 5 * DEC);
        _close();

        resetHCU();
        pool.crossPair(buyId, s1);
        FhevmHCUMeter memory c1 = lastHCU();
        console.log("crossPair#1(tx, depth):", c1.transaction, c1.maxHandle);

        resetHCU();
        pool.crossPair(buyId, s2);
        FhevmHCUMeter memory c2 = lastHCU();
        console.log("crossPair#2(tx, depth):", c2.transaction, c2.maxHandle);

        resetHCU();
        pool.crossPair(buyId, s3);
        FhevmHCUMeter memory c3 = lastHCU();
        console.log("crossPair#3(tx, depth):", c3.transaction, c3.maxHandle);

        resetHCU();
        vm.prank(alice);
        pool.refund(buyId);
        FhevmHCUMeter memory rf = lastHCU();
        console.log("refund(tx, depth):", rf.transaction, rf.maxHandle);
    }
}
