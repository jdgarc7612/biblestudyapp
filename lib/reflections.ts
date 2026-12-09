/**
 * Reflect, the card at the end of a chapter in Read: one of the chapter's Application questions
 * from Go Deeper, answered in the reader's own words and kept with that chapter like a note in the
 * margin. An answer is never a step and never sets a reminder. Only a nudge saved from the pause
 * after it goes to Nudges, and `nudgeId` keeps the two together so the card can show it next time.
 */

export interface ChapterReflection {
  book: string;
  chapter: number;
  /** Index of the Application item in the chapter's Go Deeper study. */
  question: number;
  /** The reader's answer. Empty when they said "Not sure yet" and then saved a nudge. */
  text: string;
  /** A nudge saved from the pause after this answer. */
  nudgeId?: string;
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
}

export type ChapterReflectionItem = ChapterReflection & { id: string };

export const REFLECTION_TEXT_LIMIT = 2000;

export function makeReflectionId(now: number = Date.now()): string {
  return `r${now.toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function newReflection(book: string, chapter: number, question: number, text: string, now: number): ChapterReflection {
  return { book, chapter, question, text: text.trim().slice(0, REFLECTION_TEXT_LIMIT), createdAt: now, updatedAt: now };
}

export function withReflectionNudge(r: ChapterReflection, nudgeId: string, now: number): ChapterReflection {
  return { ...r, nudgeId, updatedAt: now };
}

export function deletedReflection(r: ChapterReflection, now: number): ChapterReflection {
  return { book: r.book, chapter: r.chapter, question: r.question, text: "", createdAt: r.createdAt, updatedAt: now, deleted: true };
}

/** The chapter's answers, newest first. */
export function chapterReflections(
  all: Record<string, ChapterReflection> | undefined,
  book: string,
  chapter: number
): ChapterReflectionItem[] {
  return Object.entries(all ?? {})
    .filter(([, r]) => r && !r.deleted && r.book === book && r.chapter === chapter)
    .map(([id, r]) => ({ ...r, id }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

/**
 * What the card shows: the last answer (if any) and the question to ask now. The question is the
 * first one after the last answered that has no answer yet; when every one has an answer, the one
 * after the last, so a chapter read again doesn't ask the same thing twice in a row.
 */
export function reflectPlan(
  all: Record<string, ChapterReflection> | undefined,
  book: string,
  chapter: number,
  questionCount: number
): { last: ChapterReflectionItem | null; question: number } {
  const mine = chapterReflections(all, book, chapter).filter((r) => r.question >= 0 && r.question < questionCount);
  const last = mine[0] ?? null;
  if (questionCount <= 0) return { last, question: 0 };
  if (!last) return { last: null, question: 0 };
  const answered = new Set(mine.map((r) => r.question));
  for (let step = 1; step <= questionCount; step++) {
    const q = (last.question + step) % questionCount;
    if (!answered.has(q)) return { last, question: q };
  }
  return { last, question: (last.question + 1) % questionCount };
}
