import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { rangeBounds, verseAt, verseStart } from "../lib/audio-timings";
import type { BookAudioTimings, ChapterAudioTimings } from "../lib/audio-bible-types";

const books: { id: string; chapters: number }[] = JSON.parse(readFileSync("data/bible/books.json", "utf8"));
const load = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8"));

const sample: ChapterAudioTimings = [20, [0.4, 2], [[1, 3, 8], [2, 8.7, 14], [3, 14.6, 19.5]]];

test("verseAt follows the reading and is null during the heading", () => {
  assert.equal(verseAt(sample, 1), null);
  assert.equal(verseAt(sample, 3), 1);
  assert.equal(verseAt(sample, 8.65), 2);
  assert.equal(verseAt(sample, 19.9), 3);
  assert.equal(verseAt(null, 5), null);
});

test("verseStart starts a breath early", () => {
  assert.equal(verseStart(sample, 2), 8.58);
  assert.equal(verseStart(sample, 9), null);
});

test("rangeBounds covers a run of verses, ending just after the last one", () => {
  assert.deepEqual(rangeBounds(sample, 2, 3), { from: 8.58, to: 19.65 });
  assert.deepEqual(rangeBounds(sample, 1, 1), { from: 2.88, to: 8.15 });
  assert.equal(rangeBounds(sample, 2, 9), null);
  assert.equal(rangeBounds(null, 1, 1), null);
});

for (const version of ["bsb", "web", "kjv"]) test(`every book's ${version.toUpperCase()} audio timings match its text, verse for verse`, () => {
  for (const book of books) {
    const timings = load<BookAudioTimings>(`data/audio/${version}/${book.id}.json`);
    const text = load<{ c: string[][] }>(`data/bible/${version}/${book.id}.json`);
    assert.equal(timings.c.length, book.chapters, `${book.id} chapters`);
    timings.c.forEach(([duration, , verses], i) => {
      const where = `${book.id} ${i + 1}`;
      const expected = text.c[i].map((v, n) => (v.trim() ? n + 1 : 0)).filter(Boolean);
      assert.deepEqual(verses.map((v) => v[0]), expected, `${where} verse numbers`);
      let last = 0;
      for (const [verse, start, end] of verses) {
        assert.ok(start >= last && end > start, `${where}:${verse} times`);
        last = end;
      }
      assert.ok(last <= duration + 0.05, `${where} ends within the chapter`);
    });
  }
});
