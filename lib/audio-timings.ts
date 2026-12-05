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

/**
 * Where a run of verses starts and ends in its chapter's recording, for playing just those verses
 * (Memory's Listen). Null when either verse has no timing.
 */
export function rangeBounds(
  timings: ChapterAudioTimings | null,
  startVerse: number,
  endVerse: number
): { from: number; to: number } | null {
  const from = verseStart(timings, startVerse);
  const last = timings?.[2].find((v) => v[0] === Math.max(startVerse, endVerse));
  if (from === null || !last) return null;
  return { from, to: last[2] + 0.15 };
}
