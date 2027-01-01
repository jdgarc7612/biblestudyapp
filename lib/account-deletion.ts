// Account deletion: the steps the delete-account server function takes, kept here with no
// imports so the app's tests can check them and the Deno function can import them as they are.
//
// Order matters. Media goes first, through the Storage API, and is checked again afterwards. If
// any file is still there, the account is NOT deleted and the caller can try again, so a public
// file never outlives the account it belonged to. Next its Sign in with Apple tokens are revoked,
// as Apple requires (stopping, account kept, if Apple can't be reached). Only then is the sign-in deleted, which removes
// every table row tied to it (see supabase/migrations/20261231010000_account_deletion.sql for what is kept and why).

/** One entry from Storage's list(): a file has an id, a folder has id null. */
export interface StorageEntry {
  name: string;
  id: string | null;
}

/** The part of a Supabase Storage bucket client these steps use. */
export interface BucketApi {
  list(prefix: string, options: { limit: number; offset: number }): Promise<{ data: StorageEntry[] | null; error: unknown }>;
  remove(paths: string[]): Promise<{ error: unknown }>;
}

/** Public buckets that hold an account's own files, each under a folder named for the account. */
export const ACCOUNT_MEDIA_BUCKETS = ["avatars"] as const;

const PAGE = 100;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export class CleanupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CleanupError";
  }
}

const describe = (e: unknown) =>
  e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : String(e);

/** Every file path under a folder, subfolders included. Throws if any page can't be listed. */
export async function listAllFiles(bucket: BucketApi, folder: string): Promise<string[]> {
  const out: string[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await bucket.list(folder, { limit: PAGE, offset });
    if (error) throw new CleanupError(`list ${folder}: ${describe(error)}`);
    const page = data ?? [];
    for (const entry of page) {
      // Storage lists a placeholder when a folder is made from the dashboard; it is a file too.
      const path = `${folder}/${entry.name}`;
      if (entry.id === null) out.push(...(await listAllFiles(bucket, path)));
      else out.push(path);
    }
    if (page.length < PAGE) return out;
  }
}

/**
 * Removes every file under a folder, then lists it again. Throws unless the folder is empty
 * afterwards, so the caller never goes on believing files are gone when they aren't.
 */
export async function emptyFolder(bucket: BucketApi, folder: string): Promise<number> {
  const paths = await listAllFiles(bucket, folder);
  for (let i = 0; i < paths.length; i += PAGE) {
    const { error } = await bucket.remove(paths.slice(i, i + PAGE));
    if (error) throw new CleanupError(`remove in ${folder}: ${describe(error)}`);
  }
  const left = await listAllFiles(bucket, folder);
  if (left.length) throw new CleanupError(`${left.length} file(s) still in ${folder}`);
  return paths.length;
}

export interface DeletionDeps {
  bucket(name: string): BucketApi;
  /** Stops the profile pointing at a photo, so nobody sees a broken image while files go. */
  clearProfilePhoto(userId: string): Promise<void>;
  /**
   * Revokes the account's Sign in with Apple tokens, as Apple requires (lib/apple-sign-in-tokens.ts).
   * Resolves when there is nothing to revoke; throws if Apple couldn't be reached, so the account stays.
   */
  revokeAppleSignIn?(userId: string): Promise<void>;
  /** Deletes the sign-in; the database removes the rows tied to it. */
  deleteUser(userId: string): Promise<void>;
}

export type DeletionResult =
  | { ok: true; filesRemoved: number; afterSweepFailed: boolean }
  | { ok: false; stage: "media" | "apple" | "account"; message: string };

/**
 * Deletes one account. On { ok: false } the account still exists, nothing that matters is half
 * done, and running this again is safe.
 */
export async function deleteAccountFully(deps: DeletionDeps, userId: string): Promise<DeletionResult> {
  if (!UUID.test(userId)) return { ok: false, stage: "account", message: "bad user id" };
  let filesRemoved = 0;
  try {
    await deps.clearProfilePhoto(userId);
    for (const name of ACCOUNT_MEDIA_BUCKETS) filesRemoved += await emptyFolder(deps.bucket(name), userId);
  } catch (e) {
    return { ok: false, stage: "media", message: describe(e) };
  }
  try {
    await deps.revokeAppleSignIn?.(userId);
  } catch (e) {
    return { ok: false, stage: "apple", message: describe(e) };
  }
  try {
    await deps.deleteUser(userId);
  } catch (e) {
    return { ok: false, stage: "account", message: describe(e) };
  }
  // A file uploaded in the moment between the check and the deletion would be missed, so look
  // once more. If this fails, the scheduled orphan sweep removes the folder.
  let afterSweepFailed = false;
  for (const name of ACCOUNT_MEDIA_BUCKETS) {
    try {
      filesRemoved += await emptyFolder(deps.bucket(name), userId);
    } catch {
      afterSweepFailed = true;
    }
  }
  return { ok: true, filesRemoved, afterSweepFailed };
}

export interface SweepDeps {
  bucket(name: string): BucketApi;
  /** true or false when known; null when the lookup failed, in which case the folder is left. */
  userExists(userId: string): Promise<boolean | null>;
}

/**
 * Finds account folders whose account no longer exists (deleted by an older app, the dashboard,
 * or a run that stopped half way) and empties them.
 */
export async function sweepOrphanMedia(deps: SweepDeps): Promise<{ checked: number; removedFolders: number; failed: number }> {
  let checked = 0;
  let removedFolders = 0;
  let failed = 0;
  for (const name of ACCOUNT_MEDIA_BUCKETS) {
    const bucket = deps.bucket(name);
    const folders: string[] = [];
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await bucket.list("", { limit: PAGE, offset });
      if (error) throw new CleanupError(`list ${name}: ${describe(error)}`);
      const page = data ?? [];
      for (const entry of page) if (entry.id === null && UUID.test(entry.name)) folders.push(entry.name);
      if (page.length < PAGE) break;
    }
    for (const folder of folders) {
      checked += 1;
      const exists = await deps.userExists(folder);
      if (exists !== false) continue;
      try {
        await emptyFolder(bucket, folder);
        removedFolders += 1;
      } catch {
        failed += 1;
      }
    }
  }
  return { checked, removedFolders, failed };
}

/** The message the app shows when deletion stops part way. */
export function deletionProblemMessage(stage: string | undefined): string {
  if (stage === "media") {
    return "Your profile photo couldn't be removed just now, so your account wasn't deleted yet. Please try again.";
  }
  if (stage === "apple") {
    return "Your Apple sign-in couldn't be disconnected just now, so your account wasn't deleted yet. Please try again.";
  }
  return "Your account couldn't be deleted just now. Please try again.";
}
