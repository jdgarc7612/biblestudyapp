/**
 * Suggest verses for a journal entry: the daily limit, and turning the AI's references into
 * verses the app can show. A reference that isn't a real verse in the app is dropped.
 */
import { findReferences, formatReference } from "./bible";
import type { JournalVerse } from "./journal";

/** Suggest verses taps a day, separate from the daily Ask AI questions. */
export const VERSE_SUGGESTIONS_PER_DAY = 3;

export function verseSuggestionsLeft(usedDate: string | null, used: number, today: string): number {
  return Math.max(0, VERSE_SUGGESTIONS_PER_DAY - (usedDate === today ? used : 0));
}

export interface SuggestedVerse {
  verse: JournalVerse;
  why: string;
}

/**
 * Keeps the suggestions that name a real passage: a known book and chapter, and verses that
 * `verseCount` says the chapter has (undefined when the chapter couldn't be loaded, which keeps
 * only references with a known book and chapter). Ranges longer than 6 verses are cut to 6.
 */
export function resolveSuggestions(
  items: { reference: string; why: string }[],
  verseCount: (book: string, chapter: number) => number | undefined,
  exclude?: JournalVerse | null
): SuggestedVerse[] {
  const out: SuggestedVerse[] = [];
  for (const item of items) {
    const ref = findReferences(item.reference)[0];
    if (!ref || ref.verse === undefined) continue;
    const count = verseCount(ref.book.id, ref.chapter);
    const start = ref.verse;
    let end = Math.max(start, ref.endVerse ?? start);
    if (start < 1 || (count !== undefined && start > count)) continue;
    if (count !== undefined) end = Math.min(end, count);
    end = Math.min(end, start + 5);
    const verse: JournalVerse = {
      book: ref.book.id,
      chapter: ref.chapter,
      start,
      end,
      reference: formatReference(ref.book.name, ref.chapter, start, end),
    };
    const same = (v: JournalVerse) => v.book === verse.book && v.chapter === verse.chapter && v.start === verse.start;
    if ((exclude && same(exclude)) || out.some((o) => same(o.verse))) continue;
    out.push({ verse, why: item.why });
  }
  return out;
}
