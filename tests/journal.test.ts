import assert from "node:assert/strict";
import { test } from "node:test";

import {
  daysBetween,
  deletedEntry,
  deletedPrayer,
  groupByMonth,
  journalTimeline,
  listPrayers,
  newJournalEntry,
  newPrayer,
  prayedForLabel,
  searchTimeline,
  isPrayerCategory,
  prayerCategoryLabel,
  withAnswer,
  withCategory,
} from "../lib/journal";
import { newStudyEntry } from "../lib/study-journal";
import { mergeSyncData, type SyncData } from "../lib/sync-merge";

const NOV_2 = new Date(2026, 10, 2, 9).getTime();
const NOV_28 = new Date(2026, 10, 28, 21).getTime();
const DEC_1 = new Date(2026, 11, 1, 8).getTime();

test("an answered prayer keeps its first answered date and a note; undo clears both", () => {
  const p = newPrayer("  Mom's surgery  ", NOV_2);
  assert.equal(p.text, "Mom's surgery");
  const a = withAnswer(p, { at: NOV_28, note: " It went well " }, NOV_28);
  assert.equal(a.answeredAt, NOV_28);
  assert.equal(a.answerNote, "It went well");
  const again = withAnswer(a, { at: DEC_1, note: "It went well, home in 3 days" }, DEC_1);
  assert.equal(again.answeredAt, NOV_28);
  assert.equal(again.answerNote, "It went well, home in 3 days");
  const back = withAnswer(again, null, DEC_1);
  assert.equal(back.answeredAt, null);
  assert.equal(back.answerNote, undefined);
  assert.equal(prayedForLabel(a), "Prayed for 26 days");
  assert.equal(daysBetween(NOV_28, NOV_28 + 60_000), 0);
});

test("the timeline mixes entries, prayers and finished studies, newest first", () => {
  const study = newStudyEntry({ book: "john", chapter: 3, start: 16, end: 17 }, "BSB", "soap", NOV_2);
  const unfinished = newStudyEntry({ book: "john", chapter: 4, start: 1, end: 2 }, "BSB", "soap", NOV_2);
  const items = journalTimeline(
    {
      e1: newJournalEntry("Thankful for rest", undefined, NOV_28),
      gone: deletedEntry(newJournalEntry("x", undefined, DEC_1), DEC_1),
    },
    {
      p1: withAnswer(newPrayer("New job", NOV_2), { at: DEC_1 }, DEC_1),
      p2: newPrayer("Patience", NOV_2 + 1000),
      gone: deletedPrayer(newPrayer("y", NOV_2), NOV_2),
    },
    { s1: { ...study, observation: "God so loved", finishedAt: NOV_2 + 2000 }, s2: unfinished }
  );
  assert.deepEqual(
    items.map((i) => `${i.kind}:${i.id}`),
    ["prayer:p1", "entry:e1", "study:s1", "prayer:p2"]
  );
  assert.deepEqual(groupByMonth(items).map((m) => [m.label, m.items.length]), [
    ["December 2026", 1],
    ["November 2026", 3],
  ]);
  assert.deepEqual(searchTimeline(items, "GOD so").map((i) => i.id), ["s1"]);
  const { open, answered } = listPrayers({ p1: items[0].kind === "prayer" ? items[0].prayer : newPrayer("") });
  assert.equal(open.length, 0);
  assert.equal(answered.length, 1);
});

test("deleting drops the writing and keeps only a small mark", () => {
  const e = deletedEntry(newJournalEntry("private", { book: "john", chapter: 3, start: 16, end: 16, reference: "John 3:16" }, NOV_2), NOV_28);
  assert.equal(e.text, "");
  assert.equal(e.verse, undefined);
  assert.equal(e.deleted, true);
  assert.equal(deletedPrayer(newPrayer("private", NOV_2), NOV_28).text, "");
});

test("sync: journal entries and prayers merge by id, deletions win over older copies", () => {
  const base = {} as SyncData;
  const local = {
    ...base,
    journalEntries: { a: newJournalEntry("local", undefined, NOV_28), gone: deletedEntry(newJournalEntry("z", undefined, NOV_2), DEC_1) },
    prayerRequests: { p: withAnswer(newPrayer("Job", NOV_2), { at: DEC_1 }, DEC_1) },
    updatedAt: DEC_1,
  };
  const remote = {
    ...base,
    journalEntries: { b: newJournalEntry("remote", undefined, NOV_2), gone: newJournalEntry("z", undefined, NOV_2) },
    prayerRequests: { p: newPrayer("Job", NOV_2) },
    updatedAt: NOV_28,
  };
  const merged = mergeSyncData(local, remote, false);
  assert.deepEqual(Object.keys(merged.journalEntries).sort(), ["a", "b", "gone"]);
  assert.equal(merged.journalEntries.gone.deleted, true);
  assert.equal(merged.prayerRequests.p.answeredAt, DEC_1);
  // An account from before the Journal has neither key.
  const old = { ...remote } as Record<string, unknown>;
  delete old.journalEntries;
  delete old.prayerRequests;
  const fromOld = mergeSyncData(local, old as typeof remote, true);
  assert.equal(Object.keys(fromOld.journalEntries).length, 2);
});

test("prayers can be filed under a category, filtered by it, and older ones stay under All", () => {
  const old = newPrayer("Patience", NOV_2);
  assert.equal("category" in old, false);
  const mom = newPrayer("Mom's surgery", NOV_2 + 1000, "people");
  assert.equal(mom.category, "people");
  const world = withAnswer(newPrayer("Rain for the farmers", NOV_2 + 2000, "world"), { at: DEC_1 }, DEC_1);
  const prayers = { old, mom, world };

  const all = listPrayers(prayers, "all");
  assert.deepEqual(all.open.map((p) => p.id), ["mom", "old"]);
  assert.deepEqual(all.answered.map((p) => p.id), ["world"]);
  assert.deepEqual(listPrayers(prayers, "people").open.map((p) => p.id), ["mom"]);
  assert.deepEqual(listPrayers(prayers, "world").answered.map((p) => p.id), ["world"]);
  assert.equal(listPrayers(prayers, "church").open.length, 0);

  const moved = withCategory(old, "my-life", NOV_28);
  assert.equal(moved.category, "my-life");
  assert.equal(moved.updatedAt, NOV_28);
  assert.equal("category" in withCategory(moved, null, DEC_1), false);
  assert.equal(deletedPrayer(mom, NOV_28).category, undefined);

  assert.equal(isPrayerCategory("thanks"), true);
  assert.equal(isPrayerCategory("work"), false);
  assert.equal(prayerCategoryLabel("world"), "The world");
  assert.equal(prayerCategoryLabel(undefined), undefined);
});
