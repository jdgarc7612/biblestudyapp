/**
 * Names for the app's places, kept here so a rename touches one line.
 *
 * The third tab is where you practise: guided studies, prayer, memory verses and your journal.
 * Its route stays /study so old links keep working; only the name people see is set here.
 */
export const GROW_TAB = "Grow";

export type GrowSection = "studies" | "pray" | "memory" | "journal";

/** Each section with the one line under the tabs that says what it's for. */
export const GROW_SECTIONS: { id: GrowSection; label: string; purpose: string }[] = [
  { id: "studies", label: "Studies", purpose: "Guided studies, and any passage you want to dig into." },
  { id: "pray", label: "Pray", purpose: "Bring what's on your heart, and remember how God answered." },
  { id: "memory", label: "Memory", purpose: "Hide God's word in your heart, a verse at a time." },
  { id: "journal", label: "Journal", purpose: "Write what you're learning, and find your notes again." },
];

export const isGrowSection = (v: unknown): v is GrowSection => GROW_SECTIONS.some((s) => s.id === v);

/**
 * A link into one section of the Grow tab. `show` opens the Journal on one kind ("entries" or
 * "studies").
 */
export function growHref(section: GrowSection, show?: "entries" | "studies") {
  return { pathname: "/study", params: { section, ...(show ? { show } : {}) } } as const;
}
