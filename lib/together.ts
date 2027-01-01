/**
 * Study together: plain helpers (no React, no Supabase) so they can be tested.
 * The server side is supabase/study-together.sql; the calls are in lib/friends.ts.
 */
import type { PlanProgress } from "../store/useAppStore";
import type { VerseHighlight } from "./verse-marks";

/** A person as friends see them: a username, and a first name if they gave one. */
export interface Person {
  user_id: string;
  username: string;
  display_name: string | null;
  /** The profile photo's path in the avatars bucket (supabase/avatars.sql), if they've added one. */
  avatar?: string | null;
}

export const NUDGE_KINDS = ["praying", "keep_going", "loved_answer", "caught_up"] as const;
export type NudgeKind = (typeof NUDGE_KINDS)[number];

/** Set phrases only, so nothing unkind can be sent. `button` is what you tap; `received` follows a name. */
export const NUDGES: Record<NudgeKind, { button: string; received: string; icon: string }> = {
  praying: { button: "I'm praying for you", received: "is praying for you", icon: "heart" },
  keep_going: { button: "Keep going!", received: "is cheering you on", icon: "flame" },
  loved_answer: { button: "Loved your answer", received: "loved your answer", icon: "chatbubble-ellipses" },
  caught_up: { button: "I'm caught up, join me", received: "is caught up and waiting for you", icon: "walk" },
};

export const REPORT_REASONS = [
  { id: "username", label: "Offensive username or name" },
  { id: "harassment", label: "Bullying or harassment" },
  { id: "inappropriate", label: "Inappropriate words" },
  { id: "spam", label: "Spam or a fake account" },
  { id: "other", label: "Something else" },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]["id"];

/** "Grace (@grace_notes)" when they gave a name, otherwise "@grace_notes". */
export function personLabel(p: Pick<Person, "username" | "display_name">): string {
  return p.display_name ? `${p.display_name} (@${p.username})` : `@${p.username}`;
}

/** The short name for a sentence: "Grace", or "@grace_notes". */
export function personShort(p: Pick<Person, "username" | "display_name">): string {
  return p.display_name || `@${p.username}`;
}

/** First letter for an avatar circle. */
export function initial(p: Pick<Person, "username" | "display_name">): string {
  return (p.display_name || p.username).trim().charAt(0).toUpperCase() || "?";
}

/** A study group's link code from a pasted link or code ("…?code=0C1BFBB504" or "0c1b fbb504"). */
export function parseGroupCode(input: string): string | null {
  const fromLink = /[?&]code=([0-9a-z]+)/i.exec(input);
  const raw = (fromLink ? fromLink[1] : input).replace(/[\s-]/g, "").toUpperCase();
  return /^[0-9A-F]{10}$/.test(raw) ? raw : null;
}

export function groupJoinPath(code: string): string {
  return `/together/join?code=${code}`;
}

/** The text sent with a study link (by text message or any app). */
export function groupInviteMessage(planTitle: string, link: string, unit: "day" | "week" = "day"): string {
  return `Want to do "${planTitle}" with me in Omeora? We'll read the same passage each ${unit} and can share what we learn. Join here: ${link}`;
}

/** "Day 3 of 7", or "Finished" when every day is done, or "Not started". */
export function memberProgressLabel(doneDays: number[], total: number | null, unit: "day" | "week" = "day"): string {
  if (!total) return doneDays.length ? `${doneDays.length} ${unit}s done` : "Not started";
  if (doneDays.length >= total) return "Finished";
  if (!doneDays.length) return "Not started";
  return `${doneDays.length} of ${total} ${unit}s done`;
}

/**
 * For a dated plan (a Bible in a year), where someone stands against the calendar: "Caught up"
 * once today's day is done, "On track" while only today's is left, else "3 days behind" (past days
 * not done). `due` is how many days have come, today included. Reading ahead never counts against anyone.
 */
export function paceLabel(doneDays: number[], due: number): string | null {
  if (due <= 0) return null;
  const done = new Set(doneDays);
  let missed = 0;
  for (let d = 1; d < due; d++) if (!done.has(d)) missed++;
  if (missed) return `${missed} ${missed === 1 ? "day" : "days"} behind`;
  return done.has(due) ? "Caught up" : "On track";
}

/** Days marked done, from the app's own progress record. */
export function progressDays(progress: PlanProgress | undefined): number[] {
  return progress ? Object.keys(progress.done).map(Number).filter((n) => n > 0).sort((a, b) => a - b) : [];
}

// ---------------------------------------------------------------------------------------------
// Friends' activity: what to share when something changes on this device.

export type ActivityKind = "highlight" | "plan_day" | "plan_done" | "memory_verse";

export interface ActivityChange {
  kind: ActivityKind;
  ref: string;
  color?: string | null;
  /** True to take the item back (a highlight removed, a day marked not done). */
  remove?: boolean;
}

/** Only changes made in the last minute are shared, so a sync bringing in old ones posts nothing. */
const FRESH_MS = 60_000;

/** Highlights added, recolored or removed between two versions of the highlight record. */
export function highlightChanges(
  before: Record<string, VerseHighlight>,
  after: Record<string, VerseHighlight>,
  now: number
): ActivityChange[] {
  const out: ActivityChange[] = [];
  for (const [ref, h] of Object.entries(after)) {
    const prev = before[ref];
    if (prev && prev.updatedAt === h.updatedAt && prev.color === h.color) continue;
    if (now - h.updatedAt > FRESH_MS) continue;
    if (h.color) out.push({ kind: "highlight", ref, color: h.color });
    else if (prev?.color) out.push({ kind: "highlight", ref, remove: true });
  }
  return out;
}

/** Study days newly marked done (or undone) today, and studies just finished. */
export function planChanges(
  before: Record<string, PlanProgress>,
  after: Record<string, PlanProgress>,
  totals: (planId: string) => number | undefined,
  today: string,
  visible: (planId: string) => boolean = () => true,
): ActivityChange[] {
  const out: ActivityChange[] = [];
  for (const [planId, progress] of Object.entries(after)) {
    if (!visible(planId)) continue;
    const prev = before[planId];
    if (prev === progress) continue;
    for (const [day, on] of Object.entries(progress.done)) {
      if (prev?.done[Number(day)] || on !== today) continue;
      out.push({ kind: "plan_day", ref: `${planId}/${day}` });
    }
    for (const day of Object.keys(prev?.done ?? {})) {
      if (!progress.done[Number(day)]) out.push({ kind: "plan_day", ref: `${planId}/${day}`, remove: true });
    }
    const total = totals(planId);
    const wasDone = !!total && progressDays(prev).length >= total;
    const isDone = !!total && progressDays(progress).length >= total;
    if (isDone && !wasDone && Object.values(progress.done).includes(today)) out.push({ kind: "plan_done", ref: planId });
  }
  return out;
}

/** Memory verses added on this device just now (cards carry their verse range id). */
export function memoryChanges(beforeIds: Set<string>, after: { id: string; dateAdded: string }[], today: string): ActivityChange[] {
  return after
    .filter((c) => !beforeIds.has(c.id) && c.dateAdded.slice(0, 10) === today)
    .map((c) => ({ kind: "memory_verse" as const, ref: c.id }));
}

/** "2h", "3d", "now": how long ago, for the activity list. */
export function timeAgo(iso: string, now: number = Date.now()): string {
  const mins = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}
