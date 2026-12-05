import { useAppStore } from "../store/useAppStore";
import { track } from "./activity";
import storage from "./storage";
import { LATEST_RELEASE, usedBefore, whatsNewDecision } from "./whats-new";

/**
 * The What's new popup's state: decided once per launch, after the saved app state has loaded,
 * so "used Omeora before" is read before anything new is saved. The id of the last release
 * someone saw (or skipped as a new person) is kept on this device.
 */
const KEY = "omeora-whats-new-seen";

let pending = false;
let started = false;
const listeners = new Set<() => void>();

function emit(next: boolean) {
  pending = next;
  listeners.forEach((l) => l());
}

export function subscribeWhatsNew(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** True while the newest release waits to be shown (the popup picks a calm moment). */
export function whatsNewPending() {
  return pending;
}

async function decide() {
  const latest = LATEST_RELEASE?.id ?? null;
  const seen = await storage.getItem(KEY).catch(() => null);
  const result = whatsNewDecision(seen, latest, usedBefore(useAppStore.getState()));
  if (result === "mark-seen" && latest) await storage.setItem(KEY, latest).catch(() => {});
  if (result === "show") emit(true);
}

export function initWhatsNew() {
  if (started) return;
  started = true;
  const persist = useAppStore.persist;
  if (persist.hasHydrated()) void decide();
  else {
    const off = persist.onFinishHydration(() => {
      off();
      void decide();
    });
  }
}

/** Closed or "Try it": either way it has been seen. */
export function dismissWhatsNew(how: string) {
  if (!pending) return;
  emit(false);
  if (LATEST_RELEASE) {
    void storage.setItem(KEY, LATEST_RELEASE.id).catch(() => {});
    track("whats_new", `${LATEST_RELEASE.id}:${how}`);
  }
}
