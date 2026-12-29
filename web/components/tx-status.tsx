"use client";

import { EXPLORER_URL } from "@/lib/config";

type Props = {
  hash?: `0x${string}`;
  error?: Error | null;
  /** Wallet signature requested, tx in flight, or confirmed — pick the loudest state. */
  pending?: boolean;
  confirmed?: boolean;
};

/**
 * One line of transaction feedback under a form: signature requested,
 * confirming, confirmed (with an explorer link), or the failure. Never a
 * modal, never a spinner that outlives the wait.
 */
export function TxStatus({ hash, error, pending, confirmed }: Props) {
  if (error) {
    const message = error.message.split("\n")[0].slice(0, 200);
    return (
      <p className="micro mt-3 text-danger" role="alert">
        {message}
      </p>
    );
  }

  if (confirmed && hash) {
    return (
      <p className="micro mt-3 text-bid">
        confirmed ·{" "}
        <a
          href={`${EXPLORER_URL}/tx/${hash}`}
          target="_blank"
          rel="noreferrer"
          className="underline underline-offset-2 hover:text-safelight"
        >
          {hash.slice(0, 12)}…
        </a>
      </p>
    );
  }

  if (pending || hash) {
    return (
      <p className="micro mt-3 text-safelight" aria-live="polite">
        <span
          className="pulse mr-1.5 inline-block h-1.5 w-1.5 bg-safelight align-middle"
          aria-hidden="true"
        />
        confirming onchain…
      </p>
    );
  }

  return null;
}
