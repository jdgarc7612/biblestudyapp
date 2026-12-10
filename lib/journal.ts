/**
 * The Journal: a private place to write, pray and look back. Three things share one timeline:
 * - entries: free writing, dated, optionally tied to a verse or passage;
 * - prayers: requests added and later marked answered (or answered differently), with the date and
 *   a note on how. A prayer can keep the passage it was prayed from, and comes back for a check-in
 *   at 1 week, 1 month and 3 months;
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
  /** Answered, but not the way it was asked (a no, a wait, something else). */
  answeredDifferently?: boolean;
  /** The passage it was prayed from (optional), e.g. from Listen and pray. */
  verse?: JournalVerse;
  /** What stood out in that passage, in the person's words (optional). */
  heard?: string;
  /** When it was last checked on and is still being prayed. */
  checkedAt?: number;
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

export function newPrayer(
  text: string,
  now: number = Date.now(),
  category?: PrayerCategory | null,
  from?: { verse?: JournalVerse; heard?: string }
): PrayerRequest {
  const heard = from?.heard?.trim();
  return {
    text: text.trim(),
    createdAt: now,
    updatedAt: now,
    answeredAt: null,
    ...(category ? { category } : {}),
    ...(from?.verse ? { verse: from.verse } : {}),
    ...(heard ? { heard } : {}),
    visibility: "private",
  };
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

/**
 * The prayer marked answered (keeping the first answered date) or, with null, back to praying.
 * `differently` marks an answer that wasn't the one asked for; left out, it stays as it was.
 */
export function withAnswer(
  prayer: PrayerRequest,
  answered: { at: number; note?: string; differently?: boolean } | null,
  now: number
): PrayerRequest {
  if (!answered) {
    const { answerNote: _drop, answeredDifferently: _drop2, ...rest } = prayer;
    return { ...rest, answeredAt: null, checkedAt: now, updatedAt: now };
  }
  const { answerNote: _note, answeredDifferently: _diff, ...rest } = prayer;
  const note = answered.note?.trim();
  const differently = answered.differently ?? prayer.answeredDifferently;
  return {
    ...rest,
    answeredAt: prayer.answeredAt ?? answered.at,
    ...(note ? { answerNote: note } : {}),
    ...(differently ? { answeredDifferently: true } : {}),
    updatedAt: now,
  };
}

/** The prayer tied to a passage or, with null, to none (what stood out in it goes too). */
export function withVerse(prayer: PrayerRequest, verse: JournalVerse | null, now: number): PrayerRequest {
  const { verse: _v, heard: _h, ...rest } = prayer;
  return { ...rest, ...(verse ? { verse, ...(prayer.heard && sameVerse(prayer.verse, verse) ? { heard: prayer.heard } : {}) } : {}), updatedAt: now };
}

function sameVerse(a: JournalVerse | undefined, b: JournalVerse): boolean {
  return !!a && a.book === b.book && a.chapter === b.chapter && a.start === b.start && a.end === b.end;
}

/** The prayer checked on today and still being prayed: its check-in clock starts again. */
export function withCheckIn(prayer: PrayerRequest, now: number): PrayerRequest {
  return { ...prayer, checkedAt: now, updatedAt: now };
}

/** When a prayer comes back for a check-in: days after it was added. */
export const CHECK_INS = [
  { days: 7, label: "A week ago" },
  { days: 30, label: "A month ago" },
  { days: 90, label: "Three months ago" },
] as const;

/**
 * The check-in a prayer is due for, or null. It's due once a milestone has passed since it was
 * added and it hasn't been checked on since. After 3 months it comes back every 3 months.
 */
export function checkInDue(prayer: PrayerRequest, now: number): { label: string; days: number } | null {
  if (prayer.deleted || prayer.answeredAt) return null;
  const age = daysBetween(prayer.createdAt, now);
  const last = prayer.checkedAt ?? prayer.createdAt;
  const sinceLast = daysBetween(last, now);
  let due: { label: string; days: number } | null = null;
  for (const c of CHECK_INS) if (age >= c.days && daysBetween(prayer.createdAt, last) < c.days) due = { label: c.label, days: c.days };
  if (!due && age >= 90 && sinceLast >= 90) due = { label: `${Math.floor(age / 30)} months ago`, days: age };
  return due;
}

/**
 * The one prayer to check on today, oldest first, or null. At most one a day: none comes once a
 * prayer has been checked on or answered today, so older prayers don't all ask at once.
 */
export function nextCheckIn(prayers: Record<string, PrayerRequest> | undefined, now: number = Date.now()): (PrayerItem & { label: string }) | null {
  const all = Object.entries(prayers ?? {}).filter(([, p]) => p && !p.deleted);
  const touchedToday = all.some(([, p]) => [p.checkedAt, p.answeredAt].some((t) => t != null && t <= now && daysBetween(t, now) === 0));
  if (touchedToday) return null;
  let best: (PrayerItem & { label: string }) | null = null;
  for (const [id, p] of all) {
    const due = checkInDue(p, now);
    if (due && (!best || p.createdAt < best.createdAt)) best = { ...p, id, label: due.label };
  }
  return best;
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
 * Studies still in progress live under Grow > Studies, not here.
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
  if (item.kind === "prayer") return `${item.prayer.text} ${item.prayer.answerNote ?? ""} ${item.prayer.heard ?? ""} ${item.prayer.verse?.reference ?? ""}`;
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

/** Home copy uses when the prayer was recorded, not when the check-in first fell due. */
export function prayerCheckInContext(createdAt: number, now: number): string {
  const days = daysBetween(createdAt, now);
  if (days === 7) return "You prayed about this a week ago";
  if (days > 7 && days < 14) return `You prayed about this ${days} days ago`;
  const date = new Date(createdAt);
  const options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };
  if (date.getFullYear() !== new Date(now).getFullYear()) options.year = "numeric";
  return `First prayed on ${date.toLocaleDateString(undefined, options)}`;
}

/** "Prayed for 12 days", for an answered prayer. */
export function prayedForLabel(prayer: Pick<PrayerRequest, "createdAt" | "answeredAt">): string {
  const days = daysBetween(prayer.createdAt, prayer.answeredAt ?? Date.now());
  if (days === 0) return "Answered the same day";
  return `Prayed for ${days} ${days === 1 ? "day" : "days"}`;
}

/** "3 weeks", "2 months": how long a prayer was prayed, for the look back at answered prayers. */
export function prayedForShort(prayer: Pick<PrayerRequest, "createdAt" | "answeredAt">): string {
  const days = daysBetween(prayer.createdAt, prayer.answeredAt ?? Date.now());
  if (days === 0) return "same day";
  if (days < 14) return `${days} ${days === 1 ? "day" : "days"}`;
  if (days < 60) return `${Math.round(days / 7)} weeks`;
  if (days < 730) return `${Math.round(days / 30)} months`;
  return `${Math.round(days / 365)} years`;
}

/**
 * Answered prayers grouped by the month they were answered, newest first: the look back at how
 * God has answered ("Thus far the LORD has helped us", 1 Samuel 7:12).
 */
export function answeredByMonth(answered: PrayerItem[]): { label: string; prayers: PrayerItem[] }[] {
  const out: { label: string; prayers: PrayerItem[] }[] = [];
  for (const p of answered) {
    if (!p.answeredAt) continue;
    const label = new Date(p.answeredAt!).toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const last = out[out.length - 1];
    if (last && last.label === label) last.prayers.push(p);
    else out.push({ label, prayers: [p] });
  }
  return out;
}

/** Starting lines for a blank entry. A tap puts one at the top. */
export const ENTRY_PROMPTS = [
  "Today I'm thankful for",
  "What I'm learning about God:",
  "On my heart today:",
  "A verse I keep thinking about:",
  "Lord, help me with",
];
