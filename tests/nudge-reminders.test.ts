// Nudge notifications: quarter-hour times, quiet hours, the daily cap, and whether the
// notification includes what they wrote. Times are America/Chicago (see the test script).
import test from "node:test";
import assert from "node:assert/strict";

import {
  FRESH_SHOW_TEXT,
  GENERIC_NUDGE_BODY,
  NUDGE_TITLE_FALLBACK,
  atLocal,
  isQuietMoment,
  nudgeTitle,
  notificationLine,
  nudgeOpenUrl,
  planNudgeSends,
  reduceReminderQueue,
  reminderRpcOutcome,
  changeShowText,
  classifyExpoTicket,
  classifyPushStatus,
  clipNudgeError,
  decideNudgeDelivery,
  learnShowText,
  lockScreenAlreadyAsked,
  lockScreenStorageKey,
  pendingReminderBodies,
  queueForUser,
  scheduleBody,
  showTextAfterLockChoice,
  snapQuarterHour,
  snoozeAt,
  stepQuarterMinute,
  type DueNudge,
  type NudgePushPrefs,
} from "../lib/nudge-reminders";

const ZONE = "America/Chicago";
// Sunday, Dec 6 2026, 10:00 AM Chicago.
const NOW_MS = new Date(2026, 11, 6, 10, 0, 0, 0).getTime();

const prefs = (over: Partial<NudgePushPrefs> = {}): NudgePushPrefs => ({
  enabled: true,
  nudges: true,
  showText: true,
  timeZone: ZONE,
  ...over,
});

function due(over: Partial<DueNudge> = {}): DueNudge {
  return {
    id: "row-1",
    userId: "person",
    itemId: "step-abc",
    sendAt: "2026-12-06T20:00:00.000Z", // 2:00 PM Chicago
    title: "Your nudge from this morning",
    line: "Call Sam about Sunday",
    ...over,
  };
}

test("times snap to the quarter hour, and a past snap moves forward", () => {
  const at = (h: number, m: number) => new Date(2026, 11, 6, h, m, 40).getTime();
  assert.equal(new Date(snapQuarterHour(at(18, 0), NOW_MS)).getHours(), 18);
  assert.equal(new Date(snapQuarterHour(at(18, 0), NOW_MS)).getMinutes(), 0);
  assert.equal(new Date(snapQuarterHour(at(10, 7), NOW_MS)).getMinutes(), 15, "10:07 is nearer 10:00, which has passed");
  assert.equal(new Date(snapQuarterHour(at(10, 8), NOW_MS)).getMinutes(), 15);
  assert.equal(new Date(snapQuarterHour(at(15, 52), NOW_MS)).getMinutes(), 45);
  const rolled = new Date(snapQuarterHour(at(15, 53), NOW_MS));
  assert.equal(rolled.getHours(), 16);
  assert.equal(rolled.getMinutes(), 0);
  assert.deepEqual(stepQuarterMinute(45, 1), { minute: 0, hourDelta: 1 });
  assert.deepEqual(stepQuarterMinute(0, -1), { minute: 45, hourDelta: -1 });
  assert.deepEqual(stepQuarterMinute(7, 1), { minute: 15, hourDelta: 0 });
});

test("a snooze is three hours on, and a night-time one waits until 7 AM", () => {
  const afternoon = snoozeAt(NOW_MS, ZONE);
  assert.equal(new Date(afternoon).getHours(), 13);
  assert.equal(new Date(afternoon).getMinutes(), 0);
  const evening = new Date(2026, 11, 6, 19, 30).getTime();
  const morning = new Date(snoozeAt(evening, ZONE));
  assert.equal(morning.getDate(), 7);
  assert.equal(morning.getHours(), 7);
  assert.equal(morning.getMinutes(), 0);
  assert.equal(isQuietMoment(new Date(2026, 11, 6, 22, 0).getTime(), ZONE), true);
  assert.equal(isQuietMoment(new Date(2026, 11, 6, 20, 0).getTime(), ZONE), false);
});

