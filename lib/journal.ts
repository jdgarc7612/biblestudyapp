/**
 * The Journal: a private place to write, pray and look back. Three things share one timeline:
 * - entries: free writing, dated, optionally tied to a verse or passage;
 * - prayers: requests added and later marked answered, with the date and a note on how;
 * - finished studies from the Study journal (lib/study-journal.ts), read back from there.
 *
 * Entries and prayers are private: synced to the person's own account only, never logged in
 * activity, never sent to the AI. `visibility` is stored so sharing could be added later. A deleted
 * one keeps only a small mark (no text), so a sync doesn't bring it back.
 * Plain helpers (no React, no Supabase) so they can be tested.
 */
import { listStudies, studyPreview, type Passage, type StudyEntry, type StudyListItem } from "./study-journal";

export interface JournalVerse extends Passage {
  /** "John 3:16", as shown when it was added. */
  reference: string;
}

export interface JournalEntry {
  text: string;
  verse?: JournalVerse;
  createdAt: number;
  updatedAt: number;
  visibility: "private";
  deleted?: boolean;
}

export interface PrayerRequest {
  text: string;
  createdAt: number;
  updatedAt: number;
  /** When it was marked answered, or null while still praying. */
  answeredAt: number | null;
  /** How God answered, in the person's words (optional). */
  answerNote?: string;
  /** What it's for (optional). Prayers added before categories have none and show under All. */
  category?: PrayerCategory;
  visibility: "private";
  deleted?: boolean;
}

/** The kinds of things people pray for: one tap when adding a prayer, and a filter on the list. */
export const PRAYER_CATEGORIES = [
  { id: "people", label: "People", icon: "people-outline" },
  { id: "my-life", label: "My life", icon: "person-outline" },
  { id: "church", label: "Church", icon: "home-outline" },
  { id: "world", label: "The world", icon: "earth-outline" },
  { id: "thanks", label: "Thanks", icon: "sunny-outline" },
] as const;

export type PrayerCategory = (typeof PRAYER_CATEGORIES)[number]["id"];

export function isPrayerCategory(v: unknown): v is PrayerCategory {
  return PRAYER_CATEGORIES.some((c) => c.id === v);
}

/** The category's name, or undefined when it has none (or one this version doesn't know). */
export function prayerCategoryLabel(category: unknown): string | undefined {
  return PRAYER_CATEGORIES.find((c) => c.id === category)?.label;
}

