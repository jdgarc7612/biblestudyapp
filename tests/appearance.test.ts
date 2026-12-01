import test from "node:test";
import assert from "node:assert/strict";

import { DEFAULT_APPEARANCE, normalizeAppearance, resolveScheme } from "../lib/appearance";

test("dark is the default look, and unknown values fall back to it", () => {
  assert.equal(DEFAULT_APPEARANCE, "dark");
  assert.equal(normalizeAppearance(undefined), "dark");
  assert.equal(normalizeAppearance("sepia"), "dark");
  assert.equal(normalizeAppearance("light"), "light");
  assert.equal(normalizeAppearance("system"), "system");
});

test("a fixed choice ignores the device; Auto follows it", () => {
  assert.equal(resolveScheme("dark", "light"), "dark");
  assert.equal(resolveScheme("light", "dark"), "light");
  assert.equal(resolveScheme("system", "dark"), "dark");
  assert.equal(resolveScheme("system", "light"), "light");
  assert.equal(resolveScheme("system", null), "light");
});
