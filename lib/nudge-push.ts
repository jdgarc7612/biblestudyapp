/**
 * Asks the account to send (or drop) a nudge notification. Guests and a database that doesn't
 * have the functions yet do nothing: the nudge still comes back on Home. A failed call waits
 * here and tries again. The line is kept only so the call can be retried. It is never logged.
 */
import { isFinished, type WalkStep } from "./nudges";
import {
  FRESH_SHOW_TEXT,
  changeShowText,
  learnShowText,
  pendingReminderBodies,
  queueForUser,
  reduceReminderQueue,
  reminderRpcOutcome,
  scheduleBody,
  type ReminderJob,
  type ShowTextGate,
} from "./nudge-reminders";
import storage from "./storage";
import { getSupabase } from "./supabase";

const KEY = "omeora-nudge-reminder-queue";
const RETRY_MS = 30_000;

let memory: ReminderJob[] | null = null;
let flushing = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
/** Bumped when the queue is cleared, so a flush already running can't write those jobs back. */
let queueEpoch = 0;
let showTextGate: ShowTextGate = { ...FRESH_SHOW_TEXT };
const showTextListeners = new Set<() => void>();

function remember(next: ShowTextGate) {
  if (next.known === showTextGate.known && next.showText === showTextGate.showText) return;
  showTextGate = next;
  showTextListeners.forEach((fn) => fn());
}

/** True once we know the line may be stored. Unknown starts as on, matching the database default. */
export function nudgeShowTextOn(): boolean {
  return showTextGate.showText;
}

export function subscribeNudgeShowText(fn: () => void): () => void {
  showTextListeners.add(fn);
  return () => showTextListeners.delete(fn);
}

async function loadQueue(): Promise<ReminderJob[]> {
  if (memory) return memory;
  try {
    const raw = await storage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    memory = Array.isArray(parsed) ? (parsed as ReminderJob[]) : [];
  } catch {
    memory = [];
  }
  return memory;
}

async function saveQueue(jobs: ReminderJob[], epoch = queueEpoch): Promise<void> {
  if (epoch !== queueEpoch) return;
  memory = jobs;
  try {
    if (jobs.length) await storage.setItem(KEY, JSON.stringify(jobs));
    else await storage.removeItem(KEY);
  } catch {
    // Kept in memory for this session. The Home card doesn't depend on it.
  }
}

async function sessionUserId(): Promise<string | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.user?.id ?? null;
  } catch {
    return null;
  }
}

async function enqueue(job: ReminderJob): Promise<void> {
  const epoch = queueEpoch;
  await saveQueue(reduceReminderQueue(await loadQueue(), job), epoch);
  void flushNudgeReminders();
}

/** Drops every waiting schedule or cancel, including another account's. Sign-out and deletion call this. */
export async function clearNudgeReminderQueue(): Promise<void> {
  queueEpoch += 1;
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  memory = [];
  try {
    await storage.removeItem(KEY);
  } catch {
    // The in-memory queue is already empty, so this session won't send them.
  }
}

/** Stores a future reminder for this nudge, replacing any earlier one. The line is empty when they've turned that off. */
export async function scheduleNudgePush(itemId: string, step: WalkStep): Promise<void> {
  const userId = await sessionUserId();
  const body = scheduleBody(itemId, step, Date.now(), showTextGate.showText);
  if (!body || !userId) return;
  await enqueue({ op: "schedule", userId, itemId, sendAt: body.sendAt, title: body.title, line: body.line });
}

/** Writes every still-waiting reminder again, with or without the line, matching the switch. */
export function resyncPendingNudgeLines(steps: Record<string, WalkStep> | undefined): void {
  const bodies = pendingReminderBodies(steps, showTextGate.showText);
  if (!bodies.length) return;
  void (async () => {
    const userId = await sessionUserId();
    if (!userId) return;
    for (const body of bodies) {
      await enqueue({ op: "schedule", userId, itemId: body.itemId, sendAt: body.sendAt, title: body.title, line: body.line });
    }
  })();
}

/**
 * The first reading of the switch. When it is off, waiting reminders are stored again with an
 * empty line. A later reading does nothing, so a toggle on the Reminders screen isn't undone.
 */
export function learnNudgeShowText(on: boolean, steps: Record<string, WalkStep> | undefined): void {
  const next = learnShowText(showTextGate, on);
  remember(next.gate);
  if (next.rewrite) resyncPendingNudgeLines(steps);
}

/** The person turned the switch. Waiting reminders are stored again, with the line or without it. */
export function changeNudgeShowText(on: boolean, steps: Record<string, WalkStep> | undefined): void {
  const next = changeShowText(showTextGate, on);
  remember(next.gate);
  if (next.rewrite) resyncPendingNudgeLines(steps);
}

/** The next signed-in account starts from the default (the line is shown) until its settings load. */
export function forgetNudgeShowText(): void {
  remember({ ...FRESH_SHOW_TEXT });
}

/** Drops a reminder that hasn't been sent. */
export async function cancelNudgePush(itemId: string): Promise<void> {
  const userId = await sessionUserId();
  if (!userId) return;
  await enqueue({ op: "cancel", userId, itemId });
}

/**
 * Keeps the server in step with the nudge. A future time is scheduled. Done, let go, delete,
 * or clearing the time cancels. A time that has already come stays on Home and isn't sent again.
 */
export function syncNudgeReminder(itemId: string, step: WalkStep): void {
  if (step.deleted || isFinished(step) || !step.remindAt) {
    void cancelNudgePush(itemId);
    return;
  }
  if (step.remindAt <= Date.now()) return;
  void scheduleNudgePush(itemId, step);
}

async function runJob(job: ReminderJob): Promise<"ok" | "missing" | "retry"> {
  const supabase = getSupabase();
  if (!supabase) return "ok";
  try {
    const { error } =
      job.op === "cancel"
        ? await supabase.rpc("cancel_nudge_reminder", { p_item_id: job.itemId })
        : await supabase.rpc("schedule_nudge_reminder", {
            p_item_id: job.itemId,
            p_send_at: job.sendAt,
            p_title: job.title,
            p_line: job.line,
          });
    return reminderRpcOutcome(error);
  } catch {
    return "retry";
  }
}

/** Sends whatever is waiting. A missing function clears the queue with nothing shown. */
export async function flushNudgeReminders(): Promise<void> {
  if (flushing) return;
  const userId = await sessionUserId();
  if (!userId) return;
  flushing = true;
  const epoch = queueEpoch;
  try {
    const { keep } = queueForUser(await loadQueue(), userId);
    await saveQueue(keep, epoch);
    for (const job of keep) {
      if (epoch !== queueEpoch) return;
      const result = await runJob(job);
      if (epoch !== queueEpoch) return;
      if (result === "retry") {
        if (!retryTimer) {
          retryTimer = setTimeout(() => {
            retryTimer = null;
            void flushNudgeReminders();
          }, RETRY_MS);
        }
        return;
      }
      if (result === "missing") {
        await saveQueue([], epoch);
        return;
      }
      const left = queueForUser(await loadQueue(), userId).keep.filter(
        (item) => !(item.userId === job.userId && item.itemId === job.itemId && item.op === job.op && item.sendAt === job.sendAt && item.line === job.line)
      );
      await saveQueue(left, epoch);
    }
  } finally {
    flushing = false;
  }
}
