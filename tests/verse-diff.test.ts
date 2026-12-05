import test from "node:test";
import assert from "node:assert/strict";

import { diffVerse, normalize } from "../lib/verse-diff";

test("curly apostrophes and joining em dashes don't count against a correct answer", () => {
  assert.equal(diffVerse("For God’s love—it endures.", "For God's love it endures").accuracy, 1);
  assert.equal(diffVerse("love–it", "love it").accuracy, 1);
});

test("capital letters don't matter", () => {
  assert.equal(diffVerse("Thou hast", "thou hast").accuracy, 1);
});

test("every apostrophe shape is dropped", () => {
  for (const word of ["God's", "God’s", "God‘s", "Godʼs"]) assert.equal(normalize(word), "gods");
});

test("a word that's really missing still counts", () => {
  const r = diffVerse("For God’s love—it endures.", "For God's love endures");
  assert.ok(r.accuracy < 1);
  assert.deepEqual(
    r.tokens.filter((t) => t.type === "missing").map((t) => t.expected),
    ["it"]
  );
});

test("a dash standing alone isn't a word", () => {
  assert.equal(diffVerse("Grace — and peace", "grace and peace").accuracy, 1);
});
