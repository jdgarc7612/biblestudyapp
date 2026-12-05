import storage from "./storage";

/**
 * A one-time "your question goes to Anthropic" notice before anything is first sent to the AI.
 * Apple asks apps to say which outside AI gets people's words, and to get an OK, before the
 * first send (App Review Guideline 5.1.2). Every AI request in lib/ai-client.ts waits on
 * ensureAiConsent(); components/ai-consent-sheet.tsx shows the notice.
 */
const KEY = "omeora-ai-consent";

type Status = "unknown" | "granted";

let status: Status = "unknown";
let loaded: Promise<void> | null = null;
let waiting: ((ok: boolean) => void)[] = [];
let state = { open: false };
const listeners = new Set<() => void>();

function emit(next: { open: boolean }) {
  state = next;
  listeners.forEach((l) => l());
}

function load(): Promise<void> {
  if (!loaded) {
    loaded = storage
      .getItem(KEY)
      .then((v) => {
        if (v === "granted") status = "granted";
      })
      .catch(() => {});
  }
  return loaded;
}

export function subscribeAiConsent(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAiConsentState() {
  return state;
}

/** Resolves true once the reader has said OK (now or before), false if they chose Not now. */
export async function ensureAiConsent(): Promise<boolean> {
  await load();
  if (status === "granted") return true;
  return new Promise((resolve) => {
    waiting.push(resolve);
    if (!state.open) emit({ open: true });
  });
}

/** The notice's answer. */
export function answerAiConsent(ok: boolean) {
  if (ok) {
    status = "granted";
    storage.setItem(KEY, "granted").catch(() => {});
  }
  const pending = waiting;
  waiting = [];
  emit({ open: false });
  pending.forEach((resolve) => resolve(ok));
}

export const AI_CONSENT_DECLINED = "Nothing was sent. Tap again whenever you're ready.";
