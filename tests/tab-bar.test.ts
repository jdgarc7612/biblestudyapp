import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_TABS, normalizeTabs, toggleTab } from "../lib/tab-bar";

test("normalizeTabs keeps order, drops unknowns and never leaves none", () => {
  assert.deepEqual(normalizeTabs(["circles", "read", "nope"]), ["read", "circles"]);
  assert.deepEqual(normalizeTabs(["circles", "ai", "study", "read"]), ["read", "study", "ai"]);
  assert.deepEqual(normalizeTabs([]), DEFAULT_TABS);
  assert.deepEqual(normalizeTabs(undefined), DEFAULT_TABS);
});

test("toggleTab swaps within three and refuses none or a fourth", () => {
  assert.equal(toggleTab(["read", "study", "ai"], "circles"), null);
  assert.deepEqual(toggleTab(["read", "study", "ai"], "ai"), ["read", "study"]);
  assert.deepEqual(toggleTab(["read", "study"], "circles"), ["read", "study", "circles"]);
  assert.equal(toggleTab(["read"], "read"), null);
});
