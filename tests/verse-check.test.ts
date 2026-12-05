import { test } from "node:test";
import assert from "node:assert/strict";

import { bookIdsIn, checkReferences, verseCheckNote, type VerseCount } from "../lib/verse-check";

// Verse counts for the chapters these tests use; anything else reads as "not loaded yet".
const COUNTS: Record<string, number> = { "john 3": 36, "romans 8": 39, "psalms 23": 6, "john 4": 54 };
const count: VerseCount = (book, chapter) => COUNTS[`${book} ${chapter}`];

test("real references pass and repeats count once", () => {
  const check = checkReferences("See **John 3:16** and **Romans 8:28-30**, and again John 3:16.", count);
  assert.deepEqual(check, { real: 2, missing: [], pending: false });
  assert.equal(verseCheckNote(check), "All 2 verses cited here are in the Bible. Tap one to read it in context.");
});

test("a verse past the end of the chapter is missing", () => {
  const check = checkReferences("**Romans 8:45** says so, and **John 3:16** too.", count);
  assert.deepEqual(check.missing, ["Romans 8:45"]);
  assert.equal(check.real, 1);
  assert.equal(verseCheckNote(check), "Romans 8:45 isn't in the Bible, so it isn't linked. Treat that part with care.");
});

test("a range that runs past the end is missing", () => {
  assert.deepEqual(checkReferences("**Psalm 23:4-9**", count).missing, ["Psalm 23:4-9"]);
});

test("two missing references are named together", () => {
  const note = verseCheckNote(checkReferences("**John 3:40** and **Romans 8:50**", count));
  assert.equal(note, "John 3:40 and Romans 8:50 aren't in the Bible, so they aren't linked. Treat that part with care.");
});

test("a whole chapter needs no verse count", () => {
  const check = checkReferences("Read Psalm 23 tonight.", count);
  assert.deepEqual(check, { real: 1, missing: [], pending: false });
  assert.equal(verseCheckNote(check), "The verse cited here is in the Bible. Tap it to read it in context.");
});

test("a range into the next chapter keeps its start verse", () => {
  assert.deepEqual(checkReferences("John 3:36-4:2", count).missing, []);
});

test("while a book is loading, nothing is shown", () => {
  const check = checkReferences("**Genesis 1:1**", count);
  assert.equal(check.pending, true);
  assert.equal(verseCheckNote(check), "");
});

test("an answer with no references gets no note", () => {
  assert.equal(verseCheckNote(checkReferences("God is faithful.", count)), "");
});

test("books to load are listed once", () => {
  assert.deepEqual(bookIdsIn("John 3:16, John 4:1 and Romans 8:1"), ["john", "romans"]);
});
