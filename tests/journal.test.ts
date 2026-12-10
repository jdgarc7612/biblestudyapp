import assert from "node:assert/strict";
import { test } from "node:test";

import {
  answeredByMonth,
  checkInDue,
  nextCheckIn,
  prayedForShort,
  withCheckIn,
  withVerse,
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
  prayerCheckInContext,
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

const DAY = 86_400_000;
const VERSE = { book: "psalms", chapter: 46, start: 1, end: 3, reference: "Psalm 46:1-3" };

test("a prayer can keep the passage it was prayed from, and what stood out", () => {
  const p = newPrayer("  Help with the deadline ", NOV_2, null, { verse: VERSE, heard: " ever-present help " });
  assert.deepEqual(p.verse, VERSE);
  assert.equal(p.heard, "ever-present help");
  assert.equal(newPrayer("x", NOV_2).verse, undefined);
  const moved = withVerse(p, { ...VERSE, start: 10, end: 10, reference: "Psalm 46:10" }, NOV_28);
  assert.equal(moved.heard, undefined, "what stood out belongs to the old passage");
  assert.equal(withVerse(p, VERSE, NOV_28).heard, "ever-present help");
  const none = withVerse(p, null, NOV_28);
  assert.equal(none.verse, undefined);
  assert.equal(none.updatedAt, NOV_28);
});

test("answered differently is kept, cleared by moving back, and left alone by a note", () => {
  const p = newPrayer("A new job", NOV_2);
  const diff = withAnswer(p, { at: NOV_28, note: "Stayed, and it was right", differently: true }, NOV_28);
  assert.equal(diff.answeredDifferently, true);
  assert.equal(withAnswer(diff, { at: DEC_1, note: "edited" }, DEC_1).answeredDifferently, true);
  assert.equal(withAnswer(diff, { at: DEC_1, differently: false }, DEC_1).answeredDifferently, undefined);
  const back = withAnswer(diff, null, DEC_1);
  assert.equal(back.answeredDifferently, undefined);
  assert.equal(back.answeredAt, null);
  assert.equal(back.checkedAt, DEC_1);
});

test("check-ins come at a week, a month and three months, then every three months", () => {
  const start = new Date(2026, 0, 5, 9).getTime();
  const p = newPrayer("Dad's trip", start);
  assert.equal(checkInDue(p, start + 6 * DAY), null);
  assert.equal(checkInDue(p, start + 7 * DAY)?.label, "A week ago");
  const week = withCheckIn(p, start + 8 * DAY);
  assert.equal(checkInDue(week, start + 20 * DAY), null);
  assert.equal(checkInDue(week, start + 30 * DAY)?.label, "A month ago");
  assert.equal(checkInDue(p, start + 40 * DAY)?.label, "A month ago", "a missed week check-in folds into the month");
  const month = withCheckIn(week, start + 31 * DAY);
  assert.equal(checkInDue(month, start + 90 * DAY)?.label, "Three months ago");
  const three = withCheckIn(month, start + 91 * DAY);
  assert.equal(checkInDue(three, start + 150 * DAY), null);
  assert.match(checkInDue(three, start + 181 * DAY)?.label ?? "", /months ago/);
  assert.equal(checkInDue(withAnswer(p, { at: start + 2 * DAY }, start + 2 * DAY), start + 30 * DAY), null);
});

test("Home shows the prayer’s actual date if a check-in was missed", () => {
  const created = new Date(2026, 11, 1, 10).getTime();
  assert.equal(prayerCheckInContext(created, new Date(2026, 11, 8, 9).getTime()), "You prayed about this a week ago");
  assert.equal(prayerCheckInContext(created, new Date(2026, 11, 10).getTime()), "You prayed about this 9 days ago");
  const original = new Date(created).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  assert.equal(prayerCheckInContext(created, new Date(2027, 0, 3).getTime()), `First prayed on ${original}`);
});

test("one check-in a day at most, the oldest prayer first", () => {
  const now = new Date(2026, 5, 1, 9).getTime();
  const prayers = {
    a: newPrayer("Newer", now - 8 * DAY),
    b: newPrayer("Older", now - 35 * DAY),
    c: newPrayer("Too new", now - 2 * DAY),
  };
  const first = nextCheckIn(prayers, now);
  assert.equal(first?.id, "b");
  assert.equal(first?.label, "A month ago");
  const after = { ...prayers, b: withCheckIn(prayers.b, now) };
  assert.equal(nextCheckIn(after, now + 3_600_000), null, "already checked on one today");
  assert.equal(nextCheckIn(after, now + DAY)?.id, "a");
  assert.equal(nextCheckIn({}, now), null);
});

test("answered prayers look back by month, with how long they were prayed", () => {
  const prayers = {
    a: withAnswer(newPrayer("One", NOV_2), { at: NOV_28 }, NOV_28),
    b: withAnswer(newPrayer("Two", NOV_2), { at: DEC_1, differently: true }, DEC_1),
    c: newPrayer("Open", NOV_2),
  };
  const months = answeredByMonth(listPrayers(prayers).answered);
  assert.deepEqual(
    months.map((m) => m.prayers.map((p) => p.id)),
    [["b"], ["a"]]
  );
  assert.equal(prayedForShort({ createdAt: NOV_2, answeredAt: NOV_2 }), "same day");
  assert.equal(prayedForShort({ createdAt: NOV_2, answeredAt: NOV_2 + 3 * DAY }), "3 days");
  assert.equal(prayedForShort({ createdAt: NOV_2, answeredAt: NOV_2 + 21 * DAY }), "3 weeks");
  assert.equal(prayedForShort({ createdAt: NOV_2, answeredAt: NOV_2 + 95 * DAY }), "3 months");
});

test("new prayer fields sync like any other change", () => {
  const older = newPrayer("Trip", NOV_2);
  const newer = withCheckIn(withVerse(older, VERSE, NOV_28), DEC_1);
  const side = (p: typeof older, updatedAt: number) => ({ updatedAt, prayerRequests: { p } }) as unknown as SyncData;
  const merged = mergeSyncData(side(newer, DEC_1), side(older, NOV_2), false);
  assert.deepEqual(merged.prayerRequests?.p, newer);
});