export function makeJournalId(kind: "entry" | "prayer", now: number = Date.now()): string {
  return `${kind}-${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function newJournalEntry(text: string, verse?: JournalVerse, now: number = Date.now()): JournalEntry {
  return { text: text.trim(), ...(verse ? { verse } : {}), createdAt: now, updatedAt: now, visibility: "private" };
}

export function newPrayer(text: string, now: number = Date.now(), category?: PrayerCategory | null): PrayerRequest {
  return { text: text.trim(), createdAt: now, updatedAt: now, answeredAt: null, ...(category ? { category } : {}), visibility: "private" };
}

/** The prayer filed under a category or, with null, under none. */
export function withCategory(prayer: PrayerRequest, category: PrayerCategory | null, now: number): PrayerRequest {
  const { category: _drop, ...rest } = prayer;
  return { ...rest, ...(category ? { category } : {}), updatedAt: now };
}

/** Marks an entry deleted: its writing and verse are dropped and only a small mark stays. */
export function deletedEntry(entry: JournalEntry, now: number): JournalEntry {
  return { text: "", createdAt: entry.createdAt, updatedAt: now, visibility: "private", deleted: true };
}

export function deletedPrayer(prayer: PrayerRequest, now: number): PrayerRequest {
  return { text: "", createdAt: prayer.createdAt, updatedAt: now, answeredAt: null, visibility: "private", deleted: true };
}

/** The prayer marked answered (keeping the first answered date) or, with null, back to praying. */
export function withAnswer(prayer: PrayerRequest, answered: { at: number; note?: string } | null, now: number): PrayerRequest {
  if (!answered) {
    const { answerNote: _drop, ...rest } = prayer;
    return { ...rest, answeredAt: null, updatedAt: now };
  }
  const note = answered.note?.trim();
  return { ...prayer, answeredAt: prayer.answeredAt ?? answered.at, ...(note ? { answerNote: note } : { answerNote: undefined }), updatedAt: now };
}

export interface EntryItem extends JournalEntry {
  id: string;
}
export interface PrayerItem extends PrayerRequest {
  id: string;
}

/** Entries not deleted, newest first (by the day written). */
export function listEntries(entries: Record<string, JournalEntry> | undefined): EntryItem[] {
  return Object.entries(entries ?? {})
    .filter(([, e]) => e && !e.deleted)
    .map(([id, e]) => ({ ...e, id }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

/**
 * Prayers still being prayed, newest first, and answered ones, most recently answered first.
 * With a category, only the prayers filed under it.
 */
export function listPrayers(
  prayers: Record<string, PrayerRequest> | undefined,
  category?: PrayerCategory | "all"
): { open: PrayerItem[]; answered: PrayerItem[] } {
  const all = Object.entries(prayers ?? {})
    .filter(([, p]) => p && !p.deleted && (!category || category === "all" || p.category === category))
    .map(([id, p]) => ({ ...p, id }));
  return {
    open: all.filter((p) => !p.answeredAt).sort((a, b) => b.createdAt - a.createdAt),
    answered: all.filter((p) => p.answeredAt).sort((a, b) => (b.answeredAt ?? 0) - (a.answeredAt ?? 0)),
  };
}

export type TimelineItem =
  | { kind: "entry"; id: string; at: number; entry: EntryItem }
  | { kind: "prayer"; id: string; at: number; prayer: PrayerItem }
  | { kind: "study"; id: string; at: number; study: StudyListItem };

export type JournalFilter = "all" | "entries" | "prayers" | "studies";

/**
 * Everything in one timeline, newest first. An entry sits on the day it was written, a prayer on
 * the day it was answered (or added, while still praying), a study on the day it was finished.
 * Studies still in progress live on the Study tab, not here.
 */
export function journalTimeline(
  entries: Record<string, JournalEntry> | undefined,
  prayers: Record<string, PrayerRequest> | undefined,
  studies: Record<string, StudyEntry> | undefined,
  filter: JournalFilter = "all"
): TimelineItem[] {
  const out: TimelineItem[] = [];
  if (filter === "all" || filter === "entries") {
    for (const e of listEntries(entries)) out.push({ kind: "entry", id: e.id, at: e.createdAt, entry: e });
  }
  if (filter === "all" || filter === "prayers") {
    const { open, answered } = listPrayers(prayers);
    for (const p of [...open, ...answered]) out.push({ kind: "prayer", id: p.id, at: p.answeredAt ?? p.createdAt, prayer: p });
  }
  if (filter === "all" || filter === "studies") {
    for (const s of listStudies(studies)) if (s.finishedAt) out.push({ kind: "study", id: s.id, at: s.finishedAt, study: s });
  }
  return out.sort((a, b) => b.at - a.at);
}

/** Lower-case words of an item, for search. */
function itemText(item: TimelineItem): string {
  if (item.kind === "entry") return `${item.entry.text} ${item.entry.verse?.reference ?? ""}`;
  if (item.kind === "prayer") return `${item.prayer.text} ${item.prayer.answerNote ?? ""}`;
  const s = item.study;
  return [s.reference, s.scripture, s.observation, s.application, s.prayer, ...Object.values(s.answers ?? {})].join(" ");
}

/** Items whose words contain every word of the query (case and accents aside). */
export function searchTimeline(items: TimelineItem[], query: string): TimelineItem[] {
  const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return items;
  return items.filter((item) => {
    const text = fold(itemText(item));
    return words.every((w) => text.includes(w));
  });
}

export interface TimelineMonth {
  /** "November 2026" */
  label: string;
  items: TimelineItem[];
}

/** Items grouped by month, in the order given. */
export function groupByMonth(items: TimelineItem[]): TimelineMonth[] {
  const out: TimelineMonth[] = [];
  for (const item of items) {
    const label = new Date(item.at).toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const last = out[out.length - 1];
    if (last && last.label === label) last.items.push(item);
    else out.push({ label, items: [item] });
  }
  return out;
}

/** A short first line of what was written, for lists. */
export function itemPreview(item: TimelineItem): string {
  const raw = item.kind === "entry" ? item.entry.text : item.kind === "prayer" ? item.prayer.text : studyPreview(item.study);
  return raw.trim().replace(/\s+/g, " ").slice(0, 160);
}

/** Whole days between two times, counted on the calendar. */
export function daysBetween(from: number, to: number): number {
  const a = new Date(from);
  const b = new Date(to);
  const start = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const end = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.max(0, Math.round((end - start) / 86_400_000));
}

/** "Prayed for 12 days", for an answered prayer. */
export function prayedForLabel(prayer: Pick<PrayerRequest, "createdAt" | "answeredAt">): string {
  const days = daysBetween(prayer.createdAt, prayer.answeredAt ?? Date.now());
  if (days === 0) return "Answered the same day";
  return `Prayed for ${days} ${days === 1 ? "day" : "days"}`;
}

/** Starting lines for a blank entry. A tap puts one at the top. */
export const ENTRY_PROMPTS = [
  "Today I'm thankful for",
  "What I'm learning about God:",
  "On my heart today:",
  "A verse I keep thinking about:",
  "Lord, help me with",
];
