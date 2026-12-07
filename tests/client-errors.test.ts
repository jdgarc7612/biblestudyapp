import test from "node:test";
import assert from "node:assert/strict";

import { createErrorLogger, errorRow, MAX_ERRORS_PER_SESSION, safeErrorScreen, type ClientErrorRow } from "../lib/client-error-log";

test("a crash row keeps only the name, message, screen and version, trimmed", () => {
  const err = new TypeError("x".repeat(900));
  const row = errorRow(err, "/read/john/3", "1.2.3", "web 390px");
  assert.equal(row.name, "TypeError");
  assert.equal(row.message.length, 500);
  assert.deepEqual(Object.keys(row).sort(), ["app_version", "message", "name", "platform", "screen"]);
  assert.equal(errorRow("boom", null, "", "ios").message, "boom");
  assert.equal(errorRow({}, null, "", "ios").name, "Error");
  assert.equal(errorRow(new Error("x"), "/nudge?id=step-1&line=Call%20Sam", "1", "web").screen, "/nudge");
  assert.equal(safeErrorScreen("/nudge/Call Sam about Sunday"), "/nudge");
});

test("at most five crashes are sent in a session", async () => {
  const rows: ClientErrorRow[] = [];
  const log = createErrorLogger(async (row) => {
    rows.push(row);
    return null;
  });
  const row = errorRow(new Error("x"), null, "1", "web");
  for (let i = 0; i < 8; i++) await log(row);
  assert.equal(rows.length, MAX_ERRORS_PER_SESSION);
});

test("a missing table stops logging, and nothing ever throws", async () => {
  let calls = 0;
  const missing = createErrorLogger(async () => {
    calls += 1;
    return { code: "PGRST205" };
  });
  const row = errorRow(new Error("x"), null, "1", "web");
  assert.equal(await missing(row), false);
  assert.equal(await missing(row), false);
  assert.equal(calls, 1);

  const broken = createErrorLogger(async () => {
    throw new Error("offline");
  });
  assert.equal(await broken(row), false);
});
