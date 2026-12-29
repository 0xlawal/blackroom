"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const SEEN_KEY = "blackroom:intro-seen";
const REPLAY_EVENT = "blackroom:intro-replay";
/** Total run before the overlay lifts itself; any interaction ends sooner. */
const RUN_MS = 3200;
const OUT_MS = 650;

type Mode = "hidden" | "run" | "out";

/**
 * The opening title: the name develops out of redaction bars under the
 * key light, then the room fades in. Plays once per session, skips itself
 * entirely under prefers-reduced-motion, and can be replayed from the
 * footer or with ?intro=1. Coded, not a video — zero bytes of media.
 */
export function Intro() {
  const [mode, setMode] = useState<Mode>("hidden");
  const timers = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    for (const id of timers.current) window.clearTimeout(id);
    timers.current = [];
  }, []);

  const dismiss = useCallback(() => {
    setMode((current) => (current === "run" ? "out" : current));
    timers.current.push(window.setTimeout(() => setMode("hidden"), OUT_MS));
  }, []);

  const start = useCallback(() => {
    clearTimers();
    setMode("run");
    timers.current.push(window.setTimeout(dismiss, RUN_MS));
  }, [clearTimers, dismiss]);

  // First visit (or ?intro=1) → run; reduced motion → never. Deferred a
  // tick so the decision lands after hydration instead of during it.
  useEffect(() => {
    const decide = window.setTimeout(() => {
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      const force =
        new URLSearchParams(window.location.search).get("intro") === "1";
      let seen = false;
      try {
        seen = window.sessionStorage.getItem(SEEN_KEY) === "1";
      } catch {
        seen = true; // storage blocked: never trap the user in a loop
      }

      if (!reduced && (force || !seen)) {
        start();
        try {
          window.sessionStorage.setItem(SEEN_KEY, "1");
        } catch {
          /* storage blocked — harmless */
        }
      }
    }, 0);

    const onReplay = () => {
      if (
        !window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        start();
      }
    };
    window.addEventListener(REPLAY_EVENT, onReplay);
    return () => {
      window.clearTimeout(decide);
      clearTimers();
      window.removeEventListener(REPLAY_EVENT, onReplay);
    };
  }, [start, clearTimers]);

  // Escape ends the run.
  useEffect(() => {
    if (mode !== "run") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, dismiss]);

  if (mode === "hidden") return null;

  return (
    <div
      className={`intro ${mode === "out" ? "intro-out" : ""}`}
      role="presentation"
    >
      <div className="intro-glow" aria-hidden="true" />
      <div className="intro-grain" aria-hidden="true" />

      <div className="intro-center" aria-hidden="true">
        <div className="intro-title-wrap">
          <p className="intro-title">Blackroom</p>
          <span className="intro-bar intro-bar-l" />
          <span className="intro-bar intro-bar-r" />
          <span className="intro-sweep" />
        </div>
        <p className="intro-sub">
          sealed liquidity · zama fhevm · bnb smart chain testnet
        </p>
        <p className="intro-tag">Sealed orders in. One price out.</p>
      </div>

      <button
        type="button"
        className="btn intro-skip"
        onClick={dismiss}
        aria-label="Skip the intro animation"
      >
        skip
      </button>
    </div>
  );
}
