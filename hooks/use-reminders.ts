import { useRouter, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { AppState } from "react-native";

import { useAccount } from "../lib/auth/account";
import { flushNudgeReminders, forgetNudgeShowText, learnNudgeShowText, nudgeShowTextOn, resyncPendingNudgeLines, subscribeNudgeShowText } from "../lib/nudge-push";
import { onReminderTap, refreshThisDevice } from "../lib/push";
import { reminderFacts } from "../lib/reminder-facts";
import { forgetSyncedFacts, loadReminderSettings, syncReminderFacts } from "../lib/reminder-settings";
import { useAppStore } from "../store/useAppStore";

/**
 * Keeps reminders in step (Profile > Reminders): tells the server when verses fall due, the last
 * day read and the current study, so each reminder only comes when there's something to do;
 * renews this device's push sign-up; and opens the right screen when a reminder is tapped.
 */
export function useReminders(canOpenLinks: boolean) {
  const router = useRouter();
  const userId = useAccount((s) => s.user?.id ?? null);
  const deck = useAppStore((s) => s.memoryDeck);
  const doneDate = useAppStore((s) => s.memoryReviewDoneDate);
  const lastRead = useAppStore((s) => s.lastReadDate);
  const streak = useAppStore((s) => s.currentReadStreak);
  const plan = useAppStore((s) => s.activePlanId);
  const progress = useAppStore((s) => s.planProgress);
  const translation = useAppStore((s) => s.translation);
  const walkSteps = useAppStore((s) => s.walkSteps);
  const [showTextTick, setShowTextTick] = useState(0);

  useEffect(() => {
    if (!canOpenLinks) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = onReminderTap((url) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => router.push(url as Href), 300);
    });
    return () => {
      stop();
      if (timer) clearTimeout(timer);
    };
  }, [canOpenLinks, router]);

  useEffect(() => subscribeNudgeShowText(() => setShowTextTick((n) => n + 1)), []);

  // While the line isn't stored, write that again whenever nudges finish loading or change.
  useEffect(() => {
    if (!userId || nudgeShowTextOn()) return;
    resyncPendingNudgeLines(walkSteps);
  }, [userId, walkSteps, showTextTick]);

  useEffect(() => {
    forgetSyncedFacts();
    forgetNudgeShowText();
    if (!userId) return;
    void refreshThisDevice();
    let live = true;
    void loadReminderSettings()
      .then((settings) => {
        if (live && settings) learnNudgeShowText(settings.nudge_show_text, useAppStore.getState().walkSteps);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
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
