import { test } from "node:test";
import assert from "node:assert/strict";

import { GOAL_OPTIONS, GOAL_PLANS, goalHeading, goalPlanCard, isHomeGoal, PLAN_WHY } from "../lib/home-goal";
import { STUDY_PLANS } from "../data/study/plans";

const finished = (id: string, updatedAt = 1) => {
  const plan = STUDY_PLANS.find((p) => p.id === id)!;
  const done: Record<string, string> = {};
  plan.days.forEach((_, i) => (done[i + 1] = "2026-11-01"));
  return { done, updatedAt };
};

test("goal ids are recognised, skipped and null are not", () => {
  for (const o of GOAL_OPTIONS) assert.ok(isHomeGoal(o.id));
  assert.equal(isHomeGoal("skipped"), false);
  assert.equal(isHomeGoal(null), false);
});

test("headings read naturally", () => {
  assert.equal(goalHeading("understand"), "Your goal: understand the Bible");
  assert.equal(goalHeading("new"), "You're new here");
});

test("every plan has a why line", () => {
  for (const p of STUDY_PLANS) assert.ok(PLAN_WHY[p.id], p.id);
});

test("a study being followed comes first, even outside the goal", () => {
  const card = goalPlanCard("grow", "romans-7-days", {});
  assert.deepEqual(card && card.kind === "plan" && card.plan.id, "romans-7-days");
});

test("each study goal starts with its first plan", () => {
  assert.equal(goalPlanCard("understand", null, {})?.plan.id, "meet-jesus-john");
  assert.equal(goalPlanCard("grow", null, {})?.plan.id, "psalms-of-comfort");
  assert.equal(goalPlanCard("new", null, {})?.plan.id, "first-steps");
  assert.equal(goalPlanCard(null, null, {}), null);
});

test("a finished plan offers the goal's next studies", () => {
  const card = goalPlanCard("understand", null, { "meet-jesus-john": finished("meet-jesus-john") });
  assert.equal(card?.kind, "finished");
  if (card?.kind !== "finished") return;
  assert.equal(card.plan.id, "meet-jesus-john");
  assert.deepEqual(card.next.map((p) => p.id), ["sermon-on-the-mount", "romans-7-days"]);
});

test("a study left part way comes back before the finished card", () => {
  const card = goalPlanCard("understand", null, {
    "meet-jesus-john": finished("meet-jesus-john"),
    "romans-7-days": { done: { 1: "2026-11-20" }, updatedAt: 2 },
  });
  assert.equal(card?.kind, "plan");
  assert.equal(card?.plan.id, "romans-7-days");
});

test("with every study done, the finished card has no next", () => {
  const ids = GOAL_PLANS.grow!;
  const progress = Object.fromEntries(ids.map((id, i) => [id, finished(id, i + 1)]));
  const card = goalPlanCard("grow", null, progress);
  assert.equal(card?.kind, "finished");
  assert.equal(card?.plan.id, ids[ids.length - 1]);
  assert.deepEqual(card?.kind === "finished" && card.next, []);
});
