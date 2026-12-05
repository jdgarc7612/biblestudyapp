import type { ChapterAudioTimings } from "./audio-bible-types";

/** The verse being read at `seconds`, or null before the first verse. */
export function verseAt(timings: ChapterAudioTimings | null, seconds: number): number | null {
  if (!timings) return null;
  let found: number | null = null;
  for (const [verse, start] of timings[2]) {
    if (start <= seconds + 0.1) found = verse;
    else break;
  }
  return found;
}

/** Where a verse starts, a breath early so its first word isn't clipped. */
export function verseStart(timings: ChapterAudioTimings | null, verse: number): number | null {
  const entry = timings?.[2].find((v) => v[0] === verse);
  return entry ? Math.max(0, entry[1] - 0.12) : null;
}
