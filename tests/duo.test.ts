import test from "node:test";
import assert from "node:assert/strict";

import { duoInsets, duoLayout, isDuoScreen } from "../lib/duo";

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
  assert.deepEqual(l, { screen: "cover", landscape: false, tabs: "right", railWidth: 84, railTop: 176, railBottom: 16, split: null });
});

test("front screen sideways follows the strip to whichever side it is on", () => {
  const l = duoLayout(DUO, { width: 678, height: 466 }, { top: 0, right: 0, bottom: 0, left: 84 });
  assert.equal(l?.tabs, "left");
  assert.equal(l?.railBottom, 84);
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
  assert.deepEqual(l, { screen: "open", landscape: false, tabs: "bottom", railWidth: 0, railTop: 0, railBottom: 0, split: "column" });
});

test("front screen with no strip to draw in keeps the tabs at the bottom", () => {
  const l = duoLayout(DUO, { width: 382, height: 512 }, none);
  assert.equal(l?.tabs, "bottom");
  assert.equal(l?.railWidth, 0);
});

test("open sideways with no strip keeps the split but puts the tabs at the bottom", () => {
  const l = duoLayout(DUO, { width: 951, height: 537 }, none);
  assert.equal(l?.tabs, "bottom");
  assert.equal(l?.split, "row");
});

test("duoInsets drops the top inset only when open sideways with the tabs in the strip", () => {
  const raw = { top: 60, right: 84, bottom: 0, left: 0 };
  const sideways = duoLayout(DUO, { width: 951, height: 537 }, raw);
  assert.deepEqual(duoInsets(sideways, raw), { ...raw, top: 0 });
  const upright = duoLayout(DUO, { width: 669, height: 951 }, raw);
  assert.equal(duoInsets(upright, raw), raw);
  const noStrip = { top: 60, right: 0, bottom: 0, left: 0 };
  assert.equal(duoInsets(duoLayout(DUO, { width: 951, height: 537 }, noStrip), noStrip), noStrip);
  const front = { top: 20, right: 84, bottom: 0, left: 0 };
  assert.equal(duoInsets(duoLayout(DUO, { width: 466, height: 678 }, front), front), front);
  assert.equal(duoInsets(null, raw), raw);
});

test("the iPhone app sees the inner screen's own size when open, and it still counts", () => {
  const OPEN = { width: 669, height: 951, scale: 3 };
  assert.equal(isDuoScreen(669, 951, 3), true);
  assert.equal(isDuoScreen(951, 669, 3), true);
  assert.equal(isDuoScreen(669, 951, 2), false);
  const upright = duoLayout(OPEN, { width: 669, height: 951 }, { top: 60, right: 0, bottom: 34, left: 0 });
  assert.equal(upright?.screen, "open");
  assert.equal(upright?.split, "column");
  const sideways = duoLayout({ width: 951, height: 669, scale: 3 }, { width: 868, height: 669 }, none);
  assert.equal(sideways?.screen, "open");
  assert.equal(sideways?.split, "row");
  assert.equal(sideways?.tabs, "bottom");
});
