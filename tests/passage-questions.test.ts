import test from "node:test";
import assert from "node:assert/strict";

import { passageQuestions } from "../lib/passage-questions";
import type { DeepDiveChapter } from "../data/study/deep-dive/types";

const john11 = {
  book: "john",
  chapter: 11,
  context: [
    { heading: "Thomas the Twin", body: "", v: 16 },
    { heading: "Quiet tears", body: "", v: 35 },
  ],
  theology: [{ title: "A delay that was love", body: "" }],
  application: [],
} as unknown as DeepDiveChapter;

test("no study means no passage chips (Home falls back to the general ones)", () => {
  assert.deepEqual(passageQuestions({ start: 1, end: 5, reference: "John 11:1-5" }, null), []);
  assert.deepEqual(passageQuestions({ start: 1, end: 5, reference: "John 11:1-5" }, undefined), []);
});

test("a reading gets its own topics, verse-anchored ones first", () => {
  const qs = passageQuestions({ start: 17, end: 44, reference: "John 11:17-44" }, john11);
  assert.deepEqual(
    qs.map((q) => q.label),
    ["What's happening here?", "Quiet tears", "A delay that was love"],
  );
  assert.equal(qs[1].question, 'Tell me more about "Quiet tears" in John 11:17-44.');
});

test("a single verse skips chapter-wide themes", () => {
  const qs = passageQuestions({ start: 35, end: 35, reference: "John 11:35" }, john11);
  assert.deepEqual(qs.map((q) => q.label), ["What's happening here?", "Quiet tears", "What does this mean for me?"]);
});
