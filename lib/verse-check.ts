/**
 * The verse check: every Bible reference in an AI answer is checked against the Bible text
 * bundled with the app, so a verse that doesn't exist is never shown as a link.
 *
 * Pure functions only; components/ai/formatted-text.tsx loads the books and draws the result.
 */
import { chapterTitle, findReferences, formatReference, type FoundReference } from "./bible";

/** How many verses a chapter has, or undefined while that book isn't loaded. */
export type VerseCount = (bookId: string, chapter: number) => number | undefined;

/** The verses a reference points at. A range that runs into the next chapter keeps its start. */
export function verseSpan(ref: FoundReference): { start: number; end: number } | null {
  if (!ref.verse) return null;
  const end = ref.endVerse && ref.endVerse >= ref.verse ? ref.endVerse : ref.verse;
  return { start: ref.verse, end };
}

/**
 * True when the chapter has every verse the reference names, false when it doesn't, and null
 * while the book is still loading. A chapter with no verse ("Psalm 23") is already checked by
 * findReferences, which drops chapters a book doesn't have.
 */
export function referenceExists(ref: FoundReference, count: VerseCount): boolean | null {
  const span = verseSpan(ref);
  if (!span) return true;
  const n = count(ref.book.id, ref.chapter);
  if (n === undefined) return null;
  return span.start >= 1 && span.end <= n;
}

/** One key per distinct reference, so "John 3:16" twice counts once. */
export function referenceKey(ref: FoundReference): string {
  const span = verseSpan(ref);
  return span ? `${ref.book.id} ${ref.chapter}:${span.start}-${span.end}` : `${ref.book.id} ${ref.chapter}`;
}

/** "Romans 8:45" or "Psalm 23", written the app's way rather than the AI's. */
export function referenceLabel(ref: FoundReference): string {
  const span = verseSpan(ref);
  return span ? formatReference(ref.book.name, ref.chapter, span.start, span.end) : chapterTitle(ref.book.name, ref.chapter);
}

export interface VerseCheck {
  /** Distinct references that exist. */
  real: number;
  /** Labels of distinct references that don't, in the order they appear. */
  missing: string[];
  /** Some books are still loading, so the result isn't final. */
  pending: boolean;
}

export function checkReferences(text: string, count: VerseCount): VerseCheck {
  const seen = new Set<string>();
  const result: VerseCheck = { real: 0, missing: [], pending: false };
  for (const ref of findReferences(text)) {
    const key = referenceKey(ref);
    if (seen.has(key)) continue;
    seen.add(key);
    const ok = referenceExists(ref, count);
    if (ok === null) result.pending = true;
    else if (ok) result.real += 1;
    else result.missing.push(referenceLabel(ref));
  }
  return result;
}

/** The books an answer names, to load before checking. */
export function bookIdsIn(text: string): string[] {
  return [...new Set(findReferences(text).map((r) => r.book.id))];
}

/** The line under an answer. Empty while loading or when the answer cites nothing. */
export function verseCheckNote(check: VerseCheck): string {
  if (check.pending) return "";
  const { real, missing } = check;
  if (missing.length) {
    const list = missing.length === 1 ? missing[0] : `${missing.slice(0, -1).join(", ")} and ${missing[missing.length - 1]}`;
    const verb = missing.length === 1 ? "isn't" : "aren't";
    return `${list} ${verb} in the Bible, so ${missing.length === 1 ? "it isn't" : "they aren't"} linked. Treat that part with care.`;
  }
  if (!real) return "";
  return real === 1
    ? "The verse cited here is in the Bible. Tap it to read it in context."
    : `All ${real} verses cited here are in the Bible. Tap one to read it in context.`;
}
