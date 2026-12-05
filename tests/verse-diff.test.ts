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

test("a hyphenated word counts whether it's typed with a hyphen, a space or run together (James 1:15)", () => {
  const verse =
    "Then after desire has conceived, it gives birth to sin; and sin, when it is full-grown, gives birth to death.";
  const typed = "Then after desire has conceived it gives birth to sin and sin when it is";
  for (const word of ["full grown", "full-grown", "fullgrown", "Full Grown"]) {
    assert.equal(diffVerse(verse, `${typed} ${word} gives birth to death`).accuracy, 1, word);
  }
  assert.equal(diffVerse("his mother-in-law", "his mother in law").accuracy, 1);
});

test("leaving out half of a hyphenated word still counts as a miss", () => {
  assert.ok(diffVerse("when it is full-grown, gives", "when it is full gives").accuracy < 1);
  assert.ok(diffVerse("when it is full-grown, gives", "when it is grown gives").accuracy < 1);
});
