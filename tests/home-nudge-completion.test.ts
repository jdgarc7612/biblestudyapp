import assert from "node:assert/strict";
import test from "node:test";

import { recordHomeNudgeCompletion, takeHomeNudgeCompletion } from "../lib/home-nudge-completion";

test("a Home completion is consumed once", () => {
  recordHomeNudgeCompletion("account", "nudge", 1000);
  assert.equal(takeHomeNudgeCompletion("account", 2000), "nudge");
  assert.equal(takeHomeNudgeCompletion("account", 2001), null);
});

test("a Home completion doesn't carry over to another account or wait indefinitely", () => {
  recordHomeNudgeCompletion("one", "nudge", 1000);
  assert.equal(takeHomeNudgeCompletion("two", 2000), null);
  assert.equal(takeHomeNudgeCompletion("one", 2001), null);
  recordHomeNudgeCompletion("one", "new nudge", 1000);
  assert.equal(takeHomeNudgeCompletion("one", 61_000), null);
});
