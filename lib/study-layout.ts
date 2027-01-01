import { clampTextSize, TEXT_SIZES } from "./reading-prefs";

/** Keep the selected Bible text size shared across the reader and studies. Native Text
 * continues to honor the system font scale; don't multiply it into the font size twice. */
export function studyTextSize(index: number | null | undefined) {
  const { fontSize, lineHeight } = TEXT_SIZES[clampTextSize(index)];
  return { fontSize, lineHeight };
}

/** Calculate with the usable pane width (after side rails), not the whole physical screen. */
export function studyLayout(width: number, fontScale: number) {
  const scale = Number.isFinite(fontScale) && fontScale > 0 ? fontScale : 1;
  const usable = Math.max(0, width);
  return {
    compact: usable < 360 || scale >= 1.25,
    // Keep the established Duo split at ordinary sizes. Large text gets the full
    // reading width rather than two narrow, heavily wrapped columns.
    splitReadable: usable >= 680 && scale < 1.25,
    coverTitleBelow: scale >= 1.25,
  };
}
