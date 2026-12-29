/**
 * Static wiring for the terminal. Everything here is either public chain
 * configuration or a build-time public value — no secrets, ever.
 */

/** BNB Smart Chain testnet. The Zama coprocessor is deployed there. */
export const CHAIN_ID = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 97);

export const RPC_URL =
  process.env.NEXT_PUBLIC_RPC_URL ?? "https://bsc-testnet-rpc.publicnode.com";

export const EXPLORER_URL = "https://testnet.bscscan.com";

/** Set after the Foundry deploy lands; empty means "not deployed yet". */
export const POOL_ADDRESS = (process.env.NEXT_PUBLIC_POOL_ADDRESS ??
  "") as `0x${string}`;

/** Native testnet gas token. */
export const NATIVE_SYMBOL = "tBNB";

/** 10^6 — matches the contract's DEC for price, size and notional. */
export const DEC = 1_000_000n;

/** Mirrors the contract's on-ciphertext caps (enforced there, echoed here). */
export const SIZE_MAX = 16_000n * DEC;
export const PRICE_MAX = 1_000n * DEC;

export const EPOCH_MIN_SECONDS = 60;
export const EPOCH_MAX_SECONDS = 86_400;
