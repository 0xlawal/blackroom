# SOURCES — research log

Rule: study 3–5 comparable real products before writing code. What we steal, where we differ.

## Comparable products (studied: docs, flows, pricing)

### 1. CoW Swap — docs.cow.fi
- **Flow:** authorize intent → solvers compete → on-chain settlement must satisfy signed conditions.
- **Pricing:** partner fees on orders; slippage bounds signed by the user.
- **Steal:** order lifecycle framing (sign → queue → settle), `validTo`, slippage/limit fields as *user-signed conditions* — never negotiated silently.
- **Differentiate:** no solvers, no published quotes. Our matching engine runs under FHE; the price never exists in the clear.

### 2. Uniswap v4 / UniswapX — docs.uniswap.org
- **Flow:** flash accounting defers settlement to end of tx; Universal Router composes steps atomically.
- **Pricing:** fee tiers, dutch/RFQ order styles in UniswapX.
- **Steal:** atomic settlement (all legs or none), explicit order-state machine.
- **Differentiate:** no pool, no public depth, no RFQ price gossip. The "quote" is your encrypted limit price.

### 3. Zama Confidential Swap (registry `CONFIDENTIAL_SWAP`, Ethereum) — verified source
- **Flow:** `IntentLifecycleLib` / `EscrowLib` / `FeeLib.takeFee` — partitioned escrow, fee via bit-shift, staged lifecycle.
- **Steal:** escrow partitioning per user, fee-by-shift trick, staged settlement with reveal-once checks.
- **Differentiate:** theirs is intent-to-swap; ours is an order book crossing. Our escrow holds orders, not intents.

### 4. AuctionToken — sealed bids paid in ERC-7984 (blockscout `0x04a5…4345`)
- **Flow:** `submitEncryptedBid`, `_computeBidAllocation` — payment checks on *transferred* amounts, division by public denominator only.
- **Steal:** never trust client-claimed amounts; credit what the confidential transfer returned; only public denominators in division.
- **Differentiate:** single-shot auction with a winner. We do repeated pairwise crossing; nobody ever learns the clearing price.

### 5. IEX D-Limit & dark-pool conventions (industry)
- **Flow:** orders that can never fill worse than midpoint; adverse-selection protection; hidden book.
- **Steal:** midpoint language, "your order cannot fill at a worse price than you allowed" as the product promise.
- **Differentiate:** IEX protects price, not information. Blackroom protects *both* — even the venue cannot read the book.

## Hackathon benchmark (what "good" looks like this month)
- **nettle** (JohnboscoE) — maps every judging criterion to evidence in `JUDGING.md`. We adopt this practice.
- **envel** (sealed-bid launch), **whittle** (debt netting), **dragon-sealed-judgment** (encrypted AI votes) — competitors. Differentiate: they settle single shots; we do continuous pairwise crossing under encryption.

## Design references (visual)
- Dribbble `crypto-wallet-dark` / `crypto-app-dark` — dark-first, crypto-native, minimal chrome.
- Awwwards: **Qrypt**, **Trustap** (encrypted P2P escrow), BuckitUp — privacy communicated through restraint, not padlock icons.
- **zeroscore-midnight** (GitHub) — Awwwards-tier ZK Proof Studio; bar for hackathon UI ambition: cinematic grain, spring physics, no stock art.
- **Gcore "Inference at the Edge"** (pinterest.com/pin/1088111959986134023) — near-black + warm amber light-streak. Steal: the single diagonal safelight shaft behind the statement (`.streak`).
- **"Three Graces" / Sandhill Studio dark editorial** (pinterest.com/pin/955748352150581971) — huge tracked serif name reveal. Steal: the opening title developing out of redaction bars (`components/intro.tsx`), coded in CSS — no video bytes.
- **Bette1 trading dashboard** (pinterest.com/pin/1E3jzx3GY) — monochrome desk: white top bar with inline nav, neutral near-black canvas, cards *darker* than the page, white CTAs, full-width history table with status pills, no sidebar. Steal: the whole arrangement (`page.tsx`, `top-bar.tsx`), the black-pill active nav, the luminance-coded buy/sell pills.
- **UXFlowcharts wireframe catalog** (pinterest.com/pin/580hWXCXd) — structural patterns for header-menu pages, card rows, tables. Steal: section order sanity-check (statement → two-card desk row → full-width table → action cards → owner table).
- **wild-kind.co/free-commercial-font-pairings** — 12 free commercial pairings, now using **Combo 4 "The Bold Statement"**: DM Serif Display (statements), Poppins Light (subheads), Red Hat Display (body/UI) + **Red Hat Mono from Combo 5** as the data voice (sibling of the body face). Palette replaced with neutral monochrome to match the Bette1 reference; the amber safelight became a white key light.
- **Differentiate:** those are marketing sites. Ours is a *trading terminal* — density, keyboard-first, real numbers. No hero-and-3-cards.

## Zama primary sources (protocol truth)
- docs.zama.org — Quickstart (Foundry), Chains & RPC (BSC testnet: chain 97, relayer `relayer.testnet.zama.org`, contract addresses), HCU cost table, changelog.
- github.com/zama-ai/skills — agent rules: handles/ACL, `FHE.select`, reveal-once + `checkSignatures`, `ZamaMultiChainConfig`, v0.14 input-access rules, `@zama-fhe/sdk` client rules.
- Zama blog 2026-12-15 — Protocol live on BSC testnet; mainnet Q1 2027; ERC-7984.

## Hackathon brief
- bnbchain.org blog (2026-12-15) — 9 tracks, $65K, Zama track $10K cUSDT split 3,500/2,500/2,000/1,000/1,000.
- Judging (Zama): confidentiality design · functionality · readiness. Deadline: 2027-01-15 23:59 UTC.
