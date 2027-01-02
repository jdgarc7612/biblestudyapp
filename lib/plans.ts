import { STUDY_PLANS, type PlanDay, type PlanReading, type StudyPlan } from "../data/study/plans";
import type { PlanAnswer, PlanProgress } from "../store/useAppStore";
import { isWeeklyPlan } from "../data/study/weekly-plan";
import { daysBetweenLocalDates } from "./date";
import { chapterTitle, formatReference, getBook } from "./bible";

export type { PlanDay, PlanReading, StudyPlan };
export { STUDY_PLANS, isWeeklyPlan };
export type { WeeklyStudyPlan, WeeklyStudyWeek, DailyConnection } from "../data/study/weekly-plan";

/** User-visible labels only; persisted progress keys remain unchanged. */
export function planUnit(plan: StudyPlan | undefined): "day" | "week" {
  return isWeeklyPlan(plan) ? "week" : "day";
}

export function planUnitTitle(plan: StudyPlan | undefined): "Day" | "Week" {
  return isWeeklyPlan(plan) ? "Week" : "Day";
}

export function planLengthLabel(plan: StudyPlan) {
  const total = plan.days.length;
  const unit = planUnit(plan);
  return `${total} ${unit}${total === 1 ? "" : "s"}`;
}

const PLANS_BY_ID = new Map(STUDY_PLANS.map((p) => [p.id, p]));

export function getPlan(id: string | null | undefined): StudyPlan | undefined {
  return id ? PLANS_BY_ID.get(id) : undefined;
}

/** A day's readings with whole chapters in a row joined up: Genesis 1 and 2 become "Genesis 1–2". */
export interface ReadingGroup {
  label: string;
  /** Where "Read" opens: the group's first chapter (or its verses). */
  first: PlanReading;
  /** The group's last reading (the same as `first` for one chapter or a verse range). */
  last: PlanReading;
}

export function groupReadings(readings: PlanReading[]): ReadingGroup[] {
  const groups: { first: PlanReading; last: PlanReading }[] = [];
  for (const r of readings) {
    const prev = groups[groups.length - 1];
    if (prev && r.start == null && prev.last.start == null && prev.last.book === r.book && r.chapter === prev.last.chapter + 1) {
      prev.last = r;
    } else groups.push({ first: r, last: r });
  }
  return groups.map(({ first, last }) => {
    const book = getBook(first.book);
    const label =
      book && first !== last ? `${book.name} ${first.chapter}–${last.chapter}` : readingLabel(first);
    return { label, first, last };
  });
}

/** Where you are in a plan day's readings while reading chapter `chapter` of `book` in the Bible. */
export interface PlanDayFlow {
  plan: StudyPlan;
  day: number;
  /** 0-based index of the reading you're in, and how many the day has. */
  index: number;
  count: number;
  /** True while the reading goes on into the next chapter (Genesis 3 of "Genesis 3–4"). */
  continues: boolean;
  /** The day's next reading, or null after the last one. */
  next: ReadingGroup | null;
}

export function planDayFlow(planId: string | undefined, day: number, book: string, chapter: number): PlanDayFlow | null {
  const plan = getPlan(planId);
  const info = plan?.days[day - 1];
  if (!plan || !info) return null;
  const groups = groupReadings(info.readings);
  const index = groups.findIndex((g) => g.first.book === book && chapter >= g.first.chapter && chapter <= g.last.chapter);
  if (index < 0) return null;
  return {
    plan,
    day,
    index,
    count: groups.length,
    continues: chapter < groups[index].last.chapter,
    next: groups[index + 1] ?? null,
  };
}

/** Route params that open a plan reading in the Bible, keeping the plan day so it can move on to the next reading. */
export function planReadingParams(r: PlanReading, planId: string, day: number) {
  return {
    book: r.book,
    chapter: String(r.chapter),
    ...(r.start != null && r.start > 1 ? { at: String(r.start) } : {}),
    plan: planId,
    pd: String(day),
  };
}

/** "John 3:1-21", "Psalm 23", "Romans 9–11" or "Genesis 1–2; Matthew 1; Psalm 1". */
export function readingsLabel(readings: PlanReading[]): string {
  if (!readings.length || !getBook(readings[0].book)) return "";
  return groupReadings(readings)
    .map((g) => g.label)
    .join("; ");
}

export function readingLabel(r: PlanReading): string {
  const book = getBook(r.book);
  if (!book) return "";
  return r.start == null ? chapterTitle(book.name, r.chapter) : formatReference(book.name, r.chapter, r.start, r.end ?? r.start);
}

/** The date (YYYY-MM-DD) a dated plan's day falls on, or null for plans that aren't dated. */
export function dayDate(plan: StudyPlan, day: number): string | null {
  if (!plan.startDate) return null;
  const [y, m, d] = plan.startDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + day - 1)).toISOString().slice(0, 10);
}

