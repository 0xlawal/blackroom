"use client";

import { useReadContract, useReadContracts } from "wagmi";
import { blackroomAbi } from "@/lib/abi";
import { POOL_ADDRESS } from "@/lib/config";

const POLL_MS = 4_000;

export type OrderRow = {
  id: bigint;
  owner: `0x${string}`;
  epoch: bigint;
  isBuy: boolean;
  active: boolean;
  /** Sealed handles — bytes32 references, not values. */
  price: `0x${string}`;
  size: `0x${string}`;
  filled: `0x${string}`;
  escrow: `0x${string}`;
  funded: `0x${string}`;
  /** Public: buy only, the quote the trader commits. 0 for sells. */
  budget: bigint;
  /** Public: crossings used out of MAX_CROSS. */
  crosses: bigint;
};

/** Positional decode of the `orders(id)` public getter. */
type OrderTuple = readonly [
  `0x${string}`,
  bigint,
  boolean,
  boolean,
  `0x${string}`,
  `0x${string}`,
  `0x${string}`,
  `0x${string}`,
  bigint,
  `0x${string}`,
];

export const ZERO_HANDLE =
  "0x0000000000000000000000000000000000000000000000000000000000000000";

export function isRealHandle(handle: string): boolean {
  return handle.length === 66 && handle !== ZERO_HANDLE;
}

export function useOrderCount() {
  const enabled = POOL_ADDRESS.length > 0;
  return useReadContract({
    address: POOL_ADDRESS,
    abi: blackroomAbi,
    functionName: "orderCount",
    query: { enabled, refetchInterval: POLL_MS },
  });
}

/**
 * Every order in the pool, newest first, each with its public metadata and
 * its sealed handles. Price, size, filled, escrow and funded are ciphertext
 * references — the book can show that an order exists, never what it says.
 */
export function useOrders() {
  const enabled = POOL_ADDRESS.length > 0;
  const { data: count } = useOrderCount();
  const total = typeof count === "bigint" ? count : 0n;

  const ids: bigint[] = [];
  for (let i = 0n; i < total; i++) ids.push(i);

  const { data, refetch } = useReadContracts({
    contracts: ids.flatMap((id) => [
      {
        address: POOL_ADDRESS,
        abi: blackroomAbi,
        functionName: "orders",
        args: [id],
      },
      {
        address: POOL_ADDRESS,
        abi: blackroomAbi,
        functionName: "crossCount",
        args: [id],
      },
    ]),
    query: { enabled: enabled && ids.length > 0, refetchInterval: POLL_MS },
  });

  const rows: OrderRow[] = [];
  if (data) {
    for (let i = 0; i < ids.length; i++) {
      const tuple = data[i * 2]?.result as OrderTuple | undefined;
      const crosses = data[i * 2 + 1]?.result;
      if (!tuple) continue;
      rows.push({
        id: ids[i],
        owner: tuple[0],
        epoch: tuple[1],
        isBuy: tuple[2],
        active: tuple[3],
        price: tuple[4],
        size: tuple[5],
        filled: tuple[6],
        escrow: tuple[7],
        budget: tuple[8],
        funded: tuple[9],
        crosses: typeof crosses === "bigint" ? crosses : 0n,
      });
    }
    rows.reverse(); // newest first
  }

  return { rows, count: total, refetch };
}
