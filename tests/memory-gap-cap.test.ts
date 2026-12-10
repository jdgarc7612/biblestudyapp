import test from "node:test";
import assert from "node:assert/strict";

import { closestToForgetting, migrateCard, previewOutcomes, type MemoryCard } from "../lib/memory";
import { capSrsGap, MAXIMUM_INTERVAL_DAYS, newSrs, SrsStateId, type MemorySrs } from "../lib/srs";
import { mergeSyncData, type SyncData } from "../lib/sync-merge";

const NOW = new Date("2026-12-10T15:00:00Z");
const DAY = 86400000;

const reviewed = (lastDaysAgo: number, dueInDays: number, stability: number): MemorySrs => ({
  due: new Date(NOW.getTime() + dueInDays * DAY).toISOString(),
  stability,
  difficulty: 5,
  elapsed_days: 0,
  scheduled_days: lastDaysAgo + dueInDays,
  learning_steps: 0,
  reps: 6,
  lapses: 0,
  state: SrsStateId.Review,
  last_review: new Date(NOW.getTime() - lastDaysAgo * DAY).toISOString(),
});

const card = (id: string, srs: MemorySrs, updatedAt = 1): MemoryCard =>
  migrateCard({
    id,
    book: "john",
    chapter: 1,
    start: 1,
    end: 1,
    verseReference: id,
    verseText: "In the beginning was the Word",
    translation: "BSB",
    dateAdded: "2026-11-20",
    collections: [],
    log: [],
    srs,
    updatedAt,
  } as unknown as MemoryCard);

test("the longest gap between reviews is 30 days", () => {
  assert.equal(MAXIMUM_INTERVAL_DAYS, 30);
  const c = card("a", reviewed(0, 10, 400));
  const out = previewOutcomes(c, "review", "type", new Date(c.srs.due), 1);
  assert.ok(out.easy.card.srs.scheduled_days <= 30);
});

test("a verse scheduled 68 days out comes due 30 days after its last review", () => {
  const srs = capSrsGap(reviewed(2, 66, 200));
  assert.equal(new Date(srs.due).getTime() - new Date(srs.last_review!).getTime(), 30 * DAY);
  assert.equal(srs.scheduled_days, 30);
  assert.equal(srs.stability, 200, "only the due date and gap change");
});

test("a verse whose 30 days have already passed is due now", () => {
  const srs = capSrsGap(reviewed(40, 20, 200));
  assert.ok(new Date(srs.due).getTime() <= NOW.getTime());
});

test("verses within 30 days, and new verses, are left alone", () => {
  const near = reviewed(5, 10, 30);
  assert.equal(capSrsGap(near), near);
  const fresh = newSrs(NOW);
  assert.equal(capSrsGap(fresh), fresh);
});

test("sync caps the gap on both copies without changing which copy wins", () => {
  const far = reviewed(2, 66, 200);
  const local = { memoryDeck: [card("a", far, 5)] } as unknown as SyncData;
  const remote = { memoryDeck: [card("a", { ...far, reps: 7 }, 9)] } as unknown as SyncData;
  const merged = mergeSyncData(local, remote, false);
  assert.equal(merged.memoryDeck.length, 1);
  assert.equal(merged.memoryDeck[0].updatedAt, 9);
  assert.equal(merged.memoryDeck[0].srs.reps, 7);
  assert.equal(merged.memoryDeck[0].srs.scheduled_days, 30);
});

test("the verse closest to forgetting has the lowest retrievability; new verses are skipped", () => {
  const strong = card("strong", reviewed(1, 25, 60));
  const weak = card("weak", reviewed(9, 3, 8));
  const fresh = card("fresh", newSrs(NOW));
  assert.equal(closestToForgetting([strong, fresh, weak], NOW)?.id, "weak");
  assert.equal(closestToForgetting([fresh], NOW), null);
});
