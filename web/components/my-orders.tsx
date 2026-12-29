"use client";

import { useEffect, type ReactNode } from "react";
import {
  useAccount,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { bscTestnet } from "wagmi/chains";
import { blackroomAbi } from "@/lib/abi";
import { POOL_ADDRESS } from "@/lib/config";
import { formatClear, formatUnits } from "@/lib/format";
import { useDevelop, type DevelopInput } from "@/hooks/use-develop";
import { useEpoch } from "@/hooks/use-epoch";
import { useOrders, isRealHandle, type OrderRow } from "@/hooks/use-orders";
import { useRefreshChainData } from "@/hooks/use-refresh";
import { Panel } from "./panel";
import { Sealed, RowState } from "./book";
import { TxStatus } from "./tx-status";

const TH = "px-3 py-2 text-left font-normal micro whitespace-nowrap";
const TD = "px-3 py-2.5 whitespace-nowrap";

function cell(
  values: Record<`0x${string}`, unknown> | undefined,
  handle: `0x${string}`,
  wide = false,
) {
  const value = values?.[handle];
  if (value === undefined || value === null) return <Sealed wide={wide} />;
  return (
    <span className="develop font-mono tabular-nums text-paper">
      {formatClear(value)}
    </span>
  );
}

/**
 * The trader's own orders. This is where sealed values become readable —
 * behind an explicit permit signature and an explicit develop action, per
 * the protocol's decryption rules. Never on mount.
 */
export function MyOrders() {
  const { address, isConnected, chainId } = useAccount();
  const { rows } = useOrders();
  const { state } = useEpoch();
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

  const openEpoch = state.kind === "open" ? state.epoch : null;
  const mine = address
    ? rows.filter((row) => row.owner.toLowerCase() === address.toLowerCase())
    : [];

  // Every sealed handle of every own order, for one batch develop.
  const inputs: DevelopInput[] = mine.flatMap((row) =>
    [row.price, row.size, row.filled, row.escrow, row.funded]
      .filter(isRealHandle)
      .map((encryptedValue) => ({
        encryptedValue,
        contractAddress: POOL_ADDRESS,
      })),
  );
  const dev = useDevelop(inputs);

  const wrongChain = isConnected && chainId !== bscTestnet.id;
  const busy = isPending || dev.granting;

  const act = async (row: OrderRow, kind: "cancel" | "refund") => {
    try {
      await writeContractAsync({
        address: POOL_ADDRESS,
        abi: blackroomAbi,
        functionName: kind === "cancel" ? "cancelOrder" : "refund",
        args: [row.id],
      });
    } catch {
      // surfaced through `error`
    }
  };

  let body: ReactNode;

  if (!isConnected) {
    body = (
      <p className="py-4 text-sm leading-relaxed text-fade">
        Connect a wallet to see its sealed orders.
      </p>
    );
  } else if (mine.length === 0) {
    body = (
      <p className="py-4 text-sm leading-relaxed text-fade">
        This address has no orders yet. Seal one in 03 while the window is
        open.
      </p>
    );
  } else {
    body = (
      <>
        <div className="-mx-5 overflow-x-auto px-5">
          <table className="w-full text-sm">
            <caption className="sr-only">Your sealed orders</caption>
            <thead>
              <tr className="border-b border-rule">
                <th scope="col" className={TH}>#</th>
                <th scope="col" className={TH}>side</th>
                <th scope="col" className={TH}>epoch</th>
                <th scope="col" className={`${TH} text-right`}>budget</th>
                <th scope="col" className={TH}>price</th>
                <th scope="col" className={TH}>size</th>
                <th scope="col" className={TH}>filled</th>
                <th scope="col" className={TH}>escrow</th>
                <th scope="col" className={TH}>funded</th>
                <th scope="col" className={TH}>state</th>
                <th scope="col" className={TH}>action</th>
              </tr>
            </thead>
            <tbody>
              {mine.map((row) => {
                const cancelEligible =
                  row.active && openEpoch !== null && row.epoch === openEpoch;
                const refundEligible =
                  row.active && !(openEpoch !== null && row.epoch === openEpoch);
                return (
                  <tr
                    key={row.id.toString()}
                    className="border-b border-rule/60 last:border-b-0 hover:bg-raise/60"
                  >
                    <td className={`${TD} font-mono tabular-nums text-fade`}>
                      {row.id.toString()}
                    </td>
                    <td className={TD}>
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 font-mono text-[0.65rem] uppercase tracking-[0.1em] ${
                          row.isBuy
                            ? "bg-paper text-ink"
                            : "border border-rule-bright text-fade"
                        }`}
                      >
                        {row.isBuy ? "buy" : "sell"}
                      </span>
                    </td>
                    <td className={`${TD} font-mono tabular-nums text-fade`}>
                      {row.epoch.toString()}
                    </td>
                    <td className={`${TD} text-right font-mono tabular-nums text-paper`}>
                      {row.isBuy ? formatUnits(row.budget) : "—"}
                    </td>
                    <td className={TD}>{cell(dev.values, row.price, true)}</td>
                    <td className={TD}>{cell(dev.values, row.size)}</td>
                    <td className={TD}>{cell(dev.values, row.filled)}</td>
                    <td className={TD}>{cell(dev.values, row.escrow)}</td>
                    <td className={TD}>
                      {dev.values?.[row.funded] === undefined ? (
                        <Sealed />
                      ) : dev.values[row.funded] === true ||
                        dev.values[row.funded] === 1n ? (
                        <span className="micro text-bid">funded</span>
                      ) : (
                        <span className="micro text-danger">unfunded</span>
                      )}
                    </td>
                    <td className={TD}>
                      <RowState row={row} openEpoch={openEpoch} />
                    </td>
                    <td className={TD}>
                      {cancelEligible || refundEligible ? (
                        <button
                          type="button"
                          className="btn px-2 py-1"
                          disabled={busy || wrongChain}
                          onClick={() =>
                            void act(row, cancelEligible ? "cancel" : "refund")
                          }
                        >
                          {isPending
                            ? "…"
                            : cancelEligible
                              ? "cancel"
                              : "refund"}
                        </button>
                      ) : (
                        <span className="micro text-fade">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-3">
          <p className="max-w-[46ch] text-sm leading-relaxed text-fade">
            {dev.revealed
              ? "Developed — these values came back through the FHE backend under your permit. Seal them again to clear your screen."
              : "Developing needs one permit signature for the pool (30 days), then your values come back one batch at a time."}
          </p>
          <div className="flex items-center gap-3">
            {dev.revealed && (
              <span className="micro text-bid" aria-live="polite">
                {inputs.length} handle{inputs.length === 1 ? "" : "s"} developed
              </span>
            )}
            <button
              type="button"
              className="btn btn-primary"
              disabled={!dev.canDevelop || busy || wrongChain}
              onClick={() => void (dev.revealed ? dev.seal() : dev.develop())}
            >
              {dev.granting
                ? "signing permit…"
                : dev.developing
                  ? "developing…"
                  : dev.revealed
                    ? "seal values"
                    : dev.hasPermit
                      ? "develop my values"
                      : "permit & develop"}
            </button>
          </div>
        </div>

        {(dev.error || error) && (
          <p className="micro mt-3 text-danger" role="alert">
            {(dev.error ?? error)?.message.split("\n")[0].slice(0, 180)}
          </p>
        )}
        <TxStatus hash={hash} pending={isPending} confirmed={confirmed} />
      </>
    );
  }

  return (
    <Panel
      id="mine"
      step="06"
      title="my orders"
      note={address ? "owner view" : undefined}
    >
      {body}
    </Panel>
  );
}
