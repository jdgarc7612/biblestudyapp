/**
 * Nudges: the small things a person felt nudged to do (or not do), saved in their own words so
 * they can come back to them and see how it went. Each is a "step" in one record that Live it
 * (steps taken from a passage) will share later; `origin` says where a step came from.
 *
 * Steps are private like the journal: synced to the person's own account only, never logged in
 * activity, never sent to the AI. A deleted one keeps only a small mark (no text), so a sync
 * doesn't bring it back. Plain helpers (no React, no Supabase) so they can be tested.
 */
import type { JournalVerse } from "./journal";

/**
 * open: saved, not looked back on yet. not_yet: looked back on, still to do.
 * acted: they did it. let_go: they let it go (it stays, quietly, in the look back).
 */
export type StepStatus = "open" | "not_yet" | "acted" | "let_go";

export interface WalkStep {
  origin: "nudge";
  /** What they felt nudged to do (or not do), in their own words. */
  text: string;
  status: StepStatus;
  createdAt: number;
  updatedAt: number;
  /** The passage it came with (optional), e.g. the chapter open in Read when it was saved. */
  verse?: JournalVerse;
  /** When to come back to it, or none. */
  remindAt?: number | null;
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

export function withText(step: WalkStep, text: string, now: number): WalkStep {
  return { ...step, text: text.trim(), updatedAt: now };
}

export function withStepVerse(step: WalkStep, verse: JournalVerse | null, now: number): WalkStep {
  const { verse: _drop, ...rest } = step;
  return { ...rest, ...(verse ? { verse } : {}), updatedAt: now };
}

export function withReminder(step: WalkStep, at: number | null, now: number): WalkStep {
  return { ...step, remindAt: at, updatedAt: now };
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
