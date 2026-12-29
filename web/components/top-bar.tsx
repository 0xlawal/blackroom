"use client";

import { useAccount, useBalance, useConnect, useConnectors, useSwitchChain } from "wagmi";
import { bscTestnet } from "wagmi/chains";
import Link from "next/link";
import { formatUnits, shortAddress } from "@/lib/format";
import { EXPLORER_URL, NATIVE_SYMBOL } from "@/lib/config";
import { useEpoch } from "@/hooks/use-epoch";

function StatusChip() {
  const { state } = useEpoch();

  if (state.kind === "unconfigured") {
    return (
      <span
        className="micro border border-danger/60 px-2 py-1.5 text-danger"
        title="NEXT_PUBLIC_POOL_ADDRESS is not set for this build"
      >
        <span className="mr-1.5 inline-block h-1.5 w-1.5 bg-danger align-middle" />
        pool not set
      </span>
    );
  }

  if (state.kind === "none") {
    return (
      <span className="micro border border-rule px-2 py-1.5">
        <span className="mr-1.5 inline-block h-1.5 w-1.5 bg-mute align-middle" />
        no window
      </span>
    );
  }

  if (state.kind === "open") {
    return (
      <span className="micro border border-safelight/70 px-2 py-1.5 text-safelight">
        <span className="pulse mr-1.5 inline-block h-1.5 w-1.5 bg-safelight align-middle" />
        window {state.epoch.toString()} · sealed
      </span>
    );
  }

  return (
    <span className="micro border border-bid/60 px-2 py-1.5 text-bid">
      <span className="mr-1.5 inline-block h-1.5 w-1.5 bg-bid align-middle" />
      window {state.epoch.toString()} · crossing
    </span>
  );
}

function WalletControl() {
  const { address, isConnected, chainId } = useAccount();
  const { connect, isPending } = useConnect();
  const { switchChain, isPending: isSwitching } = useSwitchChain();
  const connectors = useConnectors();
  const { data: balance } = useBalance({ address });

  if (!isConnected) {
    const connector = connectors[0];
    return (
      <button
        type="button"
        className="btn btn-primary"
        disabled={!connector || isPending}
        onClick={() => connector && connect({ connector })}
      >
        {isPending ? "connecting…" : "connect wallet"}
      </button>
    );
  }

  if (chainId !== bscTestnet.id) {
    return (
      <button
        type="button"
        className="btn border-danger/70 text-danger"
        disabled={isSwitching}
        onClick={() => switchChain({ chainId: bscTestnet.id })}
      >
        {isSwitching ? "switching…" : "switch to bsc testnet"}
      </button>
    );
  }

  return (
    <div className="flex items-center gap-3">
      {balance && (
        <span className="micro hidden sm:inline" title="Gas balance">
          {formatUnits(balance.value, 18)} {NATIVE_SYMBOL}
        </span>
      )}
      <a
        href={`${EXPLORER_URL}/address/${address}`}
        target="_blank"
        rel="noreferrer"
        className="micro border border-rule px-2 py-1.5 text-paper transition-colors hover:border-safelight hover:text-safelight"
        title={address}
      >
        {address ? shortAddress(address) : ""}
      </a>
    </div>
  );
}

export function TopBar() {
  const { state } = useEpoch();

  return (
    <header className="sticky top-0 z-20 border-b border-rule bg-ink/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-4 px-4 md:px-6">
        <div className="flex items-baseline gap-3">
          <Link href="/" className="flex items-baseline gap-2.5">
            <span
              className={`inline-block h-2 w-2 translate-y-[-1px] ${
                state.kind === "open" ? "pulse bg-safelight" : "bg-rule-bright"
              }`}
              aria-hidden="true"
            />
            <span className="font-display text-[1.35rem] leading-none text-paper">
              Blackroom
            </span>
          </Link>
          <span className="micro hidden md:inline">
            sealed liquidity · zama fhevm · bsc testnet
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:block">
            <StatusChip />
          </div>
          <WalletControl />
        </div>
      </div>
    </header>
  );
}
