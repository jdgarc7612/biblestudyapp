import assert from "node:assert/strict";
import { test } from "node:test";
import {
  activeStreakCelebrations, EMPTY_STREAK_CELEBRATIONS, queueStreakCelebration, scopeStreakCelebrations,
} from "../lib/streak-celebration";

const DAY = "2026-12-10";
const NEXT_DAY = "2026-12-11";
const PROGRESS = { read: { lastDay: DAY, count: 5 }, memory: { lastDay: DAY, count: 11 } };

test("a reading day qualifies only for reading; existing counts alone don't qualify", () => {
  assert.deepEqual(activeStreakCelebrations(EMPTY_STREAK_CELEBRATIONS, null, DAY, PROGRESS), {});
  const state = queueStreakCelebration(EMPTY_STREAK_CELEBRATIONS, "read", { day: DAY, count: 5 });
  assert.deepEqual(activeStreakCelebrations(state, null, DAY, PROGRESS), { read: { day: DAY, count: 5 } });
});

test("both qualifying streaks keep their own event across a restart and midnight", () => {
  const memory = queueStreakCelebration(EMPTY_STREAK_CELEBRATIONS, "memory", { day: DAY, count: 11 });
  const both = queueStreakCelebration(memory, "read", { day: DAY, count: 5 });
  const restored = JSON.parse(JSON.stringify(both));
  assert.deepEqual(activeStreakCelebrations(restored, null, NEXT_DAY, PROGRESS), {
    read: { day: DAY, count: 5 }, memory: { day: DAY, count: 11 },
  });
  assert.deepEqual(activeStreakCelebrations(restored, null, "2026-12-12", PROGRESS), {});
});

test("newly earned progress supersedes any unseen earlier day of the same streak", () => {
  const before = queueStreakCelebration(EMPTY_STREAK_CELEBRATIONS, "read", { day: DAY, count: 5 });
  const next = queueStreakCelebration(before, "read", { day: NEXT_DAY, count: 6 });
  assert.deepEqual(activeStreakCelebrations(next, null, NEXT_DAY, {
    ...PROGRESS, read: { lastDay: NEXT_DAY, count: 6 },
  }), { read: { day: NEXT_DAY, count: 6 } });
  assert.deepEqual(activeStreakCelebrations(next, null, NEXT_DAY, PROGRESS), {});
});

test("a replaced count and another account never play an old event", () => {
  const state = queueStreakCelebration(scopeStreakCelebrations(EMPTY_STREAK_CELEBRATIONS, "one"), "memory", { day: DAY, count: 11 });
  assert.equal(scopeStreakCelebrations(state, "one"), state);
  assert.deepEqual(activeStreakCelebrations(state, "two", DAY, PROGRESS), {});
  assert.deepEqual(scopeStreakCelebrations(state, "two"), { ownerId: "two", pending: {} });
  assert.deepEqual(activeStreakCelebrations(state, "one", DAY, {
    ...PROGRESS, memory: { lastDay: DAY, count: 12 },
  }), {});
});
