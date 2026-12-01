import assert from "node:assert/strict";
import { test } from "node:test";

import { analyticsPath } from "../lib/analytics";

test("analytics paths drop query strings and hashes", () => {
  assert.equal(analyticsPath("/auth-callback?code=abc#access_token=xyz"), "/auth-callback");
  assert.equal(analyticsPath("/read/john/3/"), "/read/john/3");
  assert.equal(analyticsPath(""), "/");
});

test("analytics paths hide ids", () => {
  assert.equal(analyticsPath("/answers/9f1c2b"), "/answers/[id]");
  assert.equal(analyticsPath("/memory/collection/my-favorites"), "/memory/collection/[id]");
});
