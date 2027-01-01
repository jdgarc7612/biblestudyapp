import assert from "node:assert/strict";
import { test } from "node:test";

import { badgeSvg } from "../lib/badge-art";
import { withBadgeEvent } from "../lib/badge-log";
import {
  BADGES,
  badgeFacts,
  freshBadgeAwards,
  badgeStates,
  chapterKey,
  easterSunday,
  readingLogFacts,
  storedTiers,
  tierMetal,
  wholeYears,
  type BadgeSources,
} from "../lib/badges";
import { BOOKS } from "../lib/bible";
import { STUDY_PLANS, getPlan } from "../lib/plans";
import { mergeReadLogs } from "../lib/sync-merge";

const empty: BadgeSources = {
  lastReadDate: null,
  longestReadStreak: 0,
  longestMemoryStreak: 0,
  memoryDeck: [],
  memoryChallenges: {},
  planProgress: {},
  studyEntries: {},
  prayerRequests: {},
  journalEntries: {},
  verseNotes: {},
  verseHighlights: {},
  aiAnswers: {},
  onboardingBonusesClaimed: [],
  readLog: {},
  nudgesSent: 0,
  badgeLog: {},
  friends: 0,
  groupPlans: [],
  joinedAt: null,
};

const byId = (states: ReturnType<typeof badgeStates>, id: string) => states.find((s) => s.def.id === id)!;

test("41 fixed badges plus every guided study badge, each with an id of its own", () => {
  assert.equal(BADGES.length, 41);
  assert.equal(new Set(BADGES.map((b) => b.id)).size, BADGES.length);
});

test("nothing is earned on a fresh start", () => {
  const states = badgeStates(badgeFacts(empty, "2026-12-05"));
  assert.equal(states.filter((s) => s.tier > 0).length, 0);
});

test("a streak earns tiers, and the tip shows the tier's number", () => {
  const states = badgeStates(badgeFacts({ ...empty, lastReadDate: "2026-12-05", longestReadStreak: 34 }, "2026-12-05"));
  const streak = byId(states, "read-streak");
  assert.equal(streak.tier, 2);
  assert.deepEqual(streak.label, { number: "30", unit: "days" });
  assert.equal(streak.next, 100);
  assert.equal(byId(states, "first-chapter").tier, 1);
});

test("an earned tier stays when what earned it is gone", () => {
  const stored = storedTiers(["badge:journal:2", "read-30"]);
  assert.equal(stored.journal, 2);
  assert.equal(stored["read-streak"], 2);
  const states = badgeStates(badgeFacts(empty, "2026-12-05"), stored);
  assert.equal(byId(states, "journal").tier, 2);
});

test("metal runs bronze, silver, gold; two tiers go bronze then gold", () => {
  assert.deepEqual([1, 2, 3, 4].map((t) => tierMetal(t, 4)), [1, 2, 3, 3]);
  assert.deepEqual([1, 2].map((t) => tierMetal(t, 2)), [1, 3]);
});

test("the reading log finishes books, the Gospels and the Bible", () => {
  const all = (ids: string[]) => {
    const chapters: string[] = [];
    for (const id of ids) {
      const book = BOOKS.find((b) => b.id === id)!;
      for (let c = 1; c <= book.chapters; c++) chapters.push(chapterKey(id, c));
    }
    return chapters;
  };
  const gospels = readingLogFacts({ "2026-12-01": all(["matthew", "mark", "luke"]), "2026-12-02": all(["john"]) });
  assert.equal(gospels.booksRead, 4);
  assert.equal(gospels.gospels, true);
  assert.equal(gospels.newTestament, false);
  const partial = readingLogFacts({ "2026-12-01": all(["psalms"]).slice(1) });
  assert.equal(partial.booksRead, 0);
  const nt = readingLogFacts({ "2026-12-01": all(BOOKS.filter((b) => b.testament === "NT").map((b) => b.id)) });
  assert.equal(nt.newTestament, true);
  assert.equal(nt.wholeBible, false);
});

test("Advent needs every day from December 1 to 24", () => {
  const log: Record<string, string[]> = {};
  for (let d = 1; d <= 24; d++) log[`2026-12-${String(d).padStart(2, "0")}`] = [];
  assert.equal(readingLogFacts(log).advent, true);
  delete log["2026-12-13"];
  assert.equal(readingLogFacts(log).advent, false);
});

test("Easter falls where it should, and Holy Week runs from Palm Sunday", () => {
  assert.equal(easterSunday(2026), "2026-04-05");
  assert.equal(easterSunday(2027), "2027-03-28");
  const log: Record<string, string[]> = {};
  for (const d of ["2026-03-29", "2026-03-30", "2026-03-31", "2026-04-01", "2026-04-02", "2026-04-03", "2026-04-04"]) log[d] = [];
  log["2026-04-05"] = [chapterKey("john", 20)];
  const facts = readingLogFacts(log);
  assert.equal(facts.holyWeek, true);
  assert.equal(facts.risen, true);
});

test("years count whole years since joining", () => {
  assert.equal(wholeYears("2025-12-05", "2026-12-04"), 0);
  assert.equal(wholeYears("2025-12-05", "2026-12-05"), 1);
});

