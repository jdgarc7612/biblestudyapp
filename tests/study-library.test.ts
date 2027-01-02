import assert from "node:assert/strict";
import test from "node:test";

import { getPlan, STUDY_PLANS } from "../lib/plans";
import { catalogStudyStatus, findStudies, studyShelves } from "../lib/study-library";
import type { PlanProgress } from "../store/useAppStore";

const date = "2026-12-07";
function progress(days: number, updatedAt = 1): PlanProgress {
  return { startedOn: date, done: Object.fromEntries(Array.from({ length: days }, (_, index) => [index + 1, date])), updatedAt };
}

test("a finished study goes only to Completed, even if marked active or saved", () => {
  const id = "meet-jesus-john";
  const finished = progress(getPlan(id)!.days.length);
  const other = "first-steps";
  for (const activeId of [id, other, null]) {
    const result = studyShelves(activeId, { [id]: finished }, { [id]: { saved: true, updatedAt: 2 } });
    assert.deepEqual(result.completed.map((plan) => plan.id), [id]);
    assert.notEqual(result.active?.id, id);
    assert.equal(result.inProgress.length, 0);
    assert.equal(result.saved.length, 0);
    assert.ok(!Object.values(result.library).flat().some((plan) => plan.id === id));
  }
});

test("the last day moves the active plan directly from Up next to Completed", () => {
  const id = "romans-7-days";
  const total = getPlan(id)!.days.length;
  const before = studyShelves(id, { [id]: progress(total - 1) }, {});
  assert.equal(before.active?.id, id);
  assert.equal(before.completed.length, 0);
  const afterward = studyShelves(null, { [id]: progress(total) }, {});
  assert.equal(afterward.active, undefined);
  assert.deepEqual(afterward.completed.map((plan) => plan.id), [id]);
});

test("started and saved are exclusive, and progress includes plans started before Day 1 is done", () => {
  const result = studyShelves(null, {
    "first-steps": progress(0, 4),
    "big-questions": progress(2, 3),
  }, {
    "first-steps": { saved: true, updatedAt: 5 },
    "romans-7-days": { saved: true, updatedAt: 6 },
  });
  assert.deepEqual(result.inProgress.map((plan) => plan.id), ["first-steps", "big-questions"]);
  assert.deepEqual(result.saved.map((plan) => plan.id), ["romans-7-days"]);
});

test("a new reader can find every study exactly once across three categories", () => {
  const { library } = studyShelves(null, {}, {});
  assert.ok(library.start.some((plan) => plan.id === "first-steps"));
  assert.ok(library.scripture.some((plan) => plan.id === "romans-7-days"));
  assert.ok(library.practice.some((plan) => plan.id === "learning-to-pray"));
  const listed = STUDY_PLANS.filter((plan) => !plan.unlisted);
  assert.deepEqual(Object.values(library).flat().map((plan) => plan.id).sort(), listed.map((plan) => plan.id).sort());
});

test("an unlisted plan stays out of the library and search until someone has it", () => {
  const id = "jesus-thread-2027";
  assert.ok(getPlan(id)?.unlisted);
  assert.ok(!Object.values(studyShelves(null, {}, {}).library).flat().some((plan) => plan.id === id));
  assert.ok(!findStudies("jesus thread").some((plan) => plan.id === id));
  const started = studyShelves(id, { [id]: progress(1) }, {});
  assert.equal(started.active?.id, id);
});

test("the full catalog contains every listed study regardless of discovery shelf", () => {
  assert.deepEqual(findStudies("   ").map((plan) => plan.id), STUDY_PLANS.filter((plan) => !plan.unlisted).map((plan) => plan.id));
});

test("catalog search matches case-insensitive title and topic words, and ignores punctuation", () => {
  assert.deepEqual(findStudies(" rOmAnS ").map((plan) => plan.id), ["romans-7-days"]);
  assert.ok(findStudies("genesis 1–12").some((plan) => plan.id === "genesis-beginnings"));
  assert.ok(findStudies("Everyday faith").some((plan) => plan.id === "learning-to-pray"));
  assert.deepEqual(findStudies("no such study xyz"), []);
});

test("catalog shows completion before active or saved status without hiding any title", () => {
  const plan = getPlan("meet-jesus-john")!;
  assert.equal(catalogStudyStatus(plan, progress(plan.days.length), true, true), "Completed");
  assert.equal(catalogStudyStatus(plan, progress(0), false, true), "In progress");
  assert.equal(catalogStudyStatus(plan, undefined, false, true), "Saved");
  assert.equal(catalogStudyStatus(plan, undefined, false, false), undefined);
});
