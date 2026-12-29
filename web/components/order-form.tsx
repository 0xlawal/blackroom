"use client";

import { useEffect, useState } from "react";
import {
  useAccount,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { bscTestnet } from "wagmi/chains";
import { useEncrypt } from "@zama-fhe/react-sdk";
import { blackroomAbi } from "@/lib/abi";
import { POOL_ADDRESS, PRICE_MAX, SIZE_MAX } from "@/lib/config";
import { canParseUnits, formatUnits, notional, parseUnits } from "@/lib/format";
import { useEpoch } from "@/hooks/use-epoch";
import { useRefreshChainData } from "@/hooks/use-refresh";
import { Panel } from "./panel";
import { TxStatus } from "./tx-status";

type Side = "buy" | "sell";

/**
 * The sealed order ticket. Size and price are encrypted in the browser and
 * submitted as ciphertext handles; only the buy budget travels in the clear,
 * because the trader declares it against their own funds.
 */
export function OrderForm() {
  const { state } = useEpoch();
  const { address, isConnected, chainId } = useAccount();
  const encrypt = useEncrypt();
  const refresh = useRefreshChainData();

  const [side, setSide] = useState<Side>("buy");
  const [size, setSize] = useState("");
  const [price, setPrice] = useState("");
  const [budgetOverride, setBudgetOverride] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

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

  const windowOpen = state.kind === "open";
  const configured = POOL_ADDRESS.length > 0;
  const wrongChain = isConnected && chainId !== bscTestnet.id;

  // ── parse & validate as the trader types ──
  const sizeValid = canParseUnits(size, 6);
  const priceValid = canParseUnits(price, 6);
  const sizeVal = sizeValid ? parseUnits(size, 6) : null;
  const priceVal = priceValid ? parseUnits(price, 6) : null;
  const needed = sizeVal && priceVal ? notional(sizeVal, priceVal) : null;

  const budgetVal =
    side === "buy"
      ? budgetOverride !== null
        ? canParseUnits(budgetOverride, 6)
          ? parseUnits(budgetOverride, 6)
          : null
        : needed
      : 0n;

  const caps: string[] = [];
  if (sizeVal !== null && sizeVal > SIZE_MAX)
    caps.push(`size caps at ${formatUnits(SIZE_MAX)} base`);
  if (priceVal !== null && priceVal > PRICE_MAX)
    caps.push(`price caps at ${formatUnits(PRICE_MAX)} quote`);
  if (side === "buy" && budgetVal !== null && needed !== null && budgetVal < needed)
    caps.push("budget below size × price — this order could never fund");

  const ready =
    configured &&
    isConnected &&
    !wrongChain &&
    windowOpen &&
    sizeVal !== null &&
    sizeVal > 0n &&
    priceVal !== null &&
    priceVal > 0n &&
    caps.length === 0 &&
    (side === "sell" || (budgetVal !== null && budgetVal > 0n));

  const seal = async () => {
    setFormError(null);
    if (!ready || !address || sizeVal === null || priceVal === null) return;
    try {
      const { encryptedValues, inputProof } = await encrypt.mutateAsync({
        values: [
          { type: "euint64", value: priceVal },
          { type: "euint64", value: sizeVal },
        ],
        contractAddress: POOL_ADDRESS,
        userAddress: address,
      });
      await writeContractAsync({
        address: POOL_ADDRESS,
        abi: blackroomAbi,
        functionName: "submitOrder",
        args: [
          side === "buy",
          encryptedValues[0],
          inputProof,
          encryptedValues[1],
          inputProof,
          side === "buy" ? (budgetVal ?? 0n) : 0n,
        ],
      });
      setSize("");
      setPrice("");
      setBudgetOverride(null);
    } catch (e) {
      if (e instanceof Error && /reject/i.test(e.message)) {
        setFormError("signature declined");
      }
      // other failures surface through `error` below
    }
  };

  const busy = isPending || encrypt.isPending;
  const txError = error ?? encrypt.error;

  return (
    <Panel
      id="seal"
      step="04"
      title="sealed order"
      note={windowOpen ? "window open" : "window closed"}
    >
      {/* side */}
      <div
        className="mb-4 grid grid-cols-2 border border-rule"
        role="group"
        aria-label="order side"
      >
        {(["buy", "sell"] as Side[]).map((option) => {
          const active = side === option;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setSide(option);
                setBudgetOverride(null);
              }}
              className={`py-2 font-mono text-xs tracking-[0.12em] uppercase transition-colors ${
                active
                  ? option === "buy"
                    ? "bg-paper text-ink"
                    : "bg-[#2e2e2e] text-paper"
                  : "text-fade hover:text-paper"
              }`}
            >
              {option}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="micro mb-1.5 block">size · base</span>
          <input
            type="text"
            inputMode="decimal"
            className="field"
            placeholder="1000.000000"
            value={size}
            onChange={(e) => setSize(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="micro mb-1.5 block">price · quote</span>
          <input
            type="text"
            inputMode="decimal"
            className="field"
            placeholder="25.400000"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
      </div>

      {side === "buy" && (
        <label className="mt-3 block">
          <span className="micro mb-1.5 block">
            budget · quote — public, locks min(balance, budget)
          </span>
          <input
            type="text"
            inputMode="decimal"
            className="field"
            placeholder="auto: size × price"
            value={budgetOverride ?? (needed !== null ? formatUnits(needed) : "")}
            onChange={(e) => setBudgetOverride(e.target.value)}
          />
        </label>
      )}

      <div className="mt-3 flex items-baseline justify-between border-t border-rule pt-3">
        <span className="micro">order notional at your limit</span>
        <span className="font-mono text-sm tabular-nums text-paper">
          {needed !== null ? `${formatUnits(needed)} quote` : "—"}
        </span>
      </div>

      <p className="mt-3 text-sm leading-relaxed text-fade">
        {side === "buy"
          ? "Budget is public metadata — your price and size stay sealed to you. Your quote ledger must cover the notional; develop your balance in 02 to check."
          : "Your base ledger must cover the full size; it locks on submission. Price and size stay sealed to you."}
      </p>

      {caps.map((message) => (
        <p key={message} className="micro mt-2 text-danger" role="alert">
          {message}
        </p>
      ))}
      {!windowOpen && configured && (
        <p className="micro mt-2 text-fade">
          the window is closed — open one in 01
        </p>
      )}
      {isConnected && wrongChain && (
        <p className="micro mt-2 text-danger">switch to bsc testnet</p>
      )}
      {formError && (
        <p className="micro mt-2 text-danger" role="alert">
          {formError}
        </p>
      )}

      <button
        type="button"
        className="btn btn-primary mt-4 w-full"
        disabled={!ready || busy}
        onClick={() => void seal()}
      >
        {encrypt.isPending
          ? "encrypting order…"
          : isPending
            ? "signing…"
            : side === "buy"
              ? "seal buy order"
              : "seal sell order"}
      </button>

      <TxStatus
        hash={hash}
        error={txError}
        pending={isPending}
        confirmed={confirmed}
      />
    </Panel>
  );
}
