/** Sends this device's progress to the signed-in account and back. Merge rules: sync-merge.ts. */
import { AppState } from "react-native";

import { useAppStore } from "../store/useAppStore";
import { getSupabase } from "./supabase";
import { canUpload, mergeSyncData, snapshot, SYNCED_KEYS, SyncData } from "./sync-merge";

// ---------------------------------------------------------------------------
// Talking to Supabase

const PUSH_DELAY_MS = 2500;
const PULL_THROTTLE_MS = 60_000;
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
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let lastPullAt = 0;
let started = false;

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
 * Does nothing until this device has read the account's copy (see canUpload).
 */
async function push(): Promise<boolean> {
  const supabase = getSupabase();
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = null;
  if (!supabase || !userId) return true;
  if (!canUpload(userId, pulledFor)) return !unsent;
  const sending = changeCount;
  setStatus("syncing");
  const { error } = await supabase.from("user_data").upsert({
    user_id: userId,
    data: snapshot(useAppStore.getState()),
    updated_at: new Date().toISOString(),
  });
  if (error) {
    setStatus("error");
    return false;
  }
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
  const done = doPull(forUser).finally(() => {
    if (pulling?.done === done) pulling = null;
  });
  pulling = { forUser, done };
  return done;
}

async function doPull(forUser: string): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) return false;
  lastPullAt = Date.now();
  await whenHydrated();
  setStatus("syncing");
  const { data, error } = await supabase
    .from("user_data")
    .select("data")
    .eq("user_id", forUser)
    .maybeSingle();
  if (userId !== forUser) return false; // signed out or switched accounts meanwhile
  if (error) {
    setStatus("error");
    scheduleRetry();
    return false;
  }

  const state = useAppStore.getState();
  const joining = state.syncedUserId !== forUser;
  const remote = data?.data as SyncData | undefined;
  if (remote) {
    const merged = mergeSyncData(snapshot(state), remote, joining);
    const { updatedAt, ...fields } = merged;
    applyingRemote = true;
    useAppStore.setState({ ...fields, syncUpdatedAt: updatedAt, syncedUserId: forUser });
    applyingRemote = false;
  } else {
    // A new account: this device's guest progress becomes the account's.
    useAppStore.setState({ syncedUserId: forUser });
  }
  pulledFor = forUser;
  clearRetry();
  // The merged copy is new to the account until it's sent.
  unsent = true;
  return push();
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
  if (!canUpload(userId, pulledFor)) return pullAndMerge();
  if (pushTimer || unsent) return push();
  return true;
}

/** Called whenever the signed-in account changes (null when signed out). */
export async function setSyncUser(id: string | null): Promise<void> {
  if (id === userId) return;
  userId = id;
  pulledFor = null;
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
    if (s === "active" && userId) {
      // Until the account's copy has been read, try on every return to the app.
      const needsPull = !canUpload(userId, pulledFor);
      if (needsPull) retryStep = 0;
      if (needsPull || Date.now() - lastPullAt > PULL_THROTTLE_MS) void pullAndMerge();
    }
    if (s !== "active" && (pushTimer || unsent)) void push();
  });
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

