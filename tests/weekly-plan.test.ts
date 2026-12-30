import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { getPlan, isDayOpen, isWeeklyPlan, nextDay, planAnswerId, planLengthLabel, planUnitTitle, weeklyConnectionSuggestion, type WeeklyStudyPlan, type WeeklyStudyWeek } from "../lib/plans";
import { findStudies, studyShelves } from "../lib/study-library";
import { memberProgressLabel, groupInviteMessage } from "../lib/together";
import { reminderFacts } from "../lib/reminder-facts";
import type { PlanProgress } from "../store/useAppStore";

const item: WeeklyStudyWeek = {
  title: "One complete test session", readings: [{ book: "luke", chapter: 6, start: 46, end: 49 }],
  questions: ["One?", "Two?", "Three?"], intro: "Test introduction", devotional: ["Test devotional"], prayer: "Test prayer",
  practice: "Test practice", activities: Array.from({ length: 3 }, (_, i) => ({ title: `Test activity ${i}`, description: "Test description", alternative: "Test alternative" })),
  daily: Array.from({ length: 6 }, (_, i) => ({ title: `Day ${i + 1}`, questions: ["Talk?"] })),
};
const fixture: WeeklyStudyPlan = {
  id: "weekly-test", title: "Test", summary: "Test summary", tag: "Marriage & Family", icon: "heart", cadence: "weekly",
  days: Array.from({ length: 3 }, () => item), seasons: [{ title: "Season one", firstWeek: 1, lastWeek: 3 }],
};
const progress = (done: Record<number, string> = {}): PlanProgress => ({ startedOn: "2026-12-25", done, updatedAt: 1 });

test("weekly sessions remain available and don't change daily locks", () => {
  assert.equal(isDayOpen(fixture, progress({ 1: "2026-12-28" }), 2, "2026-12-28"), true);
  assert.equal(isDayOpen(fixture, undefined, 3, "2026-12-28"), true);
  assert.equal(isDayOpen(fixture, undefined, 0, "2026-12-28"), false);
  assert.equal(isDayOpen(fixture, undefined, 4, "2026-12-28"), false);
  const daily = getPlan("first-steps")!;
  assert.equal(isDayOpen(daily, progress({ 1: "2026-12-28" }), 2, "2026-12-28"), false);
  assert.equal(isDayOpen(daily, progress({ 1: "2026-12-28" }), 2, "2026-12-29"), true);
  assert.equal(nextDay(fixture, progress({ 1: "2026-12-28", 2: "2026-12-28" })), 3);
  assert.equal(nextDay(fixture, progress({ 1: "2026-12-28", 2: "2026-12-28", 3: "2026-12-28" })), null);
});

test("daily connection suggestions follow local dates without imposing a second completion system", () => {
  assert.deepEqual(weeklyConnectionSuggestion(fixture, undefined, "2026-12-25"), { week: 1, day: 1 });
  assert.deepEqual(weeklyConnectionSuggestion(fixture, progress(), "2026-12-28"), { week: 1, day: 4 });
  const p = progress({ 1: "2026-12-28" });
  assert.deepEqual(weeklyConnectionSuggestion(fixture, p, "2026-12-28"), { week: 1, day: 1 });
  assert.deepEqual(weeklyConnectionSuggestion(fixture, p, "2027-01-03"), { week: 1, day: 6 });
  assert.deepEqual(weeklyConnectionSuggestion(fixture, p, "2027-01-04"), { week: 2, day: 1 });
  assert.deepEqual(weeklyConnectionSuggestion(fixture, p, "2027-01-11"), { week: 2, day: 1 });
  assert.deepEqual(p.done, { 1: "2026-12-28" });
  assert.equal(weeklyConnectionSuggestion(getPlan("first-steps")!, p, "2026-12-28"), null);
});

test("public labels say weeks while existing ordinal answer IDs and daily copy are unchanged", () => {
  assert.equal(planLengthLabel(fixture), "3 weeks");
  assert.equal(planUnitTitle(fixture), "Week");
  assert.equal(planAnswerId(fixture.id, 1, 3), "weekly-test/1/3");
  assert.equal(memberProgressLabel([1], 3, "week"), "1 of 3 weeks done");
  assert.match(groupInviteMessage("Test", "https://example.test", "week"), /each week/);
  assert.equal(planLengthLabel(getPlan("first-steps")!), "7 days");
  assert.equal(planUnitTitle(getPlan("first-steps")!), "Day");
});

