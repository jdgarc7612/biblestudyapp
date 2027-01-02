import test from "node:test";
import assert from "node:assert/strict";

import { BOLD, EMPHASIS, ITALIC } from "../lib/emphasis";

const split = (s: string) => s.split(EMPHASIS).filter(Boolean);

test("an *italic* Hebrew word is split out and matched as italic", () => {
  const parts = split("The Hebrew word behind it, *machseh*, comes from a root");
  assert.deepEqual(parts, ["The Hebrew word behind it, ", "*machseh*", ", comes from a root"]);
  assert.equal(parts[1].match(ITALIC)?.[1], "machseh");
  assert.equal(parts[1].match(BOLD), null);
});

test("**bold** still works and isn't read as italic", () => {
  const parts = split("a **strong** word");
  assert.deepEqual(parts, ["a ", "**strong**", " word"]);
  assert.equal(parts[1].match(BOLD)?.[1], "strong");
  assert.equal(parts[1].match(ITALIC), null);
});

test("a spaced asterisk is left alone", () => {
  assert.deepEqual(split("5 * 3 and 4 * 2"), ["5 * 3 and 4 * 2"]);
});
