import test from "node:test";
import assert from "node:assert/strict";

import { maskWord, wordCore } from "../lib/blank-words";
import {
  HINT_FRACTIONS,
  expectedLetter,
  giveUp,
  letterWords,
  pickHints,
  pulseIfOn,
  scoreDrill,
  scoreLine,
  startDrill,
  typeLetter,
  type LetterDrill,
} from "../lib/first-letter";
import { suggestGradeFromAccuracy } from "../lib/verse-diff";

const JOHN_3_16 =
  "For God so loved the world, that he gave his one and only Son, that whoever believes in him shall not perish but have eternal life.";

/** A small seeded generator, so a pick can be repeated. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function longestRun(flags: boolean[], value: boolean): number {
  let best = 0;
  let run = 0;
  for (const f of flags) {
    run = f === value ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

test("words split on spaces and dashes, and each expects its first letter", () => {
  const words = letterWords("“In the beginning—God’s 'Tis full-grown, 70 elders … amen.”");
  assert.deepEqual(
    words.map((w) => [w.text, w.expected]),
    [
      ["“In", "i"],
      ["the", "t"],
      ["beginning", "b"],
      ["God’s", "g"],
      ["'Tis", "t"],
      ["full-grown,", "f"],
      ["70", "7"],
      ["elders", "e"],
      ["…", null],
      ["amen.”", "a"],
    ]
  );
  assert.equal(words[2].after, "—");
  assert.equal(expectedLetter("God's"), expectedLetter("God’s"));
  assert.equal(expectedLetter("Élie"), "e");
});

test("maskWord keeps hyphens and punctuation; wordCore reads curly apostrophes", () => {
  assert.equal(maskWord("full-grown,"), "____-_____,");
  assert.equal(maskWord("mother-in-law"), "______-__-___");
  assert.equal(maskWord("“God’s"), "“_____");
  assert.equal(maskWord("loved,"), "_____,");
  assert.equal(wordCore("God’s,"), "God’s");
  assert.equal(wordCore("full-grown."), "full-grown");
});

test("typing: right letters move on, wrong ones stay, the third wrong one shows the word", () => {
  const expected = ["f", "g", "s"];
  let drill: LetterDrill = startDrill();
  let step = typeLetter(drill, expected, "F");
  assert.equal(step.result, "correct");
  drill = step.drill;
  assert.equal(typeLetter(drill, expected, " ").result, "ignored");
  assert.equal(typeLetter(drill, expected, ",").result, "ignored");

  step = typeLetter(drill, expected, "x");
  assert.equal(step.result, "wrong");
  step = typeLetter(step.drill, expected, "g");
  assert.equal(step.result, "correct");
  drill = step.drill;
  assert.deepEqual(drill.outcomes, ["first", "recovered"]);

  for (let i = 0; i < 3; i++) drill = typeLetter(drill, expected, "q").drill;
  assert.deepEqual(drill.outcomes, ["first", "recovered", "missed"]);
  assert.equal(typeLetter(drill, expected, "a").result, "ignored");
});

test("I don't know shows the word as missed, and only first tries count toward accuracy", () => {
  const expected = ["a", "b", "c", "d"];
  let drill = typeLetter(startDrill(), expected, "a").drill;
  drill = giveUp(drill, expected);
  drill = typeLetter(drill, expected, "z").drill;
  drill = typeLetter(drill, expected, "c").drill;
  drill = typeLetter(drill, expected, "d").drill;
  const score = scoreDrill(drill.outcomes, expected.length);
  assert.deepEqual(drill.outcomes, ["first", "missed", "recovered", "first"]);
  assert.equal(score.accuracy, 0.5);
  assert.equal(scoreLine(score), "2 of 4 first try · 1 recovered · 1 revealed");
  assert.equal(suggestGradeFromAccuracy(score.accuracy), "again");
  assert.equal(scoreDrill([], 0).accuracy, 1);
});

test("hints: the same seed repeats, another seed can differ, Mastery shows none", () => {
  const words = letterWords(JOHN_3_16);
  const a = pickHints(words, HINT_FRACTIONS[1], seeded(7));
  assert.deepEqual(pickHints(words, HINT_FRACTIONS[1], seeded(7)), a);
  const patterns = new Set([1, 2, 3, 4, 5, 6].map((s) => pickHints(words, HINT_FRACTIONS[1], seeded(s)).join()));
  assert.ok(patterns.size > 1);
  assert.deepEqual(pickHints(words, HINT_FRACTIONS[2], seeded(7)), []);
  assert.deepEqual(pickHints(letterWords("— …"), 0.5, seeded(1)), []);
});

test("hints: Warm-up shows more than Recall, punctuation is never a hint", () => {
  const words = letterWords("Love is patient — love is kind. It does not envy, it does not boast, it is not proud.");
  for (let s = 1; s <= 20; s++) {
    const warm = pickHints(words, HINT_FRACTIONS[0], seeded(s));
    const recall = pickHints(words, HINT_FRACTIONS[1], seeded(s));
    assert.ok(warm.length > recall.length);
    assert.ok(warm.every((i) => words[i].expected));
  }
});

test("hints: spread out, and not only tiny words", () => {
  const words = letterWords(JOHN_3_16);
  const testable = words.map((w, i) => (w.expected ? i : -1)).filter((i) => i >= 0);
  for (let s = 1; s <= 50; s++) {
    for (const fraction of [HINT_FRACTIONS[0], HINT_FRACTIONS[1]]) {
      const hints = new Set(pickHints(words, fraction, seeded(s)));
      const flags = testable.map((i) => hints.has(i));
      assert.ok(longestRun(flags, true) <= 4, `hint run, seed ${s}`);
      assert.ok(longestRun(flags, false) <= 4, `blank run, seed ${s}`);
      const content = [...hints].filter((i) => words[i].text.replace(/\W/g, "").length > 2).length;
      assert.ok(content >= Math.ceil(hints.size / 2), `content hints, seed ${s}`);
    }
  }
  const tinyFirst = letterWords("I am a man of God and a son of the King who reigns forever");
  for (let s = 1; s <= 20; s++) {
    const hints = pickHints(tinyFirst, HINT_FRACTIONS[1], seeded(s));
    assert.ok(hints.some((i) => tinyFirst[i].text.length > 2));
  }
});

test("the mistake pulse does nothing when switched off", () => {
  let pulses = 0;
  assert.equal(pulseIfOn(false, () => pulses++), false);
  assert.equal(pulses, 0);
  assert.equal(pulseIfOn(true, () => pulses++), true);
  assert.equal(pulses, 1);
  assert.equal(
    pulseIfOn(true, () => {
      throw new Error("no motor");
    }),
    true
  );
});
