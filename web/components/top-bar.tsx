"use client";

import { useAccount, useBalance, useConnect, useConnectors, useSwitchChain } from "wagmi";
import { bscTestnet } from "wagmi/chains";
import Link from "next/link";
import { formatUnits, shortAddress } from "@/lib/format";
import { EXPLORER_URL, NATIVE_SYMBOL } from "@/lib/config";
import { NAV, NAV_IDS } from "@/lib/nav";
import { useScrollSpy } from "@/hooks/use-scroll-spy";
import { MobileNav } from "./sidebar";
import { Ticker } from "./ticker";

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
        className="micro rounded-lg border border-rule px-2 py-1.5 text-paper transition-colors hover:border-safelight hover:text-safelight"
        title={address}
      >
        {address ? shortAddress(address) : ""}
      </a>
    </div>
  );
}

/** desk / market / the book — where you are in the ledger. */
function Breadcrumb() {
  const active = useScrollSpy(NAV_IDS);
  const group = NAV.find((g) => g.items.some((i) => i.id === active));
  const item = group?.items.find((i) => i.id === active);

  return (
    <nav aria-label="breadcrumb" className="hidden items-baseline gap-2 md:flex">
      <span className="micro">blackroom</span>
      <span className="micro text-rule-bright" aria-hidden="true">
        /
      </span>
      <span className="micro">{group?.label}</span>
      <span className="micro text-rule-bright" aria-hidden="true">
        /
      </span>
      <span className="micro text-paper">{item?.label}</span>
    </nav>
  );
}

export function TopBar() {
  return (
    <header className="sticky top-0 z-20 border-b border-rule bg-ink/95 backdrop-blur-sm">
      <div className="flex h-14 items-center justify-between gap-3 px-4 md:px-6">
        <div className="flex min-w-0 items-baseline gap-3">
          <Link
            href="/"
            className="flex items-baseline gap-2.5 lg:hidden"
          >
            <span className="font-display text-[1.35rem] leading-none text-paper">
              Blackroom
            </span>
          </Link>
          <Breadcrumb />
        </div>

        <div className="flex items-center gap-3">
          <WalletControl />
        </div>
      </div>
      <MobileNav />
      <Ticker />
    </header>
  );
}
