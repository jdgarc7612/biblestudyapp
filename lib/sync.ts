/** Sends this device's progress to the signed-in account and back. Merge rules: sync-merge.ts. */
import { AppState } from "react-native";

import { useAppStore } from "../store/useAppStore";
import { getSupabase } from "./supabase";
import { accountChangedSince, accountProgressPayload, canUpload, mergeSyncData, missingLiveItColumn, serverTime, snapshot, SYNCED_KEYS, SyncData } from "./sync-merge";

// ---------------------------------------------------------------------------
// Talking to Supabase

const PUSH_DELAY_MS = 2500;
/** While the app is open (on the web, while its tab is showing), look for other devices' changes this often. */
const CHECK_EVERY_MS = 5 * 60_000;
/** Times in a row an upload may find the account changed again and merge before giving up for now. */
const MAX_PULLS_PER_UPLOAD = 3;
/** Waits before trying a failed read of the account again; returning to the app also tries. */
const PULL_RETRY_MS = [5_000, 15_000, 60_000];

let userId: string | null = null;
/** The account whose copy this device has read and merged; nothing is sent before that. */
let pulledFor: string | null = null;
let pulling: { forUser: string; done: Promise<boolean> } | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryStep = 0;
/** A change the account hasn't received yet, and a count so a change made mid-send isn't lost. */
let unsent = false;
let changeCount = 0;
let applyingRemote = false;
let remoteRevision = 0;
/** Lets the on-device badge display distinguish remote history from a local unlock. */
export const getRemoteSyncRevision = () => remoteRevision;
let pushTimer: ReturnType<typeof setTimeout> | null = null;
/** The account copy's updated_at (ms) as this device last read or wrote it. */
let lastServerAt: number | null = null;
let started = false;
let liveItAvailable = false;

export type SyncStatus = "off" | "syncing" | "synced" | "error";
const listeners = new Set<(s: SyncStatus) => void>();
let status: SyncStatus = "off";
function setStatus(next: SyncStatus) {
  status = next;
  listeners.forEach((l) => l(next));
}
export function getSyncStatus() {
  return status;
}
export function onSyncStatus(listener: (s: SyncStatus) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function whenHydrated(): Promise<void> {
  if (useAppStore.persist.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    const unsub = useAppStore.persist.onFinishHydration(() => {
      unsub();
      resolve();
    });
  });
}

/**
 * Sends this device's copy to the account. True when it got there or there was nothing to send.
 * Does nothing until this device has read the account's copy (see canUpload). If another device
 * saved since this one last looked, merges that first, then sends the merged copy.
 * `pulls` counts merges already made for this upload (0 when not called from a merge).
 */
async function push(pulls = 0): Promise<boolean> {
  const supabase = getSupabase();
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = null;
  if (!supabase || !userId) return true;
  if (!canUpload(userId, pulledFor)) return !unsent;
  const forUser = userId;
  setStatus("syncing");

  const { data: row, error: readError } = await supabase
    .from("user_data")
    .select("updated_at")
    .eq("user_id", forUser)
    .maybeSingle();
  if (userId !== forUser) return false;
  if (readError) {
    setStatus("error");
    return false;
  }
  if (accountChangedSince(row?.updated_at, lastServerAt)) {
    if (pulls === 0) return pullAndMerge();
    if (pulls >= MAX_PULLS_PER_UPLOAD) {
      setStatus("error"); // tried again on the next change, check or return to the app
      return false;
    }
    return doPull(forUser, pulls + 1);
  }

  const sending = changeCount;
  const { data: written, error } = await supabase
    .from("user_data")
    .upsert({
      user_id: forUser,
      ...accountProgressPayload(useAppStore.getState(), liveItAvailable && useAppStore.getState().liveItOwnerId === forUser),
      updated_at: new Date().toISOString(),
    })
    .select("updated_at")
    .single();
  if (error) {
    setStatus("error");
    return false;
  }
  if (userId === forUser) lastServerAt = serverTime(written?.updated_at) ?? lastServerAt;
  if (changeCount === sending) unsent = false;
  setStatus("synced");
  return true;
}

/**
 * Reads the account's copy, merges it into this device, and writes the result back.
 * True when both steps worked. A failed read is tried again a few times (see PULL_RETRY_MS).
 */
export function pullAndMerge(): Promise<boolean> {
  if (!userId) return Promise.resolve(false);
  if (pulling && pulling.forUser === userId) return pulling.done;
  const forUser = userId;
  const done = doPull(forUser, 1).finally(() => {
    if (pulling?.done === done) pulling = null;
  });
  pulling = { forUser, done };
  return done;
}

