import test from "node:test";
import assert from "node:assert/strict";

import { duoLayout, isDuoScreen } from "../lib/duo";

const DUO = { width: 466, height: 678, scale: 3 };
const none = { top: 0, right: 0, bottom: 0, left: 0 };

test("only the Duo's screen counts, in either orientation", () => {
  assert.equal(isDuoScreen(466, 678, 3), true);
  assert.equal(isDuoScreen(678, 466, 3), true);
  assert.equal(isDuoScreen(390, 844, 3), false);
  assert.equal(isDuoScreen(466, 678, 2), false);
  assert.equal(duoLayout({ width: 390, height: 844, scale: 3 }, { width: 390, height: 844 }, none), null);
});

test("front screen upright puts the tabs in the strip on the right", () => {
  const l = duoLayout(DUO, { width: 466, height: 678 }, { top: 0, right: 84, bottom: 0, left: 0 });
  assert.deepEqual(l, { screen: "cover", landscape: false, tabs: "right", railWidth: 84, railTop: 176, split: null });
});

test("front screen sideways follows the strip to whichever side it is on", () => {
  const l = duoLayout(DUO, { width: 678, height: 466 }, { top: 0, right: 0, bottom: 0, left: 84 });
  assert.equal(l?.tabs, "left");
  assert.equal(l?.landscape, true);
  assert.equal(l?.split, null);
});

test("open sideways splits side by side with the rail in the strip", () => {
  const l = duoLayout(DUO, { width: 951, height: 669 }, { top: 0, right: 84, bottom: 0, left: 0 });
  assert.equal(l?.screen, "open");
  assert.equal(l?.split, "row");
  assert.equal(l?.tabs, "right");
});

test("open upright stacks at the fold with tabs along the bottom", () => {
  const l = duoLayout(DUO, { width: 669, height: 951 }, { top: 84, right: 0, bottom: 0, left: 0 });
  assert.deepEqual(l, { screen: "open", landscape: false, tabs: "bottom", railWidth: 0, railTop: 0, split: "column" });
});

test("front screen with no strip to draw in keeps the tabs at the bottom", () => {
  const l = duoLayout(DUO, { width: 382, height: 512 }, none);
  assert.equal(l?.tabs, "bottom");
  assert.equal(l?.railWidth, 0);
});

test("open sideways with no strip still gets a usable rail", () => {
  const l = duoLayout(DUO, { width: 951, height: 537 }, none);
  assert.equal(l?.tabs, "right");
  assert.equal(l?.railWidth, 76);
  assert.equal(l?.railTop, 12);
});
