// Account deletion: photos are removed and checked before the account goes; any failure leaves
// the account in place so the person can try again; the sweep empties folders of deleted accounts.
import test from "node:test";
import assert from "node:assert/strict";

import {
  deleteAccountFully,
  deletionProblemMessage,
  emptyFolder,
  sweepOrphanMedia,
  type BucketApi,
  type DeletionDeps,
} from "../lib/account-deletion";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

/** A fake bucket over a set of file paths, with optional failures. */
function fakeBucket(files: Set<string>, fail: { list?: boolean; remove?: boolean; keep?: boolean } = {}): BucketApi {
  return {
    async list(prefix, { limit, offset }) {
      if (fail.list) return { data: null, error: new Error("list down") };
      const base = prefix ? `${prefix}/` : "";
      const names = new Map<string, boolean>(); // name -> isFolder
      for (const f of files) {
        if (!f.startsWith(base)) continue;
        const rest = f.slice(base.length);
        const slash = rest.indexOf("/");
        names.set(slash === -1 ? rest : rest.slice(0, slash), slash !== -1);
      }
      const all = [...names.entries()].sort().map(([name, folder]) => ({ name, id: folder ? null : `id-${name}` }));
      return { data: all.slice(offset, offset + limit), error: null };
    },
    async remove(paths) {
      if (fail.remove) return { error: new Error("remove down") };
      if (!fail.keep) for (const p of paths) files.delete(p);
      return { error: null };
    },
  };
}

function setup(files: Set<string>, fail: Parameters<typeof fakeBucket>[1] = {}, deleteFails = false) {
  const log: string[] = [];
  const users = new Set([A, B]);
  const deps: DeletionDeps = {
    bucket: () => fakeBucket(files, fail),
    async clearProfilePhoto(id) {
      log.push(`clear ${id}`);
    },
    async deleteUser(id) {
      if (deleteFails) throw new Error("auth down");
      users.delete(id);
      log.push(`delete ${id}`);
    },
  };
  return { deps, log, users };
}

test("removes every photo, including subfolders and more than one page, then deletes the account", async () => {
  const files = new Set<string>([`${B}/1.jpg`, `${A}/nested/x.jpg`]);
  for (let i = 0; i < 230; i++) files.add(`${A}/${1000000000 + i}.jpg`);
  const { deps, log, users } = setup(files);
  const r = await deleteAccountFully(deps, A);
  assert.deepEqual(r, { ok: true, filesRemoved: 231, afterSweepFailed: false });
  assert.deepEqual([...files], [`${B}/1.jpg`], "only the other account's photo is left");
  assert.deepEqual(log, [`clear ${A}`, `delete ${A}`]);
  assert.equal(users.has(A), false);
});

test("a listing failure stops before the account is deleted, and a retry finishes", async () => {
  const files = new Set([`${A}/1.jpg`]);
  const broken = setup(files, { list: true });
  const r = await deleteAccountFully(broken.deps, A);
  assert.equal(r.ok, false);
  assert.equal(r.ok === false && r.stage, "media");
  assert.equal(broken.users.has(A), true);
  const fixed = setup(files);
  assert.equal((await deleteAccountFully(fixed.deps, A)).ok, true);
  assert.equal(files.size, 0);
});

test("a removal failure, or files that are still there afterwards, keep the account", async () => {
  for (const fail of [{ remove: true }, { keep: true }]) {
    const files = new Set([`${A}/1.jpg`]);
    const { deps, users } = setup(files, fail);
    const r = await deleteAccountFully(deps, A);
    assert.equal(r.ok === false && r.stage, "media");
    assert.equal(users.has(A), true);
    assert.equal(files.size, 1);
  }
});

test("if deleting the sign-in fails the photos are gone but the account stays, and a retry deletes it", async () => {
  const files = new Set([`${A}/1.jpg`]);
  const first = setup(files, {}, true);
  const r = await deleteAccountFully(first.deps, A);
  assert.equal(r.ok === false && r.stage, "account");
  assert.equal(files.size, 0);
  assert.equal((await deleteAccountFully(setup(files).deps, A)).ok, true);
});

test("refuses an id that isn't a user id, so it can never empty another folder", async () => {
  const files = new Set([`${A}/1.jpg`]);
  const r = await deleteAccountFully(setup(files).deps, "");
  assert.equal(r.ok, false);
  assert.equal(files.size, 1);
});

test("emptyFolder on an empty folder is fine", async () => {
  assert.equal(await emptyFolder(fakeBucket(new Set()), A), 0);
});

test("the sweep empties only folders whose account is gone, and skips ones it can't check", async () => {
  const C = "33333333-3333-4333-8333-333333333333";
  const files = new Set([`${A}/1.jpg`, `${B}/1.jpg`, `${B}/2.jpg`, `${C}/1.jpg`, "not-a-user/1.jpg"]);
  const r = await sweepOrphanMedia({
    bucket: () => fakeBucket(files),
    userExists: async (id) => (id === A ? true : id === C ? null : false),
  });
  assert.deepEqual(r, { checked: 3, removedFolders: 1, failed: 0 });
  assert.deepEqual([...files].sort(), [`${A}/1.jpg`, `${C}/1.jpg`, "not-a-user/1.jpg"]);
});

test("the app's messages say nothing was deleted", () => {
  assert.match(deletionProblemMessage("media"), /wasn't deleted yet/);
  assert.match(deletionProblemMessage("account"), /couldn't be deleted/);
  assert.match(deletionProblemMessage(undefined), /try again/);
});

test("Apple sign-in is revoked before the account goes, and a failed revoke keeps the account", async () => {
  const files = new Set<string>();
  const ok = setup(files);
  ok.deps.revokeAppleSignIn = async (id) => {
    ok.log.push(`revoke ${id}`);
  };
  assert.equal((await deleteAccountFully(ok.deps, A)).ok, true);
  assert.deepEqual(ok.log, [`clear ${A}`, `revoke ${A}`, `delete ${A}`]);

  const down = setup(files);
  down.deps.revokeAppleSignIn = async () => {
    throw new Error("apple down");
  };
  const r = await deleteAccountFully(down.deps, B);
  assert.equal(r.ok === false && r.stage, "apple");
  assert.equal(down.users.has(B), true, "the account stays so it can be tried again");
  assert.match(deletionProblemMessage("apple"), /Apple sign-in/);
});
