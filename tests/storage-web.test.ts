import test from "node:test";
import assert from "node:assert/strict";

import { useStorageHealth } from "../lib/storage-health";

// Named with its extension: the test runner reads ".web" in "storage.web" as one.
const WEB_STORAGE = "../lib/storage.web.ts";
const webStorage = ((await import(WEB_STORAGE)) as typeof import("../lib/storage.web")).default;

const g = globalThis as unknown as { window?: unknown };

test("a browser that refuses to save never breaks the app, and the notice is raised once", async () => {
  const saved = new Map<string, string>();
  let full = false;
  g.window = {
    localStorage: {
      getItem: (k: string) => saved.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (full) throw new Error("QuotaExceededError");
        saved.set(k, v);
      },
      removeItem: (k: string) => saved.delete(k),
    },
  };
  try {
    await webStorage.setItem("a", "1");
    assert.equal(await webStorage.getItem("a"), "1");
    assert.equal(useStorageHealth.getState().saveFailed, false);

    full = true;
    await assert.doesNotReject(webStorage.setItem("a", "2"));
    assert.equal(useStorageHealth.getState().saveFailed, true);
    assert.equal(await webStorage.getItem("a"), "1");

    useStorageHealth.getState().dismiss();
    await webStorage.setItem("a", "3");
    assert.equal(useStorageHealth.getState().dismissed, true); // stays closed for this visit
  } finally {
    delete g.window;
  }
});

test("blocked storage reads as empty instead of throwing", async () => {
  g.window = {
    get localStorage(): Storage {
      throw new Error("SecurityError");
    },
  };
  try {
    assert.equal(await webStorage.getItem("a"), null);
    await assert.doesNotReject(webStorage.removeItem("a"));
  } finally {
    delete g.window;
  }
});
