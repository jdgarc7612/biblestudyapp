import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

import { STUDY_PLANS } from "../data/study/plans";
import { PLAN_ABOUT } from "../data/study/plan-about";

// lib/plan-covers.ts requires the JPGs, which only Metro can load, so its text is checked here.
const coversSource = readFileSync(new URL("../lib/plan-covers.ts", import.meta.url), "utf8");

test("every guided study has a cover, a cover label and a What to expect", () => {
  for (const plan of STUDY_PLANS) {
    assert.ok(existsSync(new URL(`../assets/study-covers/${plan.id}.jpg`, import.meta.url)), `${plan.id}: no cover JPG`);
    assert.ok(coversSource.includes(`"${plan.id}": require("../assets/study-covers/${plan.id}.jpg")`), `${plan.id}: not in COVERS`);
    assert.ok(coversSource.match(new RegExp(`"${plan.id}": "[^"]+"`)), `${plan.id}: no cover label`);
    assert.ok(PLAN_ABOUT[plan.id]?.length, `${plan.id}: no What to expect`);
  }
});