test("the title is when they saved the nudge, and the line is their words, capped", () => {
  // Sunday, Dec 6 2026. The send time is later that evening unless a test says otherwise.
  const send = new Date(2026, 11, 6, 18).getTime();
  const at = (month: number, day: number, hour: number, minute = 0) => new Date(2026, month, day, hour, minute).getTime();

  assert.equal(nudgeTitle(at(11, 6, 8), send), "Your nudge from this morning");
  assert.equal(nudgeTitle(at(11, 6, 11, 59), send), "Your nudge from this morning");
  assert.equal(nudgeTitle(at(11, 6, 12), send), "Your nudge from this afternoon");
  assert.equal(nudgeTitle(at(11, 6, 16, 59), send), "Your nudge from this afternoon");
  assert.equal(nudgeTitle(at(11, 6, 17), send), "Your nudge from this evening");
  assert.equal(nudgeTitle(at(11, 6, 22), send), "Your nudge from this evening");

  assert.equal(nudgeTitle(at(11, 5, 10), send), "Your nudge from Saturday");
  assert.equal(nudgeTitle(at(11, 1, 9), send), "Your nudge from Tuesday");
  assert.equal(nudgeTitle(at(10, 30, 9), send), "Your nudge from Monday");
  assert.equal(nudgeTitle(at(10, 30, 9), new Date(2026, 11, 7, 12).getTime()), "Your nudge from Nov 30");
  assert.equal(nudgeTitle(at(10, 29, 9), send), "Your nudge from Nov 29");

  assert.equal(nudgeTitle(undefined, send), "Your nudge");
  assert.equal(nudgeTitle(null, send), "Your nudge");
  assert.equal(nudgeTitle(Number.NaN, send), "Your nudge");
  assert.equal(nudgeTitle(0, send), "Your nudge");
  assert.equal(nudgeTitle(at(11, 7, 8), send), "Your nudge");
  assert.equal(NUDGE_TITLE_FALLBACK, "Your nudge");
  assert.ok(nudgeTitle(at(11, 6, 8), send).length <= 120);
  assert.ok(nudgeTitle(at(10, 30, 9), new Date(2026, 11, 7, 12).getTime()).length <= 120);

  assert.equal(notificationLine("  Call Sam  ", null), "Call Sam");
  assert.equal(notificationLine("Call Sam about the long version", "Call Sam"), "Call Sam");
  assert.equal(notificationLine("x".repeat(200), "").length, 120);
});

test("scheduling keeps a future quarter-hour time and their line", () => {
  const at = new Date(2026, 11, 6, 18, 7).getTime();
  const savedThisMorning = { text: "Call Sam about Sunday", remindAt: at, createdAt: NOW_MS };
  const body = scheduleBody("step-abc", savedThisMorning, NOW_MS);
  assert.ok(body);
  assert.equal(new Date(body!.sendAt).getHours(), 18);
  assert.equal(new Date(body!.sendAt).getMinutes(), 0);
  assert.equal(body!.title, "Your nudge from this morning");
  assert.equal(body!.line, "Call Sam about Sunday");
  const hidden = scheduleBody("step-abc", { text: "Call Sam about Sunday", notifyLine: "Call Sam", remindAt: at, createdAt: NOW_MS }, NOW_MS, false);
  assert.ok(hidden);
  assert.equal(hidden!.line, "");
  assert.equal(hidden!.title, "Your nudge from this morning");
  assert.equal(JSON.stringify(hidden).includes("Sam"), false);
  assert.equal(scheduleBody("step-abc", { text: "Call Sam", remindAt: NOW_MS - 1000, createdAt: NOW_MS }, NOW_MS), null);
  assert.equal(nudgeOpenUrl("step-abc"), "/nudge?id=step-abc");
  assert.equal(nudgeOpenUrl("step abc").includes(" "), false);
});

test("quiet hours wait until 7 AM, and nothing is sent overnight", () => {
  const night = new Date("2026-12-07T03:30:00.000Z"); // 9:30 PM Chicago, Dec 6
  const morning = atLocal(ZONE, "2026-12-07", 7 * 60);
  assert.equal(morning.toISOString(), "2026-12-07T13:00:00.000Z");
  const plans = planNudgeSends([due({ sendAt: night.toISOString(), line: "Sit with Psalm 23" })], new Map([["person", prefs()]]), [], night);
  assert.equal(plans.length, 1);
  assert.equal(plans[0].action, "defer");
  if (plans[0].action !== "defer") return;
  assert.equal(plans[0].reason, "quiet");
  assert.equal(plans[0].sendAt, morning.toISOString());
  assert.equal(JSON.stringify(plans).includes("Psalm"), false);

  const early = new Date("2026-12-07T12:30:00.000Z"); // 6:30 AM
  const wake = planNudgeSends([due({ sendAt: early.toISOString() })], new Map([["person", prefs()]]), [], early);
  assert.equal(wake[0].action, "defer");
  if (wake[0].action !== "defer") return;
  assert.equal(wake[0].sendAt, "2026-12-07T13:00:00.000Z");

  const seven = new Date("2026-12-07T13:00:00.000Z");
  const send = planNudgeSends([due({ sendAt: "2026-12-07T13:00:00.000Z" })], new Map([["person", prefs()]]), [], seven);
  assert.equal(send[0].action, "send");
});

