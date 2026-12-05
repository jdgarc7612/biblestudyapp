/**
 * Passage context notes: the historical and cultural setting of well-loved chapters, plus a
 * word or two from the Hebrew or Greek worth noticing. Shown on the Read tab above the chapter
 * and in the study panel's Context tab.
 *
 * Drafted by Claude for Josh's review (Nov 2026). Scripture is the final standard; notes follow
 * the plain reading of the text and historic Christian (Apostles' Creed) orthodoxy, and say
 * "probably" or "likely" where history isn't certain. Edit freely; each entry is plain text.
 * Word notes use Strong's numbers that were checked against the bundled interlinear.
 *
 * The notes live in group files that load on demand, a book at a time, so they stay out of the
 * web app's first download. Read them through useContextNote (hooks/use-context-note.ts).
 */

export interface WordToNotice {
  /** Verse the word appears in. */
  v: number;
  /** Strong's number (Hebrew in the Old Testament, Greek in the New). */
  s: number;
  note: string;
}

export interface ContextNote {
  book: string;
  chapter: number;
  /** Optional verse range; the whole chapter when left out. */
  start?: number;
  end?: number;
  title: string;
  setting: string;
  words: WordToNotice[];
}

type GroupLoader = () => Promise<ContextNote[]>;

// One loader per group file. A book's notes can sit in two files (the first well-loved chapters,
// then the every-chapter set); they are searched in this order, as before the split.
const favorites = () => import("./context-notes-favorites").then((m) => m.CONTEXT_NOTES_FAVORITES);
const gospels_acts = () => import("./context-notes-gospels-acts").then((m) => m.CONTEXT_NOTES_GOSPELS_ACTS);
const paul = () => import("./context-notes-paul").then((m) => m.CONTEXT_NOTES_PAUL);
const letters_revelation = () => import("./context-notes-letters-revelation").then((m) => m.CONTEXT_NOTES_LETTERS_REVELATION);
const genesis_psalms_proverbs = () => import("./context-notes-genesis-psalms-proverbs").then((m) => m.CONTEXT_NOTES_GENESIS_PSALMS_PROVERBS);
const law_history_prophets = () => import("./context-notes-law-history-prophets").then((m) => m.CONTEXT_NOTES_LAW_HISTORY_PROPHETS);
const samuel_wisdom_jeremiah = () => import("./context-notes-samuel-wisdom-jeremiah").then((m) => m.CONTEXT_NOTES_SAMUEL_WISDOM_JEREMIAH);
const law_kings_chronicles = () => import("./context-notes-law-kings-chronicles").then((m) => m.CONTEXT_NOTES_LAW_KINGS_CHRONICLES);
const return_prophets = () => import("./context-notes-return-prophets").then((m) => m.CONTEXT_NOTES_RETURN_PROPHETS);

/** Which group files hold each book's notes, in search order. */
export const contextNoteLoaders: Record<string, GroupLoader[]> = {
  "genesis": [favorites, genesis_psalms_proverbs],
  "exodus": [favorites, law_history_prophets],
  "1samuel": [favorites, samuel_wisdom_jeremiah],
  "psalms": [favorites, genesis_psalms_proverbs],
  "isaiah": [favorites, law_history_prophets],
  "matthew": [favorites, gospels_acts],
  "luke": [favorites, gospels_acts],
  "john": [favorites, gospels_acts],
  "acts": [favorites, gospels_acts],
  "romans": [favorites, paul],
  "1corinthians": [favorites, paul],
  "galatians": [favorites, paul],
  "ephesians": [favorites, paul],
  "philippians": [favorites, paul],
  "colossians": [favorites, paul],
  "hebrews": [favorites, letters_revelation],
  "revelation": [favorites, letters_revelation],
  "leviticus": [favorites, law_kings_chronicles],
  "numbers": [favorites, law_kings_chronicles],
  "deuteronomy": [favorites, law_kings_chronicles],
  "joshua": [favorites, law_history_prophets],
  "judges": [favorites, law_history_prophets],
  "ruth": [favorites, law_history_prophets],
  "2samuel": [favorites, samuel_wisdom_jeremiah],
  "1kings": [favorites, law_kings_chronicles],
  "2kings": [favorites, law_kings_chronicles],
  "1chronicles": [favorites, law_kings_chronicles],
  "2chronicles": [favorites, law_kings_chronicles],
  "ezra": [favorites, return_prophets],
  "nehemiah": [favorites, return_prophets],
  "esther": [favorites, return_prophets],
  "job": [favorites, samuel_wisdom_jeremiah],
  "proverbs": [favorites, genesis_psalms_proverbs],
  "ecclesiastes": [favorites, samuel_wisdom_jeremiah],
  "songofsongs": [favorites, return_prophets],
  "jeremiah": [favorites, samuel_wisdom_jeremiah],
  "lamentations": [favorites, return_prophets],
  "ezekiel": [favorites, return_prophets],
  "daniel": [favorites, law_history_prophets],
  "hosea": [favorites, return_prophets],
  "joel": [favorites, return_prophets],
  "amos": [favorites, return_prophets],
  "obadiah": [favorites],
  "jonah": [favorites, law_history_prophets],
  "micah": [favorites, return_prophets],
  "nahum": [favorites, return_prophets],
  "habakkuk": [favorites, return_prophets],
  "zephaniah": [favorites, return_prophets],
  "haggai": [favorites, return_prophets],
  "zechariah": [favorites, return_prophets],
  "malachi": [favorites, return_prophets],
  "mark": [favorites, gospels_acts],
  "2corinthians": [favorites, paul],
  "1thessalonians": [favorites, paul],
  "2thessalonians": [favorites, paul],
  "1timothy": [favorites, paul],
  "2timothy": [favorites, paul],
  "titus": [favorites, paul],
  "philemon": [favorites],
  "james": [favorites, letters_revelation],
  "1peter": [favorites, letters_revelation],
  "2peter": [favorites, letters_revelation],
  "1john": [favorites, letters_revelation],
  "2john": [favorites],
  "3john": [favorites],
  "jude": [favorites],
};

const cache = new Map<string, ContextNote[]>();
const pending = new Map<string, Promise<ContextNote[]>>();

/** A book's notes if they have already loaded, otherwise undefined. */
export function cachedContextNotes(bookId: string): ContextNote[] | undefined {
  return cache.get(bookId);
}

/** Load a book's notes once and keep them; later calls reuse the same result. */
export function loadContextNotes(bookId: string): Promise<ContextNote[]> {
  const hit = cache.get(bookId);
  if (hit) return Promise.resolve(hit);
  let p = pending.get(bookId);
  if (!p) {
    const groups = contextNoteLoaders[bookId] ?? [];
    p = Promise.all(groups.map((load) => load()))
      .then((lists) => {
        const notes = lists.flat().filter((n) => n.book === bookId);
        cache.set(bookId, notes);
        return notes;
      })
      .finally(() => pending.delete(bookId));
    pending.set(bookId, p);
  }
  return p;
}

/** The note shown above a chapter, if any (the first note that starts in that chapter). */
export function findChapterNote(notes: readonly ContextNote[], bookId: string, chapter: number) {
  return notes.find((n) => n.book === bookId && n.chapter === chapter) ?? null;
}

/** The note covering a verse range, if any. */
export function findContextNote(
  notes: readonly ContextNote[],
  bookId: string,
  chapter: number,
  start: number,
  end = start
) {
  return (
    notes.find(
      (n) =>
        n.book === bookId &&
        n.chapter === chapter &&
        (n.start ?? 1) <= end &&
        (n.end ?? 999) >= start
    ) ?? null
  );
}
