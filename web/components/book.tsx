"use client";

import { useReadContract } from "wagmi";
import { blackroomAbi } from "@/lib/abi";
import { POOL_ADDRESS } from "@/lib/config";
import { formatUnits, shortAddress } from "@/lib/format";
import { useEpoch } from "@/hooks/use-epoch";
import { useOrders, type OrderRow } from "@/hooks/use-orders";
import { Panel } from "./panel";

/** A sealed cell: a redaction bar. The value exists as ciphertext only. */
export function Sealed({ wide = false }: { wide?: boolean }) {
  return (
    <span
      className={`redacted${wide ? " redacted-lg" : ""}`}
      title="sealed — only the trader can develop it"
    >
      sealed
    </span>
  );
}

function SideTag({ isBuy }: { isBuy: boolean }) {
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 font-mono text-[0.65rem] uppercase tracking-[0.1em] ${
        isBuy
          ? "bg-paper text-ink"
          : "border border-rule-bright text-fade"
      }`}
    >
      {isBuy ? "buy" : "sell"}
    </span>
  );
}

export function RowState({ row, openEpoch }: { row: OrderRow; openEpoch: bigint | null }) {
  if (!row.active) {
    return (
      <span className="micro text-fade">
        <span
          className="mr-1.5 inline-block h-1.5 w-1.5 bg-mute align-middle"
          aria-hidden="true"
        />
        ended
      </span>
    );
  }
  const working = openEpoch !== null && row.epoch === openEpoch;
  return (
    <span className={`micro ${working ? "text-safelight" : "text-fade"}`}>
      <span
        className={`mr-1.5 inline-block h-1.5 w-1.5 align-middle ${working ? "pulse bg-safelight" : "bg-fade"}`}
        aria-hidden="true"
      />
      {working ? "working" : "live"}
    </span>
  );
}

const TH = "px-3 py-2 text-left font-normal micro whitespace-nowrap";
const TD = "px-3 py-2.5 whitespace-nowrap";

/**
 * The public book. It lists what the chain can prove — an order exists,
 * which side, which epoch, which trader, what budget it declared — and
 * shows every sealed field as a redaction.
 */
export function Book() {
  const { rows, count } = useOrders();
  const { state } = useEpoch();
  const openEpoch = state.kind === "open" ? state.epoch : null;

  const { data: maxCrossRaw } = useReadContract({
    address: POOL_ADDRESS,
    abi: blackroomAbi,
    functionName: "MAX_CROSS",
    query: { enabled: POOL_ADDRESS.length > 0 },
  });
  const maxCross = typeof maxCrossRaw === "bigint" ? Number(maxCrossRaw) : 3;

  return (
    <Panel
      id="book"
      step="03"
      title="the book"
      note={`${count.toString()} order${count === 1n ? "" : "s"} · sealed fields shown as redactions`}
    >
      {rows.length === 0 ? (
        <p className="py-6 text-sm leading-relaxed text-fade">
          The book is empty. Orders seal into it while a window is open —
          the chain will show that they exist, never what they say.
        </p>
      ) : (
        <div className="-mx-5 overflow-x-auto px-5">
          <table className="w-full text-sm">
            <caption className="sr-only">
              Sealed order book: public metadata only
            </caption>
            <thead>
              <tr className="border-b border-rule">
                <th scope="col" className={TH}>#</th>
                <th scope="col" className={TH}>side</th>
                <th scope="col" className={TH}>epoch</th>
                <th scope="col" className={TH}>trader</th>
                <th scope="col" className={`${TH} text-right`}>budget</th>
                <th scope="col" className={TH}>price</th>
                <th scope="col" className={TH}>size</th>
                <th scope="col" className={TH}>state</th>
                <th scope="col" className={`${TH} text-right`}>crosses</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.id.toString()}
                  className="border-b border-rule/60 last:border-b-0 hover:bg-raise/60"
                >
                  <td className={`${TD} font-mono tabular-nums text-fade`}>
                    {row.id.toString()}
                  </td>
                  <td className={TD}>
                    <SideTag isBuy={row.isBuy} />
                  </td>
                  <td className={`${TD} font-mono tabular-nums text-fade`}>
                    {row.epoch.toString()}
                  </td>
                  <td
                    className={`${TD} font-mono text-fade`}
                    title={row.owner}
                  >
                    {shortAddress(row.owner)}
                  </td>
                  <td className={`${TD} text-right font-mono tabular-nums text-paper`}>
                    {row.isBuy ? formatUnits(row.budget) : "—"}
                  </td>
                  <td className={TD}>
                    <Sealed wide />
                  </td>
                  <td className={TD}>
                    <Sealed />
                  </td>
                  <td className={TD}>
                    <RowState row={row} openEpoch={openEpoch} />
                  </td>
                  <td className={`${TD} text-right font-mono tabular-nums text-fade`}>
                    ×{row.crosses.toString()}/{maxCross}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-4 border-t border-rule pt-3 text-sm leading-relaxed text-fade">
        Budget is the only public number on a buy — it is what the trader
        declared against their own ledger, like notional on a conventional
        venue. Price and size are ciphertexts: develop them from your own
        order in 05.
      </p>
    </Panel>
  );
}
