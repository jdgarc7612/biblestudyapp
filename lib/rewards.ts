import { daysBetweenLocalDates } from "./date";

export type StreakKind = "read" | "memory";

/** Seconds a chapter or passage stays open before it counts as read for the day. */
export const READ_ENGAGEMENT_SECONDS = 20;

export const DAILY_SESSION_TOKENS = 5;
export const PERFECT_RECALL_BONUS = 5;
export const ONBOARDING_BONUS = 10;
export const REFERRAL_BONUS = 25;
export const STREAK_FREEZE_COST = 25;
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
  freezesAvailable: number;
}

export interface StreakUpdateResult extends StreakFields {
  isNewDay: boolean;
  freezeConsumed: boolean;
}

/**
 * A missed single day is forgiven if a freeze is available (freezes don't
 * cover multi-day gaps — that's a full reset, same as having no freeze).
 */
export function updateStreakForToday(fields: StreakFields, today: string): StreakUpdateResult {
  if (fields.lastDate === today) {
    return { ...fields, isNewDay: false, freezeConsumed: false };
  }

  let current: number;
  let freezesAvailable = fields.freezesAvailable;
  let freezeConsumed = false;

  if (fields.lastDate === null) {
    current = 1;
  } else {
    const gap = daysBetweenLocalDates(fields.lastDate, today);
    if (gap === 1) {
      current = fields.current + 1;
    } else if (gap === 2 && freezesAvailable > 0) {
      current = fields.current + 1;
      freezesAvailable -= 1;
      freezeConsumed = true;
    } else {
      current = 1;
    }
  }

  return {
    current,
    longest: Math.max(fields.longest, current),
    lastDate: today,
    freezesAvailable,
    isNewDay: true,
    freezeConsumed,
  };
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
