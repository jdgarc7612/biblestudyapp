import assert from "node:assert/strict";
import { test } from "node:test";

import { restoreOffer, restoredStreak, updateStreakForToday } from "../lib/rewards";

const today = "2026-12-05";

test("restore is offered for a 7-day streak after 1 or 2 missed days, and not otherwise", () => {
  assert.deepEqual(restoreOffer({ current: 12, lastDate: "2026-12-03" }, null, today), { streak: 12, missed: 1, cost: 25 });
  assert.deepEqual(restoreOffer({ current: 8, lastDate: "2026-12-02" }, null, today), { streak: 8, missed: 2, cost: 50 });
  assert.equal(restoreOffer({ current: 6, lastDate: "2026-12-03" }, null, today), null, "under 7 days");
  assert.equal(restoreOffer({ current: 12, lastDate: "2026-12-01" }, null, today), null, "3 missed days");
  assert.equal(restoreOffer({ current: 12, lastDate: "2026-12-04" }, null, today), null, "still alive");
});

test("logging after a gap records the break, which lasts the day and restores with today counted", () => {
  const r = updateStreakForToday({ current: 12, longest: 12, lastDate: "2026-12-03" }, today);
  assert.equal(r.current, 1);
  assert.deepEqual(r.broke, { streak: 12, missed: 1, date: today });
  const offer = restoreOffer({ current: r.current, lastDate: r.lastDate }, r.broke, today);
  assert.deepEqual(offer, { streak: 12, missed: 1, cost: 25 });
  assert.deepEqual(restoredStreak({ current: 1, lastDate: today }, offer!, today), { current: 13, lastDate: today });
  assert.equal(restoreOffer({ current: 13, lastDate: today }, r.broke, today), null, "gone once restored");
  assert.equal(restoreOffer({ current: 1, lastDate: "2026-12-06" }, r.broke, "2026-12-06"), null, "gone the next day");
});

test("restoring before today's activity picks the streak up from yesterday", () => {
  const offer = restoreOffer({ current: 12, lastDate: "2026-12-02" }, null, today)!;
  assert.deepEqual(restoredStreak({ current: 12, lastDate: "2026-12-02" }, offer, today), { current: 12, lastDate: "2026-12-04" });
  assert.equal(updateStreakForToday({ current: 12, longest: 12, lastDate: "2026-12-04" }, today).current, 13);
});
