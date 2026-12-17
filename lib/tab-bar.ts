/**
 * Which tabs show in the tab bar. Home and Profile always stay; the three in between are yours to
 * pick from Read, Grow, Ask Ora and Circles (app/tab-bar.tsx). They always keep the same order, so
 * the bar never shuffles. This device only, like light or dark.
 */
export const MIDDLE_TABS = ["read", "study", "ai", "circles"] as const;
export type MiddleTab = (typeof MIDDLE_TABS)[number];

export const DEFAULT_TABS: MiddleTab[] = ["read", "study", "ai"];
export const MAX_MIDDLE_TABS = 3;

/** Keeps only known tabs, in the fixed order, at most three, and never none. */
export function normalizeTabs(value: unknown): MiddleTab[] {
  const picked = Array.isArray(value) ? value : [];
  const tabs = MIDDLE_TABS.filter((t) => picked.includes(t)).slice(0, MAX_MIDDLE_TABS);
  return tabs.length > 0 ? tabs : DEFAULT_TABS;
}

/** Turning a tab on or off. Returns null when the change isn't allowed (none left, or a fourth). */
export function toggleTab(current: MiddleTab[], tab: MiddleTab): MiddleTab[] | null {
  if (current.includes(tab)) {
    const next = current.filter((t) => t !== tab);
    return next.length > 0 ? next : null;
  }
  if (current.length >= MAX_MIDDLE_TABS) return null;
  return normalizeTabs([...current, tab]);
}
