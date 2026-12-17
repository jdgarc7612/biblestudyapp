/**
 * Circles: plain helpers (no React, no Supabase) so they can be tested. The calls are in
 * lib/circles.ts and the server side in supabase/migrations/20261217192000_circles.sql.
 */
import type { WalkStep } from "./nudges";
import type { Person } from "./together";

export const MOODS = [
  { id: "close", label: "Close", line: "Close to God", icon: "sunny" },
  { id: "steady", label: "Steady", line: "Steady", icon: "partly-sunny" },
  { id: "dry", label: "Dry", line: "A dry stretch", icon: "cloudy" },
  { id: "struggling", label: "Struggling", line: "Struggling", icon: "rainy" },
] as const;
export type Mood = (typeof MOODS)[number]["id"];

export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

/** The three things everyone agrees to before their first check-in. */
export const CIRCLE_COMMITMENTS = [
  { title: "What is shared here stays here", line: "No screenshots, no passing it on." },
  { title: "We check in every week", line: "Even a short one. Showing up matters more than saying a lot." },
  { title: "We pray for each other by name", line: "And we tell each other when prayers are answered." },
] as const;

export interface CircleMember extends Person {
  status: "invited" | "needs_parent" | "joined";
  role: "leader" | "member";
  is_me: boolean;
  is_friend?: boolean;
  checked_in?: boolean;
}

export interface CircleSummary {
  id: string;
  name: string;
  kind: "peer" | "led";
  checkin_day: number;
  church: string | null;
  status: CircleMember["status"];
  role: CircleMember["role"];
  invited_by: Person | null;
  week: string;
  members: CircleMember[];
  parent_pending: string | null;
}

export interface CircleCheckin {
  user_id: string;
  mood: Mood | null;
  seen_god: string | null;
  struggle: string | null;
  pray_for: string | null;
  nudge: string | null;
  updated_at: string;
  marks: Partial<Record<"praying" | "thanks", number>>;
  my_marks: ("praying" | "thanks")[];
}

export interface CirclePrayer {
  id: string;
  user_id: string;
  text: string;
  created_at: string;
  answered_at: string | null;
  prayed: number;
  i_prayed: boolean;
}

export interface CircleDetail {
  id: string;
  name: string;
  kind: "peer" | "led";
  age_group: "adult" | "youth" | "mixed";
  checkin_day: number;
  church: string | null;
  week: string;
  members: CircleMember[];
  checkins: CircleCheckin[];
  prayers: CirclePrayer[];
}

/** Today's weekday in Central time, the same clock the server uses for the week. */
export function chicagoWeekday(now = new Date()): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", weekday: "long" }).format(now);
  return DAYS.indexOf(name as (typeof DAYS)[number]);
}

/** "Check-ins open Tuesdays" and "Open now" for the day it opens. */
export function checkinDayLine(day: number, now = new Date()): string {
  return chicagoWeekday(now) === day ? "Check-in opens today" : `Check-ins open ${DAYS[day]}s`;
}

/** Whether you've checked in this week, and how many of the joined people have. */
export function weekProgress(members: CircleMember[]): { joined: number; done: number; meDone: boolean } {
  const joined = members.filter((m) => m.status === "joined");
  return {
    joined: joined.length,
    done: joined.filter((m) => m.checked_in).length,
    meDone: joined.some((m) => m.is_me && m.checked_in),
  };
}

/** First names for a short line: "Maya, Chris and you". */
export function namesLine(members: Pick<CircleMember, "display_name" | "username" | "is_me">[], max = 3): string {
  const others = members.filter((m) => !m.is_me).map((m) => m.display_name?.split(" ")[0] || `@${m.username}`);
  const hasMe = members.some((m) => m.is_me);
  const shown = others.slice(0, max);
  const rest = others.length - shown.length;
  const parts = [...shown, ...(rest > 0 ? [`${rest} more`] : []), ...(hasMe ? ["you"] : [])];
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

export const PEER_LIMIT = 5;
export const LED_LIMIT = 13;

/** Your age in whole years on a date, from a birthday like "2009-04-30". */
export function ageOn(birthday: string, on = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthday);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  let age = on.getFullYear() - y;
  if (on.getMonth() + 1 < mo || (on.getMonth() + 1 === mo && on.getDate() < d)) age -= 1;
  return age;
}

/** A birthday typed as month, day and year, as "YYYY-MM-DD", or null when it isn't a real date. */
export function birthdayFrom(month: string, day: string, year: string, today = new Date()): string | null {
  const [mo, d, y] = [Number(month), Number(day), Number(year)];
  if (!Number.isInteger(mo) || !Number.isInteger(d) || !Number.isInteger(y)) return null;
  if (y < 1900 || mo < 1 || mo > 12 || d < 1) return null;
  const date = new Date(y, mo - 1, d);
  if (date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
  if (date > today) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * The nudge you acted on most recently since this week's check-in opened, to offer on the
 * check-in. Nudges are private, so it's only offered, never shared unless you choose to.
 */
export function actedNudgeThisWeek(
  steps: Record<string, WalkStep> | undefined,
  week: string
): { text: string; day: string } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(week);
  if (!m) return null;
  const from = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
  let best: WalkStep | null = null;
  for (const s of Object.values(steps ?? {})) {
    if (s.deleted || s.origin !== "nudge" || s.status !== "acted" || !s.doneAt || s.doneAt < from) continue;
    if (!best || s.doneAt > (best.doneAt ?? 0)) best = s;
  }
  if (!best) return null;
  return { text: best.text, day: DAYS[new Date(best.doneAt!).getDay()] };
}
