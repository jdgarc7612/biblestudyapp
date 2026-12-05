import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { CONTEXT_NOTES } from "../data/study/context-notes-all";
import {
  contextNoteLoaders,
  findChapterNote,
  findContextNote,
  loadContextNotes,
} from "../data/study/context-notes";

test("context notes: one Setting card per chapter", () => {
  const seen = new Set<string>();
  for (const n of CONTEXT_NOTES) {
    const key = `${n.book} ${n.chapter} ${n.start ?? ""}`;
    assert.ok(!seen.has(key), `duplicate note for ${key}`);
    seen.add(key);
    assert.ok(n.title && n.setting, `empty note for ${key}`);
  }
});

test("context notes: every word to notice is in its verse", () => {
  const books: Record<string, { c: [string, number, number][][][] }> = {};
  for (const n of CONTEXT_NOTES) {
    books[n.book] ??= JSON.parse(fs.readFileSync(`data/original/${n.book}.json`, "utf8"));
    for (const w of n.words) {
      const verse = books[n.book].c[n.chapter - 1]?.[w.v - 1] ?? [];
      assert.ok(verse.some((t) => t[1] === w.s), `${n.book} ${n.chapter}:${w.v} has no Strong's ${w.s}`);
    }
  }
});

test("context notes: each book loads the same notes, in the same order, as the full list", async () => {
  const books = new Set(CONTEXT_NOTES.map((n) => n.book));
  assert.deepEqual([...books].sort(), Object.keys(contextNoteLoaders).sort());
  for (const book of books) {
    const loaded = await loadContextNotes(book);
    assert.deepEqual(loaded, CONTEXT_NOTES.filter((n) => n.book === book), book);
  }
});

test("context notes: lookups find the same note as before the split", async () => {
  const genesis = await loadContextNotes("genesis");
  const chapter = findChapterNote(genesis, "genesis", 3);
  assert.equal(chapter, CONTEXT_NOTES.find((n) => n.book === "genesis" && n.chapter === 3));
  assert.ok(chapter?.setting);
  const john = await loadContextNotes("john");
  const verse = findContextNote(john, "john", 3, 16);
  assert.ok(verse && verse.book === "john" && verse.chapter === 3);
  assert.equal(findContextNote(john, "john", 99, 1), null);
});
