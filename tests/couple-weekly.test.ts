import assert from "node:assert/strict";
import test from "node:test";
import { pairProgress, pairWeek, scopeWeeklyCommitments, weeklyCommitmentId, updatePrivateCommitment, type PairState } from "../lib/couple-weekly";
import { listPlanAnswers } from "../lib/plans";
import type { PlanAnswer } from "../store/useAppStore";
const privateId = weeklyCommitmentId("rooted-together", 1);
const answers: Record<string, PlanAnswer> = {
  [privateId]: { text:"A private commitment", updatedAt:1, visibility:"private" },
  "first-steps/1/1": { text:"Private reflection", updatedAt:1, visibility:"private" },
};
test("weekly commitments cannot appear as discussion answers and cannot cross account handover", () => {
  assert.ok(listPlanAnswers(answers).every((a) => a.id !== privateId));
  assert.deepEqual(scopeWeeklyCommitments(answers, "user-a", "user-b"), {"first-steps/1/1":answers["first-steps/1/1"]});
  assert.deepEqual(scopeWeeklyCommitments(answers, "user-a", null), {"first-steps/1/1":answers["first-steps/1/1"]});
  assert.equal(scopeWeeklyCommitments(answers, null, "user-a"), answers);
  assert.equal(scopeWeeklyCommitments(answers, "user-a", "user-a"), answers);
});
test("private commitment saves and clears only its dedicated private key", () => {
  const saved = updatePrivateCommitment(answers, "rooted-together", 1, "  Build a habit together  ", 2);
  assert.deepEqual(saved[privateId],{text:"Build a habit together",updatedAt:2,visibility:"private"});
  assert.equal(saved["first-steps/1/1"],answers["first-steps/1/1"]);
  assert.deepEqual(updatePrivateCommitment(saved,"rooted-together",1,"",3)[privateId],{text:"",updatedAt:3,visibility:"private"});
  assert.equal(updatePrivateCommitment(saved,"rooted-together",1,"Build a habit together",4),saved);
});
const pair: PairState = {
  id:"pair-a", status:"linked", is_inviter:true,
  partner:{user_id:"b",username:"partner",display_name:null},
  weeks:[{week:1,done:true,done_revision:1,done_at:"2026-12-28T17:00:00Z",commitment:"Our plan",commitment_revision:2},
         {week:2,done:false,done_revision:2,done_at:null,commitment:null,commitment_revision:0}]
};
test("pair progress is a canonical display projection, not a private answer or local write", () => {
  const iso = (d: Date) => d.toISOString().slice(0,10);
  assert.equal(pairProgress(null,"2026-12-29",iso), undefined);
  assert.equal(pairProgress({...pair,status:"pending"},"2026-12-29",iso), undefined);
  assert.deepEqual(pairProgress(pair,"2026-12-29",iso)?.done, {1:"2026-12-28"});
  assert.deepEqual(pairProgress({...pair,weeks:[{...pair.weeks[0],done:false}]},"2026-12-29",iso)?.done,{});
  assert.equal(pairWeek(pair,1).commitment, "Our plan");
  assert.deepEqual(pairWeek(pair,52),{week:52,done:false,done_revision:0,done_at:null,commitment:null,commitment_revision:0});
  assert.equal(answers[privateId].text,"A private commitment");
});
