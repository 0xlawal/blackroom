import { DEC } from "./config";

/**
 * Exact decimal formatting on bigint. Prices, sizes and balances are money —
 * they never pass through `Number`, which loses precision above 2^53.
 */

export function formatUnits(value: bigint, decimals = 6): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const base = 10n ** BigInt(decimals);
  const whole = abs / base;
  const frac = abs % base;
  const fracStr = frac.toString().padStart(decimals, "0").replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole}${fracStr ? `.${fracStr}` : ""}`;
}

/** Parse a user-typed decimal string into base units. Throws on garbage. */
export function parseUnits(input: string, decimals = 6): bigint {
  const trimmed = input.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new Error(`not a number: ${input}`);
  }
  const [whole, frac = ""] = trimmed.split(".");
  if (frac.length > decimals) {
    throw new Error(`at most ${decimals} decimal places`);
  }
  const padded = frac.padEnd(decimals, "0");
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(padded || "0");
}

/** True when the string would parse without throwing. */
export function canParseUnits(input: string, decimals = 6): boolean {
  try {
    parseUnits(input, decimals);
    return true;
  } catch {
    return false;
  }
}

/** Budget a buy must declare: full size at its own limit price. */
export function notional(size: bigint, price: bigint): bigint {
  return (size * price) / DEC;
}

/** mm:ss or hh:mm:ss countdown from seconds. */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = m.toString().padStart(2, "0");
  const ss = sec.toString().padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Short address for headers: 0x1234…abcd */
export function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

/**
 * Render a decrypted FHE value. euint64 comes back as bigint; ebool as
 * boolean. Anything else is shown verbatim rather than coerced.
 */
export function formatClear(value: unknown): string {
  if (typeof value === "bigint") return formatUnits(value, 6);
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value === "number" || typeof value === "string") return String(value);
  return "—";
}
