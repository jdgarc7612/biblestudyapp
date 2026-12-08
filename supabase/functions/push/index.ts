// Omeora's push server (supabase/push-reminders.sql has the tables and the schedule).
//
//   {"action":"run"}   Every 15 minutes from pg_cron, with the x-cron-secret header. Sends each
//                      reminder whose local time has arrived, once a day per type.
//   {"action":"test"}  From the app (Authorization: the person's sign-in). Sends a test to the
//                      caller's own devices only.
//
// Delivers to browsers and the Home Screen web app by Web Push (webpush.ts), and to the iPhone
// and Android apps through Expo's push service. The Web Push key pair is made here on first use
// and kept in public.push_keys, which only the server can read. Deploy with verify JWT off: this
// function checks the cron secret or the caller's sign-in itself.

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { generateVapidKeys, sendWebPush, type VapidKeys } from "./webpush.ts";
import {
  GENERIC_NUDGE_BODY,
  classifyExpoTicket,
  classifyPushStatus,
  clipNudgeError,
  decideNudgeDelivery,
  planNudgeSends,
  type DueNudge,
  type NudgePushPrefs,
  type SentMark,
} from "../../../lib/nudge-reminders.ts";
import { combine, dueTypes, localClock, messageFor, TEST_MESSAGE, type ReminderMessage, type ReminderPrefs } from "./pick.ts";

const SUBJECT = "mailto:hello@omeora.com";
const EXPO_SEND = "https://exp.host/--/api/v2/push/send";
const MAX_FAILURES = 8;

interface Device {
  id: string;
  user_id: string;
  kind: "web" | "expo";
  endpoint: string;
  p256dh: string | null;
  auth: string | null;
  failures: number;
}

// The app calls the test from the browser, so answer its preflight.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function loadKeys(db: SupabaseClient): Promise<VapidKeys> {
  const read = () => db.from("push_keys").select("public_key, private_jwk").eq("id", 1).maybeSingle();
  let { data } = await read();
  if (!data) {
    const keys = await generateVapidKeys();
    await db.from("push_keys").upsert({ id: 1, public_key: keys.publicKey, private_jwk: keys.privateJwk }, { onConflict: "id", ignoreDuplicates: true });
    ({ data } = await read());
  }
  if (!data) throw new Error("no push keys");
  return { publicKey: data.public_key, privateJwk: data.private_jwk };
}

interface DeliveryResult {
  sent: number;
  removed: number;
  failed: number;
  /** Network, HTTP 429, or HTTP 5xx. Not a device the push service says is gone. */
  transient: number;
  /** Devices still registered after this attempt. */
  live: number;
  /** A short reason for a temporary failure. Never the notification text. */
  error: string;
}

/** Sends one message to each device; removes devices the push service says are gone. */
async function deliver(db: SupabaseClient, keys: VapidKeys, devices: Device[], message: ReminderMessage): Promise<DeliveryResult> {
  let sent = 0;
  let transient = 0;
  const gone: string[] = [];
  const failed: Device[] = [];
  let error = "";
  const note = (reason: string) => {
    if (!error) error = reason;
  };
  const payload = {
    title: message.title,
    body: message.body,
    url: message.url,
    kind: message.kind,
    tag: message.tag ?? message.kind,
  };

  const miss = (device: Device, kind: "transient" | "other", reason?: string) => {
    failed.push(device);
    if (kind === "transient") {
      transient++;
      if (reason) note(reason);
    }
  };

  await Promise.all(
    devices
      .filter((d) => d.kind === "web" && d.p256dh && d.auth)
      .map(async (d) => {
        try {
          const status = await sendWebPush({ endpoint: d.endpoint, p256dh: d.p256dh!, auth: d.auth! }, payload, keys, SUBJECT);
          const kind = classifyPushStatus(status);
          if (kind === "ok") sent++;
          else if (kind === "gone") gone.push(d.id);
          else if (kind === "transient") miss(d, "transient", status === 429 ? "web 429" : `web ${status}`);
          else miss(d, "other");
        } catch {
          miss(d, "transient", "web network");
        }
      })
  );

  const expo = devices.filter((d) => d.kind === "expo");
  if (expo.length) {
    try {
      const res = await fetch(EXPO_SEND, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(
          expo.map((d) => ({
            to: d.endpoint,
            title: message.title,
            body: message.body,
            data: { url: message.url, kind: message.kind },
            sound: "default",
            channelId: "reminders",
          }))
        ),
      });
      const http = classifyPushStatus(res.status);
      if (http === "transient") {
        await res.body?.cancel();
        const reason = res.status === 429 ? "expo 429" : `expo ${res.status}`;
        expo.forEach((d) => miss(d, "transient", reason));
      } else {
        const out = await res.json().catch(() => null);
        const tickets: { status?: string; details?: { error?: string } }[] = out?.data ?? [];
        expo.forEach((d, i) => {
          const t = tickets[i];
          const kind = http === "ok" ? classifyExpoTicket(t?.status, t?.details?.error) : "other";
          if (kind === "ok") sent++;
          else if (kind === "gone") gone.push(d.id);
          else if (kind === "transient") miss(d, "transient", "expo network");
          else miss(d, "other");
        });
      }
    } catch {
      expo.forEach((d) => miss(d, "transient", "expo network"));
    }
  }

  const tooMany = failed.filter((d) => d.failures + 1 >= MAX_FAILURES).map((d) => d.id);
  const drop = [...gone, ...tooMany];
  if (drop.length) await db.from("push_devices").delete().in("id", drop);
  const retry = failed.filter((d) => !tooMany.includes(d.id));
  await Promise.all(retry.map((d) => db.from("push_devices").update({ failures: d.failures + 1 }).eq("id", d.id)));
  const ok = devices.filter((d) => !drop.includes(d.id) && !retry.some((r) => r.id === d.id) && d.failures > 0);
  if (ok.length) await db.from("push_devices").update({ failures: 0 }).in("id", ok.map((d) => d.id));
  const live = devices.filter((d) => !drop.includes(d.id)).length;
  return { sent, removed: drop.length, failed: retry.length, transient, live, error: clipNudgeError(error) };
}

