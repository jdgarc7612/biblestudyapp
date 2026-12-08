import { useEffect, useRef, useState } from "react";

import { useAccount } from "../lib/auth/account";
import { homeNudgeCard, lastNudgeSavedAt, nudgeTipDecision, nudgeTipEligible, openNudgeCount, type NudgeTipPlace } from "../lib/nudges";
import { useAppStore } from "../store/useAppStore";

/** True once this device's saved data is loaded and, if signed in, the account's copy is merged in. */
export function useSettled() {
  const [hydrated, setHydrated] = useState(() => useAppStore.persist.hasHydrated());
  useEffect(() => {
    if (useAppStore.persist.hasHydrated()) setHydrated(true);
    return useAppStore.persist.onFinishHydration(() => setHydrated(true));
  }, []);
  const accountReady = useAccount((s) => s.ready);
  const userId = useAccount((s) => s.user?.id ?? null);
  const syncedUserId = useAppStore((s) => s.syncedUserId);
  return hydrated && accountReady && (!userId || syncedUserId === userId);
}

/**
 * The "Felt a nudge? Save it." hint on Read and Grow. Home's empty card says the same words, so
 * the hint stays off Home then and that silence is not stored as a showing.
 */
export function useNudgeTip(place: NudgeTipPlace, enabled = true) {
  const settled = useSettled();
  const homeGoal = useAppStore((s) => s.homeGoal);
  const steps = useAppStore((s) => s.walkSteps);
  const shownAt = useAppStore((s) => s.nudgeTipShownAt);
  const seen = useAppStore((s) => s.nudgeTipSeen);
  const markShown = useAppStore((s) => s.markNudgeTipShown);
  const [open, setOpen] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (!enabled || !settled || started.current) return;
    // The old one-time tip already appeared. Record that so this one waits a week, without opening it.
    if (seen && shownAt == null) {
      started.current = true;
      markShown(Date.now());
      return;
    }
    const now = Date.now();
    const decision = nudgeTipDecision({
      place,
      eligible: nudgeTipEligible({
        now,
        onboardingDone: homeGoal != null,
        openCount: openNudgeCount(steps),
        lastSavedAt: lastNudgeSavedAt(steps),
        lastShownAt: shownAt,
        legacyTipSeen: seen,
      }),
      homeCard: homeNudgeCard(steps, now).kind,
      now,
    });
    if (!decision.show || decision.recordShownAt == null) return;
    started.current = true;
    setOpen(true);
    markShown(decision.recordShownAt);
  }, [enabled, settled, place, homeGoal, steps, shownAt, seen, markShown]);

  return { open: enabled && open, dismiss: () => setOpen(false) };
}
