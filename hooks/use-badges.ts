import { useEffect, useMemo } from "react";

import { useAccount } from "../lib/auth/account";
import { badgeFacts, badgeKey, badgeStates, storedTiers, type BadgeState } from "../lib/badges";
import { useSocial } from "../lib/friends";
import { useAppStore } from "../store/useAppStore";

/**
 * Every badge with the tier earned, worked out from what the app keeps. New tiers are saved to
 * milestonesAchieved, so a badge stays earned if what earned it is later deleted.
 */
export function useBadges(): BadgeState[] {
  const lastReadDate = useAppStore((s) => s.lastReadDate);
  const longestReadStreak = useAppStore((s) => s.longestReadStreak);
  const longestMemoryStreak = useAppStore((s) => s.longestMemoryStreak);
  const memoryDeck = useAppStore((s) => s.memoryDeck);
  const planProgress = useAppStore((s) => s.planProgress);
  const studyEntries = useAppStore((s) => s.studyEntries);
  const prayerRequests = useAppStore((s) => s.prayerRequests);
  const journalEntries = useAppStore((s) => s.journalEntries);
  const verseNotes = useAppStore((s) => s.verseNotes);
  const verseHighlights = useAppStore((s) => s.verseHighlights);
  const aiAnswers = useAppStore((s) => s.aiAnswers);
  const onboardingBonusesClaimed = useAppStore((s) => s.onboardingBonusesClaimed);
  const readLog = useAppStore((s) => s.readLog);
  const nudgesSent = useAppStore((s) => s.nudgesSent);
  const badgeLog = useAppStore((s) => s.badgeLog);
  const memoryChallenges = useAppStore((s) => s.memoryChallenges);
  const milestonesAchieved = useAppStore((s) => s.milestonesAchieved);
  const recordBadges = useAppStore((s) => s.recordBadges);
  const friends = useSocial((s) => s.social?.friends.length ?? 0);
  const groups = useSocial((s) => s.groups);
  const joinedAt = useAccount((s) => s.user?.createdAt ?? null);

  const states = useMemo(() => {
    const facts = badgeFacts({
      lastReadDate,
      longestReadStreak,
      longestMemoryStreak,
      memoryDeck,
      memoryChallenges,
      planProgress: planProgress as never,
      studyEntries,
      prayerRequests,
      journalEntries,
      verseNotes,
      verseHighlights,
      aiAnswers,
      onboardingBonusesClaimed,
      readLog,
      nudgesSent,
      badgeLog,
      friends,
      groupPlans: Object.keys(groups ?? {}),
      joinedAt,
    });
    return badgeStates(facts, storedTiers(milestonesAchieved));
  }, [
    lastReadDate,
    longestReadStreak,
    longestMemoryStreak,
    memoryDeck,
    planProgress,
    studyEntries,
    prayerRequests,
    journalEntries,
    verseNotes,
    verseHighlights,
    aiAnswers,
    onboardingBonusesClaimed,
    readLog,
    nudgesSent,
    badgeLog,
    memoryChallenges,
    friends,
    groups,
    joinedAt,
    milestonesAchieved,
  ]);

  useEffect(() => {
    const keys = states.filter((b) => b.tier > 0).map((b) => badgeKey(b.def.id, b.tier));
    if (keys.some((k) => !milestonesAchieved.includes(k))) recordBadges(keys);
  }, [states, milestonesAchieved, recordBadges]);

  return states;
}
