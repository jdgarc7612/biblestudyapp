import { create } from "zustand";

/**
 * How the chapter reader shares the screen with the tab bar (components/pill-tab-bar.tsx).
 * `overlay`: the reader is open, so the pill floats over the text instead of taking its own row.
 * `hidden`: the reader is scrolling down (or a verse menu is open), so the pill slides away.
 */
export const useReaderChrome = create<{ overlay: boolean; hidden: boolean }>(() => ({ overlay: false, hidden: false }));

export function setReaderChrome(next: Partial<{ overlay: boolean; hidden: boolean }>): void {
  const now = useReaderChrome.getState();
  if ((next.overlay ?? now.overlay) === now.overlay && (next.hidden ?? now.hidden) === now.hidden) return;
  useReaderChrome.setState(next);
}

/** The pill's own height and the space kept above and below it. */
export const PILL_HEIGHT = 64;
export const PILL_TOP_GAP = 8;

/** Space under the pill: the home indicator, or a small margin where there is none. */
export function pillBottomGap(safeBottom: number): number {
  return Math.max(12, Math.round(safeBottom));
}

/** Total height the pill takes at the bottom of the screen. */
export function pillAreaHeight(safeBottom: number): number {
  return PILL_TOP_GAP + PILL_HEIGHT + pillBottomGap(safeBottom);
}
