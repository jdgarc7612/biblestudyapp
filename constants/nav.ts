/**
 * Names for the app's places, kept here so a rename touches one line.
 *
 * The third tab is where you practise: guided studies, prayer, memory verses and your journal.
 * Its route stays /study so old links keep working; only the name people see is set here.
 */
export const GROW_TAB = "Grow";

export type GrowSection = "studies" | "pray" | "memory" | "journal";

export const GROW_SECTIONS: { id: GrowSection; label: string }[] = [
  { id: "studies", label: "Studies" },
  { id: "pray", label: "Pray" },
  { id: "memory", label: "Memory" },
  { id: "journal", label: "Journal" },
];

export const isGrowSection = (v: unknown): v is GrowSection => GROW_SECTIONS.some((s) => s.id === v);

/**
 * A link into one section of the Grow tab. `show` opens the Journal on one kind ("entries" or
 * "studies").
 */
export function growHref(section: GrowSection, show?: "entries" | "studies") {
  return { pathname: "/study", params: { section, ...(show ? { show } : {}) } } as const;
}