test("Rooted Together includes all 52 authored weeks, 312 daily connections, and valid canonical references", () => {
  const plan = getPlan("rooted-together");
  assert.ok(isWeeklyPlan(plan), "a complete weekly plan must be present");
  assert.equal(plan.days.length, 52);
  assert.equal(new Set(plan.days.map((w) => w.title)).size, 52);
  const books = JSON.parse(readFileSync("data/bible/books.json", "utf8")) as { id: string }[];
  const text = (s: unknown): boolean => typeof s === "string" && s.trim().length > 0;
  const dailyTitles = new Set<string>();
  for (const [i, w] of plan.days.entries()) {
    const loc = `Week ${i + 1}`;
    assert.ok(text(w.title) && text(w.intro) && text(w.prayer) && text(w.practice), loc);
    assert.ok(w.devotional.length >= 1 && w.devotional.every(text), `${loc}: devotional`);
    assert.ok(w.questions.length === 3 && w.questions.every(text), `${loc}: discussion questions`);
    assert.equal(w.activities.length, 3, `${loc}: three date ideas`);
    assert.ok(w.activities.every((a) => text(a.title) && text(a.description) && text(a.alternative)), `${loc}: activities`);
    assert.equal(new Set(w.activities.map((a) => a.title)).size, 3);
    assert.equal(w.daily.length, 6, `${loc}: six daily connections`);
    assert.equal(new Set(w.daily.map((d) => d.title)).size, 6, `${loc}: six distinct daily titles`);
    for (const d of w.daily) {
      assert.ok(text(d.title) && d.questions.length >= 1 && d.questions.length <= 3 && d.questions.every(text), `${loc}: daily questions`);
      dailyTitles.add(d.title);
    }
    assert.ok(w.readings.length > 0, `${loc}: passage`);
    for (const r of w.readings) {
      assert.ok(books.some((b) => r.book === b.id), `${loc}: unknown book ${r.book}`);
      for (const translation of ["bsb", "web", "kjv"]) {
        const c = JSON.parse(readFileSync(`data/bible/${translation}/${r.book}.json`, "utf8")).c as string[][];
        const chapter = c[r.chapter - 1];
        assert.ok(chapter, `${loc}: ${translation} missing ${r.book} ${r.chapter}`);
        assert.ok(!r.start || (r.start >= 1 && r.start <= (r.end ?? r.start) && (r.end ?? r.start) <= chapter.length), `${loc}: ${translation} invalid verse range ${r.book} ${r.chapter}:${r.start}–${r.end}`);
      }
    }
  }
  assert.equal(plan.days.reduce((n, w) => n + w.daily.length, 0), 312);
  assert.ok(dailyTitles.size > 300, "daily titles should remain varied");
  assert.deepEqual(plan.seasons.map((s) => [s.firstWeek, s.lastWeek]), [[1, 13], [14, 26], [27, 39], [40, 52]]);
  assert.ok(studyShelves(null, {}, {}).library.family.some((p) => p.id === plan.id));
  assert.ok(findStudies("marriage").some((p) => p.id === plan.id));
});

test("weekly plans don't expose their title or ordinal to the existing daily reminder scheduler", () => {
  const facts = reminderFacts({
    memoryDeck: [], memoryReviewDoneDate: null, lastReadDate: null, currentReadStreak: 0,
    activePlanId: "rooted-together", planProgress: { "rooted-together": progress({ 1: "2026-12-28" }) }, translation: "BSB",
  }, "America/Chicago");
  assert.equal(facts.study_plan_id, null);
  assert.equal(facts.study_title, null);
  assert.equal(facts.study_next_day, null);
  assert.equal(facts.last_study_on, "2026-12-28");
});

test("weekly study action labels exclude decorative icon glyphs", () => {
  const weekly = readFileSync("components/plans/weekly-plan-screen.tsx", "utf8");
  assert.equal((weekly.match(/accessibilityLabel=\{label\}/g) ?? []).length, 2, "Primary and Secondary use their action label");
  assert.match(weekly, /accessibilityLabel=\{noteOpen \? "Hide private notes" : "Write privately \(optional\)"\}/);
  assert.match(weekly, /accessibilityLabel="Open this week's daily connections"/);
  assert.ok(weekly.includes("accessibilityLabel={`Daily connection, Week ${suggestion.week}, Day ${suggestion.day}"));
  assert.ok(weekly.includes("accessibilityLabel={`Season ${i + 1}, Weeks"));
  for (const path of ["weekly-plan-screen", "couple-study", "reading-text", "answer-box"]) {
    const source = readFileSync(`components/plans/${path}.tsx`, "utf8");
    const icons = source.match(/<Ionicons\s+[^>]*\/>/g) ?? [];
    assert.ok(icons.length > 0, `${path}: expected icons`);
    for (const icon of icons) {
      assert.match(icon, /accessible=\{false\}/, path);
      assert.match(icon, /accessibilityElementsHidden/, path);
      assert.match(icon, /importantForAccessibility="no-hide-descendants"/, path);
      assert.match(icon, /aria-hidden=\{true\}/, path);
    }
  }
});
