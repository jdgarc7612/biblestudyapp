import assert from "node:assert/strict";
import { test } from "node:test";

import {
  chapterReflections,
  deletedReflection,
  newReflection,
  reflectPlan,
  withReflectionNudge,
  type ChapterReflection,
} from "../lib/reflections";
import { mergeSyncData, type SyncData } from "../lib/sync-merge";

const NOW = new Date(2026, 11, 9, 10).getTime();
const DAY = 86_400_000;

const at = (book: string, chapter: number, question: number, text: string, when: number) =>
  newReflection(book, chapter, question, text, when);

test("an answer keeps their words, trimmed, with its chapter and question", () => {
  const r = at("luke", 10, 0, "  Ben's move  ", NOW);
  assert.equal(r.text, "Ben's move");
  assert.equal(r.book, "luke");
  assert.equal(r.question, 0);
  assert.equal(r.nudgeId, undefined);
  assert.equal(withReflectionNudge(r, "n1", NOW + 1).nudgeId, "n1");
  const gone = deletedReflection(r, NOW + 2);
  assert.equal(gone.deleted, true);
  assert.equal(gone.text, "", "a deleted answer keeps none of its words");
});

test("a chapter's answers are its own, newest first, without deleted ones", () => {
  const all: Record<string, ChapterReflection> = {
    a: at("luke", 10, 0, "first", NOW),
    b: at("luke", 10, 1, "second", NOW + DAY),
    c: at("luke", 11, 0, "other chapter", NOW + 2 * DAY),
    d: deletedReflection(at("luke", 10, 2, "gone", NOW + 3 * DAY), NOW + 3 * DAY),
  };
  assert.deepEqual(chapterReflections(all, "luke", 10).map((r) => r.id), ["b", "a"]);
});

test("the card starts with the first question, then offers the next unanswered one", () => {
  assert.deepEqual(reflectPlan({}, "luke", 10, 3), { last: null, question: 0 });
  const one = { a: at("luke", 10, 0, "x", NOW) };
  const plan = reflectPlan(one, "luke", 10, 3);
  assert.equal(plan.last?.id, "a");
  assert.equal(plan.question, 1);
  const two = { ...one, b: at("luke", 10, 2, "y", NOW + DAY) };
  assert.equal(reflectPlan(two, "luke", 10, 3).question, 1, "skips back to the one still unanswered");
});

test("when every question has an answer, it moves on from the last one", () => {
  const all = {
    a: at("luke", 10, 0, "x", NOW),
    b: at("luke", 10, 1, "y", NOW + DAY),
    c: at("luke", 10, 2, "z", NOW + 2 * DAY),
  };
  assert.equal(reflectPlan(all, "luke", 10, 3).question, 0);
  assert.equal(reflectPlan({ ...all, d: at("luke", 10, 0, "again", NOW + 3 * DAY) }, "luke", 10, 3).question, 1);
  assert.equal(reflectPlan({ a: at("luke", 10, 0, "only", NOW) }, "luke", 10, 1).question, 0);
});

test("sync: answers merge by id, deletions win, and old accounts have none", () => {
  const base = {} as SyncData;
  const local = {
    ...base,
    chapterReflections: { a: at("luke", 10, 0, "mine", NOW), gone: deletedReflection(at("luke", 10, 1, "x", NOW), NOW + DAY) },
    updatedAt: NOW + DAY,
  };
  const remote = { ...base, chapterReflections: { gone: at("luke", 10, 1, "x", NOW), b: at("john", 3, 0, "there", NOW) }, updatedAt: NOW };
  const merged = mergeSyncData(local, remote, false);
  assert.deepEqual(Object.keys(merged.chapterReflections).sort(), ["a", "b", "gone"]);
  assert.equal(merged.chapterReflections.gone.deleted, true);
  const old = { ...remote } as Record<string, unknown>;
  delete old.chapterReflections;
  assert.equal(Object.keys(mergeSyncData(local, old as typeof remote, true).chapterReflections).length, 2);
});
