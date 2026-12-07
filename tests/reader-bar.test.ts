import assert from "node:assert/strict";
import { test } from "node:test";

import { chapterTitle } from "../lib/bible";
import {
  chapterTextBudget,
  estimateChapterLabelWidth,
  nextPlayVisibility,
  pickChapterLabel,
  readerBarFixed,
  readerPillSlot,
} from "../lib/reader-bar";

const PHONES = [320, 375, 390];

function label(name: string, short: string, chapter: number, width: number) {
  return pickChapterLabel(chapterTitle(name, chapter), chapterTitle(short, chapter), readerPillSlot(width, 2));
}

test("the read bar keeps back, the pill, and both icons inside a phone", () => {
  for (const width of PHONES) {
    const fixed = readerBarFixed(2);
    assert.ok(fixed < width, `${width}`);
    assert.equal(readerPillSlot(width, 2) + fixed, width);
    assert.ok(readerPillSlot(width, 2) > 80);
  }
});

test("long chapter names shorten when the pill is tight, and the short name still fits", () => {
  assert.equal(label("2 Thessalonians", "2 Thess", 3, 320), "2 Thess 3");
  assert.equal(label("Ecclesiastes", "Eccl", 1, 320), "Eccl 1");
  assert.equal(label("2 Thessalonians", "2 Thess", 3, 375), "2 Thessalonians 3");
  assert.equal(label("2 Thessalonians", "2 Thess", 3, 390), "2 Thessalonians 3");
  assert.equal(label("Ecclesiastes", "Eccl", 1, 390), "Ecclesiastes 1");
  for (const width of PHONES) {
    const budget = chapterTextBudget(readerPillSlot(width, 2));
    for (const [name, short, chapter] of [
      ["2 Thessalonians", "2 Thess", 3],
      ["Ecclesiastes", "Eccl", 1],
      ["John", "John", 3],
      ["Song of Songs", "Song", 1],
    ] as const) {
      const chosen = label(name, short, chapter, width);
      assert.ok(estimateChapterLabelWidth(chosen) <= budget, `${chosen} @ ${width}`);
    }
    assert.equal(label("John", "John", 3, width), "John 3");
  }
});

test("the play button hides while scrolling down and returns on the way up or at the end", () => {
  assert.equal(nextPlayVisibility({ shown: true, y: 40, previousY: 0, atEnd: false }), false);
  assert.equal(nextPlayVisibility({ shown: false, y: 80, previousY: 120, atEnd: false }), true);
  assert.equal(nextPlayVisibility({ shown: false, y: 400, previousY: 390, atEnd: true }), true);
  assert.equal(nextPlayVisibility({ shown: false, y: 4, previousY: 20, atEnd: false }), true);
  assert.equal(nextPlayVisibility({ shown: true, y: 30, previousY: 28, atEnd: false }), true);
});