async function devicesFor(db: SupabaseClient, userIds: string[]): Promise<Device[]> {
  if (!userIds.length) return [];
  const { data } = await db
    .from("push_devices")
    .select("id, user_id, kind, endpoint, p256dh, auth, failures")
    .in("user_id", userIds);
  return (data ?? []) as Device[];
}

/**
 * Sends nudge reminders that are due, before the daily reminders. A database without the
 * table yet is skipped, so the daily reminders still run. The line is sent as stored, or left
 * out when they've turned that off. Nothing here is written to a log.
 */
async function sendDueNudges(db: SupabaseClient, now: Date) {
  const totals = { nudgeDue: 0, nudgeSent: 0, nudgeDeferred: 0, nudgeRetry: 0 };
  const dueQuery = () =>
    db
      .from("nudge_reminders")
      .select("id, user_id, item_id, send_at, title, line, attempts")
      .is("sent_at", null)
      .is("cancelled_at", null)
      .lte("send_at", now.toISOString())
      .order("send_at", { ascending: true })
      .limit(200);
  let { data: rows, error } = await dueQuery();
  // The attempts column arrives with the privacy migration. Until then, send as before.
  if (error && /attempts/i.test(error.message ?? "")) {
    ({ data: rows, error } = await db
      .from("nudge_reminders")
      .select("id, user_id, item_id, send_at, title, line")
      .is("sent_at", null)
      .is("cancelled_at", null)
      .lte("send_at", now.toISOString())
      .order("send_at", { ascending: true })
      .limit(200));
  }
  if (error || !rows?.length) return totals;

  const due = rows as { id: string; user_id: string; item_id: string; send_at: string; title: string; line: string; attempts?: number | null }[];
  const userIds = [...new Set(due.map((row) => row.user_id))];
  const { data: prefRows, error: prefError } = await db
    .from("reminder_prefs")
    .select("user_id, enabled, nudges, nudge_show_text, time_zone")
    .in("user_id", userIds);
  if (prefError) return totals;

  const prefs = new Map<string, NudgePushPrefs>();
  for (const row of (prefRows ?? []) as { user_id: string; enabled: boolean; nudges: boolean | null; nudge_show_text: boolean | null; time_zone: string | null }[]) {
    prefs.set(row.user_id, {
      enabled: row.enabled,
      nudges: row.nudges !== false,
      showText: row.nudge_show_text !== false,
      timeZone: row.time_zone || "America/Chicago",
    });
  }

  const since = new Date(now.getTime() - 36 * 60 * 60 * 1000).toISOString();
  const { data: sentRows } = await db
    .from("nudge_reminders")
    .select("user_id, sent_at")
    .in("user_id", userIds)
    .gte("sent_at", since);
  const sent: SentMark[] = ((sentRows ?? []) as { user_id: string; sent_at: string }[])
    .filter((row) => row.sent_at)
    .map((row) => ({ userId: row.user_id, sentAt: row.sent_at }));

  // The switch is off: their words must not stay on the row, even one that's about to go out.
  await Promise.all(
    due.map(async (row) => {
      const pref = prefs.get(row.user_id);
      if (!pref || pref.showText || !row.line) return;
      row.line = "";
      await db.from("nudge_reminders").update({ line: "" }).eq("id", row.id).is("sent_at", null);
    })
  );

  const nudges: DueNudge[] = due.map((row) => ({
    id: row.id,
    userId: row.user_id,
    itemId: row.item_id,
    sendAt: row.send_at,
    title: row.title,
    line: row.line,
  }));
  const plans = planNudgeSends(nudges, prefs, sent, now);
  totals.nudgeDue = plans.length;
  if (!plans.length) return totals;

  const devices = await devicesFor(db, userIds);
  const withDevice = new Set(devices.map((device) => device.user_id));
  let keys: Awaited<ReturnType<typeof loadKeys>> | null = null;

  for (const plan of plans) {
    if (plan.action === "defer") {
      // A night-time wait doesn't need a device. A cap wait does, so an unsent day isn't lost.
      if (plan.reason === "cap" && !withDevice.has(plan.userId)) continue;
      await db
        .from("nudge_reminders")
        .update({ send_at: plan.sendAt })
        .eq("id", plan.id)
        .is("sent_at", null)
        .is("cancelled_at", null);
      totals.nudgeDeferred++;
      continue;
    }
    if (!withDevice.has(plan.userId)) continue;
    const { data: claimed } = await db
      .from("nudge_reminders")
      .update({ sent_at: now.toISOString() })
      .eq("id", plan.id)
      .is("sent_at", null)
      .is("cancelled_at", null)
      .select("id");
    if (!claimed?.length) continue;
    keys ??= await loadKeys(db);
    const showText = prefs.get(plan.userId)?.showText !== false;
    const message: ReminderMessage = {
      kind: "saved-nudge",
      title: plan.title,
      // The switch wins over whatever line is still stored.
      body: plan.liveIt || showText ? plan.body : GENERIC_NUDGE_BODY,
      url: plan.url,
      tag: `nudge-${plan.id}`,
    };
    const mine = devices.filter((device) => device.user_id === plan.userId);
    const result = await deliver(db, keys, mine, message);
    const priorAttempts = due.find((row) => row.id === plan.id)?.attempts ?? 0;
    const decision = decideNudgeDelivery(
      { sent: result.sent, transient: result.transient, liveLeft: result.live },
      priorAttempts,
      now.getTime(),
      result.error
    );
    if (decision.action === "release") {
      await db
        .from("nudge_reminders")
        .update({
          sent_at: null,
          attempts: decision.attempts,
          last_error: decision.lastError,
          send_at: decision.sendAt,
        })
        .eq("id", plan.id);
      totals.nudgeRetry++;
      continue;
    }
    const patch: { line: string; attempts?: number; last_error?: string } = { line: "" };
    if (decision.attempts != null) {
      patch.attempts = decision.attempts;
      patch.last_error = decision.lastError;
    }
    await db.from("nudge_reminders").update(patch).eq("id", plan.id);
    totals.nudgeSent += result.sent;
  }
  return totals;
}

