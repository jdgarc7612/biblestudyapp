import { daysBetweenLocalDates, localDateString } from "./date";

export type StreakKind = "read" | "memory";

/** Seconds a chapter or passage stays open before it counts as read for the day. */
export const READ_ENGAGEMENT_SECONDS = 20;

export const DAILY_SESSION_TOKENS = 5;
export const PERFECT_RECALL_BONUS = 5;
export const ONBOARDING_BONUS = 10;
export const REFERRAL_BONUS = 25;
/** One extra Ask AI question for the day, at most one a day (the account enforces it). */
export const EXTRA_QUESTION_COST = 50;
export const DAILY_ROUTINE_TOKEN_CAP = 20;

export const STREAK_MILESTONES: Record<number, number> = {
  7: 20,
  30: 50,
  100: 150,
};

export interface StreakFields {
  current: number;
  longest: number;
  lastDate: string | null;
}

/** A streak that ended the day you came back, kept for that day so you can restore it. */
export interface StreakBreak {
  streak: number;
  missed: number;
  date: string;
}

export interface StreakUpdateResult extends StreakFields {
  isNewDay: boolean;
  /** Set when today's activity started the streak over after a gap you can still restore. */
  broke: StreakBreak | null;
}

/** Restore streak: a streak of at least 7 days, after 1 or 2 missed days, at 25 tokens a missed day. */
export const RESTORE_MIN_STREAK = 7;
export const RESTORE_MAX_MISSED = 2;
export const RESTORE_COST_PER_DAY = 25;

export function addDaysToLocalDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() + days);
  return localDateString(d);
}

/** Missed days between the last logged day and today, when a restore could still cover them. */
function restorableMissed(current: number, lastDate: string | null, today: string): number | null {
  if (!lastDate || current < RESTORE_MIN_STREAK) return null;
  const missed = daysBetweenLocalDates(lastDate, today) - 1;
  return missed >= 1 && missed <= RESTORE_MAX_MISSED ? missed : null;
}

export function updateStreakForToday(fields: StreakFields, today: string): StreakUpdateResult {
  if (fields.lastDate === today) return { ...fields, isNewDay: false, broke: null };

  let current: number;
  let broke: StreakBreak | null = null;
  if (fields.lastDate === null) {
    current = 1;
  } else if (daysBetweenLocalDates(fields.lastDate, today) === 1) {
    current = fields.current + 1;
  } else {
    current = 1;
    const missed = restorableMissed(fields.current, fields.lastDate, today);
    if (missed !== null) broke = { streak: fields.current, missed, date: today };
  }

  return { current, longest: Math.max(fields.longest, current), lastDate: today, isNewDay: true, broke };
}

export interface RestoreOffer {
  streak: number;
  missed: number;
  cost: number;
}

/**
 * The restore on offer today, if any. Before you do anything today it comes from the gap since
 * your last day; once today's activity has started the streak over, from the break it recorded.
 * It lasts until midnight.
 */
export function restoreOffer(
  fields: { current: number; lastDate: string | null },
  brk: StreakBreak | null | undefined,
  today: string
): RestoreOffer | null {
  if (brk && brk.date === today && fields.lastDate === today && fields.current < brk.streak) {
    return { streak: brk.streak, missed: brk.missed, cost: brk.missed * RESTORE_COST_PER_DAY };
  }
  const missed = restorableMissed(fields.current, fields.lastDate, today);
  return missed === null ? null : { streak: fields.current, missed, cost: missed * RESTORE_COST_PER_DAY };
}

/** The streak once restored. If you already logged today, today counts as the next day of it. */
export function restoredStreak(
  fields: { current: number; lastDate: string | null },
  offer: RestoreOffer,
  today: string
): { current: number; lastDate: string } {
  if (fields.lastDate === today) return { current: offer.streak + 1, lastDate: today };
  return { current: offer.streak, lastDate: addDaysToLocalDate(today, -1) };
}

/**
 * The streak to keep when two copies (two devices, or a device and the account) disagree.
 * The copy that logged a day most recently is the base. If the other copy's run of days ends
 * right before (or inside) that copy's run, the two runs are one unbroken streak, so they add up:
 * a fresh browser that logs today at 1 doesn't wipe out the 11 days the account had through yesterday.
 */
export function combineStreaks(
  a: { current: number; lastDate: string | null },
  b: { current: number; lastDate: string | null }
): number {
  const da = a.lastDate ?? "";
  const db = b.lastDate ?? "";
  if (da === db) return Math.max(a.current ?? 0, b.current ?? 0);
  const [later, earlier] = da > db ? [a, b] : [b, a];
  const base = later.current ?? 0;
  if (!earlier.lastDate || !later.lastDate || base < 1) return base;
  const gap = daysBetweenLocalDates(earlier.lastDate, later.lastDate);
  return gap <= base ? Math.max(base, (earlier.current ?? 0) + gap) : base;
}
