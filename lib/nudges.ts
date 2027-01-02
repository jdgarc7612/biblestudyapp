/**
 * Nudges: the small things a person felt nudged to do (or not do), saved in their own words so
 * they can come back to them and see how it went. Each is a "step" in one record that Live it
 * (steps taken from a passage) shares; `origin` says where a step came from.
 *
 * Steps are private like the journal: synced to the person's own account only, never logged in
 * activity, never sent to the AI. A deleted one keeps only a small mark (no text), so a sync
 * doesn't bring it back. Plain helpers (no React, no Supabase) so they can be tested.
 */
import type { JournalVerse } from "./journal";
import { isLiveItStepId } from "./nudge-reminders";

/**
 * open: saved, not looked back on yet. not_yet: looked back on, still to do.
 * acted: they did it. let_go: they let it go (it stays, quietly, in the look back).
 */
/** What a nudge is for, in one line. Home's Save a nudge card and Grow's Nudges card share it so they read as one feature. */
export const NUDGE_PURPOSE = "Save what you feel prompted to do (or not do), and come back to it when you’re ready.";

export type StepStatus = "open" | "not_yet" | "acted" | "let_go";

export interface WalkStep {
  origin: "nudge" | "live_it";
  sourceId?: string;
  /** What they felt nudged to do (or not do), in their own words. */
  text: string;
  status: StepStatus;
  createdAt: number;
  updatedAt: number;
  /** The passage it came with (optional), e.g. the chapter open in Read when it was saved. */
  verse?: JournalVerse;
  /** When to come back to it, or none. */
  remindAt?: number | null;
  /**
   * The notification line, when they edited it to differ from `text`. Absent means the
   * notification uses their nudge. Never a note about how it went.
   */
  notifyLine?: string;
  /** How it went, in their words (optional), once they did it. */
  outcomeNote?: string;
  /** When it was marked done or let go. */
  doneAt?: number;
  visibility: "private";
  deleted?: boolean;
}

export interface WalkStepItem extends WalkStep {
  id: string;
}

