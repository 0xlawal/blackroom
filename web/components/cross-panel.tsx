"use client";

import { useEffect, type ReactNode } from "react";
import {
  useAccount,
  useReadContract,
  useReadContracts,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { bscTestnet } from "wagmi/chains";
import { blackroomAbi } from "@/lib/abi";
import { POOL_ADDRESS } from "@/lib/config";
import { shortAddress } from "@/lib/format";
import { useEpoch } from "@/hooks/use-epoch";
import { useOrders, type OrderRow } from "@/hooks/use-orders";
import { useRefreshChainData } from "@/hooks/use-refresh";
import { Panel } from "./panel";
import { TxStatus } from "./tx-status";

type Pair = { buy: OrderRow; sell: OrderRow };

const MAX_PAIRS_SHOWN = 16;

/**
 * The crossing engine's front door. Anyone may offer any closed-epoch pair
 * — one attempt per pair, MAX_CROSS per order. The fill itself stays a
 * ciphertext: this panel only moves the match along.
 */
export function CrossPanel() {
  const { rows } = useOrders();
  const { state } = useEpoch();
  const { isConnected, chainId } = useAccount();
  const refresh = useRefreshChainData();

  const { writeContractAsync, data: hash, isPending, error, reset } =
    useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash });
  const confirmed = receipt.isSuccess;

  useEffect(() => {
    if (confirmed) {
      refresh();
      reset();
    }
  }, [confirmed, refresh, reset]);

  const { data: maxCrossRaw } = useReadContract({
    address: POOL_ADDRESS,
    abi: blackroomAbi,
    functionName: "MAX_CROSS",
    query: { enabled: POOL_ADDRESS.length > 0 },
  });
  const maxCross = typeof maxCrossRaw === "bigint" ? Number(maxCrossRaw) : 3;

  const openEpoch = state.kind === "open" ? state.epoch : null;

  const candidates: Pair[] = [];
  const buys = rows.filter((r) => r.isBuy && r.active && r.crosses < BigInt(maxCross));
  const sells = rows.filter((r) => !r.isBuy && r.active && r.crosses < BigInt(maxCross));
  for (const buy of buys) {
    for (const sell of sells) {
      if (buy.epoch !== sell.epoch) continue;
      if (openEpoch !== null && buy.epoch === openEpoch) continue; // still sealed
      candidates.push({ buy, sell });
    }
  }

  const { data: attempts } = useReadContracts({
    contracts: candidates.map((pair) => ({
      address: POOL_ADDRESS,
      abi: blackroomAbi,
      functionName: "pairAttempts",
      args: [pair.buy.id, pair.sell.id],
    })),
    query: {
      enabled: POOL_ADDRESS.length > 0 && candidates.length > 0,
      refetchInterval: 4_000,
    },
  });

  const fresh = candidates.filter(
    (_, index) => (attempts?.[index]?.result ?? 1) === 0,
  );
  const shown = fresh.slice(0, MAX_PAIRS_SHOWN);
  const wrongChain = isConnected && chainId !== bscTestnet.id;

  const cross = async (pair: Pair) => {
    try {
      await writeContractAsync({
        address: POOL_ADDRESS,
        abi: blackroomAbi,
        functionName: "crossPair",
        args: [pair.buy.id, pair.sell.id],
      });
    } catch {
      // surfaced through `error`
    }
  };

  let body: ReactNode;

  if (fresh.length === 0) {
    body = (
      <p className="py-4 text-sm leading-relaxed text-fade">
        No open pairs. Sealed orders line up here once their window closes —
        buys and sells from the same epoch, one attempt each.
      </p>
    );
  } else {
    body = (
      <>
        <ul className="flex flex-col">
          {shown.map((pair) => (
            <li
              key={`${pair.buy.id}-${pair.sell.id}`}
              className="flex items-center justify-between gap-4 border-b border-rule/60 py-2.5 last:border-b-0"
            >
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-mono text-sm tabular-nums text-paper">
                  buy&nbsp;#{pair.buy.id.toString()}
                </span>
                <span className="text-rule-bright" aria-hidden="true">
                  ×
                </span>
                <span className="font-mono text-sm tabular-nums text-paper">
                  sell&nbsp;#{pair.sell.id.toString()}
                </span>
                <span className="micro">
                  epoch {pair.buy.epoch.toString()}
                </span>
                <span className="micro text-fade">
                  {shortAddress(pair.buy.owner)} → {shortAddress(pair.sell.owner)}
                </span>
                <span className="micro text-fade">
                  ×{pair.buy.crosses.toString()}+{pair.sell.crosses.toString()}/
                  {maxCross} crosses used
                </span>
              </div>
              <button
                type="button"
                className="btn px-3 py-1.5"
                disabled={
                  isPending || !isConnected || wrongChain || POOL_ADDRESS.length === 0
                }
                onClick={() => void cross(pair)}
                aria-label={`cross buy order ${pair.buy.id} against sell order ${pair.sell.id}`}
              >
                {isPending ? "signing…" : "cross"}
              </button>
            </li>
          ))}
        </ul>
        {fresh.length > shown.length && (
          <p className="micro mt-3 text-fade">
            +{(fresh.length - shown.length).toString()} more pair
            {fresh.length - shown.length === 1 ? "" : "s"} available
          </p>
        )}
        <TxStatus
          hash={hash}
          error={error}
          pending={isPending}
          confirmed={confirmed}
        />
      </>
    );
  }

  return (
    <Panel
      id="cross"
      step="05"
      title="crossing"
      note={
        POOL_ADDRESS.length === 0
          ? undefined
          : `${fresh.length} pair${fresh.length === 1 ? "" : "s"} ready`
      }
    >
      {body}
      <p className="mt-4 border-t border-rule pt-3 text-sm leading-relaxed text-fade">
        Permissionless by design: any address may cross any closed pair. The
        clearing price is the midpoint of the two sealed limits, computed on
        ciphertexts — the fill reaches only the two traders.
      </p>
      {isConnected && wrongChain && (
        <p className="micro mt-2 text-danger">switch to bsc testnet</p>
      )}
    </Panel>
  );
}
