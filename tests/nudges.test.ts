import assert from "node:assert/strict";
import { test } from "node:test";

import {
  canShiftMonth,
  dateFromClock,
  dayIsPast,
  defaultReminderClock,
  deletedStep,
  dueStep,
  homeNudgeCard,
  lastNudgeSavedAt,
  nudgeTipDecision,
  listSteps,
  monthGrid,
  newNudge,
  NUDGE_TIP_GAP_MS,
  nudgeTipEligible,
  openNudgeCount,
  reminderAt,
  reminderDays,
  whenLabel,
  withOutcome,
  withReminder,
  withStatus,
  withStepVerse,
} from "../lib/nudges";
import { mergeSyncData, type SyncData } from "../lib/sync-merge";

// Sunday, Dec 6 2026, 10 AM (tests run in America/Chicago).
const NOW = new Date(2026, 11, 6, 10).getTime();
const HOUR = 3_600_000;
const JOHN_4 = { book: "JHN", chapter: 4, start: 1, end: 54, reference: "John 4" };

test("a new nudge keeps their words, trimmed, private and open, with an optional passage", () => {
  const n = newNudge("  Call Sam  ", NOW, JOHN_4);
  assert.equal(n.text, "Call Sam");
  assert.equal(n.status, "open");
  assert.equal(n.visibility, "private");
  assert.equal(n.verse?.reference, "John 4");
  assert.equal(withStepVerse(n, null, NOW + 1).verse, undefined);
});

test("done and let go keep the date and clear the reminder; going back clears them", () => {
  const n = withReminder(newNudge("Call Sam", NOW), NOW + HOUR, NOW);
  const did = withStatus(n, "acted", NOW + 2 * HOUR, " He picked up ");
  assert.equal(did.doneAt, NOW + 2 * HOUR);
  assert.equal(did.remindAt, null);
  assert.equal(did.outcomeNote, "He picked up");
  const back = withStatus(did, "open", NOW + 3 * HOUR);
  assert.equal(back.doneAt, undefined);
  assert.equal(back.outcomeNote, undefined);
  const gone = withStatus(n, "let_go", NOW + HOUR);
  assert.equal(gone.status, "let_go");
  assert.equal(withOutcome(did, "  ", NOW).outcomeNote, undefined);
});

test("the list puts due nudges first, and the look back holds done and let-go ones", () => {
  const steps = {
    a: newNudge("old", NOW - 5 * HOUR),
    b: newNudge("new", NOW - HOUR),
    c: withReminder(newNudge("due", NOW - 9 * HOUR), NOW - 30_000, NOW),
    d: withStatus(newNudge("did", NOW - 9 * HOUR), "acted", NOW - 2 * HOUR),
    e: withStatus(newNudge("let go", NOW - 9 * HOUR), "let_go", NOW - HOUR),
    f: deletedStep(newNudge("gone", NOW), NOW),
  };
  const { open, done } = listSteps(steps, NOW);
  assert.deepEqual(open.map((s) => s.id), ["c", "b", "a"]);
  assert.deepEqual(done.map((s) => s.id), ["e", "d"]);
  assert.equal(dueStep(steps, NOW)?.id, "c");
  assert.equal(dueStep({ a: steps.a, d: steps.d }, NOW), null);
});

test("reminder days and labels follow the person's own calendar", () => {
  assert.deepEqual(reminderDays(NOW).map((d) => d.label), ["Today", "Tomorrow", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]);
  const evening = reminderAt(0, "evening", NOW);
  assert.equal(new Date(evening).getHours(), 18);
  assert.equal(whenLabel(evening, NOW), "Today at 6 PM");
  assert.equal(whenLabel(reminderAt(1, "morning", NOW), NOW), "Tomorrow at 8 AM");
  assert.equal(whenLabel(reminderAt(5, "midday", NOW), NOW), "Friday at 12 PM");
  assert.equal(whenLabel(reminderAt(8, "afternoon", NOW), NOW), "Dec 14 at 3 PM");
});

test("the badge counts nudges that are still open, including not yet", () => {
  const steps = {
    a: newNudge("Call Sam", NOW),
    b: withStatus(newNudge("Text Mom", NOW), "not_yet", NOW),
    c: withStatus(newNudge("did", NOW), "acted", NOW),
    d: withStatus(newNudge("let go", NOW), "let_go", NOW),
    e: deletedStep(newNudge("gone", NOW), NOW),
  };
  assert.equal(openNudgeCount(steps), 2);
  assert.equal(openNudgeCount({}), 0);
  assert.equal(lastNudgeSavedAt(steps), NOW);
  assert.equal(lastNudgeSavedAt({}), null);
});

test("the Home card invites, lists a few of their words, or asks how a due one went", () => {
  assert.equal(homeNudgeCard({}, NOW).kind, "prompt");
  const open = {
    a: newNudge("Call Sam about Sunday", NOW - 3 * HOUR),
    b: newNudge("Write the note I kept putting off", NOW - HOUR),
    c: newNudge("Sit with Psalm 23 before bed", NOW - 2 * HOUR),
    d: newNudge("One more, past the preview", NOW - 4 * HOUR),
  };
  const list = homeNudgeCard(open, NOW);
  assert.equal(list.kind, "list");
  if (list.kind !== "list") return;
  assert.equal(list.total, 4);
  assert.deepEqual(list.items.map((s) => s.text), [
    "Write the note I kept putting off",
    "Sit with Psalm 23 before bed",
    "Call Sam about Sunday",
  ]);
  const due = { ...open, e: withReminder(newNudge("Check on Dana", NOW - 9 * HOUR), NOW - 30_000, NOW) };
  const check = homeNudgeCard(due, NOW);
  assert.equal(check.kind, "check-in");
  if (check.kind !== "check-in") return;
  assert.equal(check.step.text, "Check on Dana");
});

