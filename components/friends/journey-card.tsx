import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";

import { serifFont } from "../../constants/fonts";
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

/** Earned badges, with the milestone each marks. */
export interface JourneyBadge {
  key: string;
  label: string;
}

const STREAK_LOOK = {
  read: { icon: "book" as const, color: "#4A6FA5", name: "reading streak" },
  memory: { icon: "flame" as const, color: "#C19A6B", name: "memory streak" },
};

const plural = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/**
 * "Your journey": a few counts that say something, then your two streaks side by side, then the
 * badges you've earned on their own row, so a streak and the badge it earned never look alike.
 */
export function JourneyCard({
  counts,
  streaks = [],
  badges = [],
}: {
  counts: JourneyCount[];
  streaks?: JourneyStreak[];
  badges?: JourneyBadge[];
}) {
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
                <Text className="text-[11px] text-gray-400 dark:text-gray-500">Only you</Text>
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
      {badges.length > 0 && (
        <View className="border-t border-gray-100 dark:border-gray-700/60 pt-3 mt-3.5">
          <Text className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 mb-2">Badges</Text>
          <View className="flex-row flex-wrap" style={{ gap: 6 }}>
            {badges.map((b) => (
              <View key={b.key} className="flex-row items-center rounded-full pl-1.5 pr-2.5 py-1" style={{ backgroundColor: "#C19A6B29", gap: 4 }}>
                <Ionicons name="ribbon" size={13} color="#9A7448" />
                <Text className="text-[12.5px] font-semibold" style={{ color: "#9A7448" }}>
                  {b.label}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}