test("two nudge notifications a day, then the rest wait until the same time tomorrow", () => {
  const now = new Date("2026-12-06T21:00:00.000Z"); // 3:00 PM Chicago
  const sent = [
    { userId: "person", sentAt: "2026-12-06T14:00:00.000Z" }, // 8:00 AM
    { userId: "person", sentAt: "2026-12-06T18:00:00.000Z" }, // noon
    { userId: "other", sentAt: "2026-12-06T14:00:00.000Z" },
    { userId: "person", sentAt: "2026-12-05T21:00:00.000Z" }, // yesterday, doesn't count
  ];
  const rows = [
    due({ id: "a", sendAt: "2026-12-06T20:00:00.000Z", line: "First" }),
    due({ id: "b", sendAt: "2026-12-06T20:30:00.000Z", line: "Second" }),
  ];
  const held = planNudgeSends(rows, new Map([["person", prefs()]]), sent, now);
  assert.equal(held.length, 2);
  assert.ok(held.every((p) => p.action === "defer" && p.reason === "cap"));
  const tomorrow = held[0];
  if (tomorrow.action !== "defer") return;
  assert.equal(tomorrow.sendAt, atLocal(ZONE, "2026-12-07", 14 * 60).toISOString(), "2:00 PM again tomorrow");

  const room = planNudgeSends(
    [due({ id: "c", line: "Still room" }), due({ id: "d", userId: "other", itemId: "step-other", line: "Theirs" })],
    new Map([
      ["person", prefs()],
      ["other", prefs()],
    ]),
    sent.slice(0, 1),
    now
  );
  assert.deepEqual(
    room.map((p) => p.action),
    ["send", "send"]
  );

  const twoMore = [
    due({ id: "e", sendAt: "2026-12-06T19:00:00.000Z", line: "Earlier" }),
    due({ id: "f", sendAt: "2026-12-06T20:00:00.000Z", line: "On time" }),
    due({ id: "g", sendAt: "2026-12-06T20:15:00.000Z", line: "Third" }),
  ];
  const capped = planNudgeSends(twoMore, new Map([["person", prefs()]]), [], now);
  assert.deepEqual(
    capped.map((p) => [p.action, p.id]),
    [
      ["send", "e"],
      ["send", "f"],
      ["defer", "g"],
    ]
  );
});

test("the notification uses their line, or a generic one when that's turned off", () => {
  const now = new Date("2026-12-06T21:00:00.000Z");
  const line = "Call Sam about Sunday";
  const shown = planNudgeSends([due({ line, title: "Your nudge from this morning" })], new Map([["person", prefs({ showText: true })]]), [], now);
  assert.equal(shown[0].action, "send");
  if (shown[0].action !== "send") return;
  assert.equal(shown[0].body, line);
  assert.equal(shown[0].title, "Your nudge from this morning");
  assert.equal(shown[0].url, "/nudge?id=step-abc");
  assert.equal(shown[0].url.includes(line), false);

  const hidden = planNudgeSends([due({ line, title: "" })], new Map([["person", prefs({ showText: false })]]), [], now);
  assert.equal(hidden[0].action, "send");
  if (hidden[0].action !== "send") return;
  assert.equal(hidden[0].body, GENERIC_NUDGE_BODY);
  assert.equal(hidden[0].title, NUDGE_TITLE_FALLBACK);
  assert.equal(JSON.stringify(hidden).includes("Sam"), false);
  assert.equal(JSON.stringify(hidden).includes(line), false);
});

test("nudges stay quiet when reminders or nudges are off", () => {
  const now = new Date("2026-12-06T21:00:00.000Z");
  const row = [due()];
  assert.equal(planNudgeSends(row, new Map([["person", prefs({ nudges: false })]]), [], now).length, 0);
  assert.equal(planNudgeSends(row, new Map([["person", prefs({ enabled: false })]]), [], now).length, 0);
  assert.equal(planNudgeSends(row, new Map(), [], now).length, 0);
});

