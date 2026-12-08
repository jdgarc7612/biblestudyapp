/**
 * When a saved nudge should ping, and what the notification may say.
 *
 * The person's own words are the notification line, unchanged. Quiet hours and the daily cap
 * decide whether it goes now or waits. Nothing here talks to Supabase, so the rules can be tested
 * on their own. The push server (supabase/functions/push) and the app both use them.
 *
 * A nudge's words never belong in a log, a crash report, or an address.
 */

// Also imported by the push function; keep this module independent of platform and Bible data.
export const liveItStepId = (sourceId: string) => `live-${sourceId}`;
export const isLiveItStepId = (id: string | undefined) => id?.startsWith("live-") ?? false;
export const LIVE_IT_REMINDER_TITLE = "A saved step";
export const LIVE_IT_REMINDER_BODY = "Open Omeora to come back to it.";

export const NUDGE_LINE_MAX = 120;
export const NUDGE_DAILY_CAP = 2;
export const GENERIC_NUDGE_BODY = "Tap to open your nudge";
export const NUDGE_TITLE_FALLBACK = "Your nudge";
/** 9:00 PM, in minutes past local midnight. Quiet hours start here. */
export const QUIET_START_MIN = 21 * 60;
/** 7:00 AM. Quiet hours end here, and a deferred notification waits until then. */
export const QUIET_END_MIN = 7 * 60;
export const SNOOZE_MS = 3 * 60 * 60 * 1000;

const QUARTER_MIN = 15;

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

function dayNumber(date: string): number {
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
}

function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days)).toISOString().slice(0, 10);
}

/** A UTC instant for a local date (YYYY-MM-DD) and minutes past midnight in a time zone. */
export function atLocal(timeZone: string, date: string, minutes: number): Date {
  let t = Date.parse(`${date}T00:00:00Z`) + minutes * 60_000;
  for (let i = 0; i < 4; i++) {
    const clock = localClock(timeZone, new Date(t));
    const delta = (dayNumber(date) - dayNumber(clock.date)) * 1440 + (minutes - clock.minutes);
    if (delta === 0) break;
    t += delta * 60_000;
  }
  return new Date(t);
}

export function inQuietHours(minutes: number): boolean {
  return minutes >= QUIET_START_MIN || minutes < QUIET_END_MIN;
}

/** The next 7:00 AM in this time zone, today if it's still before 7. */
export function nextMorning(timeZone: string, now: Date): Date {
  const clock = localClock(timeZone, now);
  const date = clock.minutes < QUIET_END_MIN ? clock.date : addDays(clock.date, 1);
  return atLocal(timeZone, date, QUIET_END_MIN);
}

export function isQuietMoment(at: number, timeZone: string): boolean {
  return inQuietHours(localClock(timeZone, new Date(at)).minutes);
}

/**
 * Moves a time onto the nearest quarter hour (:00, :15, :30, :45) in the person's own clock.
 * If that moment has already passed, the next quarter hour after `now`.
 */
export function snapQuarterHour(at: number, now: number = Date.now()): number {
  const d = new Date(at);
  d.setSeconds(0, 0);
  d.setMinutes(Math.round(d.getMinutes() / QUARTER_MIN) * QUARTER_MIN);
  if (d.getTime() > now) return d.getTime();
  const n = new Date(now);
  n.setSeconds(0, 0);
  const remainder = n.getMinutes() % QUARTER_MIN;
  const add = remainder === 0 ? QUARTER_MIN : QUARTER_MIN - remainder;
  n.setMinutes(n.getMinutes() + add);
  return n.getTime();
}

/** One step of the time picker: minutes land on a quarter hour, and the hour rolls over. */
export function stepQuarterMinute(minute: number, direction: 1 | -1): { minute: number; hourDelta: number } {
  const rounded = Math.round(minute / QUARTER_MIN) * QUARTER_MIN;
  const base = rounded === 60 ? 0 : rounded;
  let hourDelta = rounded === 60 ? 1 : 0;
  let next = base + direction * QUARTER_MIN;
  if (next >= 60) {
    next -= 60;
    hourDelta += 1;
  } else if (next < 0) {
    next += 60;
    hourDelta -= 1;
  }
  return { minute: next, hourDelta };
}

function validCreatedAt(createdAt: unknown): createdAt is number {
  return typeof createdAt === "number" && Number.isFinite(createdAt) && createdAt > 0;
}

