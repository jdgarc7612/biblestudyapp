import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { findReferencesIn } from "../lib/bible";

const labels = (text: string, context?: { bookId: string; chapter: number }) =>
  findReferencesIn(text, context).map((r) => ({
    text: r.text,
    at: `${r.book.id} ${r.chapter}${r.verse ? `:${r.verse}` : ""}${r.endVerse ? `-${r.endVerse}` : ""}`,
  }));

test("verse links: full references link the same way Ora's answers do", () => {
  assert.deepEqual(labels("close relationship (Nahum 1:7; 2 Timothy 2:19)."), [
    { text: "Nahum 1:7", at: "nahum 1:7" },
    { text: "2 Timothy 2:19", at: "2timothy 2:19" },
  ]);
  assert.deepEqual(labels("compare Jeremiah 17:7–8"), [{ text: "Jeremiah 17:7–8", at: "jeremiah 17:7-8" }]);
});

test("verse links: v., vv., verse and verses point into the chapter the text is about", () => {
  const psalm1 = { bookId: "psalms", chapter: 1 };
  assert.deepEqual(labels('uses yada, "knows" (v. 6).', psalm1), [{ text: "v. 6", at: "psalms 1:6" }]);
  assert.deepEqual(labels("an early creed (vv. 3 to 5)", { bookId: "1corinthians", chapter: 15 }), [
    { text: "vv. 3 to 5", at: "1corinthians 15:3-5" },
  ]);
  assert.deepEqual(labels("Verse 12 speaks of receiving him", { bookId: "john", chapter: 1 }), [
    { text: "Verse 12", at: "john 1:12" },
  ]);
  // No chapter, no guess.
  assert.deepEqual(labels("(v. 6)"), []);
  assert.deepEqual(labels("(v. 6)", { bookId: "john", chapter: 0 }), []);
});

test("verse links: a bare chapter:verse is in the chapter's book unless it continues a reference", () => {
  const john3 = { bookId: "john", chapter: 3 };
  assert.deepEqual(labels("defending Jesus (7:50) and helping bury Him (19:39).", john3), [
    { text: "7:50", at: "john 7:50" },
    { text: "19:39", at: "john 19:39" },
  ]);
  assert.deepEqual(labels("Romans 8:28; 12:1, 13:4", john3).map((l) => l.at), ["romans 8:28", "romans 12:1", "romans 13:4"]);
  assert.deepEqual(labels("returning to Genesis 1:27 and 2:24.", { bookId: "matthew", chapter: 19 }).map((l) => l.at), ["genesis 1:27", "genesis 2:24"]);
  assert.deepEqual(labels("The phrase comes from Daniel (9:27; 11:31).", { bookId: "matthew", chapter: 24 }).map((l) => l.at), ["daniel 9:27", "daniel 11:31"]);
  assert.deepEqual(labels("In 5:26 God raises a banner.", { bookId: "isaiah", chapter: 11 }).map((l) => l.at), ["isaiah 5:26"]);
  // A book the app doesn't have never lends its verse to this chapter.
  assert.deepEqual(labels("(2 Maccabees 6:18–31; 7:9)", { bookId: "hebrews", chapter: 11 }), []);
  // A reference further back doesn't claim it.
  assert.deepEqual(labels("He was pierced (Isaiah 53:5). Jesus said it first (10:11).", { bookId: "john", chapter: 19 }).map((l) => l.at), [
    "isaiah 53:5",
    "john 10:11",
  ]);
  // A chapter the book doesn't have stays plain text, and a book name is never split.
  assert.deepEqual(labels("(30:1)", { bookId: "jude", chapter: 1 }), []);
  assert.deepEqual(labels("1 Corinthians 2:1", john3).map((l) => l.at), ["1corinthians 2:1"]);
});

test("verse links: every v. reference in Go Deeper points at a verse the chapter has", () => {
  const counts = (id: string) =>
    (JSON.parse(fs.readFileSync(`data/bible/bsb/${id}.json`, "utf8")) as { c: string[][] }).c.map((c) => c.length);
  let checked = 0;
  const bad: string[] = [];
  for (const file of fs.readdirSync("data/study/deep-dive").filter((f) => f.endsWith(".json"))) {
    const id = file.replace(/\.json$/, "");
    if (!fs.existsSync(`data/bible/bsb/${id}.json`)) continue;
    const verses = counts(id);
    const chapters = JSON.parse(fs.readFileSync(`data/study/deep-dive/${file}`, "utf8")) as {
      chapter: number;
      context: { body: string }[];
      theology: { body: string }[];
      application: { body: string; question: string }[];
    }[];
    for (const ch of chapters) {
      const texts = [
        ...ch.context.map((c) => c.body),
        ...ch.theology.map((t) => t.body),
        ...ch.application.flatMap((a) => [a.body, a.question]),
      ];
      for (const text of texts) {
        for (const ref of findReferencesIn(text, { bookId: id, chapter: ch.chapter })) {
          if (ref.book.id !== id || !ref.verse) continue;
          checked++;
          const n = verses[ref.chapter - 1] ?? 0;
          if ((ref.endVerse ?? ref.verse) > n) bad.push(`${id} ${ch.chapter}: "${ref.text}"`);
        }
      }
    }
  }
  assert.ok(checked > 1000, `only ${checked} references checked`);
  // Hebrew verse numbering (Micah 4:14) and "John's Gospel (8:12)" in a psalm are the known misses.
  assert.ok(bad.length <= 3, `${bad.length} point past the chapter:\n${bad.slice(0, 20).join("\n")}`);
});
