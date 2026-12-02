import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  BLOCKED_ANYWHERE,
  BLOCKED_WORDS,
  friendNameProblem,
  isClean,
  normalizeUsername,
  RESERVED_USERNAMES,
  suggestUsername,
  usernameIdeas,
  usernameProblem,
} from "../lib/username";

test("normalizes what people type", () => {
  assert.equal(normalizeUsername("  @Grace_Notes "), "grace_notes");
});

test("checks length, characters and reserved names", () => {
  assert.equal(usernameProblem("grace_notes"), null);
  assert.match(usernameProblem("ab") ?? "", /at least 3/);
  assert.match(usernameProblem("a".repeat(21)) ?? "", /20 characters/);
  assert.match(usernameProblem("grace.notes") ?? "", /letters, numbers and underscores/);
  assert.match(usernameProblem("12345") ?? "", /one letter/);
  assert.match(usernameProblem("omeora") ?? "", /reserved/);
  assert.match(usernameProblem("holy_spirit") ?? "", /reserved/);
});

test("catches rude words, also with numbers for letters, but not Bible names", () => {
  assert.equal(isClean("sh1t_happens"), false);
  assert.equal(isClean("b1tch"), false);
  assert.equal(isClean("big_ass"), false);
  assert.equal(isClean("nazirite_vow"), true);
  assert.equal(isClean("cassandra"), true);
  assert.equal(isClean("scunthorpe"), false); // the classic false positive; rare enough to accept
  assert.equal(isClean("hezekiah"), true);
  assert.equal(isClean("dickens_fan"), true);
});

test("names friends see allow accents and spaces", () => {
  assert.equal(friendNameProblem("José María"), null);
  assert.equal(friendNameProblem(""), null);
  assert.match(friendNameProblem("<b>hi</b>") ?? "", /letters/);
  assert.match(friendNameProblem("Big Ass") ?? "", /different name/);
});

test("suggests a username from a first name", () => {
  assert.equal(suggestUsername("Grace Ann"), "graceann");
  assert.equal(suggestUsername("Zoë"), "zoe");
  assert.equal(suggestUsername("You"), "");
  assert.equal(suggestUsername("Al"), "");
});

test("the server's lists match the app's", () => {
  const sql = readFileSync("supabase/study-together.sql", "utf8");
  const list = (name: string) => {
    const m = new RegExp(`${name} text\\[\\] := array\\[([^\\]]*)\\]`).exec(sql);
    assert.ok(m, name);
    return m[1].split(",").map((s) => s.trim().replace(/^'|'$/g, ""));
  };
  // The first anywhere/words pair in the file is the one for usernames and names.
  assert.deepEqual(list("anywhere"), [...BLOCKED_ANYWHERE]);
  assert.deepEqual(list("words"), [...BLOCKED_WORDS]);
  assert.deepEqual(list("reserved"), [...RESERVED_USERNAMES]);
  // schema.sql carries the same functions for new projects.
  const schema = readFileSync("supabase/schema.sql", "utf8");
  assert.ok(schema.includes(sql.slice(sql.indexOf("create table if not exists public.profiles"))));
});

test("offers free-name ideas built from the username and the name", () => {
  const ideas = usernameIdeas("josh", "Josh Garcia", 8, () => 0.5);
  assert.deepEqual(ideas.slice(0, 4), ["josh_garcia", "joshgarcia", "josh_g", "josh_reads"]);
  assert.ok(ideas.includes("josh55"));
  assert.ok(ideas.every((i) => usernameProblem(i) === null && i !== "josh"));
  assert.equal(new Set(ideas).size, ideas.length);
  // A long username still gives valid ideas, and no name still gives some.
  assert.ok(usernameIdeas("a_really_long_name_xx", "", 8, () => 0.1).every((i) => i.length <= 20 && !usernameProblem(i)));
  assert.ok(usernameIdeas("grace", "").length >= 3);
});
