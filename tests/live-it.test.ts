import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { URL } from "node:url";
import { getBook } from "../lib/bible";
import { getLiveItSuggestion, liveItForChapter, LIVE_IT_SUGGESTIONS } from "../lib/live-it";
import { liveItStepId } from "../lib/nudge-reminders";
import { deletedStep, getSavedStep, homeNudgeCard, newLiveItStep, newNudge, openNudgeCount, scopeLiveItAccount, withStepVerse, withText } from "../lib/nudges";
import { accountProgressPayload, mergeSyncData, missingLiveItColumn, type SyncData } from "../lib/sync-merge";

const suggestion = getLiveItSuggestion("luke-10-a")!;
const id = liveItStepId(suggestion.id);
const step = newLiveItStep(suggestion.id, suggestion.text, suggestion.verse, 1000);

test("written responses are bounded, uniquely identified, and cite real verses", () => {
  assert.equal(LIVE_IT_SUGGESTIONS.length, 19);
  const ids = new Set<string>();
  for (const entry of LIVE_IT_SUGGESTIONS) {
    const { id: sourceId, text, verse: { book, chapter, start, end } } = entry;
    assert.match(sourceId, new RegExp(`^${book}-${chapter}-[a-z]$`));
    assert.ok(!ids.has(sourceId));
    ids.add(sourceId);
    assert.ok(getBook(book));
    const { c } = JSON.parse(readFileSync(new URL(`../data/bible/web/${book}.json`, import.meta.url), "utf8"));
    assert.ok(start >= 1 && end >= start && end <= c[chapter - 1].length, sourceId);
    assert.ok(text.length >= 12 && text.length <= 140, sourceId);
    assert.doesNotMatch(text, /\byou (should|must|need to)\b|\b(God (told|wants|is telling you)|streak|badge|points|buy|donate)\b/i);
  }
  assert.equal(liveItForChapter("genesis", 1).length, 0);
  assert.equal(liveItForChapter("matthew", 6).length, 2);
  assert.equal(liveItForChapter("psalms", 46)[0].verse.reference, "Psalm 46:10");
});

test("a saved Scripture step stays private, keeps its source, and starts without a reminder", () => {
  assert.equal(step.origin, "live_it");
  assert.equal(step.visibility, "private");
  assert.equal(step.remindAt, undefined);
  const edited = withText(step, "My next small step", 2000);
  assert.equal(edited.sourceId, "luke-10-a");
  assert.equal(withStepVerse(edited, null, 3000).verse?.reference, "Luke 10:33-34");
  const gone = deletedStep(edited, 4000);
  assert.equal(gone.text, "");
  assert.equal(gone.verse, undefined);
  assert.equal(gone.sourceId, undefined);
});

test("account writes keep Scripture steps out of the legacy progress document", () => {
  const walkSteps = { "step-abc": newNudge("Check in with a friend", 1000) };
  const liveItSteps = { [id]: step };
  const state = { syncUpdatedAt: 2000, walkSteps, liveItSteps } as unknown as Parameters<typeof accountProgressPayload>[0];
  const oldSchema = accountProgressPayload(state, false);
  assert.deepEqual(oldSchema.data.walkSteps, walkSteps);
  assert.ok(!Object.hasOwn(oldSchema.data, "liveItSteps"));
  assert.ok(!Object.hasOwn(oldSchema, "live_it_steps"));
  const withLiveIt = accountProgressPayload(state, true);
  assert.deepEqual(withLiveIt.live_it_steps, liveItSteps);
  assert.ok(!Object.hasOwn(withLiveIt.data, "liveItSteps"));
  assert.equal(getSavedStep(state, id), step);
  assert.equal(openNudgeCount(walkSteps), 1);
  assert.equal(homeNudgeCard({ ...walkSteps, ...liveItSteps }).kind, "list");
  assert.equal(missingLiveItColumn({ code: "42703", message: "column user_data.live_it_steps does not exist" }), true);
  assert.equal(missingLiveItColumn({ code: "42501", message: "permission denied" }), false);
});

test("old account data is compatible; a newer Live It removal never returns as an active step", () => {
  const local = { liveItSteps: { [id]: step }, walkSteps: {}, updatedAt: 2000 } as SyncData;
  const old = { walkSteps: {}, updatedAt: 3000 } as SyncData;
  assert.equal(mergeSyncData(local, old, true).liveItSteps[id].sourceId, suggestion.id);
  const remote = { ...old, liveItSteps: { [id]: deletedStep(step, 3000) } };
  const merged = mergeSyncData(local, remote, false);
  assert.ok(merged.liveItSteps[id].deleted);
  assert.deepEqual(merged.walkSteps, {});
});


test("guest steps may follow sign-in but account-owned steps never move to another account", () => {
  const liveItSteps = { [id]: step };
  const first = scopeLiveItAccount({ liveItOwnerId: null, liveItSteps }, "account-a");
  assert.deepEqual(first, { liveItOwnerId: "account-a", liveItSteps });
  assert.equal(scopeLiveItAccount(first!, "account-a"), null);
  assert.deepEqual(scopeLiveItAccount(first!, "account-b"), { liveItOwnerId: "account-b", liveItSteps: {} });
  assert.deepEqual(scopeLiveItAccount(first!, null), { liveItOwnerId: null, liveItSteps: {} });
});
