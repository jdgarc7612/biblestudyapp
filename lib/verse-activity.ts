/**
 * "Your activity" for a verse or range in the Read tab: everything the reader has done on or over
 * those verses, gathered from where each thing already lives. Ask Ora answers, notes, journal
 * entries, studies and Memory cards. Highlights and Saved aren't listed: the same sheet shows them.
 *
 * Plain helpers (no React) so they can be tested. Nothing here is new data; it only reads.
 */
import type { MemoryCard } from "./memory";
import type { VerseNote } from "../store/useAppStore";
import { answersCovering, displayQuestion, plainAnswer, type AiAnswer } from "./ai-answers";
import { notesCovering } from "./notes";
import { listEntries, type JournalEntry } from "./journal";
import { methodInfo, studiesCovering, studyPreview, WHOLE_CHAPTER, type StudyEntry } from "./study-journal";
import { parseVerseRangeId } from "./bible";

interface Base {
  id: string;
  /** "John 3:16-18", as shown where it was made. */
  reference: string;
  /** When it was last written or asked, for ordering and the date shown (ms). */
  at: number;
  /** True when it covers the whole chapter, not particular verses. */
  wholeChapter: boolean;
}

export type VerseActivityItem =
  | (Base & { kind: "answer"; question: string; answer: string; saved: boolean })
  | (Base & { kind: "note"; text: string })
  | (Base & { kind: "journal"; text: string })
  | (Base & { kind: "study"; title: string; preview: string; finished: boolean })
  | (Base & { kind: "memory"; dateAdded: string });

export interface ActivitySources {
  aiAnswers?: Record<string, AiAnswer>;
  verseNotes?: Record<string, VerseNote>;
  journalEntries?: Record<string, JournalEntry>;
  studyEntries?: Record<string, StudyEntry>;
  memoryDeck?: MemoryCard[];
}

const isWholeChapter = (start: number, end: number) => start <= 1 && end >= WHOLE_CHAPTER;

/**
 * Everything on verses start-end of this chapter, or on a passage that overlaps them.
 * Verse-level items come first, newest first; whole-chapter journal entries and studies follow.
 */
export function verseActivity(
  sources: ActivitySources,
  book: string,
  chapter: number,
  start: number,
  end: number = start
): VerseActivityItem[] {
  const out: VerseActivityItem[] = [];

  for (const a of answersCovering(sources.aiAnswers ?? {}, book, chapter, start, end)) {
    out.push({
      kind: "answer",
      id: a.id,
      reference: a.reference ?? "",
      at: a.askedAt,
      wholeChapter: false,
      question: displayQuestion(a),
      answer: plainAnswer(a.answer),
      saved: !!a.saved,
    });
  }

  for (const n of notesCovering(sources.verseNotes ?? {}, book, chapter, start, end)) {
    out.push({ kind: "note", id: n.id, reference: n.reference, at: n.updatedAt, wholeChapter: false, text: n.text.trim() });
  }

  for (const e of listEntries(sources.journalEntries)) {
    const v = e.verse;
    if (!v || v.book !== book || v.chapter !== chapter || v.start > end || v.end < start) continue;
    out.push({
      kind: "journal",
      id: e.id,
      reference: v.reference,
      at: e.updatedAt,
      wholeChapter: isWholeChapter(v.start, v.end),
      text: e.text.trim(),
    });
  }

  for (const s of studiesCovering(sources.studyEntries, book, chapter, start, end)) {
    out.push({
      kind: "study",
      id: s.id,
      reference: s.reference,
      at: s.updatedAt,
      wholeChapter: isWholeChapter(s.start, s.end),
      title: methodInfo(s.method).name,
      preview: studyPreview(s),
      finished: !!s.finishedAt,
    });
  }

  for (const c of sources.memoryDeck ?? []) {
    const r = parseVerseRangeId(c.id);
    if (!r || r.book !== book || r.chapter !== chapter || r.start > end || r.end < start) continue;
    out.push({
      kind: "memory",
      id: c.id,
      reference: c.verseReference,
      at: c.updatedAt,
      wholeChapter: false,
      dateAdded: c.dateAdded,
    });
  }

  return out.sort((a, b) => Number(a.wholeChapter) - Number(b.wholeChapter) || b.at - a.at);
}

const KIND_WORDS: Record<VerseActivityItem["kind"], [string, string]> = {
  answer: ["Ask Ora answer", "Ask Ora answers"],
  note: ["note", "notes"],
  journal: ["journal entry", "journal entries"],
  study: ["study", "studies"],
  memory: ["Memory verse", "Memory verses"],
};
const KIND_ORDER: VerseActivityItem["kind"][] = ["answer", "note", "journal", "study", "memory"];

/** "2 Ask Ora answers · 1 note", in a fixed order. Empty when there's nothing. */
export function activitySummary(items: Pick<VerseActivityItem, "kind">[]): string {
  return KIND_ORDER.map((kind) => {
    const n = items.filter((i) => i.kind === kind).length;
    return n ? `${n} ${KIND_WORDS[kind][n === 1 ? 0 : 1]}` : "";
  })
    .filter(Boolean)
    .join(" · ");
}
