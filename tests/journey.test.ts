import assert from "node:assert/strict";
import { test } from "node:test";

import { journeyCounts, liveStreak, sharedJourney } from "../lib/journey";
import { STUDY_PLANS } from "../lib/plans";

test("a streak counts only while it's alive", () => {
  assert.equal(liveStreak(5, "2026-12-04", "2026-12-04"), 5);
  assert.equal(liveStreak(5, "2026-12-03", "2026-12-04"), 5);
  assert.equal(liveStreak(5, "2026-12-02", "2026-12-04"), 0);
  assert.equal(liveStreak(0, "2026-12-04", "2026-12-04"), 0);
  assert.equal(liveStreak(3, null, "2026-12-04"), 0);
});

test("counts verses, finished studies and answered prayers", () => {
  const plan = STUDY_PLANS[0];
  const all: Record<number, string> = {};
  for (let d = 1; d <= plan.days.length; d++) all[d] = "2026-12-01";
  const half = STUDY_PLANS[1];
  const j = journeyCounts(
    {
      memoryDeck: [{}, {}, {}],
      planProgress: {
        [plan.id]: { startedOn: "2026-11-01", done: all, updatedAt: 1 },
        [half.id]: { startedOn: "2026-11-01", done: { 1: "2026-12-01" }, updatedAt: 1 },
        gone: { startedOn: "2026-11-01", done: { 1: "2026-12-01" }, updatedAt: 1 },
      },
      studyEntries: {
        a: { finishedAt: 5 } as never,
        b: { finishedAt: null } as never,
        c: { finishedAt: 5, deleted: true } as never,
      },
      prayerRequests: {
        p: { text: "x", createdAt: 1, updatedAt: 2, answeredAt: 2 } as never,
        q: { text: "y", createdAt: 1, updatedAt: 1 } as never,
      },
      currentReadStreak: 12,
      lastReadDate: "2026-12-04",
    },
    "2026-12-04"
  );
  assert.deepEqual(j, { verses: 3, studies: 2, answered: 1, readStreak: 12 });
  assert.deepEqual(sharedJourney(j), { verses: 3, studies: 2, readStreak: 12 });
  assert.equal("answered" in sharedJourney(j), false);
});
