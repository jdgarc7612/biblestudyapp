// Which reminders to send, and when. Pure functions shared by the push server and the app's
// tests. Each type goes out at most once a day, at the time the person chose for it in their
// own time zone, and only when there's something to do.

// @ts-ignore: Deno needs the .ts extension; the app's typecheck doesn't allow it.
import { ENCOURAGEMENT } from "./encouragement.ts";

export const REMINDER_TYPES = ["memory", "study", "reading", "encouragement"] as const;
export type ReminderType = (typeof REMINDER_TYPES)[number];

/** A row of public.reminder_prefs (see supabase/push-reminders.sql). Times are local ("08:00"). */
export interface ReminderPrefs {
  enabled: boolean;
  time_zone: string; // IANA, e.g. "America/Chicago"
  memory: boolean;
  memory_at: string;
  study: boolean;
  study_at: string;
  reading: boolean;
  reading_at: string;
  encouragement: boolean;
  encouragement_at: string;
  // The local date each type last went out (or was checked and had nothing to say).
  memory_sent_on: string | null;
  study_sent_on: string | null;
  reading_sent_on: string | null;
  encouragement_sent_on: string | null;
  // What the app last told us, as local dates (YYYY-MM-DD).
  memory_due_on: string | null;
  memory_done_on: string | null;
  last_read_on: string | null;
  read_streak: number | null;
  study_plan_id: string | null;
  study_title: string | null;
  study_next_day: number | null;
  study_done_on: string | null;
  translation: string | null;
  memory_cards: number | null;
  memory_new: number | null;
  last_study_on: string | null;
  // When the weekly "add a verse" / "start a study" nudges last went out.
  memory_nudged_on: string | null;
  study_nudged_on: string | null;
}

export interface ReminderMessage {
  kind: ReminderType | "streak" | "memory-nudge" | "study-nudge" | "saved-nudge" | "combined" | "test";
  title: string;
  body: string;
  /** One line for when several reminders arrive at the same time and are sent as one. */
  short?: string;
  /** Where a tap opens, as an app path. */
  url: string;
  /** Keeps two notifications from replacing each other. Never the person's words. */
  tag?: string;
}

/** How long after the chosen time a missed run may still send (then the day is skipped). */
export const SEND_WINDOW_MINUTES = 120;

/** The local date and minutes past midnight in a time zone. */
export function localClock(timeZone: string, now: Date = new Date()): { date: string; minutes: number } {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now);
  } catch {
    return localClock("America/Chicago", now);
  }
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

