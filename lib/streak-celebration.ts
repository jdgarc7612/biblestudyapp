import { daysBetweenLocalDates } from "./date";
import type { StreakKind } from "./rewards";

export type StreakAdvance = { day: string; count: number };
export type PendingStreakCelebrations = Partial<Record<StreakKind, StreakAdvance>>;

export interface StreakCelebrations {
  ownerId: string | null;
  pending: PendingStreakCelebrations;
}

export const EMPTY_STREAK_CELEBRATIONS: StreakCelebrations = { ownerId: null, pending: {} };

/** Account changes never carry pending UI feedback to the next account. */
export function scopeStreakCelebrations(state: StreakCelebrations, ownerId: string | null): StreakCelebrations {
  return state.ownerId === ownerId ? state : { ownerId, pending: {} };
}

/** Only locally earned days call this. The latest earned day replaces unseen feedback for that kind. */
export function queueStreakCelebration(state: StreakCelebrations, kind: StreakKind, event: StreakAdvance): StreakCelebrations {
  return { ...state, pending: { ...state.pending, [kind]: event } };
}

export function activeStreakCelebrations(
  state: StreakCelebrations, ownerId: string | null, today: string,
  progress: Record<StreakKind, { lastDay: string | null; count: number }>,
): PendingStreakCelebrations {
  if (state.ownerId !== ownerId) return {};
  const ready: PendingStreakCelebrations = {};
  for (const kind of ["read", "memory"] as const) {
    const item = state.pending[kind];
    const { lastDay, count } = progress[kind];
    if (!item || item.day !== lastDay || item.count !== count) continue;
    const gap = daysBetweenLocalDates(item.day, today);
    // The same window as the visible streak. No flashing old history after a streak ends.
    if (gap === 0 || gap === 1) ready[kind] = item;
  }
  return ready;
}
