"use client";

import type { ReactNode } from "react";
import { CHAIN_ID } from "@/lib/config";
import { formatClock } from "@/lib/format";
import { useEpoch } from "@/hooks/use-epoch";

type CellProps = {
  label: string;
  children: ReactNode;
};

function Cell({ label, children }: CellProps) {
  return (
    <div className="flex flex-none items-baseline gap-2 px-4 py-2">
      <span className="font-accent text-[0.7rem] font-medium uppercase tracking-[0.08em] text-fade">
        {label}
      </span>
      <span className="tnum font-mono text-[0.8rem] text-paper">
        {children}
      </span>
    </div>
  );
}

/**
 * The stats strip under the top bar: only numbers the contract actually
 * reports — window countdown, epoch, sealed orders, chain — plus static
 * protocol identity. No vanity metrics.
 */
export function Ticker() {
  const { state, currentEpoch, openEpochId, orderCount } = useEpoch();

  let windowValue: ReactNode;
  if (state.kind === "unconfigured") {
    windowValue = <span className="text-danger">pool not set</span>;
  } else if (state.kind === "none") {
    windowValue = <span className="text-fade">no window yet</span>;
  } else if (state.kind === "open") {
    windowValue = (
      <>
        <span
          className="pulse mr-1.5 inline-block h-1.5 w-1.5 bg-safelight align-middle"
          aria-hidden="true"
        />
        <span className="text-safelight">{formatClock(state.remaining)}</span>
        <span className="ml-2 text-fade">until close</span>
      </>
    );
  } else {
    windowValue = (
      <>
        <span className="text-bid">sealed</span>
        <span className="ml-2 text-fade">crossing open</span>
      </>
    );
  }

  return (
    <div
      className="flex overflow-x-auto border-t border-rule bg-ink"
      aria-label="pool statistics"
    >
      <Cell label="window">{windowValue}</Cell>
      <Cell label="epoch">
        {openEpochId > 0n ? openEpochId.toString() : "—"}
      </Cell>
      <Cell label="orders sealed">{orderCount.toString()}</Cell>
      <Cell label="epochs opened">{currentEpoch.toString()}</Cell>
      <Cell label="chain">bsc testnet {CHAIN_ID}</Cell>
      <Cell label="coprocessor">zama fhevm</Cell>
    </div>
  );
}
