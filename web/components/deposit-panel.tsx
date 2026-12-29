"use client";

import { useEffect, useState } from "react";
import {
  useAccount,
  useReadContracts,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { useEncrypt } from "@zama-fhe/react-sdk";
import { blackroomAbi } from "@/lib/abi";
import { POOL_ADDRESS } from "@/lib/config";
import { formatClear, parseUnits } from "@/lib/format";
import { isRealHandle } from "@/hooks/use-orders";
import { useDevelop } from "@/hooks/use-develop";
import { useRefreshChainData } from "@/hooks/use-refresh";
import { Panel } from "./panel";
import { TxStatus } from "./tx-status";

type Kind = "quote" | "base";

const LABEL: Record<Kind, string> = {
  quote: "quote ledger",
  base: "base ledger",
};

function LedgerRow({ kind, handle }: { kind: Kind; handle?: `0x${string}` }) {
  const { address, isConnected, chainId } = useAccount();
  const refresh = useRefreshChainData();
  const encrypt = useEncrypt();
  const [amount, setAmount] = useState("");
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

  const usable = handle !== undefined && isRealHandle(handle);
  const inputs = usable
    ? [{ encryptedValue: handle as `0x${string}`, contractAddress: POOL_ADDRESS }]
    : [];
  const dev = useDevelop(inputs);

  const deposit = async () => {
    setFormError(null);
    if (!address || POOL_ADDRESS.length === 0) return;
    let value: bigint;
    try {
      value = parseUnits(amount, 6);
    } catch {
      setFormError("enter an amount, e.g. 2500.5");
      return;
    }
    if (value <= 0n) {
      setFormError("amount must be positive");
      return;
    }
    try {
      const { encryptedValues, inputProof } = await encrypt.mutateAsync({
        values: [{ type: "euint64", value }],
        contractAddress: POOL_ADDRESS,
        userAddress: address,
      });
      await writeContractAsync({
        address: POOL_ADDRESS,
        abi: blackroomAbi,
        functionName: kind === "quote" ? "depositQuote" : "depositBase",
        args: [encryptedValues[0], inputProof],
      });
      setAmount("");
    } catch {
      // surfaced through `encrypt.error` / `error` below
    }
  };

  const busy = isPending || encrypt.isPending;
  const txError = error ?? encrypt.error;
  const wrongChain = isConnected && chainId !== 97;

  const balance = dev.values?.[handle as `0x${string}`];

  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-rule pb-4 last:border-b-0 last:pb-0">
      <div className="min-w-[11rem]">
        <p className="micro">{LABEL[kind]}</p>
        <div className="mt-2 flex items-center gap-3">
          {dev.revealed && balance !== undefined ? (
            <span className="develop font-mono text-xl tabular-nums text-paper">
              {formatClear(balance)}
            </span>
          ) : (
            <span
              className="redacted font-mono text-xl"
              title="sealed — only you can develop it"
            >
              sealed
            </span>
          )}
          {usable && (
            <button
              type="button"
              className="micro text-safelight underline decoration-rule-bright underline-offset-4 hover:decoration-safelight disabled:opacity-50"
              disabled={dev.granting || dev.developing || !isConnected}
              onClick={() => void (dev.revealed ? dev.seal() : dev.develop())}
            >
              {dev.granting
                ? "signing permit…"
                : dev.developing
                  ? "developing…"
                  : dev.revealed
                    ? "seal"
                    : "develop"}
            </button>
          )}
        </div>
        {dev.error && (
          <p className="micro mt-2 text-danger" role="alert">
            {dev.error.message.split("\n")[0].slice(0, 140)}
          </p>
        )}
      </div>

      <div className="flex items-end gap-2">
        <label className="block">
          <span className="sr-only">{LABEL[kind]} deposit amount</span>
          <input
            type="text"
            inputMode="decimal"
            className="field w-36"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            aria-label={`${LABEL[kind]} deposit amount`}
          />
        </label>
        <button
          type="button"
          className="btn"
          disabled={busy || !isConnected || wrongChain || POOL_ADDRESS.length === 0}
          onClick={() => void deposit()}
        >
          {encrypt.isPending
            ? "encrypting…"
            : isPending
              ? "signing…"
              : "deposit"}
        </button>
      </div>

      <div className="basis-full">
        {formError && (
          <p className="micro text-danger" role="alert">
            {formError}
          </p>
        )}
        <TxStatus
          hash={hash}
          error={txError}
          pending={isPending}
          confirmed={confirmed}
        />
      </div>
    </div>
  );
}

/**
 * The encrypted ledger. Slice 1 seeds it from client-encrypted amounts —
 * the honest seam until ERC-7984 confidential transfers replace it.
 */
export function DepositPanel() {
  const { address } = useAccount();
  const enabled = POOL_ADDRESS.length > 0 && !!address;

  const { data } = useReadContracts({
    contracts: [
      {
        address: POOL_ADDRESS,
        abi: blackroomAbi,
        functionName: "quoteBalance",
        args: [address ?? "0x0000000000000000000000000000000000000000"],
      },
      {
        address: POOL_ADDRESS,
        abi: blackroomAbi,
        functionName: "baseBalance",
        args: [address ?? "0x0000000000000000000000000000000000000000"],
      },
    ],
    query: { enabled, refetchInterval: 4_000 },
  });

  const quoteHandle = data?.[0].result as `0x${string}` | undefined;
  const baseHandle = data?.[1].result as `0x${string}` | undefined;

  return (
    <Panel
      id="ledger"
      step="02"
      title="ledger"
      note={address ? "encrypted balances" : "connect to fund"}
    >
      <div className="flex flex-col gap-4">
        <LedgerRow kind="quote" handle={quoteHandle} />
        <LedgerRow kind="base" handle={baseHandle} />
      </div>
      <p className="mt-4 border-t border-rule pt-3 text-sm leading-relaxed text-fade">
        Testnet slice: the ledger is seeded from client-encrypted amounts —
        the contract adds them without ever seeing one. Production replaces
        this seam with ERC-7984 confidential transfers.
      </p>
    </Panel>
  );
}