test("the offline queue keeps the latest call per nudge, and a missing function is quiet", () => {
  const first = reduceReminderQueue([], { op: "schedule", itemId: "step-a", sendAt: "t1", title: "Morning", line: "Call Sam" });
  const replaced = reduceReminderQueue(first, { op: "schedule", itemId: "step-a", sendAt: "t2", title: "Evening", line: "Text Mom" });
  assert.equal(replaced.length, 1);
  assert.equal(replaced[0].sendAt, "t2");
  const cancelled = reduceReminderQueue(replaced, { op: "cancel", itemId: "step-a" });
  assert.equal(cancelled[0].op, "cancel");
  assert.equal(cancelled[0].line, undefined);
  const other = reduceReminderQueue(cancelled, { op: "schedule", itemId: "step-b", sendAt: "t3", title: "Midday", line: "Write" });
  assert.deepEqual(other.map((j) => j.itemId).sort(), ["step-a", "step-b"]);

  const shared = [
    { op: "schedule" as const, userId: "alice", itemId: "step-a", sendAt: "t1", title: "Morning", line: "Call Sam" },
    { op: "cancel" as const, userId: "bob", itemId: "step-a" },
  ];
  const aliceNext = reduceReminderQueue(shared, { op: "schedule", userId: "alice", itemId: "step-a", sendAt: "t9", title: "Evening", line: "" });
  assert.equal(aliceNext.length, 2);
  assert.equal(aliceNext.find((job) => job.userId === "bob")?.op, "cancel");
  assert.equal(aliceNext.find((job) => job.userId === "alice")?.sendAt, "t9");

  const forAlice = queueForUser(
    [
      ...aliceNext,
      { op: "schedule", itemId: "step-old", sendAt: "t0", line: "no account" },
    ],
    "alice"
  );
  assert.deepEqual(forAlice.keep.map((job) => job.userId), ["alice"]);
  assert.equal(forAlice.drop.length, 2);
  assert.equal(JSON.stringify(forAlice.keep).includes("Sam"), false);
  assert.equal(queueForUser([], "alice").keep.length, 0);

  assert.equal(reminderRpcOutcome(null), "ok");
  assert.equal(reminderRpcOutcome({ code: "PGRST202", message: "Could not find the function public.schedule_nudge_reminder" }), "missing");
  assert.equal(reminderRpcOutcome({ code: "42883" }), "missing");
  assert.equal(reminderRpcOutcome({ message: "Failed to fetch" }), "retry");

  const blanked = reduceReminderQueue(first, { op: "schedule", itemId: "step-a", sendAt: "t1", title: "Morning", line: "" });
  assert.equal(blanked.length, 1);
  assert.equal(blanked[0].line, "");
  assert.equal(JSON.stringify(blanked).includes("Sam"), false);
});

test("turning off show-text stores an empty line, and turning it back on restores theirs", () => {
  const later = new Date(2026, 11, 6, 18).getTime();
  const steps = {
    a: { text: "Call Sam about Sunday", notifyLine: "Call Sam", remindAt: later, status: "open" },
    b: { text: "Already due", remindAt: NOW_MS - 1000, status: "open" },
    c: { text: "Did it", remindAt: later, status: "acted" },
    d: { text: "Deleted", remindAt: later, status: "open", deleted: true },
  };
  const off = pendingReminderBodies(steps, false, NOW_MS);
  assert.equal(off.length, 1);
  assert.equal(off[0].itemId, "a");
  assert.equal(off[0].line, "");
  assert.equal(JSON.stringify(off).includes("Sam"), false);

  const on = pendingReminderBodies(steps, true, NOW_MS);
  assert.equal(on.length, 1);
  assert.equal(on[0].line, "Call Sam");

  const learnedOff = learnShowText(FRESH_SHOW_TEXT, false);
  assert.equal(learnedOff.rewrite, true);
  assert.equal(learnedOff.gate.showText, false);
  assert.equal(learnShowText(learnedOff.gate, false).rewrite, false, "a second reading doesn't rewrite");
  assert.equal(learnShowText(FRESH_SHOW_TEXT, true).rewrite, false, "learning that it's on leaves stored lines alone");

  const turnedOn = changeShowText(learnedOff.gate, true);
  assert.equal(turnedOn.rewrite, true);
  assert.equal(turnedOn.gate.showText, true);
  const turnedOff = changeShowText(turnedOn.gate, false);
  assert.equal(turnedOff.rewrite, true);
  assert.equal(turnedOff.gate.showText, false);
  assert.equal(changeShowText(turnedOff.gate, false).rewrite, false);
});

