import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  askAboutPhrase,
  composePrayer,
  LISTEN_PASSAGES,
  parsePrayer,
  phraseOf,
  tapWord,
  todaysListenPassage,
  tokenize,
} from "../lib/listen";
import { methodInfo, PRAYERFUL_STEPS } from "../lib/study-journal";

test("the four parts become one prayer and come back out", () => {
  const strands = { learn: "You are my refuge.", thank: "Thank you for this week.\n", confess: "  ", ask: "Help me\nrest." };
  const prayer = composePrayer(strands);
  assert.equal(prayer, "Learn: You are my refuge.\nThank: Thank you for this week.\nAsk: Help me rest.");
  assert.deepEqual(parsePrayer(prayer), { learn: "You are my refuge.", thank: "Thank you for this week.", ask: "Help me rest." });
  assert.deepEqual(parsePrayer("Father, I just want to say thanks"), { learn: "Father, I just want to say thanks" });
  assert.deepEqual(parsePrayer(undefined), {});
  assert.equal(composePrayer({}), "");
});

test("tapping words picks a phrase", () => {
  const tokens = tokenize([
    { verse: 1, text: "God is our refuge and strength," },
    { verse: 2, text: "“an ever-present help in trouble.”" },
  ]);
  assert.equal(tokens.length, 11);
  assert.equal(tokens[6].verse, 2);
  let sel = tapWord(null, 3);
  assert.deepEqual(sel, { from: 3, to: 3 });
  sel = tapWord(sel, 5);
  assert.deepEqual(sel, { from: 3, to: 5 });
  assert.equal(phraseOf(tokens, sel.from, sel.to), "refuge and strength");
  assert.deepEqual(tapWord(sel, 4), { from: 4, to: 4 }, "a tap inside starts again");
  assert.deepEqual(tapWord({ from: 3, to: 3 }, 1), { from: 1, to: 1 }, "a tap before starts again");
  assert.deepEqual(tapWord({ from: 0, to: 0 }, 20, 12), { from: 20, to: 20 }, "too long starts again");
  assert.equal(phraseOf(tokens, 6, 8), "an ever-present help");
  assert.equal(askAboutPhrase("ever-present help", "Psalm 46:1-3"), "What does “ever-present help” mean in Psalm 46:1-3?");
});

test("today's passage holds for the day and every passage is in the Bible", () => {
  const morning = todaysListenPassage(new Date(2026, 11, 4, 7));
  assert.deepEqual(todaysListenPassage(new Date(2026, 11, 4, 22)), morning);
  assert.notDeepEqual(todaysListenPassage(new Date(2026, 11, 5, 7)), morning);
  for (const p of LISTEN_PASSAGES) {
    const book = JSON.parse(readFileSync(`data/bible/bsb/${p.book}.json`, "utf8")) as { c: string[][] };
    const chapter = book.c[p.chapter - 1];
    assert.ok(chapter && chapter[p.end - 1], `${p.book} ${p.chapter}:${p.end}`);
    assert.ok(p.end - p.start <= 6, "short enough to read twice");
  }
});

test("Listen and pray studies point back to the text", () => {
  assert.equal(methodInfo("prayerful").name, "Listen and pray");
  const reflect = PRAYERFUL_STEPS.find((s) => s.id === "reflect")!;
  assert.doesNotMatch(`${reflect.prompt} ${reflect.placeholder}`, /God is (showing|telling) me/i);
  assert.deepEqual(PRAYERFUL_STEPS.find((s) => s.id === "respond")?.guide, ["Learn:", "Thank:", "Confess:", "Ask:"]);
});
