import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { buildQuickCheck } from "../lib/quick-check";
import { boldStartSegments } from "../lib/reading-prefs";
import type { BookHeadings } from "../lib/headings";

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

const verses = [
  { verse: 1, text: "In the beginning God created the heavens and the earth." },
  { verse: 2, text: "Now the earth was formless and void, and darkness was over the surface of the deep." },
  { verse: 3, text: "And God said, Let there be light, and there was light, shining over the waters." },
  { verse: 4, text: "And God saw that the light was good, and He separated the light from the darkness." },
  { verse: 5, text: "God called the light day, and the darkness He called night. And there was evening." },
  { verse: 6, text: "And God said, Let there be an expanse between the waters, to separate the waters." },
];
const headings: BookHeadings = {
  "1": [[1, "The Creation", 1], [3, "The First Day", 1], [6, "The Second Day", 1]],
  "2": [[1, "The Seventh Day", 1]],
  "3": [[1, "The Serpent's Deception", 1]],
  "4": [[1, "Cain and Abel", 1]],
  "6": [[1, "Wickedness in the World", 1]],
};

test("a quick check asks three questions, each with its answer among the choices", () => {
  const qs = buildQuickCheck({ bookName: "Genesis", chapter: 1, verses, headings, seed: "2026-12-01" });
  assert.equal(qs.length, 3);
  assert.deepEqual(qs.map((q) => q.kind).slice(0, 2), ["heading", "order"]);
  for (const q of qs) {
    assert.ok(q.answer >= 0 && q.answer < q.choices.length, q.prompt);
    assert.equal(new Set(q.choices).size, q.choices.length, "no repeated choices");
  }
  const [heading, order, blank] = qs;
  assert.ok(["The Creation", "The First Day", "The Second Day"].includes(heading.choices[heading.answer]));
  // Chapter 2's heading is too close to count as a wrong answer.
  assert.ok(!heading.choices.includes("The Seventh Day"));
  assert.equal(order.choices[order.answer], "The Creation");
  assert.match(blank.passage ?? "", /_____/);
  const filled = (blank.passage ?? "").replace("_____", blank.choices[blank.answer]);
  assert.equal(filled.toLowerCase(), verses.find((v) => v.verse === blank.verse)!.text.toLowerCase());
});

test("the same day gives the same questions", () => {
  const a = buildQuickCheck({ bookName: "Genesis", chapter: 1, verses, headings, seed: "x" });
  const b = buildQuickCheck({ bookName: "Genesis", chapter: 1, verses, headings, seed: "x" });
  assert.deepEqual(a, b);
});

test("a chapter without headings still gets fill-in questions, and an empty one gets none", () => {
  const qs = buildQuickCheck({ bookName: "Genesis", chapter: 1, verses, headings: {}, seed: "y" });
  assert.ok(qs.length >= 2);
  assert.ok(qs.every((q) => q.kind === "blank"));
  assert.deepEqual(buildQuickCheck({ bookName: "Genesis", chapter: 1, verses: [], headings, seed: "y" }), []);
});

// Every chapter of the bundled BSB, with its real headings.
test("nearly every real chapter gets a quick check, and every question is sound", () => {
  const books = JSON.parse(readFileSync("data/bible/books.json", "utf8")) as { id: string; name: string }[];
  let total = 0;
  let offered = 0;
  for (const book of books) {
    const file = book.id;
    const text = JSON.parse(readFileSync(`data/bible/bsb/${file}.json`, "utf8")) as { c: string[][] };
    const heads = JSON.parse(readFileSync(`data/bible/headings/${file}.json`, "utf8")) as BookHeadings;
    text.c.forEach((chapterText, i) => {
      const chapter = i + 1;
      const vs = chapterText.map((t, j) => ({ verse: j + 1, text: t }));
      const qs = buildQuickCheck({ bookName: book.name, chapter, verses: vs, headings: heads, seed: "2026-12-01" });
      total++;
      if (qs.length >= 2) offered++;
      for (const q of qs) {
        assert.ok(q.answer >= 0 && q.choices.length >= 2, `${book.name} ${chapter}`);
        assert.equal(new Set(q.choices).size, q.choices.length, `${book.name} ${chapter}: ${q.choices}`);
      }
    });
  }
  assert.ok(offered / total > 0.97, `${offered} of ${total}`);
});
