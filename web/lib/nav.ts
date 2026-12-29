/**
 * The desk's section map. Step numbers mirror the panel headers (the same
 * ledger sheet numbering), so a nav item and the sheet it opens always
 * agree.
 */

export type NavItem = {
  /** Section id — also the anchor target and the Panel id. */
  id: string;
  label: string;
  step: string;
};

export type NavGroup = {
  id: string;
  label: string;
  items: NavItem[];
};

export const NAV: NavGroup[] = [
  {
    id: "desk",
    label: "desk",
    items: [
      { id: "overview", label: "overview", step: "00" },
      { id: "window", label: "window", step: "01" },
    ],
  },
  {
    id: "trade",
    label: "trade",
    items: [
      { id: "ledger", label: "ledger", step: "02" },
      { id: "seal", label: "sealed order", step: "03" },
    ],
  },
  {
    id: "market",
    label: "market",
    items: [
      { id: "book", label: "the book", step: "04" },
      { id: "mine", label: "my orders", step: "05" },
    ],
  },
  {
    id: "crossing",
    label: "crossing",
    items: [{ id: "cross", label: "cross pairs", step: "06" }],
  },
];

/** Flat anchor list for the scroll-spy; module-level so identity is stable. */
export const NAV_IDS: string[] = NAV.flatMap((group) =>
  group.items.map((item) => item.id),
);
