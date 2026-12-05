import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { serifFont } from "../../constants/fonts";
import { addDaysToLocalDate, DAILY_SESSION_TOKENS, restoreOffer, type RestoreOffer, type StreakKind } from "../../lib/rewards";
import { useAppStore } from "../../store/useAppStore";

const BLUE = "#4A6FA5";
const EARTH = "#C19A6B";
const EARTH_INK = "#8A6A44";
const NAMES: Record<StreakKind, string> = { read: "read", memory: "memory" };

/** "Wednesday", or "Tuesday and Wednesday": the days missed, which are the ones just before today. */
function missedDays(missed: number, today: string): string {
  const day = (offset: number) =>
    new Date(`${addDaysToLocalDate(today, offset)}T00:00:00`).toLocaleDateString(undefined, { weekday: "long" });
  return missed === 1 ? day(-1) : `${day(-2)} and ${day(-1)}`;
}

/**
 * Restore streak: on the day you come back after missing 1 or 2 days, a streak of 7 days or more
 * can be bought back for 25 tokens a missed day. Shows only while an offer stands, until midnight.
 */
export function RestoreStreakCard({ today }: { today: string }) {
  const s = {
    currentReadStreak: useAppStore((x) => x.currentReadStreak),
    lastReadDate: useAppStore((x) => x.lastReadDate),
    currentMemoryStreak: useAppStore((x) => x.currentMemoryStreak),
    lastMemoryCompletionDate: useAppStore((x) => x.lastMemoryCompletionDate),
    streakBreaks: useAppStore((x) => x.streakBreaks),
    tokenBalance: useAppStore((x) => x.tokenBalance),
    restoreStreak: useAppStore((x) => x.restoreStreak),
    dismissStreakRestore: useAppStore((x) => x.dismissStreakRestore),
  };
  const [restored, setRestored] = useState<{ kind: StreakKind; days: number }[]>([]);
  const offers = (
    [
      ["read", restoreOffer({ current: s.currentReadStreak, lastDate: s.lastReadDate }, s.streakBreaks.read, today)],
      ["memory", restoreOffer({ current: s.currentMemoryStreak, lastDate: s.lastMemoryCompletionDate }, s.streakBreaks.memory, today)],
    ] as [StreakKind, RestoreOffer | null][]
  ).filter((o): o is [StreakKind, RestoreOffer] => o[1] !== null);
  if (!offers.length && !restored.length) return null;

  return (
    <View className="mb-3">
      <Text className="text-[11px] font-bold uppercase tracking-wider mb-2 ml-0.5" style={{ color: EARTH }}>
        Your streak
      </Text>
      <View
        className="rounded-3xl bg-gray-50 dark:bg-gray-800 px-5 py-5"
        style={{ borderWidth: 1, borderColor: `${EARTH}66` }}
      >
        {offers.map(([kind, offer], i) => {
          const short = Math.max(0, offer.cost - s.tokenBalance);
          return (
            <View key={kind} className={i ? "mt-5 pt-5 border-t border-gray-200 dark:border-gray-700" : ""}>
              <View className="flex-row items-center mb-3" style={{ gap: 12 }}>
                <View
                  className="w-11 h-11 rounded-full items-center justify-center"
                  style={{ backgroundColor: `${EARTH}2E`, borderWidth: 2, borderStyle: "dashed", borderColor: `${EARTH}99` }}
                >
                  <Text style={{ fontFamily: serifFont, color: EARTH_INK }} className="text-[17px] font-semibold">
                    {offer.streak}
                  </Text>
                </View>
                <Text style={{ fontFamily: serifFont }} className="flex-1 text-[19px] leading-6 font-semibold text-gray-900 dark:text-white">
                  Your {offer.streak}-day {NAMES[kind]} streak ended
                </Text>
              </View>
              <Text className="text-[13.5px] leading-5 text-gray-500 dark:text-gray-400 mb-3.5">
                You missed {missedDays(offer.missed, today)}.{" "}
                {short ? `Restoring it costs ${offer.cost} tokens.` : `Restore it and today counts as day ${offer.streak + 1}.`}
              </Text>
              <View className="flex-row mb-3.5" style={{ gap: 6 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                {[0, 1, 2, 3].map((d) => (
                  <View key={d} className="flex-1 h-2 rounded" style={{ backgroundColor: BLUE }} />
                ))}
                {Array.from({ length: offer.missed }, (_, d) => (
                  <View key={`m${d}`} className="flex-1 h-2 rounded" style={{ borderWidth: 1.5, borderStyle: "dashed", borderColor: EARTH }} />
                ))}
                <View className="flex-1 h-2 rounded" style={{ backgroundColor: `${BLUE}4D` }} />
              </View>
              <Pressable
                disabled={short > 0}
                onPress={() => {
                  const loggedToday = (kind === "read" ? s.lastReadDate : s.lastMemoryCompletionDate) === today;
                  if (s.restoreStreak(kind)) setRestored((r) => [...r, { kind, days: offer.streak + (loggedToday ? 1 : 0) }]);
                }}
                accessibilityRole="button"
                accessibilityLabel={short ? `Need ${short} more tokens to restore` : `Restore your ${NAMES[kind]} streak for ${offer.cost} tokens`}
                className={`items-center rounded-2xl py-3 ${short ? "bg-gray-200 dark:bg-gray-700" : "bg-brand-blue active:opacity-80"}`}
              >
                <Text className={`text-[15px] font-semibold ${short ? "text-gray-500 dark:text-gray-400" : "text-white"}`}>
                  {short ? `Need ${short} more tokens` : `Restore for ${offer.cost} tokens`}
                </Text>
              </Pressable>
              <View className="flex-row justify-between mt-2 mb-3 mx-0.5">
                <Text className="text-[12.5px] text-gray-500 dark:text-gray-400">You have {s.tokenBalance} tokens</Text>
                <Text className="text-[12.5px] text-gray-500 dark:text-gray-400">Offer ends tonight</Text>
              </View>
              {short ? (
                <Text className="text-[13px] leading-5 text-center text-gray-500 dark:text-gray-400 mb-3">
                  Reading and practicing a verse each earn {DAILY_SESSION_TOKENS} tokens a day.
                </Text>
              ) : null}
              <Pressable onPress={() => s.dismissStreakRestore(kind)} accessibilityRole="button" className="self-center py-1 active:opacity-60">
                <Text className="text-[14.5px] font-semibold text-brand-blue">Start a new streak</Text>
              </Pressable>
            </View>
          );
        })}
        {restored.map((r, i) => (
          <Text
            key={r.kind}
            className={`text-[14px] leading-5 text-gray-700 dark:text-gray-200 ${offers.length || i ? "mt-4" : ""}`}
          >
            Your {r.days}-day {NAMES[r.kind]} streak is back. Keep it going today.
          </Text>
        ))}
      </View>
    </View>
  );
}
