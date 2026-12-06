import assert from "node:assert/strict";
import { test } from "node:test";

import { activitySummary, verseActivity } from "../lib/verse-activity";
import { addAnswer, deleteAnswer } from "../lib/ai-answers";
import { newJournalEntry, deletedEntry } from "../lib/journal";
import { newStudyEntry, WHOLE_CHAPTER } from "../lib/study-journal";
import { verseRangeId } from "../lib/bible";

const T = 1_700_000_000_000;

test("gathers answers, notes, journal entries and studies that overlap the verse", () => {
  let answers = addAnswer({}, "a1", { question: "About 1 Corinthians 9:22: What does all things to all people mean?", answer: "**Paul** means...", reference: "1 Corinthians 9:22", rangeId: verseRangeId("1corinthians", 9, 22, 22) }, T);
  answers = addAnswer(answers, "a2", { question: "Elsewhere", answer: "x", reference: "1 Corinthians 9:1", rangeId: verseRangeId("1corinthians", 9, 1, 1) }, T + 1);
  const verseNotes = {
    [verseRangeId("1corinthians", 9, 19, 23)]: { text: "Freedom used for others", reference: "1 Corinthians 9:19-23", updatedAt: T + 2 },
    [verseRangeId("1corinthians", 9, 24, 24)]: { text: "Run to win", reference: "1 Corinthians 9:24", updatedAt: T + 3 },
  };
  const journalEntries = {
    j1: newJournalEntry("Who am I becoming weak for?", { book: "1corinthians", chapter: 9, start: 22, end: 22, reference: "1 Corinthians 9:22" }, T + 4),
    j2: newJournalEntry("Whole chapter thoughts", { book: "1corinthians", chapter: 9, start: 1, end: WHOLE_CHAPTER, reference: "1 Corinthians 9" }, T + 9),
    j3: deletedEntry(newJournalEntry("gone", { book: "1corinthians", chapter: 9, start: 22, end: 22, reference: "1 Corinthians 9:22" }, T), T + 5),
  };
  const studyEntries = { s1: newStudyEntry({ book: "1corinthians", chapter: 9, start: 19, end: 27 }, "BSB", "soap", T + 6) };

  const items = verseActivity({ aiAnswers: answers, verseNotes, journalEntries, studyEntries }, "1corinthians", 9, 22);
  assert.deepEqual(
    items.map((i) => `${i.kind}:${i.id}`),
    ["study:s1", "journal:j1", "note:" + verseRangeId("1corinthians", 9, 19, 23), "answer:a1", "journal:j2"]
  );
  const answer = items.find((i) => i.kind === "answer");
  assert.ok(answer && answer.kind === "answer");
  assert.equal(answer.question, "What does all things to all people mean?");
  assert.equal(answer.answer, "Paul means...");
  assert.equal(items[items.length - 1].wholeChapter, true);
  assert.equal(activitySummary(items), "1 Ask Ora answer · 1 note · 2 journal entries · 1 study");
});

test("a range picks up anything touching any of its verses; deleted answers drop out", () => {
  let answers = addAnswer({}, "a1", { question: "Q", answer: "A", reference: "John 3:16", rangeId: verseRangeId("john", 3, 16, 16) }, T);
  answers = addAnswer(answers, "a2", { question: "Q2", answer: "A2", reference: "John 3:18", rangeId: verseRangeId("john", 3, 18, 18) }, T + 1);
  answers = deleteAnswer(answers, "a1", T + 2);
  const memoryDeck = [{ id: verseRangeId("john", 3, 17, 17), verseReference: "John 3:17", dateAdded: "2026-11-20", updatedAt: T } as never];
  const items = verseActivity({ aiAnswers: answers, memoryDeck }, "john", 3, 16, 18);
  assert.deepEqual(items.map((i) => i.kind), ["answer", "memory"]);
  assert.equal(verseActivity({ aiAnswers: answers }, "john", 4, 16).length, 0);
  assert.equal(activitySummary([]), "");
});
