"use client";

import { useEffect, useState } from "react";
import { useReadContract, useReadContracts } from "wagmi";
import { blackroomAbi } from "@/lib/abi";
import { POOL_ADDRESS } from "@/lib/config";

const POLL_MS = 4_000;

export type WindowState =
  | { kind: "unconfigured" }
  | { kind: "none" }
  | {
      kind: "open";
      epoch: bigint;
      closeAt: bigint;
      remaining: number;
    }
  | { kind: "closed"; epoch: bigint; closeAt: bigint };

/**
 * Authoritative epoch state straight from the contract, plus a local
 * countdown for display. The chain decides open/closed; we only tick the
 * clock between reads.
 */
export function useEpoch() {
  const enabled = POOL_ADDRESS.length > 0;

  const { data, refetch, isLoading } = useReadContracts({
    contracts: [
      { address: POOL_ADDRESS, abi: blackroomAbi, functionName: "currentEpoch" },
      { address: POOL_ADDRESS, abi: blackroomAbi, functionName: "openEpochId" },
      { address: POOL_ADDRESS, abi: blackroomAbi, functionName: "orderCount" },
    ],
    query: { enabled, refetchInterval: POLL_MS },
  });

  const currentEpoch = (data?.[0].result ?? 0n) as bigint;
  const openEpochId = (data?.[1].result ?? 0n) as bigint;
  const orderCount = (data?.[2].result ?? 0n) as bigint;

  const closeAtEnabled = enabled && openEpochId > 0n;
  const { data: closeAtRaw } = useReadContract({
    address: POOL_ADDRESS,
    abi: blackroomAbi,
    functionName: "epochCloseAt",
    args: [openEpochId],
    query: { enabled: closeAtEnabled, refetchInterval: POLL_MS },
  });
  const closeAt = (closeAtRaw ?? 0n) as bigint;

  const { data: windowOpen } = useReadContract({
    address: POOL_ADDRESS,
    abi: blackroomAbi,
    functionName: "isWindowOpen",
    args: [openEpochId],
    query: { enabled: closeAtEnabled, refetchInterval: POLL_MS },
  });

  // Local seconds-remaining ticker; re-derived every second from closeAt so
  // the countdown does not depend on a round-trip.
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1_000);
    return () => clearInterval(id);
  }, []);

  let state: WindowState;
  if (!enabled) {
    state = { kind: "unconfigured" };
  } else if (openEpochId === 0n) {
    state = { kind: "none" };
  } else if (windowOpen) {
    state = {
      kind: "open",
      epoch: openEpochId,
      closeAt,
      remaining: Number(closeAt) - now,
    };
  } else {
    state = { kind: "closed", epoch: openEpochId, closeAt };
  }

  return { state, currentEpoch, openEpochId, orderCount, refetch, isLoading };
}
