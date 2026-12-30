# JUDGING.md — Zama track evidence map

Criterion-by-criterion map from the [HackQuest Zama rubric](https://hackquest.io/en/hackathons/BNB-Privacy-Hackathon)
to evidence in this repository. Status: `✅ in repo` / `🔶 ready, needs deploy` / `⏳ owner task`.

Rubric: **Use case · Confidentiality design · Functionality · User experience · Mainnet readiness.**
Submission also requires four links (codebase, app site, X post, video pitch) — see the checklist at the bottom.

---

## 1. Use case — what becomes possible when financial data stays confidential

**Claim:** OTC desks and funds can discover a clearing price for a block trade without
anyone — the venue, other traders, or observers of the mempool — learning their side,
size, or limit before the trade settles.

| Evidence | Where |
| --- | --- |
| Problem framing: leakage on conventional venues (visible book ⇒ adverse selection, front-running of intent) | `README.md`, `SOURCES.md` |
| Research against 3–5 comparable products (centralised dark pools, RFQ desks, on-chain intent systems) | `SOURCES.md` |
| The mechanism that makes it possible: a call-auction window where every order is an FHE ciphertext, and the uniform midpoint is computed on ciphertexts | `src/Blackroom.sol` (`submitOrder`, `crossPair` NatSpec) |
| What the *public* still sees, stated plainly (side, epoch, trader, declared budget) — the honest boundary of the claim | `web/components/book.tsx`, `README.md` |

## 2. Confidentiality design — what stays encrypted, who can decrypt it

**Encrypted (ciphertext handles, never plaintext on chain):** order `price`, `size`,
`filled`, `escrow`, `funded` flag, and every account's `quoteBalance` / `baseBalance`.
**Public by declaration:** side, epoch, trader address, buy `budget` (the trader's own
commitment, like notional on a conventional venue), and plaintext event metadata.

| Evidence | Where |
| --- | --- |
| Full encryption/ACL design with per-line reasoning | `src/Blackroom.sol` NatSpec (contract header + `submitOrder` / `crossPair` / `refund`) |
| Decrypt rights granted **only to the order owner** (and the contract itself) at submit, crossing, and refund — `FHE.allow(handle, owner)` | `src/Blackroom.sol` lines around `FHE.allow` calls; verified by tests |
| Solvency without a plaintext gate: `funded` is a sealed `ebool` computed at submit; an unfunded order multiplies by zero forever | `src/Blackroom.sol` `_validateBuy` / `_validateSell`, `test_unfundedOrderNeverFills` |
| Frontend never decrypts on mount: `useHasPermit` → explicit permit signature (`useGrantPermit`) → explicit "develop" action (`useDecryptValues`) | `web/hooks/use-develop.ts`, `web/components/my-orders.tsx` |
| Sealed values *shown* as redactions in the UI — the design makes the encryption legible instead of hiding it | `web/app/globals.css` (`.redacted`), `web/components/book.tsx` |
| Leak surface documented: what events reveal, what the budget reveals, what the chain can prove | `src/Blackroom.sol` header NatSpec, `README.md` limits |

## 3. Functionality — full application on BNB Smart Chain testnet

The complete loop: **fund the ledger → seal an order → window closes → anyone crosses
pairs at the midpoint → traders develop their fills.**

| Evidence | Where |
| --- | --- |
| 23/23 Foundry tests green, including revert paths, unfunded-order safety, multi-epoch lifecycle | `test/Blackroom.t.sol` (`forge test`) |
| Measured FHE cost under protocol caps (the numbers that made the design what it is): submit 2.18M/1.71M HCU; crossings 3.07 / 3.66 / 4.26M depth; refund-after-3 0.16M / 4.42M against 20M/5M caps | `test/Blackroom.t.sol` `test_diagMeasureHCU`, `src/Blackroom.sol` NatSpec |
| CI runs fmt + build + EIP-170 size gate + full suite on every push | `.github/workflows/test.yml` (green on `main`) |
| Six-panel frontend wired to the contract ABI: window/epoch control, encrypted ledger, sealed order ticket, public book, owner view with develop, permissionless crossing | `web/app/page.tsx`, `web/components/*`, `web/abi/Blackroom.json` |
| Real chain reads/writes: wagmi + `@zama-fhe/react-sdk` (encrypt → writeContract → receipt → refetch), BSC testnet config | `web/lib/wagmi.ts`, `web/components/providers.tsx`, `web/lib/config.ts` |
| Live testnet deployment + address in the UI | ✅ `0xe3111a70dF8D449775d578EC0169568D03434854` on chain 97 (18,086 B code verified via `eth_getCode`), set as `NEXT_PUBLIC_POOL_ADDRESS`; broadcast log in `broadcast/Deploy.s.sol/97/run-latest.json` |
| 🔶 Live web demo | pending Vercel deploy (git integration, root `web/`) |

## 4. User experience — encrypted state made straightforward

| Evidence | Where |
| --- | --- |
| One legible idea: sealed values are literal redactions; "develop" is the reveal verb used everywhere | `web/app/globals.css`, copy in `web/components/my-orders.tsx` |
| Numbered six-step loop matching the product flow (01 window → 06 crossing) | `web/app/page.tsx`, `web/components/panel.tsx` |
| Countdown clock, wallet/network guards, inline validation (caps, budget < notional), per-action tx status with explorer links — no dead ends, no blind writes | `web/components/epoch-panel.tsx`, `order-form.tsx`, `tx-status.tsx` |
| Every sealed column labelled; decrypt error states surfaced, never swallowed | `web/components/book.tsx`, `my-orders.tsx`, `deposit-panel.tsx` |
| Craft: WCAG AA+ palette pairings, tabular numerals, keyboard focus rings, `prefers-reduced-motion`, hairline ledger grid, no UI kits | `web/app/globals.css` (contrast notes inline) |
| `eslint` clean, `next build` (typecheck) clean, zero console errors on load | `npm run lint`, `npm run build`, browser console check |

## 5. Mainnet readiness — clean, tested, documented code + path to production

| Evidence | Where |
| --- | --- |
| CI gates: `forge fmt --check`, build, contract size under EIP-170 (18,086 B, 6,490 B margin), full test suite | `.github/workflows/test.yml`, green runs on `0xlawal/blackroom` |
| Secrets out of repo: deployer key gitignored, local credential helper pinned | `.gitignore`, `web/.gitignore` (`.env*`) |
| Honest limits section — what is slice-1 testnet scaffolding vs production | `README.md` |
| Documented path to production: replace the client-encrypted ledger seeding with ERC-7984 confidential-token escrow (`depositQuote`/`depositBase` are marked slice-1 seams in NatSpec) | `src/Blackroom.sol` NatSpec, `README.md` |
| Protocol-cost measurements recorded as executable tests, not claims | `test/Blackroom.t.sol` `test_diagMeasureHCU` |
| Frontend reproducibility: pinned deps, one-line setup | `web/README.md` |

---

## Submission checklist (HackQuest, due Jan 15 2027 23:59 UTC)

- [x] Project codebase — https://github.com/0xlawal/blackroom (public, CI green)
- [ ] App website — Vercel deploy, pending `NEXT_PUBLIC_POOL_ADDRESS`
- [x] BSC testnet deployment — `0xe3111a70dF8D449775d578EC0169568D03434854` (chain 97, code verified, CI green)
- [ ] X post introducing the product — ⏳ owner task
- [ ] Video pitch (3 minutes) — ⏳ owner task
- [ ] Live demo walkthrough (deposit → seal → cross → develop) on testnet — 🔶 after deploy
- [ ] Registration confirmed on HackQuest ("My Hackathon") — ⏳ verify
