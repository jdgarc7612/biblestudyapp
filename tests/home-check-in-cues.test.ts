import test from "node:test";
import assert from "node:assert/strict";

import { checkInCueKey, nextCheckInCue, readCheckInReceipts, visibleCheckInHeader } from "../lib/home-check-in-cues";

test("a check-in waits until its heading is visible, not just the bottom of a card", () => {
  const card = { y: 520, height: 190 };
  assert.equal(visibleCheckInHeader(undefined, 0, 620), false);
  assert.equal(visibleCheckInHeader(card, 0, 560), false);
  assert.equal(visibleCheckInHeader(card, 0, 580), true);
  assert.equal(visibleCheckInHeader(card, 550, 390), false);
  assert.equal(visibleCheckInHeader(card, 502, 390), true);
});

test("visible cues are selected one at a time and a new occasion can play", () => {
  const nudge = checkInCueKey("nudge", "same-id", 100);
  const prayer = checkInCueKey("prayer", "same-id", 100);
  assert.notEqual(nudge, prayer);
  const events = { nudge, prayer };
  assert.deepEqual(nextCheckInCue(events, 2, []), { kind: "prayer", key: prayer });
  assert.deepEqual(nextCheckInCue(events, 3, []), { kind: "nudge", key: nudge });
  assert.deepEqual(nextCheckInCue(events, 3, readCheckInReceipts(JSON.stringify([nudge]))), { kind: "prayer", key: prayer });
  assert.equal(nextCheckInCue(events, 3, [nudge, prayer]), null);
  assert.notEqual(checkInCueKey("nudge", "same-id", 200), nudge);
  assert.deepEqual(readCheckInReceipts("bad data"), []);
});
