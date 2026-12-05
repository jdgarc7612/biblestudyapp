import type { Grade } from "./srs";

export interface SessionRecap {
  counts: Record<Grade, number>;
  /** Graded Good or Easy. */
  solid: number;
  total: number;
  /** When the soonest of the verses just gone over comes back (ISO), or null. */
  nextDue: string | null;
}

/** What a finished Memory session comes to: the grades given, and when the first verse returns. */
export function sessionRecap(graded: { id: string; grade: Grade }[], dueById: (id: string) => string | undefined): SessionRecap {
  const counts: Record<Grade, number> = { again: 0, hard: 0, good: 0, easy: 0 };
  for (const g of graded) counts[g.grade] += 1;
  const dues = graded.map((g) => dueById(g.id)).filter((d): d is string => !!d).sort();
  return { counts, solid: counts.good + counts.easy, total: graded.length, nextDue: dues[0] ?? null };
}
