import assert from "node:assert/strict";
import { test } from "node:test";

import {
  groupInviteMessage,
  groupJoinPath,
  highlightChanges,
  memberProgressLabel,
  memoryChanges,
  parseGroupCode,
  personLabel,
  personShort,
  planChanges,
  progressDays,
  timeAgo,
} from "../lib/together";

const NOW = 1_800_000_000_000;

test("names people the way friends know them", () => {
  assert.equal(personLabel({ username: "grace_notes", display_name: "Grace" }), "Grace (@grace_notes)");
  assert.equal(personShort({ username: "grace_notes", display_name: null }), "@grace_notes");
});

test("reads a study code from a link or a pasted code", () => {
  assert.equal(parseGroupCode("https://app.omeora.com/together/join?code=0c1bfbb504"), "0C1BFBB504");
  assert.equal(parseGroupCode(" 0c1b-fbb504 "), "0C1BFBB504");
  assert.equal(parseGroupCode("hello"), null);
  assert.equal(groupJoinPath("0C1BFBB504"), "/together/join?code=0C1BFBB504");
  assert.match(groupInviteMessage("The Sermon on the Mount", "https://x"), /"The Sermon on the Mount".*https:\/\/x$/);
});

test("labels progress", () => {
  assert.equal(memberProgressLabel([], 7), "Not started");
  assert.equal(memberProgressLabel([1, 2, 3], 7), "3 of 7 days done");
  assert.equal(memberProgressLabel([1, 2, 3, 4, 5, 6, 7], 7), "Finished");
  assert.deepEqual(progressDays({ startedOn: "2026-12-01", done: { 3: "x", 1: "y" }, updatedAt: 0 } as never), [1, 3]);
});

test("shares only fresh highlight changes", () => {
  const before = { "john-3-16-16": { color: "yellow", updatedAt: NOW - 120_000 } };
  const after = {
    "john-3-16-16": { color: null, updatedAt: NOW - 1000 },
    "ps-23-1-1": { color: "green", updatedAt: NOW - 1000 },
    "gen-1-1-1": { color: "pink", updatedAt: NOW - 3_600_000 },
  };
  assert.deepEqual(highlightChanges(before as never, after as never, NOW), [
    { kind: "highlight", ref: "john-3-16-16", remove: true },
    { kind: "highlight", ref: "ps-23-1-1", color: "green" },
  ]);
});

test("shares study days finished today, and a finished study", () => {
  const today = "2026-12-02";
  const before = { sotm: { startedOn: "2026-11-30", done: { 1: "2026-11-30", 2: "2026-12-01" }, updatedAt: 1 } };
  const after = { sotm: { startedOn: "2026-11-30", done: { 1: "2026-11-30", 2: "2026-12-01", 3: today }, updatedAt: 2 } };
  assert.deepEqual(planChanges(before as never, after as never, () => 3, today), [
    { kind: "plan_day", ref: "sotm/3" },
    { kind: "plan_done", ref: "sotm" },
  ]);
  const undone = { sotm: { ...before.sotm, done: { 1: "2026-11-30" }, updatedAt: 3 } };
  assert.deepEqual(planChanges(before as never, undone as never, () => 3, today), [{ kind: "plan_day", ref: "sotm/2", remove: true }]);
});

test("a study excluded from the public feed shares no completion or progress event", () => {
  const today = "2026-12-02";
  const after = { "rooted-together": { startedOn: today, done: { 1: today }, updatedAt: 1 } };
  assert.deepEqual(planChanges({}, after, () => 1, today, (id) => id !== "rooted-together"), []);
});

test("shares memory verses added today only", () => {
  const cards = [
    { id: "john-3-16-16", dateAdded: "2026-12-02" },
    { id: "ps-23-1-1", dateAdded: "2026-11-01" },
  ];
  assert.deepEqual(memoryChanges(new Set(), cards, "2026-12-02"), [{ kind: "memory_verse", ref: "john-3-16-16" }]);
});

test("says how long ago", () => {
  assert.equal(timeAgo(new Date(NOW - 20_000).toISOString(), NOW), "now");
  assert.equal(timeAgo(new Date(NOW - 5 * 60_000).toISOString(), NOW), "5m");
  assert.equal(timeAgo(new Date(NOW - 3 * 3_600_000).toISOString(), NOW), "3h");
  assert.equal(timeAgo(new Date(NOW - 2 * 86_400_000).toISOString(), NOW), "2d");
});
