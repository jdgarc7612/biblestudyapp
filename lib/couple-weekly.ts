import type { PlanProgress, PlanAnswer } from "../store/useAppStore";
import type { Person } from "./together";

export const COUPLE_PLAN_ID = "rooted-together";
const PREFIX = "private-weekly-commitment/";
export const weeklyCommitmentId = (planId: string, week: number) => `${PREFIX}${planId}/${week}`;

/** Keep private commitments in the existing private, synced answer map, outside visible
 * discussion-question ordinals. On account handover never carry an old account's commitments. */
export function scopeWeeklyCommitments(answers: Record<string, PlanAnswer>, previousOwner: string | null, nextOwner: string | null) {
  if (!previousOwner || previousOwner === nextOwner) return answers;
  return Object.fromEntries(Object.entries(answers).filter(([id]) => !id.startsWith(PREFIX)));
}

/** Explicit private save, with a tombstone for cross-device clearing. No activity event. */
export function updatePrivateCommitment(answers: Record<string, PlanAnswer>, planId: string, week: number, text: string, now: number) {
  const id = weeklyCommitmentId(planId, week);
  const trimmed = text.trim().slice(0, 500);
  if ((answers[id]?.text ?? "") === trimmed) return answers;
  return { ...answers, [id]: { text: trimmed, updatedAt: now, visibility: "private" as const } };
}

export interface PairWeek {
  week: number;
  done: boolean;
  done_revision: number;
  done_at: string | null;
  commitment: string | null;
  commitment_revision: number;
}
export interface PairState {
  id: string;
  status: "pending" | "linked";
  is_inviter: boolean;
  partner: Person;
  weeks: PairWeek[];
}
export interface PairMutation {
  status: "ok" | "conflict";
  state: PairState;
}
export const emptyPairWeek = (week: number): PairWeek => ({ week, done: false, done_revision: 0, done_at: null, commitment: null, commitment_revision: 0 });
export const pairWeek = (pair: PairState | null, week: number) => pair?.weeks.find((w) => w.week === week) ?? emptyPairWeek(week);

/** Canonical pair progress is a display projection only: never write it into private PlanProgress. */
export function pairProgress(pair: PairState | null, today: string, localDate: (date: Date) => string): PlanProgress | undefined {
  if (pair?.status !== "linked") return undefined;
  const done: Record<number, string> = {};
  let updatedAt = 0;
  for (const w of pair.weeks) {
    const timestamp = w.done_at ? Date.parse(w.done_at) : NaN;
    if (!w.done || !Number.isFinite(timestamp) || !Number.isInteger(w.week) || w.week < 1 || w.week > 52) continue;
    done[w.week] = localDate(new Date(timestamp));
    updatedAt = Math.max(updatedAt, timestamp);
  }
  return { startedOn: Object.values(done).sort()[0] ?? today, done, updatedAt };
}
