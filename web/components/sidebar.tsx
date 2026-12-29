"use client";

import Link from "next/link";
import { NAV, NAV_IDS } from "@/lib/nav";
import { useScrollSpy } from "@/hooks/use-scroll-spy";
import { EXPLORER_URL, POOL_ADDRESS } from "@/lib/config";

function useActiveId(): string {
  return useScrollSpy(NAV_IDS);
}

function itemClass(active: boolean): string {
  return [
    "group flex items-baseline gap-2.5 border-l-2 py-1.5 pl-3 pr-2",
    "text-sm transition-colors",
    active
      ? "border-safelight bg-raise text-paper"
      : "border-transparent text-fade hover:border-rule-bright hover:text-paper",
  ].join(" ");
}

/** The fixed left rail — the desk you sit at (desktop). */
export function Sidebar() {
  const active = useActiveId();

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-rule bg-panel lg:flex">
      <Link
        href="/"
        className="flex h-14 shrink-0 items-center gap-2.5 border-b border-rule px-5"
      >
        <span
          className="inline-block h-2 w-2 bg-rule-bright"
          aria-hidden="true"
        />
        <span className="font-display text-[1.35rem] leading-none text-paper">
          Blackroom
        </span>
      </Link>

      <nav
        aria-label="sections"
        className="flex-1 overflow-y-auto px-3 py-5"
      >
        {NAV.map((group) => (
          <div key={group.id} className="mb-5 last:mb-0">
            <p className="micro px-3 pb-2">{group.label}</p>
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const isActive = active === item.id;
                return (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      className={itemClass(isActive)}
                      aria-current={isActive ? "true" : undefined}
                    >
                      <span
                        className={`font-mono text-[0.65rem] ${
                          isActive ? "text-safelight" : "text-fade"
                        }`}
                        aria-hidden="true"
                      >
                        {item.step}
                      </span>
                      <span>{item.label}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-rule px-5 py-4">
        <p className="micro">bsc testnet · chain 97</p>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
          {POOL_ADDRESS.length > 0 && (
            <a
              className="micro text-fade underline decoration-rule-bright underline-offset-4 transition-colors hover:text-safelight hover:decoration-safelight"
              href={`${EXPLORER_URL}/address/${POOL_ADDRESS}`}
              target="_blank"
              rel="noreferrer"
            >
              contract
            </a>
          )}
          <a
            className="micro text-fade underline decoration-rule-bright underline-offset-4 transition-colors hover:text-safelight hover:decoration-safelight"
            href="https://github.com/0xlawal/blackroom"
            target="_blank"
            rel="noreferrer"
          >
            source
          </a>
          <a
            className="micro text-fade underline decoration-rule-bright underline-offset-4 transition-colors hover:text-safelight hover:decoration-safelight"
            href="https://docs.zama.org/protocol"
            target="_blank"
            rel="noreferrer"
          >
            docs
          </a>
        </div>
      </div>
    </aside>
  );
}

/** Horizontal section chips under the top bar — the rail on small screens. */
export function MobileNav() {
  const active = useActiveId();

  return (
    <nav
      aria-label="sections"
      className="flex gap-1 overflow-x-auto border-t border-rule px-3 py-1.5 lg:hidden"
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
                ? "bg-raise text-safelight"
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
