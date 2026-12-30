import assert from "node:assert/strict";
import { test } from "node:test";

import { blockedWordError, hasBlockedWord } from "../lib/word-filter";

test("blocks common profanity and slurs, including lookalike spellings", () => {
  for (const s of ["what the fuck", "F.U.C.K", "sh1t", "bullshit day", "you b!tch", "fag", "retarded", "n1gger"]) {
    assert.equal(hasBlockedWord(s), true, s);
  }
});

test("lets Scripture's own words through", () => {
  for (const s of [
    "He rode on an ass's colt",
    "the gates of hell shall not prevail",
    "eateth and drinketh damnation",
    "A bastard shall not enter",
    "shittim wood",
    "before the cock crow",
    "Rahab the harlot",
    "Spices and ointments",
    "Assyria and Cushan",
    "Scunthorpe",
    "class assignment",
  ]) {
    assert.equal(hasBlockedWord(s), false, s);
  }
});

test("only checks calls that post words other people see", () => {
  assert.ok(blockedWordError("add_circle_prayer", { p_circle: "x", p_text: "shit week" }));
  assert.equal(blockedWordError("report_user", { p_note: "he called me a bitch" }), null);
  assert.equal(blockedWordError("add_circle_prayer", { p_circle: "x", p_text: "pray for my mom" }), null);
});
