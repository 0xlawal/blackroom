import type { ReactNode } from "react";

type Props = {
  /** Anchor id — matches the top-bar section link for this sheet. */
  id?: string;
  step: string;
  title: string;
  /** Right-hand status slot in the header rule. */
  note?: ReactNode;
  children: ReactNode;
  className?: string;
};

/**
 * A sheet in the ledger: numbered header rule, content below. Cards are
 * individually rounded and spaced — each one stands alone on the desk.
 */
export function Panel({ id, step, title, note, children, className }: Props) {
  return (
    <section
      id={id}
      className={`scroll-mt-36 rounded-xl border border-rule bg-panel px-5 py-4 lg:scroll-mt-28 ${className ?? ""}`}
    >
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-rule pb-3">
        <h2 className="micro flex items-baseline gap-1.5">
          <span className="text-fade">{step}</span>
          <span className="text-mute" aria-hidden="true">
            /
          </span>
          <span className="font-accent text-[0.95rem] font-medium normal-case tracking-normal text-paper">
            {title}
          </span>
        </h2>
        {note ? (
          <span className="micro rounded-full border border-rule px-2.5 py-1 text-fade">
            {note}
          </span>
        ) : null}
      </header>
      <div className="pt-4">{children}</div>
    </section>
  );
}
