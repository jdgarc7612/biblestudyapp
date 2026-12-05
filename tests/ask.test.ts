import test from "node:test";
import assert from "node:assert/strict";

import { MAX_ASSISTANT_HISTORY_CHARS, MAX_USER_HISTORY_CHARS, validateAsk } from "../server/ai-worker/src/ask";
import { BadRequest } from "../server/ai-worker/src/reflect";

test("earlier answers keep up to 6000 characters, earlier questions 2500", () => {
  assert.equal(MAX_ASSISTANT_HISTORY_CHARS, 6000);
  assert.equal(MAX_USER_HISTORY_CHARS, 2500);
  const ask = validateAsk({
    question: "And what about verse 17?",
    history: [
      { role: "user", content: "q".repeat(4000) },
      { role: "assistant", content: "a".repeat(8000) },
    ],
  });
  assert.equal(ask.history.length, 2);
  assert.equal(ask.history[0].content.length, 2500);
  assert.equal(ask.history[1].content.length, 6000);
});

test("a long answer under the limit is kept whole", () => {
  const answer = "Grace upon grace. ".repeat(300).trim();
  const ask = validateAsk({
    question: "Say more?",
    history: [
      { role: "user", content: "What does John 1:16 mean?" },
      { role: "assistant", content: answer },
    ],
  });
  assert.equal(ask.history[1].content, answer);
});

test("history starts with the reader and ends with an answer", () => {
  const ask = validateAsk({
    question: "Next?",
    history: [
      { role: "assistant", content: "Welcome" },
      { role: "user", content: "First" },
      { role: "user", content: "Second" },
      { role: "assistant", content: "Answer" },
      { role: "user", content: "Unanswered" },
      { role: "system", content: "ignored" },
    ],
  });
  assert.deepEqual(ask.history, [
    { role: "user", content: "First\n\nSecond" },
    { role: "assistant", content: "Answer" },
  ]);
});

test("a missing or overlong question is refused", () => {
  assert.throws(() => validateAsk({ question: "  " }), BadRequest);
  assert.throws(() => validateAsk({ question: "x".repeat(1501) }), BadRequest);
});

test("joined turns are capped again after they're merged", () => {
  const ask = validateAsk({
    question: "Keep going?",
    history: [
      { role: "user", content: "u".repeat(2500) },
      { role: "user", content: "v".repeat(2500) },
      { role: "assistant", content: "a".repeat(6000) },
      { role: "assistant", content: "b".repeat(6000) },
      { role: "assistant", content: "c".repeat(6000) },
    ],
  });
  assert.equal(ask.history.length, 2);
  assert.equal(ask.history[0].content.length, MAX_USER_HISTORY_CHARS);
  assert.equal(ask.history[1].content.length, MAX_ASSISTANT_HISTORY_CHARS);
  assert.ok(ask.history[0].content.startsWith("u"));
  assert.ok(ask.history[1].content.startsWith("a"));
});
