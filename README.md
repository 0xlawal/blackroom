# Blackroom

An encrypted call-auction dark pool on Zama FHEVM, targeting BNB Smart Chain testnet.
Orders (side, price, size) are submitted as FHE ciphertexts. After an epoch's submission
window closes, anyone may cross pairs of orders — fills, the executed notional and both
transfers are computed entirely on ciphertexts. Each trader decrypts only their own fills
and balances; nobody — not the venue, not the chain — ever holds a plaintext price, size
or fill.

## What it does

- **Epoch windows** — anyone opens the next submission window once the previous one has
  closed; no admin, time decides.
- **Sealed limit orders** — price and size are encrypted at submission. Buys declare a
  public plaintext budget (max notional); the lock and full-size solvency are validated
  on ciphertexts at submission, so an order either locks fully or locks nothing and can
  never fill.
- **Midpoint clearing** — `crossPair` fills `min(remaining buy, remaining sell)` when the
  buy limit ≥ the sell limit, at the midpoint of both limits: both sides improve on their
  own limit and the surplus is split by the auction rule. One `mul` + plaintext `div`
  (1.31M HCU) instead of `mulDiv` (2.91M HCU) is what keeps the fill counters shallow
  enough for a second crossing at all.
- **Anyone may cross** — matching is permissionless after the window closes; one attempt
  per pair computes the full min-fill, `MAX_CROSS` bounds an order's total participation.
- **Escrow and refunds** — buys lock quote, sells lock base; unfilled remainder returns
  via `refund` after the window, and the refund path never reads the fill chain, so funds
  stay recoverable regardless of how deep an order's crossing history runs.

## Setup

Requirements: [Foundry](https://getfoundry.sh) and git.

```sh
git clone --recurse-submodules <repo-url>
cd blackroom
forge test
```

A live deployment runs on BNB Smart Chain testnet (chain 97):
[`0xe3111a70dF8D449775d578EC0169568D03434854`](https://testnet.bscscan.com/address/0xe3111a70dF8D449775d578EC0169568D03434854)
— verified code, 18,086 bytes. Point `web/.env.local` at it with
`NEXT_PUBLIC_POOL_ADDRESS` and the terminal reads live chain state.

The suite runs under the protocol's real HCU caps (20M HCU/transaction, 5M depth) —
every passing test is proof the call fits on-chain. `test_diagMeasureHCU` logs the exact
per-operation numbers (lifts the depth cap for measurement only).

## Limits

- **`MAX_CROSS = 3` per order.** Measured: crossings sit at 3.07M / 3.66M / 4.26M
  HCU depth and the refund-after-three path at 4.42M — under the protocol's 5M ceiling.
  One attempt per pair; a single crossing already computes the full min-fill.
- **Range caps:** `SIZE_MAX` = 16,000.000000 base units, `PRICE_MAX` = 1,000.000000 quote
  units. Their product stays below 2^64 so the notional multiplication can never
  overflow. Out-of-range orders simply never validate.
- **Budget must cover the full order at the limit price** (`size * price`); otherwise the
  order locks nothing and never fills. The UI defaults the budget accordingly.
- **Deposit seam (slice 1):** `depositQuote` / `depositBase` seed the internal encrypted
  ledger from client-encrypted amounts. The next slice replaces this with an
  ERC-7984 `confidentialTransferFrom` pull, crediting what the token reports as
  received — never what the client claimed.
- **Depth accumulation:** each settlement deepens balance handles by roughly 160k HCU on
  top of the notional chain. A trader who completes many orders across many epochs will
  eventually see new deposits or receives approach the depth ceiling; existing balances
  remain decryptable and cross-cap bounds keep a session well inside it.

## Research

Comparable-product and protocol research is logged in [SOURCES.md](SOURCES.md);
judging-criteria evidence mapping lives in JUDGING.md (with the submission pack).
