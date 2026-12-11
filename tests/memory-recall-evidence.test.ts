import test from "node:test";
import assert from "node:assert/strict";

import { localDateString, localDayCheckDelay } from "../lib/date";
import {
  addCard,
  buildReviewQueue,
  closestToForgetting,
  displayMemoryMethod,
  isPerfectSession,
  migrateCard,
  nextLearningReviewAt,
  optionalReferenceCard,
  pickNewerCard,
  scoreRecallAttempt,
  undoMemoryRecall,
  type RecallMethod,
} from "../lib/memory";
import { MAXIMUM_INTERVAL_DAYS, SrsStateId } from "../lib/srs";
import { diffVerse } from "../lib/verse-diff";

const DAY = 86_400_000;
const NOW = new Date("2026-12-10T09:00:00-06:00");
const at = (days: number) => new Date(NOW.getTime() + days * DAY);
const text = "The LORD is my shepherd";
const id = "psalms-23-1-1";
const card = (options: { id?: string; due?: number; last?: number; stability?: number } = {}) => {
  const { id: key = id, due = 0, last = -26, stability = 190 } = options;
  return migrateCard({
    id: key,
    verseReference: "Psalm 23:1",
    verseText: text,
    translation: "BSB",
    srs: {
      state: SrsStateId.Review, due: at(due).toISOString(), last_review: at(last).toISOString(),
      reps: 7, lapses: 0, scheduled_days: due - last, learning_steps: 0,
      elapsed_days: 0, stability, difficulty: 5,
    },
    updatedAt: at(last).getTime(),
  }, NOW);
};

const proof = (accuracy: number, usedHelp = false) => ({ method: "flashcard" as const, accuracy, usedHelp });

test("recall counts extra words as misses without penalizing punctuation or casing", () => {
  assert.equal(diffVerse(text, "the lord is my shepherd!").accuracy, 1);
  const diff = diffVerse(text, "the Lord is truly my shepherd and this keeps going");
  assert.equal(diff.accuracy, 2 / 3);
  assert.equal(diff.tokens.filter((t) => t.type === "extra").length, 5);
  assert.ok(diffVerse(text, text + " indeed").accuracy < 1);
  assert.ok(diffVerse(text, "The LORD is your shepherd").accuracy < 1);
  assert.ok(diffVerse(text, "The shepherd is my LORD").accuracy < 1);
});

test("only measured unaided recall earns a longer interval", () => {
  const c = card();
  const pass = scoreRecallAttempt(c, "review", proof(1), NOW);
  assert.equal(pass.grade, "easy");
  assert.ok(pass.card.srs.due > c.srs.due);
  assert.ok(pass.card.srs.scheduled_days <= MAXIMUM_INTERVAL_DAYS);
  assert.ok(isPerfectSession([pass]));
  const nearPerfect = scoreRecallAttempt(c, "review", proof(0.95), NOW);
  assert.equal(nearPerfect.grade, "good");
  assert.ok(!isPerfectSession([nearPerfect]));
  const barely = scoreRecallAttempt(c, "review", proof(0.75), NOW);
  assert.equal(barely.grade, "again");
  assert.equal(barely.card.srs.state, SrsStateId.Relearning);
  assert.ok(Date.parse(barely.card.srs.due) < at(1).getTime());
});

test("a peek, a cue, address recall, or listening can log practice but not pass a review", () => {
  const c = card();
  const methods: RecallMethod[] = ["blanks", "firstLetter", "wordOrder", "stitch", "listen", "recite", "reference", "type", "learn"];
  for (const attempt of [...methods.map((method) => ({ method, accuracy: 1, usedHelp: false })), proof(1, true), proof(NaN), proof(1.01)]) {
    const result = scoreRecallAttempt(c, "review", attempt, NOW);
    assert.deepEqual(result.card.srs, c.srs, attempt.method);
    assert.equal(result.card.log.at(-1)?.kind, "practice");
    assert.equal(result.card.log.at(-1)?.accuracy, undefined);
    assert.equal(result.scheduled, false);
    assert.ok(!isPerfectSession([result]));
  }
});

test("extra practice never postpones an established verse; guided first practice leaves it in learning", () => {
  const c = card({ due: 4 });
  const early = scoreRecallAttempt(c, "review", proof(1), NOW);
  assert.deepEqual(early.card.srs, c.srs, "a stale review queue cannot stretch a verse now due later");
  assert.deepEqual(scoreRecallAttempt(c, "practice", proof(1), NOW).card.srs, c.srs);
  const fresh = addCard([], { id, verseReference: "Psalm 23:1", verseText: text, translation: "BSB" }, NOW).deck[0];
  const learn = scoreRecallAttempt(fresh, "review", { method: "learn", accuracy: 1, usedHelp: false }, NOW);
  assert.equal(learn.card.srs.state, SrsStateId.Learning);
  assert.equal(learn.card.learnedOn, localDateString(NOW));
  assert.equal(learn.card.srs.scheduled_days, 0);
  assert.ok(!isPerfectSession([learn]));
});

test("the extra Home verse can rotate without affecting an actual review queue", () => {
  const weak = card({ last: -12, due: 2, stability: 5 });
  const other = card({ id: "john-3-16-16", last: -7, due: 8, stability: 30 });
  assert.equal(closestToForgetting([other, weak], at(-1))?.id, weak.id);
  const practiced = scoreRecallAttempt(weak, "practice", proof(1, true), at(-1)).card;
  assert.equal(closestToForgetting([other, practiced], NOW)?.id, other.id);
  assert.equal(closestToForgetting([practiced], NOW)?.id, weak.id, "a one-verse deck still gets one verse");
  const due = { ...practiced, srs: { ...practiced.srs, due: NOW.toISOString() } };
  assert.deepEqual(buildReviewQueue([other, due], NOW), [weak.id]);
});

