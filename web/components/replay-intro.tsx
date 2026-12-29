"use client";

/** Re-runs the opening title. The Intro component listens for this event. */
export function ReplayIntro() {
  return (
    <button
      type="button"
      className="micro text-fade underline decoration-rule-bright underline-offset-4 transition-colors hover:text-safelight hover:decoration-safelight"
      onClick={() =>
        window.dispatchEvent(new Event("blackroom:intro-replay"))
      }
    >
      replay intro
    </button>
  );
}
