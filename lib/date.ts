export function localDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Check promptly at local midnight, even over a DST change. Periodic checks catch clock changes. */
export function localDayCheckDelay(now: Date): number {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(1, Math.min(60_000, midnight.getTime() - now.getTime()));
}

export function localMonthString(date: Date = new Date()): string {
  return localDateString(date).slice(0, 7);
}

export function daysBetweenLocalDates(a: string, b: string): number {
  const da = new Date(`${a}T00:00:00`);
  const db = new Date(`${b}T00:00:00`);
  return Math.round((db.getTime() - da.getTime()) / 86400000);
}
