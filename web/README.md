# web

Frontend for Blackroom: Next.js 16 (App Router, Turbopack), Tailwind 4,
wagmi 3, and the Zama `@zama-fhe/react-sdk`.

## Run

```bash
npm install
npm run dev   # http://localhost:3000
```

## Configure

| variable | meaning |
| --- | --- |
| `NEXT_PUBLIC_POOL_ADDRESS` | Deployed `Blackroom` pool on chain 97. Empty → the UI renders read-only with a deploy notice. |
| `NEXT_PUBLIC_RPC_URL` | Defaults to the public BSC testnet RPC. |
| `NEXT_PUBLIC_CHAIN_ID` | Defaults to `97` (BSC testnet). |

## Checks

```bash
npm run lint    # eslint
npm run build   # production build + typecheck
```
