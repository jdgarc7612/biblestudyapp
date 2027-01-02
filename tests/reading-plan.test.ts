import assert from "node:assert/strict";
import test from "node:test";

import { parseScheduleReading } from "../data/study/plan-jesus-thread";
import { dayDate, daysDue, episodeLinks, getPlan, planDayFlow, planReadingParams, groupReadings, isDayOpen, nextDay, readingsLabel, todaysDay } from "../lib/plans";
import { paceLabel } from "../lib/together";
import type { PlanProgress } from "../store/useAppStore";

const plan = getPlan("jesus-thread-2027")!;
const progress = (done: Record<number, string>): PlanProgress => ({ startedOn: "2027-01-01", done, updatedAt: 1 });

test("The Jesus Thread has 365 dated days, each with an OT, NT and Psalm or Proverb reading", () => {
  assert.equal(plan.kind, "reading");
  assert.equal(plan.days.length, 365);
  assert.equal(dayDate(plan, 1), "2027-01-01");
  assert.equal(dayDate(plan, 365), "2027-12-31");
  assert.equal(plan.days[0].title, "January 1");
  assert.equal(plan.days[364].title, "December 31");
  for (const [i, day] of plan.days.entries()) {
    assert.ok(day.readings.some((r) => r.book === "psalms" || r.book === "proverbs"), `day ${i + 1}: psalm or proverb`);
    assert.equal(day.questions.length, 0);
  }
});

test("schedule readings parse chapters, chapter runs, verse ranges and one-chapter books", () => {
  assert.deepEqual(parseScheduleReading("genesis 1-2"), [{ book: "genesis", chapter: 1 }, { book: "genesis", chapter: 2 }]);
  assert.deepEqual(parseScheduleReading("matthew 5:1-26"), [{ book: "matthew", chapter: 5, start: 1, end: 26 }]);
  assert.deepEqual(parseScheduleReading("obadiah"), [{ book: "obadiah", chapter: 1 }]);
});

test("a day's label joins chapter runs: Genesis 1–2; Matthew 1; Psalm 1", () => {
  assert.equal(readingsLabel(plan.days[0].readings), "Genesis 1–2; Matthew 1; Psalm 1");
  assert.equal(readingsLabel(plan.days[76].readings), "Numbers 36; Deuteronomy 1; Luke 17:1-19; Proverbs 11");
  assert.deepEqual(groupReadings(plan.days[0].readings).map((g) => g.first.chapter), [1, 1, 1]);
  // Existing studies keep their labels.
  assert.equal(readingsLabel([{ book: "romans", chapter: 9 }, { book: "romans", chapter: 10 }, { book: "romans", chapter: 11 }]), "Romans 9–11");
});

test("each day opens on its date, and missed days stay open to catch up", () => {
  assert.equal(daysDue(plan, "2026-12-31"), 0);
  assert.equal(daysDue(plan, "2027-01-03"), 3);
  assert.equal(todaysDay(plan, "2027-01-03"), 3);
  assert.equal(isDayOpen(plan, undefined, 1, "2026-12-31"), false);
  assert.equal(isDayOpen(plan, undefined, 3, "2027-01-03"), true);
  assert.equal(isDayOpen(plan, undefined, 4, "2027-01-03"), false);
  // Finishing today's day doesn't close a missed one.
  const p = progress({ 3: "2027-01-03" });
  assert.equal(nextDay(plan, p), 1);
  assert.equal(isDayOpen(plan, p, 1, "2027-01-03"), true);
});

test("pace against the calendar: on track, caught up, or days behind", () => {
  assert.equal(paceLabel([], 0), null);
  assert.equal(paceLabel([], 1), "On track");
  assert.equal(paceLabel([1], 1), "Caught up");
  assert.equal(paceLabel([1, 2], 4), "1 day behind");
  assert.equal(paceLabel([5], 4), "3 days behind");
});

test("each day links to its episode, YouTube first", () => {
  const links = episodeLinks(plan, 12);
  assert.equal(links[0].label, "YouTube");
  assert.equal(links[0].url, "https://www.youtube.com/@TheJesusThread/search?query=Day%2012");
  assert.deepEqual(links.slice(1).map((l) => l.label), ["Spotify", "Apple Podcasts"]);
  assert.deepEqual(episodeLinks(getPlan("romans-7-days")!, 1), []);
});

test("inside a plan day, the end of a reading leads to the day's next one", () => {
  // January 2: Genesis 3–4, Matthew 2, Psalm 2.
  const g3 = planDayFlow(plan.id, 2, "genesis", 3)!;
  assert.equal(g3.continues, true);
  assert.equal(g3.index, 0);
  assert.equal(g3.count, 3);
  const g4 = planDayFlow(plan.id, 2, "genesis", 4)!;
  assert.equal(g4.continues, false);
  assert.equal(g4.next?.label, "Matthew 2");
  assert.equal(planDayFlow(plan.id, 2, "matthew", 2)!.next?.label, "Psalm 2");
  assert.equal(planDayFlow(plan.id, 2, "psalms", 2)!.next, null);
  // A chapter that isn't one of the day's readings, or an unknown plan, has no flow.
  assert.equal(planDayFlow(plan.id, 2, "genesis", 5), null);
  assert.equal(planDayFlow("nope", 2, "genesis", 3), null);
});

test("plan reading links scroll to a verse range without selecting it, and carry the plan day", () => {
  assert.deepEqual(planReadingParams({ book: "matthew", chapter: 5, start: 27, end: 48 }, plan.id, 6), {
    book: "matthew",
    chapter: "5",
    at: "27",
    plan: plan.id,
    pd: "6",
  });
  assert.deepEqual(planReadingParams({ book: "genesis", chapter: 3 }, plan.id, 2), { book: "genesis", chapter: "3", plan: plan.id, pd: "2" });
});