async function doPull(forUser: string, pulls: number): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) return false;
  await whenHydrated();
  setStatus("syncing");
  const primary = await supabase
    .from("user_data")
    .select("data, updated_at, live_it_steps")
    .eq("user_id", forUser)
    .maybeSingle();
  if (userId !== forUser) return false;
  const missingColumn = missingLiveItColumn(primary.error);
  const { data, error } = missingColumn
    ? await supabase.from("user_data").select("data, updated_at").eq("user_id", forUser).maybeSingle()
    : primary;
  if (userId !== forUser || useAppStore.getState().liveItOwnerId !== forUser) return false; // signed out or switched accounts meanwhile
  if (error) {
    setStatus("error");
    scheduleRetry();
    return false;
  }

  liveItAvailable = !missingColumn;
  const state = useAppStore.getState();
  const joining = state.syncedUserId !== forUser;
  const remote = data?.data as SyncData | undefined;
  if (remote) {
    const liveItSteps = !missingColumn ? primary.data?.live_it_steps as SyncData["liveItSteps"] | undefined : undefined;
    const merged = mergeSyncData(snapshot(state), { ...remote, liveItSteps: liveItSteps ?? {} }, joining);
    const { updatedAt, ...fields } = merged;
    remoteRevision++;
    applyingRemote = true;
    useAppStore.setState({ ...fields, syncUpdatedAt: updatedAt, syncedUserId: forUser });
    applyingRemote = false;
  } else {
    // A new account: this device's guest progress becomes the account's.
    useAppStore.setState({ syncedUserId: forUser });
  }
  lastServerAt = serverTime(data?.updated_at);
  pulledFor = forUser;
  clearRetry();
  // The merged copy is new to the account until it's sent.
  unsent = true;
  return push(pulls);
}

/** A light look (one small read) for another device's changes; merges only when there are some. */
async function checkForChanges(): Promise<void> {
  const supabase = getSupabase();
  if (!supabase || !userId) return;
  if (!canUpload(userId, pulledFor)) {
    retryStep = 0;
    void pullAndMerge();
    return;
  }
  if (pushTimer || unsent) {
    void push(); // looks before it sends
    return;
  }
  const forUser = userId;
  const { data, error } = await supabase
    .from("user_data")
    .select("updated_at")
    .eq("user_id", forUser)
    .maybeSingle();
  if (!error && userId === forUser && accountChangedSince(data?.updated_at, lastServerAt)) void pullAndMerge();
}

function scheduleRetry() {
  if (retryTimer || retryStep >= PULL_RETRY_MS.length) return;
  const delay = PULL_RETRY_MS[retryStep++];
  retryTimer = setTimeout(() => {
    retryTimer = null;
    if (userId && !canUpload(userId, pulledFor)) void pullAndMerge();
  }, delay);
}

function clearRetry() {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  retryStep = 0;
}

function schedulePush() {
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void push(), PUSH_DELAY_MS);
}

/**
 * Sends any change still waiting, e.g. just before signing out. True when the account has
 * everything from this device; false when something couldn't be sent (offline, or the
 * account's copy was never read).
 */
export async function flushSync(): Promise<boolean> {
  if (!userId || !getSupabase()) return true;
  const saved = !canUpload(userId, pulledFor) || !liveItAvailable
    ? await pullAndMerge()
    : pushTimer || unsent ? await push() : true;
  // While the backend rolls out, protect local steps from the usual "all saved" sign-out.
  return saved && (liveItAvailable || !Object.values(useAppStore.getState().liveItSteps).some((step) => !step.deleted));
}

/** Called whenever the signed-in account changes (null when signed out). */
export async function setSyncUser(id: string | null): Promise<void> {
  if (id === userId) return;
  userId = id;
  pulledFor = null;
  liveItAvailable = false;
  lastServerAt = null;
  unsent = false;
  clearRetry();
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = null;
  if (id) await pullAndMerge();
  else setStatus("off");
}

/** Starts watching for local changes. Safe to call more than once. */
export function startSync() {
  if (started) return;
  started = true;
  // Loading saved data from the device isn't a change, so watch only once that's done.
  void whenHydrated().then(watchChanges);

  AppState.addEventListener("change", (s) => {
    if (s === "active") void checkForChanges();
    else if (pushTimer || unsent) void push();
  });
  // Another device's changes arrive while this one stays open, not only on reopening.
  setInterval(() => {
    if (AppState.currentState === "active") void checkForChanges();
  }, CHECK_EVERY_MS);
}

function watchChanges() {
  useAppStore.subscribe((state, prev) => {
    if (applyingRemote) return;
    const changed = SYNCED_KEYS.some((key) => state[key] !== prev[key]);
    if (!changed) return;
    useAppStore.setState({ syncUpdatedAt: Date.now() });
    if (!userId) return;
    changeCount++;
    unsent = true;
    schedulePush();
  });
}

