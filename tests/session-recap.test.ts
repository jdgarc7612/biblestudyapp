import test from "node:test";
import assert from "node:assert/strict";

import { sessionRecap } from "../lib/session-recap";

test("sessionRecap counts grades and finds the soonest return", () => {
  const due: Record<string, string> = { a: "2026-12-09T10:00:00.000Z", b: "2026-12-06T10:00:00.000Z", c: "2026-12-20T10:00:00.000Z" };
  const recap = sessionRecap(
    [
      { id: "a", grade: "good" },
      { id: "b", grade: "again" },
      { id: "c", grade: "easy" },
      { id: "gone", grade: "hard" },
    ],
    (id) => due[id]
  );
  assert.deepEqual(recap.counts, { again: 1, hard: 1, good: 1, easy: 1 });
  assert.equal(recap.solid, 2);
  assert.equal(recap.total, 4);
  assert.equal(recap.nextDue, "2026-12-06T10:00:00.000Z");
  assert.equal(sessionRecap([], () => undefined).nextDue, null);
});
