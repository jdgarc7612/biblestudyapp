/**
 * How a verse tap and the open audio player share the Read screen.
 * A tap always changes the selection (the verse menu). Playback moves only from "Play from here".
 */

export interface VerseSelection {
  anchor: number;
  focus: number;
}

/** The selection after tapping a verse. Tapping the only selected verse clears it. */
export function selectionAfterVerseTap(selection: VerseSelection | null, verse: number): VerseSelection | null {
  if (!selection) return { anchor: verse, focus: verse };
  if (selection.anchor === selection.focus && selection.anchor === verse) return null;
  return { anchor: selection.anchor, focus: verse };
}

/** "Play from here" starts at the first verse of the selection, even if it was tapped last. */
export function playFromVerse(anchor: number, focus: number): number {
  return Math.min(anchor, focus);
}

/** Home-indicator padding. The bottom tab bar already includes it; a side rail does not. */
export function readBottomInset(tabsAtBottom: boolean, safeBottom: number): number {
  if (tabsAtBottom) return 0;
  return Math.max(0, Math.round(safeBottom));
}

/**
 * The verse menu without its scrolling sheet: drag handle, reference, actions, the optional
 * "Play from here" row, and the one-line hint.
 */
export function menuChromeHeight(opts: { audioOpen: boolean; hint: boolean }): number {
  return 20 + 40 + (opts.audioOpen ? 44 : 0) + 64 + (opts.hint ? 32 : 0);
}

/**
 * How tall the scrolling part of the verse menu can be without running into the audio player,
 * the header, or the bottom safe area. Never taller than `cap`.
 */
export function verseMenuSheetMaxHeight(opts: {
  columnHeight: number;
  headerHeight: number;
  playerHeight: number;
  menuChrome: number;
  bottomInset: number;
  cap: number;
}): number {
  const room =
    opts.columnHeight - opts.headerHeight - opts.playerHeight - opts.menuChrome - opts.bottomInset;
  return Math.max(0, Math.min(opts.cap, Math.round(room)));
}

/** Same limit when the player sits beside the menu (short landscape) instead of above it. */
export function besideMenuSheetMaxHeight(opts: {
  columnHeight: number;
  headerHeight: number;
  menuChrome: number;
  bottomInset: number;
}): number {
  return Math.max(0, Math.round(opts.columnHeight - opts.headerHeight - opts.menuChrome - opts.bottomInset));
}

/**
 * Short landscape: stacking the player and the verse menu is taller than the column, so they
 * would cover each other. Side by side they both stay on screen. Portrait, and any screen tall
 * enough to stack them, keeps the player above the menu.
 */
export function placePlayerBesideMenu(opts: {
  columnHeight: number;
  columnWidth: number;
  headerHeight: number;
  playerHeight: number;
  menuChrome: number;
  bottomInset: number;
  playerOpen: boolean;
  menuOpen: boolean;
}): boolean {
  if (!opts.playerOpen || !opts.menuOpen) return false;
  if (opts.columnWidth <= opts.columnHeight) return false;
  const stacked = opts.headerHeight + opts.playerHeight + opts.menuChrome + opts.bottomInset;
  return stacked > opts.columnHeight;
}

/**
 * How far a bottom sheet must lift so it sits above the keyboard on the web.
 * Some phones shrink the visual viewport; iOS Safari instead scrolls it (offsetTop).
 */
export function sheetLift(innerHeight: number, visualHeight: number, offsetTop: number): number {
  const covered = Math.max(0, Math.round(innerHeight - visualHeight));
  const scrolled = Math.max(0, Math.round(offsetTop));
  return Math.max(covered, scrolled);
}

/**
 * How far a native keyboard covers this window. `screenY` is the top of the keyboard.
 * When the window has already shrunk above the keyboard, `screenY` sits at the bottom and
 * the lift is 0 — adding it again would push the note field up twice.
 */
export function keyboardLiftFromFrame(windowHeight: number, screenY: number, height: number): number {
  if (Number.isFinite(screenY) && screenY > 0 && screenY < windowHeight - 1) {
    return Math.max(0, Math.round(windowHeight - screenY));
  }
  if (Number.isFinite(screenY) && screenY >= windowHeight - 1) return 0;
  return Math.max(0, Math.round(height));
}

/**
 * The study sheet above the keyboard (or the home indicator, when `lift` is that inset).
 * At most 88% of the window. On a very short window at least 160px stays so the note field
 * is still on screen, even if that means sitting a little higher than the keyboard.
 */
export function studySheetFrame(windowHeight: number, lift: number): { top: number; height: number } {
  const windowH = Math.max(0, Math.round(windowHeight));
  const covered = Math.min(Math.max(0, Math.round(lift)), Math.max(0, windowH - 160));
  const available = windowH - covered;
  const height = Math.min(Math.round(windowH * 0.88), available);
  return { top: available - height, height };
}