test("the nudge tip waits for onboarding, an open nudge, a recent save, and a week between showings", () => {
  const base = { now: NOW, onboardingDone: true, openCount: 0, lastSavedAt: null, lastShownAt: null };
  assert.equal(nudgeTipEligible(base), true);
  assert.equal(nudgeTipEligible({ ...base, onboardingDone: false }), false, "first launch, before the goal question");
  assert.equal(nudgeTipEligible({ ...base, openCount: 2 }), false);
  assert.equal(nudgeTipEligible({ ...base, lastSavedAt: NOW - 2 * 86_400_000 }), false, "saved two days ago");
  assert.equal(nudgeTipEligible({ ...base, lastSavedAt: NOW - NUDGE_TIP_GAP_MS }), true, "saved seven days ago");
  assert.equal(nudgeTipEligible({ ...base, lastShownAt: NOW - 3 * 86_400_000 }), false);
  assert.equal(nudgeTipEligible({ ...base, lastShownAt: NOW - NUDGE_TIP_GAP_MS }), true);
  assert.equal(nudgeTipEligible({ ...base, legacyTipSeen: true }), false, "the old one-time tip still counts");
  assert.equal(nudgeTipEligible({ ...base, legacyTipSeen: true, lastShownAt: NOW - NUDGE_TIP_GAP_MS - HOUR }), true);
});

test("the empty Home card hides the tip and does not use up the week", () => {
  const eligible = nudgeTipEligible({ now: NOW, onboardingDone: true, openCount: 0, lastSavedAt: null, lastShownAt: null });
  assert.equal(eligible, true);
  assert.equal(homeNudgeCard({}, NOW).kind, "prompt");
  const hidden = nudgeTipDecision({ place: "home", eligible, homeCard: "prompt", now: NOW });
  assert.equal(hidden.show, false);
  assert.equal(hidden.recordShownAt, null);
  const onRead = nudgeTipDecision({ place: "read", eligible, homeCard: "prompt", now: NOW });
  const onGrow = nudgeTipDecision({ place: "grow", eligible, homeCard: "prompt", now: NOW });
  assert.equal(onRead.show, true);
  assert.equal(onRead.recordShownAt, NOW);
  assert.equal(onGrow.show, true);
  assert.equal(onGrow.recordShownAt, NOW);
  assert.equal(nudgeTipDecision({ place: "read", eligible: false, homeCard: "prompt", now: NOW }).show, false);
  assert.equal(nudgeTipDecision({ place: "home", eligible, homeCard: "list", now: NOW }).recordShownAt, NOW);
});

test("a specific day and time is a moment on that calendar day", () => {
  const tomorrow = defaultReminderClock(NOW);
  assert.equal(new Date(dateFromClock(tomorrow)).getDate(), 7);
  assert.equal(new Date(dateFromClock(tomorrow)).getHours(), 8);
  const at = dateFromClock({ year: 2026, month: 11, day: 20, hour: 9, minute: 30 });
  assert.equal(whenLabel(at, NOW), "Dec 20 at 9:30 AM");
  assert.equal(dayIsPast(2026, 11, 5, NOW), true);
  assert.equal(dayIsPast(2026, 11, 6, NOW), false);
  assert.equal(canShiftMonth(2026, 11, -1, NOW), false);
  assert.equal(canShiftMonth(2026, 11, 1, NOW), true);
  assert.equal(canShiftMonth(2027, 11, 1, NOW), false);
  const grid = monthGrid(2026, 11);
  assert.equal(grid.length % 7, 0);
  assert.equal(grid[2], 1, "December 2026 starts on a Tuesday");
});

test("sync: nudges merge by id, deletions win, and old accounts have none", () => {
  const base = {} as SyncData;
  const local = {
    ...base,
    walkSteps: { a: withStatus(newNudge("Call Sam", NOW), "acted", NOW + HOUR), gone: deletedStep(newNudge("x", NOW), NOW + HOUR) },
    updatedAt: NOW + HOUR,
  };
  const remote = { ...base, walkSteps: { a: newNudge("Call Sam", NOW), gone: newNudge("x", NOW), b: newNudge("Text Mom", NOW) }, updatedAt: NOW };
  const merged = mergeSyncData(local, remote, false);
  assert.deepEqual(Object.keys(merged.walkSteps).sort(), ["a", "b", "gone"]);
  assert.equal(merged.walkSteps.a.status, "acted");
  assert.equal(merged.walkSteps.gone.deleted, true);
  const old = { ...remote } as Record<string, unknown>;
  delete old.walkSteps;
  assert.equal(Object.keys(mergeSyncData(local, old as typeof remote, true).walkSteps).length, 2);
});