test("reading logs from two devices combine day by day", () => {
  const merged = mergeReadLogs({ "2026-12-01": ["john:1"] }, { "2026-12-01": ["john:2"], "2026-12-02": [] });
  assert.deepEqual(merged, { "2026-12-01": ["john:1", "john:2"], "2026-12-02": [] });
});

test("badge art shows a centered number in the metal tip without its unit", () => {
  const withNumber = badgeSvg({ id: "a", glyph: "lamp", color: "#4A6FA5", tier: 2, metal: 2, label: { number: "30", unit: "days" } });
  assert.match(withNumber, /<text x="60" y="112"[^>]*>30<\/text>/);
  assert.doesNotMatch(withNumber, /DAYS/);
  const small = badgeSvg({ id: "small", glyph: "lamp", color: "#4A6FA5", tier: 2, metal: 2, label: { number: "100", unit: "days" } });
  assert.match(small, /<text x="60" y="112"[^>]*>100<\/text>/);
  const locked = badgeSvg({ id: "locked", glyph: "lamp", color: "#4A6FA5", tier: 0, locked: true, label: { number: "100", unit: "days" } });
  assert.doesNotMatch(locked, /<text/);
  assert.match(withNumber, /#B9C6D6/);
  const plain = badgeSvg({ id: "b", glyph: "dove", color: "#B4664D", tier: 0 });
  assert.doesNotMatch(plain, /<text/);
});

test("small badge counts keep each thing once, and days of prayer come from the prayers too", () => {
  let log = withBadgeEvent({}, "original-word", "G26");
  log = withBadgeEvent(log, "original-word", "G26");
  log = withBadgeEvent(log, "original-word", "H7225");
  log = withBadgeEvent(log, "prayer-day", "2026-12-03");
  const prayer = { createdAt: new Date("2026-12-01T12:00:00").getTime(), updatedAt: 0, answeredAt: null };
  const states = badgeStates(
    badgeFacts({ ...empty, badgeLog: log, prayerRequests: { p1: prayer as never } }, "2026-12-05")
  );
  assert.equal(byId(states, "original-words").value, 2);
  assert.equal(byId(states, "pray-without-ceasing").value, 2);
});

test("reading logs from two devices combine day by day, and so do badge counts", () => {
  assert.deepEqual(mergeReadLogs({ "cited-verse": ["a"] }, { "cited-verse": ["a", "b"] }), { "cited-verse": ["a", "b"] });
});

test("each badge has art of its own", () => {
  assert.equal(new Set(BADGES.map((b) => b.glyph)).size, BADGES.length);
});

test("the gallery exposes all guided study awards before anything is earned", () => {
  const states = badgeStates(badgeFacts(empty));
  const studyAwards = states.filter((b) => b.def.id.startsWith("study-"));
  assert.deepEqual(studyAwards.map((b) => b.def.id).sort(), STUDY_PLANS.filter((p) => !p.unlisted).map((p) => `study-${p.id}`).sort());
  assert.ok(studyAwards.every((b) => b.tier === 0));
});

test("Rooted Together earns its own badge on all 52 weeks, without inflating day-based awards", () => {
  const plan = getPlan("rooted-together")!;
  const date = "2026-12-28";
  const done = Object.fromEntries(Array.from({ length: plan.days.length }, (_, i) => [i + 1, date]));
  const facts = badgeFacts({ ...empty, planProgress: { [plan.id]: { done } } });
  assert.equal(facts.guidedDays, 0);
  assert.ok(facts.finishedPlans.includes(plan.id));
  const badge = byId(badgeStates(facts), `study-${plan.id}`);
  assert.equal(badge.tier, 1);
  assert.equal(badge.def.what(1), "Finish every week of this guided study");
});

test("a local badge or tier fires once, not on initial history or when already saved", () => {
  const initial = badgeStates(badgeFacts(empty));
  const current = badgeStates(badgeFacts({ ...empty, longestReadStreak: 31 }));
  assert.deepEqual(freshBadgeAwards(null, current, {}), []);
  assert.deepEqual(freshBadgeAwards(initial, current, {}).map((b) => [b.def.id, b.tier]), [["read-streak", 2]]);
  assert.deepEqual(freshBadgeAwards(initial, current, { "read-streak": 2 }), []);
  assert.deepEqual(freshBadgeAwards(current, current, {}), []);
  const higher = badgeStates(badgeFacts({ ...empty, longestReadStreak: 105 }));
  assert.deepEqual(freshBadgeAwards(current, higher, { "read-streak": 2 }).map((b) => b.tier), [3]);
});

test("additional reading milestones count distinct days and chapters, not streaks or repeats", () => {
  const reading = { "2026-11-25": ["john:1", "john:2"], "2026-12-01": ["john:1"] };
  const facts = badgeFacts({ ...empty, readLog: reading }, "2026-12-01");
  assert.equal(facts.readingDays, 2);
  assert.equal(facts.bibleChapters, 2);
  assert.equal(facts.longestRead, 0);
  const states = badgeStates(facts);
  assert.equal(byId(states, "days-in-the-word").next, 14);
  assert.equal(byId(states, "chapters-explored").value, 2);
});