function startOfLocalDay(at: number): number {
  const d = new Date(at);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/**
 * The notification title, from when they saved the nudge, relative to when the reminder goes out.
 * Same calendar day uses morning, afternoon, or evening. One to six days earlier uses the weekday.
 * A week or more earlier uses the short month and day. A missing time is just "Your nudge".
 */
export function nudgeTitle(createdAt: number | null | undefined, sendAt: number): string {
  if (!validCreatedAt(createdAt) || !Number.isFinite(sendAt)) return NUDGE_TITLE_FALLBACK;
  const saved = new Date(createdAt);
  if (Number.isNaN(saved.getTime())) return NUDGE_TITLE_FALLBACK;
  const days = Math.round((startOfLocalDay(sendAt) - startOfLocalDay(createdAt)) / 86_400_000);
  if (days < 0) return NUDGE_TITLE_FALLBACK;
  let title: string;
  if (days === 0) {
    const hour = saved.getHours();
    if (hour < 12) title = "Your nudge from this morning";
    else if (hour < 17) title = "Your nudge from this afternoon";
    else title = "Your nudge from this evening";
  } else if (days <= 6) {
    title = `Your nudge from ${saved.toLocaleDateString("en-US", { weekday: "long" })}`;
  } else {
    title = `Your nudge from ${saved.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
  }
  return title.slice(0, NUDGE_LINE_MAX);
}

/** The line they will see. Their edited line, or their nudge, cut only to the length we can store. */
export function notificationLine(text: string, custom?: string | null): string {
  const chosen = (custom ?? "").trim();
  const base = text.trim();
  return (chosen || base).slice(0, NUDGE_LINE_MAX);
}

/** Where a tap opens. The id only: never the words. */
export function nudgeOpenUrl(itemId: string): string {
  return `/nudge?id=${encodeURIComponent(itemId)}`;
}

/**
 * About three hours on, snapped to the quarter hour. A time that would land between 9 PM and
 * 7 AM waits until 7 AM, so a snooze doesn't arrive in the night.
 */
export function snoozeAt(now: number, timeZone: string): number {
  const target = snapQuarterHour(now + SNOOZE_MS, now);
  if (!isQuietMoment(target, timeZone)) return target;
  const morning = nextMorning(timeZone, new Date(target)).getTime();
  return morning > now ? morning : snapQuarterHour(now + QUARTER_MIN * 60_000, now);
}

export interface DueNudge {
  id: string;
  userId: string;
  itemId: string;
  sendAt: string;
  title: string;
  line: string;
}

export interface NudgePushPrefs {
  /** The Reminders switch. Off means no notification, including nudges. */
  enabled: boolean;
  nudges: boolean;
  showText: boolean;
  timeZone: string;
}

export interface SentMark {
  userId: string;
  sentAt: string;
}

export type NudgePlan =
  | { action: "send"; id: string; userId: string; title: string; body: string; url: string; liveIt?: true }
  | { action: "defer"; id: string; userId: string; sendAt: string; reason: "quiet" | "cap" };

function countSentOn(sent: readonly SentMark[], userId: string, timeZone: string, today: string): number {
  let n = 0;
  for (const mark of sent) {
    if (mark.userId === userId && localClock(timeZone, new Date(mark.sentAt)).date === today) n += 1;
  }
  return n;
}

/** The same local clock time tomorrow. A quiet-hours time moves to 7 AM so it doesn't bounce. */
function sameClockTomorrow(sendAt: string, timeZone: string): Date {
  const clock = localClock(timeZone, new Date(sendAt));
  const minutes = inQuietHours(clock.minutes) ? QUIET_END_MIN : clock.minutes;
  return atLocal(timeZone, addDays(clock.date, 1), minutes);
}

/**
 * What to do with reminders that are due. People with reminders or nudges turned off are left
 * out. Quiet hours wait until 7 AM. After two sends today, the rest wait until the same time
 * tomorrow. The body is their line, exactly, unless they've turned that off.
 */
export function planNudgeSends(
  due: readonly DueNudge[],
  prefsByUser: ReadonlyMap<string, NudgePushPrefs>,
  sent: readonly SentMark[],
  now: Date
): NudgePlan[] {
  const ordered = [...due].sort((a, b) => a.sendAt.localeCompare(b.sendAt) || a.id.localeCompare(b.id));
  const planned = new Map<string, number>();
  const plans: NudgePlan[] = [];

  for (const row of ordered) {
    const prefs = prefsByUser.get(row.userId);
    if (!prefs?.enabled || !prefs.nudges) continue;
    const zone = prefs.timeZone || "America/Chicago";
    const clock = localClock(zone, now);
    if (inQuietHours(clock.minutes)) {
      plans.push({
        action: "defer",
        id: row.id,
        userId: row.userId,
        sendAt: nextMorning(zone, now).toISOString(),
        reason: "quiet",
      });
      continue;
    }
    const todayCount = countSentOn(sent, row.userId, zone, clock.date) + (planned.get(row.userId) ?? 0);
    if (todayCount >= NUDGE_DAILY_CAP) {
      plans.push({
        action: "defer",
        id: row.id,
        userId: row.userId,
        sendAt: sameClockTomorrow(row.sendAt, zone).toISOString(),
        reason: "cap",
      });
      continue;
    }
    planned.set(row.userId, (planned.get(row.userId) ?? 0) + 1);
    const liveIt = isLiveItStepId(row.itemId);
    const line = row.line.trim();
    const show = prefs.showText && line.length > 0;
    plans.push({
      action: "send",
      id: row.id,
      userId: row.userId,
      title: liveIt ? LIVE_IT_REMINDER_TITLE : (row.title.trim() || NUDGE_TITLE_FALLBACK).slice(0, NUDGE_LINE_MAX),
      body: liveIt ? LIVE_IT_REMINDER_BODY : show ? line.slice(0, NUDGE_LINE_MAX) : GENERIC_NUDGE_BODY,
      ...(liveIt ? { liveIt: true } : {}),
      url: nudgeOpenUrl(row.itemId),
    });
  }
  return plans;
}

export interface ReminderJob {
  op: "schedule" | "cancel";
  itemId: string;
  /** The account that queued this. A job without one is dropped, never run for someone else. */
  userId?: string;
  sendAt?: string;
  title?: string;
  line?: string;
}

function sameQueuedNudge(a: ReminderJob, b: ReminderJob): boolean {
  if (a.itemId !== b.itemId) return false;
  if (a.userId && b.userId) return a.userId === b.userId;
  return true;
}

/** One waiting call per nudge, for that account. Another account's job for the same id stays. */
export function reduceReminderQueue(queue: readonly ReminderJob[], job: ReminderJob): ReminderJob[] {
  return [...queue.filter((item) => !sameQueuedNudge(item, job)), job];
}

/**
 * Jobs this signed-in account may run. Anything queued by someone else, or with no account,
 * is dropped and never sent.
 */
export function queueForUser(queue: readonly ReminderJob[], userId: string): { keep: ReminderJob[]; drop: ReminderJob[] } {
  const keep: ReminderJob[] = [];
  const drop: ReminderJob[] = [];
  for (const job of queue) {
    if (job.userId === userId) keep.push(job);
    else drop.push(job);
  }
  return { keep, drop };
}

/** How many times a nudge notification may fail for a temporary reason before we stop. */
export const NUDGE_MAX_ATTEMPTS = 3;
/** Wait this long before the next try, matching the 15-minute schedule. */
export const NUDGE_RETRY_MS = 15 * 60 * 1000;
export const NUDGE_ERROR_MAX = 200;

export type PushFailureKind = "ok" | "gone" | "transient" | "other";

/**
 * A Web Push or Expo HTTP result. Network, 429, and 5xx can be tried again. 404 and 410 mean
 * the device is gone. Anything else is left as it is.
 */
export function classifyPushStatus(status: number | "network"): PushFailureKind {
  if (status === "network") return "transient";
  if (status >= 200 && status < 300) return "ok";
  if (status === 404 || status === 410) return "gone";
  if (status === 429 || status >= 500) return "transient";
  return "other";
}

/**
 * One Expo ticket after the HTTP call itself succeeded. A missing ticket is a blip. The push
 * service saying the device is gone is not.
 */
export function classifyExpoTicket(status: string | undefined, error: string | null | undefined): PushFailureKind {
  if (status === "ok") return "ok";
  if (error === "DeviceNotRegistered") return "gone";
  if (!status) return "transient";
  return "other";
}

/** Stored on the row. Never the nudge's words, and never longer than the column allows. */
export function clipNudgeError(message: string): string {
  const clean = message.replace(/\s+/g, " ").trim() || "temporary delivery failure";
  return clean.length <= NUDGE_ERROR_MAX ? clean : clean.slice(0, NUDGE_ERROR_MAX);
}

export interface NudgeDeliveryFacts {
  /** Devices that accepted the notification. */
  sent: number;
  /** Devices that failed because of the network, HTTP 429, or HTTP 5xx. */
  transient: number;
  /** Devices still registered for this person after the attempt. */
  liveLeft: number;
}

export type NudgeDeliveryDecision =
  | { action: "keep"; clearLine: true; attempts?: number; lastError?: string }
  | { action: "release"; attempts: number; lastError: string; sendAt: string };

/**
 * What to do after the row was claimed. A successful send stays claimed, and so does a failure
 * that isn't worth another try: no live device left, or a result that isn't a temporary blip
 * (a device the push service says is gone, or any status other than network, 429, or 5xx).
 * A temporary failure with a device still registered releases the claim, counts the attempt,
 * and waits 15 minutes. The third such failure stays claimed.
 */
export function decideNudgeDelivery(
  facts: NudgeDeliveryFacts,
  attempts: number,
  now: number,
  error: string
): NudgeDeliveryDecision {
  const retry = facts.sent === 0 && facts.transient > 0 && facts.liveLeft > 0;
  if (!retry) return { action: "keep", clearLine: true };
  const next = attempts + 1;
  const lastError = clipNudgeError(error);
  if (next >= NUDGE_MAX_ATTEMPTS) return { action: "keep", clearLine: true, attempts: next, lastError };
  return { action: "release", attempts: next, lastError, sendAt: new Date(now + NUDGE_RETRY_MS).toISOString() };
}

/** Local mark that this person has already been asked about the lock screen. One key per account. */
export function lockScreenStorageKey(userId: string | null | undefined): string {
  const id = userId?.trim();
  return `omeora-nudge-lock-screen:${id ? id : "guest"}`;
}

export function lockScreenAlreadyAsked(stored: string | null | undefined): boolean {
  return stored === "asked";
}

export type LockScreenChoice = "words" | "private" | "skip";

/**
 * What `nudge_show_text` becomes. Skip, or being asked again, leaves the current value, which
 * starts on. Showing their words turns it on. Keeping it private turns it off.
 */
export function showTextAfterLockChoice(current: boolean, choice: LockScreenChoice | null): boolean {
  if (choice === "private") return false;
  if (choice === "words") return true;
  return current;
}

/**
 * A missing function means the migration isn't in the database yet. That's quiet: the in-app
 * reminder still works. Anything else (offline, a blip) is worth trying again.
 */
export function reminderRpcOutcome(error: { code?: string; message?: string } | null | undefined): "ok" | "missing" | "retry" {
  if (!error) return "ok";
  const code = error.code ?? "";
  const message = (error.message ?? "").toLowerCase();
  const missingFunction =
    code === "PGRST202" ||
    code === "42883" ||
    message.includes("could not find the function") ||
    message.includes("schema cache");
  if (missingFunction && (code === "PGRST202" || code === "42883" || message.includes("nudge_reminder") || message.includes("schema cache"))) {
    return "missing";
  }
  return "retry";
}

/**
 * What the app asks the server to store. Null when the time has passed or, with the line shown,
 * there is nothing to say. When `showText` is off the line is empty: their words are not included.
 */
export function scheduleBody(
  itemId: string,
  step: { text: string; notifyLine?: string | null; remindAt?: number | null; createdAt?: number | null },
  now: number = Date.now(),
  showText: boolean = true
): { itemId: string; sendAt: string; title: string; line: string } | null {
  if (!step.remindAt || step.remindAt <= now) return null;
  const at = snapQuarterHour(step.remindAt, now);
  if (at <= now) return null;
  // A Scripture response always has a generic lock-screen preview, even when the
  // account has opted into showing the words of personal Nudges.
  if (isLiveItStepId(itemId)) {
    return { itemId, sendAt: new Date(at).toISOString(), title: LIVE_IT_REMINDER_TITLE, line: "" };
  }
  const line = showText ? notificationLine(step.text, step.notifyLine) : "";
  if (showText && !line) return null;
  return { itemId, sendAt: new Date(at).toISOString(), title: nudgeTitle(step.createdAt, at), line };
}

type PendingStep = {
  text: string;
  notifyLine?: string | null;
  remindAt?: number | null;
  createdAt?: number | null;
  deleted?: boolean;
  status?: string;
};

/** Reminders still ahead. Finished and deleted ones are skipped. The line is empty when `showText` is off. */
export function pendingReminderBodies(
  steps: Record<string, PendingStep> | undefined,
  showText: boolean,
  now: number = Date.now()
): { itemId: string; sendAt: string; title: string; line: string }[] {
  const out: { itemId: string; sendAt: string; title: string; line: string }[] = [];
  for (const [id, step] of Object.entries(steps ?? {})) {
    if (!step || step.deleted || step.status === "acted" || step.status === "let_go") continue;
    const body = scheduleBody(id, step, now, showText);
    if (body) out.push(body);
  }
  return out;
}

export interface ShowTextGate {
  known: boolean;
  showText: boolean;
}

export const FRESH_SHOW_TEXT: ShowTextGate = { known: false, showText: true };

/**
 * The first time we learn the switch is off, pending lines should be cleared. Learning that it
 * is on, or learning again, does not rewrite them.
 */
export function learnShowText(gate: ShowTextGate, on: boolean): { gate: ShowTextGate; rewrite: boolean } {
  if (gate.known) return { gate, rewrite: false };
  return { gate: { known: true, showText: on }, rewrite: !on };
}

/** A change of the switch rewrites pending lines. The same value again does not. */
export function changeShowText(gate: ShowTextGate, on: boolean): { gate: ShowTextGate; rewrite: boolean } {
  if (gate.known && gate.showText === on) return { gate, rewrite: false };
  return { gate: { known: true, showText: on }, rewrite: true };
}
