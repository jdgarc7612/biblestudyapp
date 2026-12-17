import test from "node:test";
import assert from "node:assert/strict";
import { actedNudgeThisWeek, ageOn, birthdayFrom, checkinDayLine, namesLine, weekProgress, type CircleMember } from "../lib/circle-helpers";
import type { WalkStep } from "../lib/nudges";

const m = (o: Partial<CircleMember>) => ({ display_name: null, username: "x", is_me: false, ...o }) as CircleMember;

test("namesLine uses first names and ends with you", () => {
  assert.equal(namesLine([m({ display_name: "Maya Lee" }), m({ username: "chris" }), m({ is_me: true })]), "Maya, @chris and you");
  assert.equal(namesLine([m({ display_name: "A" }), m({ display_name: "B" }), m({ display_name: "C" }), m({ display_name: "D" })], 2), "A, B and 2 more");
  assert.equal(namesLine([m({ is_me: true })]), "you");
});

test("weekProgress counts only joined people", () => {
  const p = weekProgress([
    m({ status: "joined", checked_in: true, is_me: true }),
    m({ status: "joined", checked_in: false }),
    m({ status: "invited", checked_in: true }),
  ] as CircleMember[]);
  assert.deepEqual(p, { joined: 2, done: 1, meDone: true });
});

test("ageOn counts birthdays that haven't come yet", () => {
  assert.equal(ageOn("2009-04-30", new Date(2026, 3, 29)), 16);
  assert.equal(ageOn("2009-04-30", new Date(2026, 3, 30)), 17);
  assert.equal(ageOn("bad"), null);
});

test("birthdayFrom checks for a real past date", () => {
  const today = new Date(2026, 11, 17);
  assert.equal(birthdayFrom("4", "30", "2009", today), "2009-04-30");
  assert.equal(birthdayFrom("2", "30", "2009", today), null);
  assert.equal(birthdayFrom("1", "1", "2030", today), null);
  assert.equal(birthdayFrom("", "1", "2000", today), null);
});

test("checkinDayLine says today on the day", () => {
  const thu = new Date("2026-12-17T18:00:00Z");
  assert.equal(checkinDayLine(4, thu), "Check-in opens today");
  assert.equal(checkinDayLine(2, thu), "Check-ins open Tuesdays");
});

test("actedNudgeThisWeek offers the latest acted nudge since the week opened", () => {
  const step = (o: Partial<WalkStep>): WalkStep => ({ origin: "nudge", text: "t", status: "acted", createdAt: 0, updatedAt: 0, ...o }) as WalkStep;
  const steps = {
    a: step({ text: "old", doneAt: new Date(2026, 11, 10).getTime() }),
    b: step({ text: "call Mom", doneAt: new Date(2026, 11, 15, 9).getTime() }),
    c: step({ text: "open", status: "open", doneAt: new Date(2026, 11, 16).getTime() }),
    d: step({ text: "live", origin: "live_it", doneAt: new Date(2026, 11, 16).getTime() }),
  };
  assert.deepEqual(actedNudgeThisWeek(steps, "2026-12-14"), { text: "call Mom", day: "Tuesday" });
  assert.equal(actedNudgeThisWeek(steps, "2026-12-16"), null);
  assert.equal(actedNudgeThisWeek(undefined, "2026-12-14"), null);
});
