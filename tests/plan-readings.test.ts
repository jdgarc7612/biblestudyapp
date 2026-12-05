import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { STUDY_PLANS } from "../data/study/plans";

const books = JSON.parse(readFileSync("data/bible/books.json", "utf8")) as { id: string }[];
const chapters = (book: string): string[][] =>
  JSON.parse(readFileSync(`data/bible/bsb/${book}.json`, "utf8")).c;

test("every guided study reading points at verses that exist", () => {
  for (const plan of STUDY_PLANS) {
    plan.days.forEach((day, i) => {
      for (const r of day.readings) {
        const where = `${plan.id} day ${i + 1}: ${r.book} ${r.chapter}`;
        assert.ok(books.some((b) => b.id === r.book), `${where}: unknown book`);
        const ch = chapters(r.book)[r.chapter - 1];
        assert.ok(ch, `${where}: no such chapter`);
        if (r.start != null) {
          assert.ok(r.start >= 1 && (r.end ?? r.start) >= r.start, `${where}: bad range`);
          assert.ok((r.end ?? r.start) <= ch.length, `${where}: verse ${r.end} past ${ch.length}`);
        }
      }
    });
  }
});

test("30 Big Questions has 30 days, each a question with a short answer and two questions", () => {
  const plan = STUDY_PLANS.find((p) => p.id === "big-questions");
  assert.ok(plan);
  assert.equal(plan.days.length, 30);
  for (const day of plan.days) {
    assert.ok(day.title.endsWith("?"), `${day.title}: title should be the question`);
    assert.ok(day.answer && day.answer.length >= 1 && day.answer.length <= 3, `${day.title}: answer`);
    assert.equal(day.questions.length, 2, `${day.title}: two reflection questions`);
    assert.ok(day.readings.length >= 1 && day.readings.length <= 3, `${day.title}: one to three passages`);
  }
  assert.equal(new Set(plan.days.map((d) => d.title)).size, 30, "no repeated questions");
});
