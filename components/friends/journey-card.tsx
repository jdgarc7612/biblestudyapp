import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { serifFont } from "../../constants/fonts";
import { badgeLevel, type BadgeState } from "../../lib/badges";
import { BadgeArt } from "../badges/badge-art";
import { CARD } from "../grow/ui";

export interface JourneyCount {
  value: number;
  label: string;
  /** Shown only to you, with a lock. */
  onlyYou?: boolean;
}

export interface JourneyStreak {
  kind: "read" | "memory";
  /** The streak running now, 0 when it has ended. */
  current: number;
  /** The longest ever, shown when the current one has ended. */
  best: number;
}

const STREAK_LOOK = {
  read: { icon: "book" as const, color: "#4A6FA5", name: "reading streak" },
  memory: { icon: "flame" as const, color: "#C19A6B", name: "memory streak" },
};

const BADGE_COLUMNS = 4;
const BADGE_GAP = 6;
const MAX_BADGE_SIZE = 64;

const plural = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/**
 * "Your journey": a few counts that say something, then your two streaks side by side, then the
 * badges you've earned on their own row, so a streak and the badge it earned never look alike.
 * With `badges`, the row shows the highest earned first and links to the full set.
 */
export function JourneyCard({
  counts,
  streaks = [],
  badges,
  onSeeAll,
}: {
  counts: JourneyCount[];
  streaks?: JourneyStreak[];
  badges?: BadgeState[];
  onSeeAll?: () => void;
}) {
  const [badgeSize, setBadgeSize] = useState(54);
  const earned = (badges ?? []).filter((b) => b.tier > 0).sort((a, b) => b.tier - a.tier);
  return (
    <View className={`${CARD} px-4 pt-4 pb-4 mb-6`}>
      <View className="flex-row" style={{ gap: 8 }}>
        {counts.map((c) => (
          <View key={c.label} className="flex-1" accessible accessibilityLabel={`${c.value} ${c.label}${c.onlyYou ? ", only you see this" : ""}`}>
            <Text style={{ fontFamily: serifFont, fontVariant: ["tabular-nums"] }} className="text-[26px] leading-8 text-gray-900 dark:text-white">
              {c.value}
            </Text>
            <Text className="text-xs leading-4 text-gray-500 dark:text-gray-400 mt-0.5">{c.label}</Text>
            {c.onlyYou ? (
              <View className="flex-row items-center mt-1" style={{ gap: 3 }}>
                <Ionicons name="lock-closed" size={10} color="#9CA3AF" />
                <Text className="text-[11px] text-gray-400 dark:text-gray-400">Only you</Text>
              </View>
            ) : null}
          </View>
        ))}
      </View>
      {streaks.length > 0 && (
        <View className="flex-row border-t border-gray-100 dark:border-gray-700/60 pt-3.5 mt-3.5" style={{ gap: 8 }}>
          {streaks.map((st) => {
            const look = STREAK_LOOK[st.kind];
            const ended = st.current === 0 && st.best > 1;
            return (
              <View
                key={st.kind}
                className="flex-1 flex-row items-center"
                style={{ gap: 10 }}
                accessible
                accessibilityLabel={`${look.name}, ${plural(st.current)}${ended ? `, best ${plural(st.best)}` : ""}`}
              >
                <View className="w-9 h-9 rounded-full items-center justify-center" style={{ backgroundColor: `${look.color}1F` }}>
                  <Ionicons name={look.icon} size={16} color={look.color} />
                </View>
                <View className="flex-1">
                  <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">{plural(st.current)}</Text>
                  <Text className="text-xs text-gray-500 dark:text-gray-400" numberOfLines={1}>
                    {ended ? `${look.name} · best ${st.best}` : look.name}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      )}
      {badges && (
        <View className="border-t border-gray-100 dark:border-gray-700/60 pt-3 mt-3.5">
          <Pressable
            onPress={onSeeAll}
            disabled={!onSeeAll}
            accessibilityRole="button"
            accessibilityLabel={`Badges, ${earned.length} of ${badges.length} earned. See all`}
            className="flex-row items-center justify-between mb-2 active:opacity-70"
          >
            <Text className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-400">Badges</Text>
            <View className="flex-row items-center" style={{ gap: 2 }}>
              <Text className="text-xs font-semibold text-brand-blue">
                {earned.length} of {badges.length} · See all
              </Text>
              <Ionicons name="chevron-forward" size={12} color="#4A6FA5" />
            </View>
          </Pressable>
          {earned.length === 0 ? (
            <Text className="text-[13px] leading-5 text-gray-500 dark:text-gray-400">
              Read a chapter, write a prayer or add a memory verse to earn your first badge.
            </Text>
          ) : (
            <View
              className="flex-row"
              style={{ gap: BADGE_GAP }}
              onLayout={({ nativeEvent: { layout: { width } } }) => {
                if (width > BADGE_GAP * (BADGE_COLUMNS - 1)) {
                  setBadgeSize(Math.min(MAX_BADGE_SIZE, Math.floor((width - BADGE_GAP * (BADGE_COLUMNS - 1)) / BADGE_COLUMNS)));
                }
              }}
            >
              {earned.slice(0, BADGE_COLUMNS).map((b) => {
                const level = badgeLevel(b);
                return (
                  <View
                    key={b.def.id}
                    className="flex-1 min-w-0 items-center"
                    accessible
                    accessibilityLabel={level ? `${b.def.name}, ${level}` : b.def.name}
                  >
                    <BadgeArt badge={b} size={badgeSize} />
                    <Text className="text-[12px] leading-[15px] font-semibold text-center text-gray-800 dark:text-gray-100 mt-1.5" numberOfLines={2}>
                      {b.def.name}
                    </Text>
                    {level ? (
                      <Text className="text-[11px] leading-[14px] text-center text-gray-500 dark:text-gray-400 mt-0.5" numberOfLines={1}>
                        {level}
                      </Text>
                    ) : null}
                  </View>
                );
              })}
              {/* Keep four columns when fewer are earned, so each badge stays the same width. */}
              {Array.from({ length: Math.max(0, BADGE_COLUMNS - earned.length) }, (_, i) => (
                <View key={`gap-${i}`} className="flex-1" />
              ))}
            </View>
          )}
        </View>
      )}
    </View>
  );
}
