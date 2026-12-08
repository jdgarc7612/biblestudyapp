/**
 * The first time someone sets a nudge reminder, ask whether the lock screen may show their words.
 * Once per account on this device. Skip leaves the switch on, which is the default. Either answer
 * can be changed later in Reminders.
 */
import { useSyncExternalStore } from "react";

import { useAccount } from "./auth/account";
import { isLiveItStepId } from "./nudge-reminders";
import { changeNudgeShowText, nudgeShowTextOn } from "./nudge-push";
import {
  lockScreenAlreadyAsked,
  lockScreenStorageKey,
  showTextAfterLockChoice,
  type LockScreenChoice,
} from "./nudge-reminders";
import { reminderFacts } from "./reminder-facts";
import { loadReminderSettings, saveReminderSettings } from "./reminder-settings";
import storage from "./storage";
import { useAppStore } from "../store/useAppStore";

let open = false;
let activeKey: string | null = null;
let pending: ((choice: LockScreenChoice) => void)[] = [];
const listeners = new Set<() => void>();

function emit(next: boolean) {
  open = next;
  listeners.forEach((fn) => fn());
}

export function subscribeNudgeLockScreen(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function nudgeLockScreenOpen(): boolean {
  return open;
}

export function useNudgeLockScreenOpen(): boolean {
  return useSyncExternalStore(subscribeNudgeLockScreen, nudgeLockScreenOpen, () => false);
}

/** The sheet's answer. Closing it is a skip: the switch stays as it is, which starts on. */
export function answerNudgeLockScreen(choice: LockScreenChoice) {
  const key = activeKey;
  activeKey = null;
  if (key) storage.setItem(key, "asked").catch(() => {});
  const waiters = pending;
  pending = [];
  emit(false);
  waiters.forEach((resolve) => resolve(choice));
}

async function askOnce(userId: string | null): Promise<LockScreenChoice | null> {
  const key = lockScreenStorageKey(userId);
  try {
    const stored = await storage.getItem(key);
    if (lockScreenAlreadyAsked(stored)) return null;
  } catch {
    // Ask. A reminder can still be saved if they dismiss this.
  }
  if (pending.length && activeKey === key) {
    return new Promise((resolve) => pending.push(resolve));
  }
  activeKey = key;
  return new Promise((resolve) => {
    pending.push(resolve);
    emit(true);
  });
}

async function applyChoice(choice: LockScreenChoice) {
  if (choice === "skip") return;
  const on = showTextAfterLockChoice(nudgeShowTextOn(), choice);
  changeNudgeShowText(on, useAppStore.getState().walkSteps);
  const settings = await loadReminderSettings().catch(() => null);
  if (!settings || settings.nudge_show_text === on) return;
  await saveReminderSettings({ ...settings, nudge_show_text: on }, reminderFacts(useAppStore.getState()));
}

/**
 * Sets the reminder. The first time the time is still ahead, asks about the lock screen and
 * applies the answer before the reminder is stored, so the line follows the switch.
 */
export async function setNudgeReminder(id: string, at: number | null, line?: string | null): Promise<void> {
  if (!isLiveItStepId(id) && at != null && at > Date.now()) {
    const userId = useAccount.getState().user?.id ?? null;
    const choice = await askOnce(userId);
    if (choice) await applyChoice(choice);
  }
  useAppStore.getState().setStepReminder(id, at, line);
}
