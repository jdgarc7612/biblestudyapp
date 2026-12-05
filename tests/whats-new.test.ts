import { test } from "node:test";
import assert from "node:assert/strict";

import { RELEASES, usedBefore, visibleItems, whatsNewDecision } from "../lib/whats-new";

test("a brand-new person skips the popup, a returning one sees it once", () => {
  assert.equal(whatsNewDecision(null, "r2", false), "mark-seen");
  assert.equal(whatsNewDecision(null, "r2", true), "show");
  assert.equal(whatsNewDecision("r1", "r2", false), "show");
  assert.equal(whatsNewDecision("r2", "r2", true), "nothing");
  assert.equal(whatsNewDecision(null, null, true), "nothing");
});

test("used before means some saved trace of using the app", () => {
  assert.equal(usedBefore({}), false);
  assert.equal(usedBefore({ homeGoal: null, syncedUserId: null }), false);
  assert.equal(usedBefore({ homeGoal: "skipped" }), true);
  assert.equal(usedBefore({ syncedUserId: "u1" }), true);
  assert.equal(usedBefore({ lastReadDate: "2026-12-01" }), true);
});

test("the Home Screen tip shows only where it applies", () => {
  const items = RELEASES.find((r) => r.items.some((i) => i.homeScreenTip))!.items;
  assert.ok(visibleItems(items, true).some((i) => i.homeScreenTip));
  assert.ok(!visibleItems(items, false).some((i) => i.homeScreenTip));
});

test("releases have unique ids, newest first, with short items", () => {
  const ids = new Set(RELEASES.map((r) => r.id));
  assert.equal(ids.size, RELEASES.length);
  for (let i = 1; i < RELEASES.length; i++) assert.ok(RELEASES[i - 1].date >= RELEASES[i].date);
  for (const r of RELEASES) {
    assert.ok(r.items.length > 0 && r.items.length <= 6, r.id);
    for (const it of r.items) {
      assert.ok(it.line.length <= 64, `${it.id}: ${it.line.length}`);
      assert.ok(it.href || it.homeScreenTip, it.id);
    }
  }
});
