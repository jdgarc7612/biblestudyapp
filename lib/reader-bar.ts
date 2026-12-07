/**
 * The Read top bar, and whether the floating listen button is on screen.
 *
 * The bar is one row that must not overflow a phone: back and forward, the chapter pill, the
 * nudge icon, and the gear. Widths here match those controls (back-button's arrow is 36pt,
 * each round icon is 36). The chapter name shortens to the book's short name when the full
 * name would crowd the pill; the text still ellipsizes if even that is too long.
 */

/** Horizontal padding on each side of the bar. */
export const READER_BAR_PAD = 8;
/** Gap between the nav pill, the chapter pill, and the icon cluster. */
export const READER_CLUSTER_GAP = 6;
/** Back and forward: two 36pt arrows and the 1pt hairline between them. */
export const READER_NAV_WIDTH = 73;
export const READER_ICON = 36;
export const READER_ICON_GAP = 6;

/**
 * Room inside the chapter pill that is not the book name: the chapter's own padding, the
 * hairline, and the translation ("BSB" and its padding). The translation never shrinks.
 */
export const READER_PILL_RESERVE = 10 + 6 + 1 + 8 + 8 + 28;

/** Fixed width of everything except the chapter pill: padding, nav, gaps, and the icons. */
export function readerBarFixed(iconCount: number): number {
  const icons = Math.max(0, iconCount) * READER_ICON + Math.max(0, iconCount - 1) * READER_ICON_GAP;
  return READER_BAR_PAD * 2 + READER_NAV_WIDTH + READER_CLUSTER_GAP * 2 + icons;
}

/** Width left for the chapter pill after the controls that must stay fully visible. */
export function readerPillSlot(barWidth: number, iconCount: number): number {
  return Math.max(0, barWidth - readerBarFixed(iconCount));
}

/** Width inside the pill for the chapter name itself. */
export function chapterTextBudget(pillWidth: number): number {
  return Math.max(0, pillWidth - READER_PILL_RESERVE);
}

/**
 * Width of the 15px semibold chapter label (Inter). A little high on purpose, so a name
 * shortens before the real glyphs touch the translation.
 */
export function estimateChapterLabelWidth(text: string): number {
  let width = 0;
  for (const ch of text) {
    if (ch === " ") width += 3.7;
    else if ("iljftrI1'".includes(ch)) width += 4.1;
    else if ("mwMW".includes(ch)) width += 11.2;
    else if (ch >= "A" && ch <= "Z") width += 9.4;
    else if (ch >= "0" && ch <= "9") width += 8.4;
    else width += 7.4;
  }
  return Math.ceil(width * 1.04) + 6;
}

/**
 * The full chapter name when it fits in the pill, otherwise the short one ("2 Thess 3").
 * Equal names (a book whose short name is the full name) stay as they are.
 */
/** Leave a few points so a name shortens before the glyphs touch the translation. */
const LABEL_SLACK = 4;

export function pickChapterLabel(full: string, short: string, pillWidth: number): string {
  if (!short || short === full) return full;
  const budget = chapterTextBudget(pillWidth);
  if (estimateChapterLabelWidth(full) + LABEL_SLACK <= budget) return full;
  return short;
}

/**
 * The floating play control hides while the chapter is scrolling down, and comes back when
 * the scroll goes up, when the scroll is at the top, or at the end of the chapter.
 * Stopping is handled by the screen (it asks for `true` once movement ends).
 */
export function nextPlayVisibility(input: {
  shown: boolean;
  y: number;
  previousY: number;
  atEnd: boolean;
}): boolean {
  if (input.atEnd || input.y <= 8) return true;
  const dy = input.y - input.previousY;
  if (dy > 6) return false;
  if (dy < -6) return true;
  return input.shown;
}