export function makeStepId(now: number = Date.now()): string {
  return `step-${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function newNudge(text: string, now: number = Date.now(), verse?: JournalVerse): WalkStep {
  return { origin: "nudge", text: text.trim(), status: "open", createdAt: now, updatedAt: now, ...(verse ? { verse } : {}), visibility: "private" };
}

/** Live It uses the same follow-through model, with a fixed passage and no default reminder. */
export function newLiveItStep(sourceId: string, text: string, verse: JournalVerse, now: number): WalkStep {
  return { ...newNudge(text, now, verse), origin: "live_it", sourceId };
}

export function getSavedStep(state: { walkSteps: Record<string, WalkStep>; liveItSteps: Record<string, WalkStep> }, id: string) {
  return state[savedStepKey(id)][id];
}

/** A guest can take their own steps into a new session, but account-owned steps never cross accounts. */
export function scopeLiveItAccount(
  state: { liveItOwnerId: string | null; liveItSteps: Record<string, WalkStep> },
  userId: string | null
) {
  if (state.liveItOwnerId === userId) return null;
  return { liveItOwnerId: userId, liveItSteps: state.liveItOwnerId ? {} : state.liveItSteps };
}

export function savedStepKey(id: string): "liveItSteps" | "walkSteps" {
  return isLiveItStepId(id) ? "liveItSteps" : "walkSteps";
}

export function withText(step: WalkStep, text: string, now: number): WalkStep {
  return { ...step, text: text.trim(), updatedAt: now };
}

export function withStepVerse(step: WalkStep, verse: JournalVerse | null, now: number): WalkStep {
  if (step.origin === "live_it") return step;
  const { verse: _drop, ...rest } = step;
  return { ...rest, ...(verse ? { verse } : {}), updatedAt: now };
}

/**
 * Sets when to come back. A line that differs from the nudge is kept for the notification;
 * the same words, or clearing the time, don't keep a separate line.
 */
export function withReminder(step: WalkStep, at: number | null, now: number, line?: string | null): WalkStep {
  if (at == null) {
    const { notifyLine: _drop, ...rest } = step;
    return { ...rest, remindAt: null, updatedAt: now };
  }
  const next: WalkStep = { ...step, remindAt: at, updatedAt: now };
  if (line === undefined) return next;
  const chosen = (line ?? "").trim().slice(0, 120);
  const base = step.text.trim().slice(0, 120);
  if (!chosen || chosen === base) {
    const { notifyLine: _drop, ...rest } = next;
    return rest;
  }
  return { ...next, notifyLine: chosen };
}

/**
 * The step moved to a status. Done and let go keep the date and clear the reminder; going back to
 * open or not yet clears the date (and, going back to open, how it went).
 */
export function withStatus(step: WalkStep, status: StepStatus, now: number, note?: string): WalkStep {
  const finished = status === "acted" || status === "let_go";
  const { doneAt: _d, outcomeNote: _o, ...rest } = step;
  const trimmed = note?.trim();
  return {
    ...rest,
    status,
    ...(finished ? { doneAt: now, remindAt: null } : {}),
    ...(status === "acted" && (trimmed || step.outcomeNote) ? { outcomeNote: trimmed || step.outcomeNote } : {}),
    updatedAt: now,
  };
}

export function withOutcome(step: WalkStep, note: string, now: number): WalkStep {
  const { outcomeNote: _drop, ...rest } = step;
  const trimmed = note.trim();
  return { ...rest, ...(trimmed ? { outcomeNote: trimmed } : {}), updatedAt: now };
}

export function deletedStep(step: WalkStep, now: number): WalkStep {
  return { origin: step.origin, text: "", status: "open", createdAt: step.createdAt, updatedAt: now, visibility: "private", deleted: true };
}

export function isFinished(step: Pick<WalkStep, "status">): boolean {
  return step.status === "acted" || step.status === "let_go";
}

/**
 * Steps still to do (due ones first, then newest) and the look back at finished ones, most
 * recently finished first.
 */
export function listSteps(steps: Record<string, WalkStep> | undefined, now: number = Date.now()): { open: WalkStepItem[]; done: WalkStepItem[] } {
  const all = Object.entries(steps ?? {})
    .filter(([, s]) => s && !s.deleted)
    .map(([id, s]) => ({ ...s, id }));
  const due = (s: WalkStep) => (s.remindAt && s.remindAt <= now ? 1 : 0);
  return {
    open: all.filter((s) => !isFinished(s)).sort((a, b) => due(b) - due(a) || b.createdAt - a.createdAt),
    done: all.filter(isFinished).sort((a, b) => (b.doneAt ?? b.updatedAt) - (a.doneAt ?? a.updatedAt)),
  };
}

/** The step whose reminder has come, earliest first, for the card on Home; null when none. */
export function dueStep(steps: Record<string, WalkStep> | undefined, now: number = Date.now()): WalkStepItem | null {
  let best: WalkStepItem | null = null;
  for (const [id, s] of Object.entries(steps ?? {})) {
    if (!s || s.deleted || isFinished(s) || !s.remindAt || s.remindAt > now) continue;
    if (!best || s.remindAt < (best.remindAt ?? 0)) best = { ...s, id };
  }
  return best;
}

/** The times of day a reminder can be set for. */
export const REMINDER_TIMES = [
  { id: "morning", label: "Morning", hour: 8 },
  { id: "midday", label: "Midday", hour: 12 },
  { id: "afternoon", label: "Afternoon", hour: 15 },
  { id: "evening", label: "Evening", hour: 18 },
] as const;

export type ReminderTime = (typeof REMINDER_TIMES)[number]["id"];

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The next 7 days to pick from: Today, Tomorrow, then weekday names. */
export function reminderDays(now: number = Date.now()): { offset: number; label: string }[] {
  const today = new Date(now);
  return Array.from({ length: 7 }, (_, offset) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
    return { offset, label: offset === 0 ? "Today" : offset === 1 ? "Tomorrow" : WEEKDAYS[d.getDay()] };
  });
}

/** The moment for a day (0 = today) and a time of day, in the person's own time zone. */
export function reminderAt(offset: number, time: ReminderTime, now: number = Date.now()): number {
  const d = new Date(now);
  const hour = REMINDER_TIMES.find((t) => t.id === time)?.hour ?? 8;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset, hour).getTime();
}

function hourLabel(h: number): string {
  return `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`;
}

const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** How many open nudges (saved, not done and not let go) a person has. */
export function openNudgeCount(steps: Record<string, WalkStep> | undefined): number {
  let count = 0;
  for (const step of Object.values(steps ?? {})) {
    if (step && !step.deleted && !isFinished(step)) count += 1;
  }
  return count;
}

/** When they last saved a nudge, including ones later finished or deleted. Null if they never have. */
export function lastNudgeSavedAt(steps: Record<string, WalkStep> | undefined): number | null {
  let latest: number | null = null;
  for (const step of Object.values(steps ?? {})) {
    if (!step || typeof step.createdAt !== "number") continue;
    if (latest === null || step.createdAt > latest) latest = step.createdAt;
  }
  return latest;
}

/** Seven days, for the nudge tip and for "hasn't saved one in a while". */
export const NUDGE_TIP_GAP_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Whether the icon tip is allowed. Never during the first-run goal question, never while a nudge
 * is still open, never within a week of saving one or of the tip last showing. `legacyTipSeen` is
 * the old one-time tip: until a date is stored for it, the new tip waits.
 */
export function nudgeTipEligible(input: {
  now: number;
  onboardingDone: boolean;
  openCount: number;
  lastSavedAt: number | null;
  lastShownAt: number | null;
  legacyTipSeen?: boolean;
}): boolean {
  if (!input.onboardingDone) return false;
  if (input.openCount > 0) return false;
  if (input.legacyTipSeen && input.lastShownAt == null) return false;
  if (input.lastSavedAt != null && input.now - input.lastSavedAt < NUDGE_TIP_GAP_MS) return false;
  if (input.lastShownAt != null && input.now - input.lastShownAt < NUDGE_TIP_GAP_MS) return false;
  return true;
}

const HOME_NUDGE_PREVIEW = 3;

/**
 * The Home card. A nudge whose time has come takes the whole card ("How did it go?"). Otherwise
 * a few of their own open nudges, or a short invitation to save one.
 */
export type HomeNudgeCard =
  | { kind: "prompt" }
  | { kind: "list"; items: WalkStepItem[]; total: number }
  | { kind: "check-in"; step: WalkStepItem };

export function homeNudgeCard(steps: Record<string, WalkStep> | undefined, now: number = Date.now()): HomeNudgeCard {
  const due = dueStep(steps, now);
  if (due) return { kind: "check-in", step: due };
  const { open } = listSteps(steps, now);
  if (open.length === 0) return { kind: "prompt" };
  return { kind: "list", items: open.slice(0, HOME_NUDGE_PREVIEW), total: open.length };
}

export type NudgeTipPlace = "home" | "read" | "grow";

/**
 * Whether to open the icon tip, and the date to store if it opens. Home's empty card already says
 * "Felt a nudge? Save it.", so the tip stays off Home then and `recordShownAt` is null: hiding it
 * does not use up the week. Read and Grow still follow `nudgeTipEligible`.
 */
export function nudgeTipDecision(input: {
  place: NudgeTipPlace;
  eligible: boolean;
  homeCard: HomeNudgeCard["kind"];
  now: number;
}): { show: boolean; recordShownAt: number | null } {
  const blockedByEmptyHomeCard = input.place === "home" && input.homeCard === "prompt";
  const show = input.eligible && !blockedByEmptyHomeCard;
  return { show, recordShownAt: show ? input.now : null };
}

/** A chosen calendar day and clock time, in the person's own time zone. Month is 0–11. */
export interface ReminderClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

export function clockFromDate(at: number): ReminderClock {
  const d = new Date(at);
  return { year: d.getFullYear(), month: d.getMonth(), day: d.getDate(), hour: d.getHours(), minute: d.getMinutes() };
}

/** Tomorrow at 8:00, so the picker opens on a time that hasn't passed. */
export function defaultReminderClock(now: number = Date.now()): ReminderClock {
  const d = new Date(now);
  return clockFromDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 8, 0, 0, 0).getTime());
}

export function dateFromClock(clock: ReminderClock): number {
  return new Date(clock.year, clock.month, clock.day, clock.hour, clock.minute, 0, 0).getTime();
}

/** Sunday-first cells for one month. Nulls pad the first and last week. */
export function monthGrid(year: number, month: number): (number | null)[] {
  const first = new Date(year, month, 1).getDay();
  const count = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = Array.from({ length: first }, () => null);
  for (let day = 1; day <= count; day += 1) cells.push(day);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function monthTitle(year: number, month: number): string {
  return `${MONTHS_LONG[month]} ${year}`;
}

export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const d = new Date(year, month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

/** Current month through a year ahead. Earlier months, and anything further, stay put. */
export function canShiftMonth(year: number, month: number, delta: number, now: number = Date.now()): boolean {
  const n = new Date(now);
  const current = n.getFullYear() * 12 + n.getMonth();
  const target = year * 12 + month + delta;
  return target >= current && target <= current + 12;
}

export function dayIsPast(year: number, month: number, day: number, now: number = Date.now()): boolean {
  const n = new Date(now);
  const today = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
  return new Date(year, month, day).getTime() < today;
}

/** Keep the day when the month changes (March 31 becomes April 30). */
export function clampClockDay(clock: ReminderClock): ReminderClock {
  const last = new Date(clock.year, clock.month + 1, 0).getDate();
  return clock.day > last ? { ...clock, day: last } : clock;
}

/** "Today at 6 PM", "Tomorrow at 8 AM", "Friday at 12 PM", or "Dec 14 at 8 AM". */
export function whenLabel(at: number, now: number = Date.now()): string {
  const d = new Date(at);
  const n = new Date(now);
  const days = Math.round(
    (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())) / 86_400_000
  );
  const time = d.getMinutes() ? `${hourLabel(d.getHours()).split(" ")[0]}:${String(d.getMinutes()).padStart(2, "0")} ${d.getHours() < 12 ? "AM" : "PM"}` : hourLabel(d.getHours());
  const day = days === 0 ? "Today" : days === 1 ? "Tomorrow" : days > 1 && days < 7 ? WEEKDAYS[d.getDay()] : `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  return `${day} at ${time}`;
}
