/**
 * The small things counted only for badges (`badgeLog` in the store). Each kind keeps a list of
 * unique keys, so doing the same thing twice in one day counts once, and two devices combine by
 * joining their lists.
 */
export type BadgeEventKind =
  /** A chapter's quick check passed (all but one right), keyed "date|book:chapter". */
  | "quick-check"
  /** A memory review finished without a miss, keyed by date. */
  | "perfect-recall"
  /** A verse cited in an Ask AI answer opened, keyed "date|reference". */
  | "cited-verse"
  /** A Hebrew or Greek word studied, keyed by its Strong's number ("H7225"). */
  | "original-word"
  /** A day with a prayer check-in, keyed by date. Other prayer days come from the prayers themselves. */
  | "prayer-day";

/** No kind keeps more keys than any badge needs. */
const MAX_KEYS = 400;

export function withBadgeEvent(log: Record<string, string[]> | undefined, kind: BadgeEventKind, key: string): Record<string, string[]> {
  const current = log ?? {};
  const list = current[kind] ?? [];
  if (list.includes(key) || list.length >= MAX_KEYS) return current;
  return { ...current, [kind]: [...list, key] };
}
