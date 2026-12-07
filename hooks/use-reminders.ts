import { useRouter, type Href } from "expo-router";
import { useEffect } from "react";
import { AppState } from "react-native";

import { useAccount } from "../lib/auth/account";
import { flushNudgeReminders } from "../lib/nudge-push";
import { onReminderTap, refreshThisDevice } from "../lib/push";
import { reminderFacts } from "../lib/reminder-facts";
import { forgetSyncedFacts, syncReminderFacts } from "../lib/reminder-settings";
import { useAppStore } from "../store/useAppStore";

/**
 * Keeps reminders in step (Profile > Reminders): tells the server when verses fall due, the last
 * day read and the current study, so each reminder only comes when there's something to do;
 * renews this device's push sign-up; and opens the right screen when a reminder is tapped.
 */
export function useReminders() {
  const router = useRouter();
  const userId = useAccount((s) => s.user?.id ?? null);
  const deck = useAppStore((s) => s.memoryDeck);
  const doneDate = useAppStore((s) => s.memoryReviewDoneDate);
  const lastRead = useAppStore((s) => s.lastReadDate);
  const streak = useAppStore((s) => s.currentReadStreak);
  const plan = useAppStore((s) => s.activePlanId);
  const progress = useAppStore((s) => s.planProgress);
  const translation = useAppStore((s) => s.translation);

  useEffect(() => onReminderTap((url) => setTimeout(() => router.push(url as Href), 300)), [router]);

  useEffect(() => {
    forgetSyncedFacts();
    if (!userId) return;
    void refreshThisDevice();
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    const sync = () => {
      void syncReminderFacts(reminderFacts(useAppStore.getState())).catch(() => {});
      void flushNudgeReminders();
    };
    const timer = setTimeout(sync, 3000);
    const sub = AppState.addEventListener("change", (status) => status === "active" && sync());
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [userId, deck, doneDate, lastRead, streak, plan, progress, translation]);
}