async function runSchedule(db: SupabaseClient) {
  const now = new Date();
  const nudges = await sendDueNudges(db, now);
  const { data: rows, error } = await db.from("reminder_prefs").select("*").eq("enabled", true);
  if (error) return json({ error: error.message, ...nudges }, 500);
  const due = ((rows ?? []) as (ReminderPrefs & { user_id: string })[])
    .map((p) => ({ p, types: dueTypes(p, now) }))
    .filter((d) => d.types.length);
  if (!due.length) return json({ ok: true, due: 0, ...nudges });

  const keys = await loadKeys(db);
  const devices = await devicesFor(db, due.map((d) => d.p.user_id));
  const totals = { due: due.length, sent: 0, quiet: 0, removed: 0, failed: 0 };

  for (const { p, types } of due) {
    const today = localClock(p.time_zone, now).date;
    const messages: ReminderMessage[] = [];
    for (const type of types) {
      // Claim the type for today first, so an overlapping run can't send it twice.
      const col = `${type}_sent_on`;
      const { data: claimed } = await db
        .from("reminder_prefs")
        .update({ [col]: today })
        .eq("user_id", p.user_id)
        .or(`${col}.is.null,${col}.neq.${today}`)
        .select("user_id");
      if (!claimed?.length) continue;
      const m = messageFor(type, p, today);
      if (m) messages.push(m);
      if (m?.kind === "memory-nudge" || m?.kind === "study-nudge") {
        await db.from("reminder_prefs").update({ [`${type}_nudged_on`]: today }).eq("user_id", p.user_id);
      }
    }
    const message = combine(messages);
    const mine = devices.filter((d) => d.user_id === p.user_id);
    if (!message || !mine.length) {
      totals.quiet++;
      continue;
    }
    const r = await deliver(db, keys, mine, message);
    totals.sent += r.sent;
    totals.removed += r.removed;
    totals.failed += r.failed;
  }
  return json({ ok: true, ...totals, ...nudges });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const body = await req.json().catch(() => ({}));
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  if (body?.action === "run") {
    const secret = req.headers.get("x-cron-secret") ?? "";
    const { data: ok } = await db.rpc("push_cron_ok", { p_secret: secret });
    if (ok !== true) return json({ error: "forbidden" }, 403);
    return await runSchedule(db);
  }

  if (body?.action === "test") {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: who } = await db.auth.getUser(token);
    const userId = who?.user?.id;
    if (!userId) return json({ error: "sign in" }, 401);
    const devices = await devicesFor(db, [userId]);
    if (!devices.length) return json({ ok: true, sent: 0, devices: 0 });
    const keys = await loadKeys(db);
    return json({ ok: true, devices: devices.length, ...(await deliver(db, keys, devices, TEST_MESSAGE)) });
  }

  if (body?.action === "init") {
    await loadKeys(db);
    return json({ ok: true });
  }

  return json({ error: "action" }, 400);
});
