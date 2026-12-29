"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useAccount, useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { blackroomAbi } from "@/lib/abi";
import { EPOCH_MAX_SECONDS, EPOCH_MIN_SECONDS, POOL_ADDRESS } from "@/lib/config";
import { formatClock } from "@/lib/format";
import { useEpoch } from "@/hooks/use-epoch";
import { useRefreshChainData } from "@/hooks/use-refresh";
import { Panel } from "./panel";
import { TxStatus } from "./tx-status";

const PRESETS = [
  { label: "5 min", minutes: 5 },
  { label: "15 min", minutes: 15 },
  { label: "1 h", minutes: 60 },
  { label: "6 h", minutes: 360 },
];

function absoluteTime(unixSeconds: bigint): string {
  return new Date(Number(unixSeconds) * 1000).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

/**
 * The clock at the centre of the pool. The window is opened by anyone,
 * closed by time — there is no admin and no pause button.
 */
export function EpochPanel() {
  const { state, currentEpoch, orderCount, refetch } = useEpoch();
  const { isConnected, chainId } = useAccount();
  const refresh = useRefreshChainData();

  const [minutes, setMinutes] = useState("5");
  const [formError, setFormError] = useState<string | null>(null);

  const configured = POOL_ADDRESS.length > 0;
  const onPoolChain = chainId === 97;
  const { writeContractAsync, data: hash, isPending, error, reset } =
    useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash });
  const confirmed = receipt.isSuccess;

  useEffect(() => {
    if (confirmed) {
      refresh();
      void refetch();
      reset();
    }
  }, [confirmed, refresh, refetch, reset]);

  const windowOpen = state.kind === "open";
  const canOpen = configured && isConnected && onPoolChain && !windowOpen;

  const openWindow = async () => {
    setFormError(null);
    const value = Number(minutes);
    if (!Number.isFinite(value) || !Number.isInteger(value)) {
      setFormError("whole minutes only");
      return;
    }
    const seconds = value * 60;
    if (seconds < EPOCH_MIN_SECONDS || seconds > EPOCH_MAX_SECONDS) {
      setFormError("between 1 minute and 24 hours");
      return;
    }
    try {
      await writeContractAsync({
        address: POOL_ADDRESS,
        abi: blackroomAbi,
        functionName: "openEpoch",
        args: [BigInt(seconds)],
      });
    } catch {
      // surfaced through `error` (rejection, revert, wrong chain)
    }
  };

  let body: ReactNode;

  if (!configured || state.kind === "unconfigured") {
    body = (
      <p className="text-sm leading-relaxed text-fade">
        No contract on this build. Deploy the pool, then set{" "}
        <code className="font-mono text-[0.8em] text-paper">
          NEXT_PUBLIC_POOL_ADDRESS
        </code>
        .
      </p>
    );
  } else if (state.kind === "open") {
    body = (
      <div className="flex flex-col gap-3">
        <div className="flex items-baseline gap-3">
          <span
            className="pulse inline-block h-2.5 w-2.5 bg-safelight"
            aria-hidden="true"
          />
          <span className="font-mono text-3xl tabular-nums text-safelight">
            {formatClock(state.remaining)}
          </span>
          <span className="micro">until close</span>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-rule pt-3 text-sm">
          <dt className="micro self-center">epoch</dt>
          <dd className="text-right font-mono tabular-nums text-paper">
            {state.epoch.toString()}
          </dd>
          <dt className="micro self-center">closes at</dt>
          <dd className="text-right font-mono tabular-nums text-paper">
            {absoluteTime(state.closeAt)}
          </dd>
          <dt className="micro self-center">orders in pool</dt>
          <dd className="text-right font-mono tabular-nums text-paper">
            {orderCount.toString()}
          </dd>
        </dl>
        <p className="text-sm leading-relaxed text-fade">
          Orders land encrypted. The book can see that they exist; it cannot
          read side, size or price until the trader develops them.
        </p>
      </div>
    );
  } else {
    const label =
      state.kind === "none"
        ? "never opened"
        : `epoch ${state.epoch.toString()} closed ${absoluteTime(state.closeAt)}`;
    body = (
      <div className="flex flex-col gap-4">
        <div className="flex items-baseline gap-3">
          <span
            className="inline-block h-2.5 w-2.5 bg-rule-bright"
            aria-hidden="true"
          />
          <span className="font-mono text-lg text-fade">{label}</span>
        </div>

        {state.kind === "closed" && (
          <p className="text-sm leading-relaxed text-fade">
            The window shut at close. Pairs from this epoch can be crossed by
            anyone — fills stay sealed to the two traders.
          </p>
        )}

        <div className="border-t border-rule pt-3">
          <p className="micro mb-2">open the next window</p>
          <div className="flex flex-wrap items-center gap-2">
            {PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                className="btn px-2.5 py-1.5"
                onClick={() => setMinutes(String(preset.minutes))}
              >
                {preset.label}
              </button>
            ))}
            <label className="flex items-center gap-2">
              <span className="sr-only">window length in minutes</span>
              <input
                type="text"
                inputMode="numeric"
                className="field w-20 text-center"
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
                aria-label="window length in minutes"
              />
              <span className="micro">min</span>
            </label>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!canOpen || isPending}
              onClick={() => void openWindow()}
            >
              {isPending ? "signing…" : "open window"}
            </button>
          </div>
          {!isConnected && (
            <p className="micro mt-2 text-fade">connect a wallet to open</p>
          )}
          {isConnected && !onPoolChain && (
            <p className="micro mt-2 text-danger">switch to bsc testnet</p>
          )}
          {formError && (
            <p className="micro mt-2 text-danger" role="alert">
              {formError}
            </p>
          )}
          <TxStatus hash={hash} error={error} pending={isPending} confirmed={confirmed} />
        </div>
      </div>
    );
  }

  const note =
    state.kind === "open"
      ? "accepting sealed orders"
      : state.kind === "closed"
        ? "crossing open"
        : state.kind === "none"
          ? "idle"
          : undefined;

  return (
    <Panel id="window" step="01" title="window" note={note}>
      {body}
      {currentEpoch > 0n && (
        <p className="micro mt-4 border-t border-rule pt-3 text-fade">
          epochs opened this pool: {currentEpoch.toString()}
        </p>
      )}
    </Panel>
  );
}
