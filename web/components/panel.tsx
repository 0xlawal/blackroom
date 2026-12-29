import type { ReactNode } from "react";

type Props = {
  /** Anchor id — matches the sidebar nav entry for this sheet. */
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
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-rule pb-3">
        <h2 className="micro">
          <span className="text-safelight">{step}</span>
          <span className="mx-1.5 text-rule-bright">/</span>
          <span className="font-accent text-[0.95rem] text-paper">
            {title}
          </span>
        </h2>
        {note ? <div className="micro text-fade">{note}</div> : null}
      </header>
      <div className="pt-4">{children}</div>
    </section>
  );
}