test("a temporary delivery failure is tried again, and a gone device is not", () => {
  const now = Date.parse("2026-12-06T20:00:00.000Z");
  const later = "2026-12-06T20:15:00.000Z";
  const blip = { sent: 0, transient: 1, liveLeft: 1 };

  assert.equal(classifyPushStatus("network"), "transient");
  assert.equal(classifyPushStatus(429), "transient");
  assert.equal(classifyPushStatus(503), "transient");
  assert.equal(classifyPushStatus(500), "transient");
  assert.equal(classifyPushStatus(410), "gone");
  assert.equal(classifyPushStatus(404), "gone");
  assert.equal(classifyPushStatus(201), "ok");
  assert.equal(classifyPushStatus(400), "other");
  assert.equal(classifyExpoTicket("ok", undefined), "ok");
  assert.equal(classifyExpoTicket("error", "DeviceNotRegistered"), "gone");
  assert.equal(classifyExpoTicket(undefined, undefined), "transient");
  assert.equal(classifyExpoTicket("error", "MessageTooBig"), "other");

  const first = decideNudgeDelivery(blip, 0, now, "expo 503");
  assert.equal(first.action, "release");
  if (first.action !== "release") return;
  assert.equal(first.attempts, 1);
  assert.equal(first.lastError, "expo 503");
  assert.equal(first.sendAt, later);
  assert.equal("clearLine" in first, false);

  const second = decideNudgeDelivery(blip, 1, now, "web 429");
  assert.equal(second.action, "release");
  if (second.action !== "release") return;
  assert.equal(second.attempts, 2);

  const third = decideNudgeDelivery(blip, 2, now, "web network");
  assert.equal(third.action, "keep");
  if (third.action !== "keep") return;
  assert.equal(third.clearLine, true);
  assert.equal(third.attempts, 3);
  assert.equal(third.lastError, "web network");

  const delivered = decideNudgeDelivery({ sent: 1, transient: 1, liveLeft: 2 }, 0, now, "expo 503");
  assert.deepEqual(delivered, { action: "keep", clearLine: true });

  const gone = decideNudgeDelivery({ sent: 0, transient: 0, liveLeft: 0 }, 0, now, "gone");
  assert.deepEqual(gone, { action: "keep", clearLine: true });
  const noDevice = decideNudgeDelivery({ sent: 0, transient: 1, liveLeft: 0 }, 0, now, "expo network");
  assert.equal(noDevice.action, "keep");
  if (noDevice.action !== "keep") return;
  assert.equal(noDevice.attempts, undefined);

  const permanent = decideNudgeDelivery({ sent: 0, transient: 0, liveLeft: 1 }, 0, now, "web 400");
  assert.deepEqual(permanent, { action: "keep", clearLine: true });

  const long = "x".repeat(250);
  assert.equal(clipNudgeError(long).length, 200);
  assert.equal(clipNudgeError("  "), "temporary delivery failure");
  const clipped = decideNudgeDelivery(blip, 0, now, long);
  if (clipped.action !== "release") return;
  assert.equal(clipped.lastError.length, 200);
  assert.equal(clipped.lastError.includes(" "), false);
});

test("the lock-screen question is once per account, and skipping leaves the words on", () => {
  assert.equal(lockScreenStorageKey("alice"), "omeora-nudge-lock-screen:alice");
  assert.equal(lockScreenStorageKey("bob"), "omeora-nudge-lock-screen:bob");
  assert.notEqual(lockScreenStorageKey("alice"), lockScreenStorageKey("bob"));
  assert.equal(lockScreenStorageKey(null), "omeora-nudge-lock-screen:guest");
  assert.equal(lockScreenStorageKey("  "), "omeora-nudge-lock-screen:guest");
  assert.equal(lockScreenAlreadyAsked("asked"), true);
  assert.equal(lockScreenAlreadyAsked(null), false);
  assert.equal(lockScreenAlreadyAsked("words"), false);

  assert.equal(showTextAfterLockChoice(true, "skip"), true);
  assert.equal(showTextAfterLockChoice(true, null), true);
  assert.equal(showTextAfterLockChoice(false, "skip"), false);
  assert.equal(showTextAfterLockChoice(true, "private"), false);
  assert.equal(showTextAfterLockChoice(false, "words"), true);
});

test("a saved Scripture step never sends its passage or words in a push preview", () => {
  const itemId = "live-luke-10-a";
  const sendAt = NOW_MS + 3_600_000;
  for (const showText of [true, false]) {
    const body = scheduleBody(itemId, { text: "Private words", notifyLine: "Private preview", remindAt: sendAt }, NOW_MS, showText);
    assert.equal(body?.title, "A saved step");
    assert.equal(body?.line, "");
    const [plan] = planNudgeSends(
      [due({ itemId, title: "Luke 10", line: "Private words" })],
      new Map([["person", prefs({ showText })]]),
      [],
      new Date(NOW_MS)
    );
    assert.equal(plan.action, "send");
    if (plan.action !== "send") throw new Error("Expected a send");
    assert.equal(plan.title, "A saved step");
    assert.equal(plan.body, "Open Omeora to come back to it.");
    assert.equal(plan.url, "/nudge?id=live-luke-10-a");
  }
});
