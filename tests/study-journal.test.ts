import test from "node:test";
import assert from "node:assert/strict";

import {
  canFinish,
  dailyQuestionLimit,
  deletedStudy,
  FREE_HINTS_PER_STUDY,
  hintsLeft,
  lastMethod,
  listStudies,
  newSoapEntry,
  newStudyEntry,
  passageReference,
  resumeStep,
  stepText,
  studiesCovering,
  studyPreview,
  studyReflectAnswers,
  WHOLE_CHAPTER,
  withStepText,
} from "../lib/study-journal";
import { mergeSyncData, type SyncData } from "../lib/sync-merge";

const NOW = 1_764_000_000_000;

test("references for a verse range and a whole chapter", () => {
  assert.equal(passageReference({ book: "john", chapter: 3, start: 16, end: 21 }), "John 3:16-21");
  assert.equal(passageReference({ book: "psalms", chapter: 23, start: 1, end: WHOLE_CHAPTER }), "Psalm 23");
});

test("a study finishes once Observation, Application and Prayer have writing", () => {
  const e = newSoapEntry({ book: "john", chapter: 3, start: 16, end: 16 }, "BSB", NOW);
  assert.equal(canFinish(e), false);
  assert.equal(resumeStep(e), 1);
  const filled = { ...e, observation: "God gives", application: "Trust him", prayer: "Thank you" };
  assert.equal(canFinish(filled), true);
  assert.equal(canFinish({ ...filled, prayer: "   " }), false);
});

test("free hints run out after a few per study", () => {
  const e = newSoapEntry({ book: "john", chapter: 3, start: 16, end: 16 }, "BSB", NOW);
  assert.equal(hintsLeft(e), FREE_HINTS_PER_STUDY);
  assert.equal(hintsLeft({ hintsUsed: FREE_HINTS_PER_STUDY }), 0);
  assert.equal(hintsLeft({ hintsUsed: 10 }, true), Number.POSITIVE_INFINITY);
});

test("finishing a study adds one Ask AI question that day only", () => {
  assert.equal(dailyQuestionLimit(5, "2026-11-24", "2026-11-24"), 6);
  assert.equal(dailyQuestionLimit(5, "2026-11-23", "2026-11-24"), 5);
  assert.equal(dailyQuestionLimit(5, null, "2026-11-24"), 5);
});

test("deleted studies drop their writing and leave lists", () => {
  const e = { ...newSoapEntry({ book: "john", chapter: 3, start: 16, end: 18 }, "BSB", NOW), observation: "private" };
  const gone = deletedStudy(e, NOW + 1);
  assert.equal(gone.observation, "");
  assert.equal(gone.deleted, true);
  assert.equal(listStudies({ a: gone, b: e }).length, 1);
  assert.deepEqual(studiesCovering({ b: e }, "john", 3, 17, 17).map((s) => s.id), ["b"]);
  assert.deepEqual(studiesCovering({ b: e }, "john", 3, 19, 20), []);
});

test("sync keeps the newer copy of each study, deletions included, and the later bonus date", () => {
  const e = newSoapEntry({ book: "john", chapter: 3, start: 16, end: 16 }, "BSB", NOW);
  const phone = { s1: { ...e, observation: "phone", updatedAt: NOW + 5 }, s2: deletedStudy(e, NOW + 9) };
  const web = { s1: { ...e, observation: "web", updatedAt: NOW + 2 }, s2: { ...e, observation: "kept?", updatedAt: NOW + 3 } };
  const base = { updatedAt: 1, memoryDeck: [], deletedCardIds: [], memoryLists: {}, verseNotes: {}, planProgress: {}, planAnswers: {} };
  const merged = mergeSyncData(
    { ...base, studyEntries: phone, aiStudyBonusDate: "2026-11-24" } as unknown as SyncData,
    { ...base, studyEntries: web, aiStudyBonusDate: "2026-11-20" } as unknown as SyncData,
    false
  );
  assert.equal(merged.studyEntries.s1.observation, "phone");
  assert.equal(merged.studyEntries.s2.deleted, true);
  assert.equal(merged.aiStudyBonusDate, "2026-11-24");
});

test("prayerful and inductive studies keep their writing by step", () => {
  const p = newStudyEntry({ book: "psalms", chapter: 23, start: 1, end: 6 }, "BSB", "prayerful", NOW);
  assert.equal(canFinish(p), false);
  assert.equal(resumeStep(p), 0);
  const read = withStepText(p, "read", "The Lord is my shepherd");
  assert.equal(stepText(read, "read"), "The Lord is my shepherd");
  assert.equal(read.observation, "");
  // Rest is optional.
  const done = withStepText(withStepText(read, "reflect", "He leads me"), "respond", "Lord, lead me");
  assert.equal(canFinish(done), true);
  assert.equal(studyPreview(done), "The Lord is my shepherd");
  assert.deepEqual(
    studyReflectAnswers(done).map((a) => a.text),
    ["The Lord is my shepherd", "He leads me", "Lord, lead me", ""]
  );
  assert.equal(deletedStudy(done, NOW).answers, undefined);

  const i = newStudyEntry({ book: "john", chapter: 3, start: 16, end: 21 }, "BSB", "inductive", NOW);
  const filled = withStepText(withStepText(withStepText(i, "observe", "Who: God"), "interpret", "Main point: love"), "apply", "Trust");
  assert.equal(canFinish(filled), true);
  assert.equal(resumeStep(withStepText(i, "observe", "x")), 1);
});

test("a SOAP study still uses its own fields, and the last method is offered first", () => {
  const e = withStepText(newSoapEntry({ book: "john", chapter: 3, start: 16, end: 16 }, "BSB", NOW), "observation", "God gives");
  assert.equal(e.observation, "God gives");
  assert.equal(e.answers, undefined);
  assert.equal(lastMethod({}), "soap");
  const later = { ...newStudyEntry({ book: "john", chapter: 1, start: 1, end: 5 }, "BSB", "inductive", NOW + 5), updatedAt: NOW + 5 };
  assert.equal(lastMethod({ a: e, b: later }), "inductive");
});