/** How many of a dated plan's days have come by `today` (0 before it starts), else null. */
export function daysDue(plan: StudyPlan, today: string): number | null {
  if (!plan.startDate) return null;
  const [y, m, d] = plan.startDate.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  const diff = Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(y, m - 1, d)) / 86_400_000) + 1;
  return Math.max(0, Math.min(plan.days.length, diff));
}

/** Where to watch or listen to a plan day's podcast episode: YouTube first, then the show pages. */
export function episodeLinks(plan: StudyPlan, day: number): { label: string; url: string }[] {
  const p = plan.podcast;
  if (!p) return [];
  const out = [{ label: "YouTube", url: `${p.youtube}/search?query=${encodeURIComponent(`Day ${day}`)}` }];
  if (p.spotify) out.push({ label: "Spotify", url: p.spotify });
  if (p.apple) out.push({ label: "Apple Podcasts", url: p.apple });
  return out;
}

/** The plan day that falls on `today` for a dated plan (1-based), or null. */
export function todaysDay(plan: StudyPlan, today: string): number | null {
  const due = daysDue(plan, today);
  if (due === null || due === 0 || dayDate(plan, due) !== today) return null;
  return due;
}

/** Days done, as day numbers from 1. */
export function doneDays(progress: PlanProgress | undefined): number[] {
  return progress ? Object.keys(progress.done).map(Number).sort((a, b) => a - b) : [];
}

/** The first day not yet done (1-based), or null once every day is done. */
export function nextDay(plan: StudyPlan, progress: PlanProgress | undefined): number | null {
  for (let d = 1; d <= plan.days.length; d++) if (!progress?.done[d]) return d;
  return null;
}

/** True when a day of this plan was marked done on `today`. */
export function finishedADayOn(progress: PlanProgress | undefined, today: string) {
  return !!progress && Object.values(progress.done).includes(today);
}

/** The key for an answer: "romans-7-days/3/1" (day and question count from 1). */
export function planAnswerId(planId: string, day: number, question: number) {
  return `${planId}/${day}/${question}`;
}

export interface PlanAnswerEntry {
  id: string;
  plan: StudyPlan;
  day: number;
  question: string;
  text: string;
  updatedAt: number;
  /** The day's first reading, for sorting with verse notes in Bible order. */
  reading: PlanReading;
}

/** Every answer with text, newest first. */
export function listPlanAnswers(answers: Record<string, PlanAnswer>): PlanAnswerEntry[] {
  const out: PlanAnswerEntry[] = [];
  for (const [id, answer] of Object.entries(answers)) {
    if (!answer.text) continue;
    const [planId, dayStr, qStr] = id.split("/");
    const plan = getPlan(planId);
    const day = plan?.days[Number(dayStr) - 1];
    const question = day?.questions[Number(qStr) - 1];
    if (!plan || !day || !question) continue;
    out.push({ id, plan, day: Number(dayStr), question, text: answer.text, updatedAt: answer.updatedAt, reading: day.readings[0] });
  }
  return out.sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * One new day per calendar day: a day can be opened once it's done (to reread and edit answers),
 * and the next day opens unless a day was already finished today. Missed days don't count
 * against anyone; the next day just waits. Dated plans open each day on its own date instead.
 */
export function isDayOpen(plan: StudyPlan, progress: PlanProgress | undefined, day: number, today: string) {
  // Weekly studies are entirely self-paced. A missed week never creates a backlog or lock.
  if (isWeeklyPlan(plan)) return Number.isInteger(day) && day >= 1 && day <= plan.days.length;
  if (progress?.done[day]) return true;
  // A dated plan (a Bible in a year) opens each day on its date, and missed days stay open to catch up.
  const due = daysDue(plan, today);
  if (due !== null) return day <= due;
  return day === nextDay(plan, progress) && !finishedADayOn(progress, today);
}

/**
 * Suggest a daily conversation without storing a separate schedule or scoring participation.
 * After a weekly session is marked done, its conversations remain relevant for six following conversation days (the weekly study itself is the seventh day).
 * On the study day the first conversation can be previewed, not completed or required. Thereafter the next unread week is suggested. Users can browse every session freely.
 */
export function weeklyConnectionSuggestion(
  plan: StudyPlan,
  progress: PlanProgress | undefined,
  today: string,
): { week: number; day: number } | null {
  if (!isWeeklyPlan(plan) || !plan.days.length) return null;
  const next = nextDay(plan, progress);
  const mostRecent = Object.entries(progress?.done ?? {})
    .map(([n, date]) => ({ week: Number(n), date }))
    .filter(({ week, date }) => Number.isInteger(week) && week >= 1 && week <= plan.days.length && date <= today && Number.isFinite(daysBetweenLocalDates(date, today)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.week - a.week)[0];
  if (mostRecent) {
    const elapsed = daysBetweenLocalDates(mostRecent.date, today);
    if (elapsed < 7 || next === null) return { week: mostRecent.week, day: Math.max(1, Math.min(6, elapsed)) };
    return { week: next, day: 1 };
  }
  const elapsed = progress ? daysBetweenLocalDates(progress.startedOn, today) : 0;
  return { week: next ?? 1, day: (Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0) % 6 + 1 };
}
