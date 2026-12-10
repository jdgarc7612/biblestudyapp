import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

import { buildQuickCheck, quickCheckScrollTarget } from "../lib/quick-check";
import type { QuickCheckChapter } from "../data/study/quick-check/types";
import { boldStartSegments } from "../lib/reading-prefs";

test("bold start bolds the first letters of each word and keeps every character", () => {
  const text = "“In the beginning was the Word,” and God's light.";
  const parts = boldStartSegments(text);
  assert.equal(parts.join(""), text);
  const bold = parts.filter((_, i) => i % 2 === 1);
  assert.deepEqual(bold.slice(0, 4), ["I", "t", "begin", "w"]);
  assert.ok(bold.includes("Wo"));
  assert.ok(bold.includes("Go"), "God's counts letters, not the apostrophe");
  assert.deepEqual(boldStartSegments(""), [""]);
});

const sample: QuickCheckChapter = {
  chapter: 10,
  questions: [
    { q: "What has to happen first?", right: "Someone is sent", wrong: ["They keep the law", "They are born into Israel"], why: "Hearing needs a preacher.", v: 14 },
    { q: "What was wrong with their zeal?", right: "It lacked knowledge", wrong: ["They had none", "They had no law"], why: "Zeal without knowledge.", v: 2 },
  ],
};

test("a quick check uses the written questions, with the right answer among the choices", () => {
  const qs = buildQuickCheck(sample, "2026-12-09");
  assert.equal(qs.length, 2);
  qs.forEach((q, i) => {
    const item = sample.questions[i];
    assert.equal(q.prompt, item.q);
    assert.equal(q.choices[q.answer], item.right);
    assert.deepEqual([...q.choices].sort(), [item.right, ...item.wrong].sort());
    assert.equal(q.why, item.why);
    assert.equal(q.verse, item.v);
  });
  assert.deepEqual(buildQuickCheck(sample, "x"), buildQuickCheck(sample, "x"), "same day, same order");
  assert.deepEqual(buildQuickCheck(null, "x"), []);
});

test("the right answer moves around from day to day", () => {
  const spots = new Set<number>();
  for (let d = 1; d <= 20; d++) spots.add(buildQuickCheck(sample, `2026-12-${d}`)[0].answer);
  assert.ok(spots.size >= 2);
});

// Every written book: every chapter once, three sound questions, verses that exist in the BSB.
test("every written quick check is complete and sound", () => {
  const books = JSON.parse(readFileSync("data/bible/books.json", "utf8")) as { id: string; chapters: number }[];
  const dir = "data/study/quick-check";
  const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
  assert.ok(files.length > 0);
  const index = readFileSync(`${dir}/index.ts`, "utf8");
  for (const file of files) {
    const id = file.slice(0, -5);
    const book = books.find((b) => b.id === id);
    assert.ok(book, `${file} is a book`);
    assert.ok(index.includes(`./${file}`), `${file} is in index.ts (run node scripts/quick-check-index.mjs)`);
    const text = JSON.parse(readFileSync(`data/bible/bsb/${id}.json`, "utf8")) as { c: string[][] };
    const chapters = JSON.parse(readFileSync(`${dir}/${file}`, "utf8")) as QuickCheckChapter[];
    assert.deepEqual(
      chapters.map((c) => c.chapter),
      Array.from({ length: book!.chapters }, (_, i) => i + 1),
      `${id} has every chapter once, in order`
    );
    for (const c of chapters) {
      const where = `${id} ${c.chapter}`;
      assert.equal(c.questions.length, 3, `${where} has three questions`);
      for (const q of c.questions) {
        for (const t of [q.q, q.right, q.why, ...q.wrong]) assert.ok(typeof t === "string" && t.trim().length > 0, where);
        assert.equal(q.wrong.length, 2, where);
        const choices = [q.right, ...q.wrong].map((t) => t.trim().toLowerCase());
        assert.equal(new Set(choices).size, 3, `${where}: distinct choices in "${q.q}"`);
        assert.ok(Number.isInteger(q.v) && q.v >= 1 && q.v <= text.c[c.chapter - 1].length, `${where}: verse ${q.v} exists`);
        assert.ok(q.q.length <= 140 && q.why.length <= 220, `${where}: short enough for a phone`);
        for (const t of [q.right, ...q.wrong]) assert.ok(t.length <= 80, `${where}: short choice "${t}"`);
      }
    }
  }
});

test("an explicit Quick Check step change only scrolls back to a clipped card", () => {
  assert.equal(quickCheckScrollTarget(null, 340), null);
  assert.equal(quickCheckScrollTarget(362, 340), null, "leave an already visible question where it is");
  assert.equal(quickCheckScrollTarget(340, 340), null, "the heading is flush with the viewport");
  assert.equal(quickCheckScrollTarget(321, 340), 309, "scroll up to the card, not down to the end");
  assert.equal(quickCheckScrollTarget(4, 161), 0, "never overscroll the top");
});