export function minutesOf(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

/** The reminder types whose time has come today and that haven't gone out yet. */
export function dueTypes(prefs: ReminderPrefs, now: Date = new Date()): ReminderType[] {
  if (!prefs.enabled) return [];
  const { date, minutes } = localClock(prefs.time_zone, now);
  return REMINDER_TYPES.filter((t) => {
    if (!prefs[t] || prefs[`${t}_sent_on`] === date) return false;
    const at = minutesOf(prefs[`${t}_at`]);
    return minutes >= at && minutes < at + SEND_WINDOW_MINUTES;
  });
}

function dayNumber(date: string): number {
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
}

function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

function previousDate(date: string): string {
  return addDays(date, -1);
}

/** Nudges to add a verse or start a study come at most once a week. */
export const NUDGE_EVERY_DAYS = 7;
/** A study nudge waits this many days after the last study day. */
export const STUDY_REST_DAYS = 3;
/** Nothing due within this many days counts as "no verses in play". */
export const MEMORY_QUIET_DAYS = 14;

function nudgeAllowed(lastNudged: string | null, today: string) {
  return !lastNudged || addDays(lastNudged, NUDGE_EVERY_DAYS) <= today;
}

const READING_LINES: [string, string][] = [
  ["Time in the Word", "Pick up where you left off. A few quiet minutes is enough."],
  ["A few minutes with God", "Your reading is right where you left it."],
  ["Today's reading is waiting", "Open the Word and see what stands out to you today."],
];

export function encouragementFor(date: string, translation: string | null): ReminderMessage {
  const verse = ENCOURAGEMENT[dayNumber(date) % ENCOURAGEMENT.length];
  const t = (translation === "WEB" || translation === "KJV" ? translation : "BSB") as "BSB" | "WEB" | "KJV";
  const range = verse.end > verse.start ? `&e=${verse.end}` : "";
  return {
    kind: "encouragement",
    title: "A word for today",
    body: `“${verse.text[t]}” ${verse.reference}`,
    short: `A word for today: ${verse.reference}.`,
    url: `/read/${verse.book}/${verse.chapter}?v=${verse.start}${range}`,
  };
}

/** This type's reminder for today, or null when there's nothing to do (so nothing is sent). */
export function messageFor(type: ReminderType, prefs: ReminderPrefs, today: string): ReminderMessage | null {
  if (type === "memory") {
    const due = !!prefs.memory_due_on && prefs.memory_due_on <= today && prefs.memory_done_on !== today;
    if (!due) {
      if (!nudgeAllowed(prefs.memory_nudged_on, today)) return null;
      if ((prefs.memory_new ?? 0) > 0) {
        return {
          kind: "memory-nudge",
          title: "Verses waiting to learn",
          body: "You've saved verses you haven't started yet. Learn one today.",
          short: "You have saved verses waiting to learn.",
          url: "/study?tab=memory",
        };
      }
      const quiet =
        (prefs.memory_cards ?? 0) === 0 || !prefs.memory_due_on || prefs.memory_due_on > addDays(today, MEMORY_QUIET_DAYS);
      if (!quiet) return null;
      return {
        kind: "memory-nudge",
        title: "Pick a verse to carry this week",
        body: "Add a memory verse and keep it close. A few minutes a day is all it takes.",
        short: "Pick a verse to carry this week.",
        url: "/study?tab=memory",
      };
    }
    return {
      kind: "memory",
      title: "Memory verses ready",
      body: "A few verses are ready for review. A few minutes keeps them fresh.",
      short: "Memory verses are ready for review.",
      url: "/memory/review",
    };
  }
  if (type === "study") {
    if (!prefs.study_plan_id || !prefs.study_next_day) {
      const rested = !prefs.last_study_on || addDays(prefs.last_study_on, STUDY_REST_DAYS) <= today;
      if (!rested || !nudgeAllowed(prefs.study_nudged_on, today)) return null;
      return {
        kind: "study-nudge",
        title: "Ready for your next study?",
        body: "Pick a guided study and take it one day at a time.",
        short: "Ready for your next study?",
        url: "/study",
      };
    }
    if (prefs.study_done_on === today) return null;
    const title = prefs.study_title ?? "Your study";
    return {
      kind: "study",
      title: `${title}: day ${prefs.study_next_day}`,
      body: "Your next study day is open whenever you're ready.",
      short: `Day ${prefs.study_next_day} of ${title} is open.`,
      url: `/study/plans/${encodeURIComponent(prefs.study_plan_id)}?day=${prefs.study_next_day}`,
    };
  }
  if (type === "reading") {
    if (prefs.last_read_on === today) return null;
    const streak = prefs.read_streak ?? 0;
    if (streak >= 2 && prefs.last_read_on === previousDate(today)) {
      return {
        kind: "streak",
        title: `Keep your ${streak}-day streak going`,
        body: "A chapter today keeps it alive. Pick up right where you left off.",
        short: `Keep your ${streak}-day reading streak going.`,
        url: "/read",
      };
    }
    const [title, body] = READING_LINES[dayNumber(today) % READING_LINES.length];
    return { kind: "reading", title, body, short: "Today's reading is waiting.", url: "/read" };
  }
  return encouragementFor(today, prefs.translation);
}

/**
 * Several reminders due at the same moment go out as one notification: the first (in the
 * order memory, study, reading, encouragement) leads, and a tap opens its screen.
 */
export function combine(messages: ReminderMessage[]): ReminderMessage | null {
  if (messages.length <= 1) return messages[0] ?? null;
  return {
    kind: "combined",
    title: messages[0].title,
    body: messages.map((m) => m.short ?? m.title).join(" "),
    url: messages[0].url,
  };
}

export const TEST_MESSAGE: ReminderMessage = {
  kind: "test",
  title: "Reminders are on",
  body: "This is how your daily Omeora reminder will look.",
  url: "/reminders",
};
