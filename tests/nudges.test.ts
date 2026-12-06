import assert from "node:assert/strict";
import { test } from "node:test";

import {
  deletedStep,
  dueStep,
  listSteps,
  newNudge,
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
