export type CheckInKind = "nudge" | "prayer";
export type CheckInEvents = Record<CheckInKind, string | null>;

export const CHECK_IN_SETTLE_MS = 480;
export const CHECK_IN_DURATION_MS: Record<CheckInKind, number> = { nudge: 1280, prayer: 1120 };
const MAX_CHECK_IN_RECEIPTS = 96;
export const CHECK_IN_BITS = { nudge: 1, prayer: 2 } as const;
const KINDS = ["nudge", "prayer"] as const;

export function checkInCueKey(kind: CheckInKind, id: string, occasion: number): string {
  return JSON.stringify([kind, id, occasion]);
}

/** The visible heading matters, not a sliver of the bottom of a long card. */
export function visibleCheckInHeader(
  card: { y: number; height: number } | undefined, scrollY: number, viewport: number,
): boolean {
  if (!card || card.height <= 0 || viewport <= 0) return false;
  const heading = card.y + Math.min(card.height, 58);
  return card.y + 14 >= scrollY && heading <= scrollY + viewport;
}

export function nextCheckInCue(events: CheckInEvents, visible: number, seen: readonly string[]) {
  for (const kind of KINDS) {
    const key = events[kind];
    if ((visible & CHECK_IN_BITS[kind]) && key && !seen.includes(key)) return { kind, key };
  }
  return null;
}

export function rememberCompletedCheckIn(seen: string[], key: string): string[] {
  return seen.includes(key) ? seen : [...seen, key].slice(-MAX_CHECK_IN_RECEIPTS);
}

/** Device-only receipts. No prayer or nudge text is stored. */
export function readCheckInReceipts(value: string | null): string[] {
  try {
    const rows: unknown = JSON.parse(value ?? "[]");
    return Array.isArray(rows) ? rows.filter((row): row is string => typeof row === "string").slice(-MAX_CHECK_IN_RECEIPTS) : [];
  } catch {
    return [];
  }
}