test("real reviews and Undo survive a newer practice log from an offline copy", () => {
  const c = card();
  const reviewed = scoreRecallAttempt(c, "review", proof(1), NOW).card;
  const stalePractice = scoreRecallAttempt(c, "practice", proof(1, true), at(0.2)).card;
  assert.ok(stalePractice.updatedAt > reviewed.updatedAt);
  for (const pair of [[reviewed, stalePractice], [stalePractice, reviewed]]) {
    const merged = pickNewerCard(...(pair as [typeof c, typeof c]));
    assert.deepEqual(merged.srs, reviewed.srs);
    assert.deepEqual(merged.log.map((e) => e.scheduled), [true, false]);
  }
  const undone = migrateCard(undoMemoryRecall(c, at(0.1)), NOW);
  assert.equal(undone.scheduleUpdatedAt, at(0.1).getTime());
  assert.deepEqual(pickNewerCard(undone, stalePractice).srs, c.srs);
  assert.deepEqual(pickNewerCard(undone, reviewed).srs, c.srs);
});

test("optional reference exercise is distinct from the session and not offered repeatedly", () => {
  const c = card({ due: 4 });
  const d = card({ id: "john-3-16-16", due: 4 });
  assert.equal(optionalReferenceCard([c, d], [c.id], NOW)?.id, d.id);
  const address = scoreRecallAttempt(d, "practice", { method: "reference", accuracy: 1, usedHelp: false }, NOW).card;
  assert.equal(optionalReferenceCard([c, address], [], NOW), null);
  assert.equal(displayMemoryMethod("type"), "flashcard");
});

test("Home checks the local midnight boundary when the app stays open, including a DST day", () => {
  for (const atNight of ["2026-12-10T23:59:59.750-06:00", "2026-03-08T23:59:59.750-05:00"]) {
    const late = new Date(atNight);
    assert.equal(localDayCheckDelay(late), 250);
    const after = new Date(late.getTime() + localDayCheckDelay(late));
    assert.notEqual(localDateString(late), localDateString(after));
    assert.equal(after.getHours(), 0);
  }
  assert.equal(localDayCheckDelay(NOW), 60_000);
});

test("a missing or added negative sends otherwise near-exact recall back sooner", () => {
  const verse = "For God did not send His Son into the world to condemn the world, but to save the world through Him.";
  const c = card({ id: "john-3-17-17", last: -25 });
  for (const diff of [
    diffVerse(verse, verse.replace("did not", "did")),
    diffVerse(verse, verse.replace("but to save", "but not to save")),
  ]) {
    assert.ok(diff.accuracy >= 0.90, "ordinary overlap alone would pass");
    assert.equal(diff.negationChanged, true);
    const result = scoreRecallAttempt(c, "review", { ...proof(diff.accuracy), negationChanged: diff.negationChanged }, NOW);
    assert.equal(result.grade, "again");
    assert.equal(result.card.srs.state, SrsStateId.Relearning);
    assert.ok(Date.parse(result.card.srs.due) < at(1).getTime());
  }
  const exact = diffVerse(verse, verse.toLowerCase());
  assert.equal(exact.negationChanged, false);
  assert.equal(scoreRecallAttempt(c, "review", proof(exact.accuracy), NOW).grade, "easy");
  assert.equal(diffVerse("He can’t hide", "He can hide").negationChanged, true);
  assert.equal(diffVerse("He can’t hide", "he can't hide").negationChanged, false);
  assert.equal(diffVerse("His servant came", "His household came").negationChanged, false);
});

test("a focused review includes only the chosen due verse, not other due or new cards", () => {
  const chosen = card();
  const other = card({ id: "john-3-16-16" });
  const later = card({ id: "john-3-17-17", due: 1 });
  const fresh = addCard([], {
    id: "psalms-23-2-2", verseReference: "Psalm 23:2", verseText: text, translation: "BSB",
  }, NOW).deck[0];
  const deck = [chosen, other, later, fresh];
  assert.equal(buildReviewQueue(deck, NOW).length, 3);
  assert.deepEqual(buildReviewQueue(deck, NOW, [chosen.id, later.id, fresh.id]), [chosen.id]);
  const saved = scoreRecallAttempt(chosen, "review", proof(1), NOW);
  assert.ok(saved.scheduled);
  assert.deepEqual(buildReviewQueue([saved.card, other, later, fresh], NOW, [chosen.id]), []);
});

test("a short learning or relearning step is not due again until its scheduled minute", () => {
  const fresh = addCard([], { id, verseReference: "Psalm 23:1", verseText: text, translation: "BSB" }, NOW).deck[0];
  const first = scoreRecallAttempt(fresh, "review", { method: "learn", usedHelp: false }, NOW);
  const missed = scoreRecallAttempt(card(), "review", proof(0.3), NOW);
  for (const result of [first, missed]) {
    const due = Date.parse(result.card.srs.due);
    assert.ok(due > NOW.getTime());
    assert.equal(nextLearningReviewAt([result.card], NOW), due);
    assert.deepEqual(buildReviewQueue([result.card], NOW), []);
    assert.deepEqual(buildReviewQueue([result.card], new Date(due - 1)), []);
    assert.deepEqual(buildReviewQueue([result.card], new Date(due)), [id]);
    assert.equal(nextLearningReviewAt([result.card], new Date(due)), null);
  }
});
