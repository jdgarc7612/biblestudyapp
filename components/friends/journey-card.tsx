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

/** "Your journey": a few counts that say something, then small pills for streaks and badges. */
export function JourneyCard({ counts, pills = [] }: { counts: JourneyCount[]; pills?: { label: string; tone: "blue" | "earth" }[] }) {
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
      {pills.length > 0 && (
        <View className="flex-row flex-wrap border-t border-gray-100 dark:border-gray-700/60 pt-3 mt-3.5" style={{ gap: 6 }}>
          {pills.map((p) => (
            <View
              key={p.label}
              className="rounded-full px-2.5 py-1"
              style={{ backgroundColor: p.tone === "blue" ? "#4A6FA51F" : "#C19A6B29" }}
            >
              <Text className="text-[12.5px] font-semibold" style={{ color: p.tone === "blue" ? "#4A6FA5" : "#9A7448" }}>
                {p.label}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
