"use client";

import { useAccount, useBalance, useConnect, useConnectors, useSwitchChain } from "wagmi";
import { bscTestnet } from "wagmi/chains";
import Link from "next/link";
import { formatUnits, shortAddress } from "@/lib/format";
import { EXPLORER_URL, NATIVE_SYMBOL } from "@/lib/config";
import { NAV, NAV_IDS } from "@/lib/nav";
import { useScrollSpy } from "@/hooks/use-scroll-spy";
import { Ticker } from "./ticker";

/** Group links, light bar: active = black pill (Bette1 nav). */
function GroupNav() {
  const active = useScrollSpy(NAV_IDS);
  const activeGroup = NAV.find((group) =>
    group.items.some((item) => item.id === active),
  );

  return (
    <nav aria-label="sections" className="hidden items-center gap-1 md:flex">
      {NAV.map((group) => {
        const isActive = activeGroup?.id === group.id;
        const label =
          group.label.charAt(0).toUpperCase() + group.label.slice(1);
        return (
          <a
            key={group.id}
            href={`#${group.items[0].id}`}
            aria-current={isActive ? "true" : undefined}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              isActive
                ? "bg-ink text-paper"
                : "text-[#555555] hover:text-ink"
            }`}
          >
            {label}
          </a>
        );
      })}
    </nav>
  );
}

/** Section chips under the bar — the nav on small screens. */
function MobileNav() {
  const active = useScrollSpy(NAV_IDS);

  return (
    <nav
      aria-label="sections"
      className="flex gap-1 overflow-x-auto border-t border-rule px-3 py-1.5 md:hidden"
    >
      {NAV.flatMap((group) => group.items).map((item) => {
        const isActive = active === item.id;
        return (
          <a
            key={item.id}
            href={`#${item.id}`}
            aria-current={isActive ? "true" : undefined}
            className={`flex-none rounded-lg px-2.5 py-1.5 font-mono text-[0.7rem] uppercase tracking-wide transition-colors ${
              isActive
                ? "bg-paper text-ink"
                : "text-fade hover:text-paper"
            }`}
          >
            {item.label}
          </a>
        );
      })}
    </nav>
  );
}

/** Wallet control, restyled for the light bar. */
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
        className="rounded-lg bg-ink px-4 py-2 text-sm font-medium text-paper transition-colors hover:bg-[#2e2e2e] disabled:opacity-40"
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
        className="rounded-lg border border-[#b03a31]/60 px-4 py-2 text-sm font-medium text-[#b03a31] transition-colors hover:bg-[#b03a31] hover:text-paper disabled:opacity-40"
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
        <span className="micro hidden text-mute sm:inline" title="Gas balance">
          {formatUnits(balance.value, 18)} {NATIVE_SYMBOL}
        </span>
      )}
      <a
        href={`${EXPLORER_URL}/address/${address}`}
        target="_blank"
        rel="noreferrer"
        className="micro rounded-lg border border-[#d4d4d4] px-2.5 py-2 text-ink transition-colors hover:border-ink"
        title={address}
      >
        {address ? shortAddress(address) : ""}
      </a>
    </div>
  );
}

export function TopBar() {
  return (
    <header className="sticky top-0 z-20">
      <div className="on-light flex h-14 items-center justify-between gap-4 border-b border-[#e4e4e4] bg-paper px-4 md:px-6">
        <div className="flex min-w-0 items-center gap-5">
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <span
              className="flex h-7 w-7 items-center justify-center rounded-md bg-ink font-display text-sm leading-none text-paper"
              aria-hidden="true"
            >
              B
            </span>
            <span className="font-display text-xl leading-none text-ink">
              Blackroom
            </span>
          </Link>
          <GroupNav />
        </div>

        <WalletControl />
      </div>
      <MobileNav />
      <Ticker />
    </header>
  );
}
