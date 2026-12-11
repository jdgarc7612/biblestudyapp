import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { serifFont } from "../../constants/fonts";
import type { TranslationId } from "../../lib/bible-types";
import type { DailyVerse } from "../../lib/verse-of-the-day";

/** Optional Scripture on Home, without competing with the current goal or a saved follow-up. */
export function TodayVerseRow({
  verse,
  translation,
  onRead,
}: {
  verse: DailyVerse;
  translation: TranslationId;
  onRead: () => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <View className="mt-5 border-t border-[#E9EBEF] dark:border-[#263043]" testID="home-today-verse">
      <Pressable
        onPress={() => setExpanded((open) => !open)}
        accessibilityRole="button"
        aria-expanded={expanded}
        accessibilityLabel={`Today's Verse, ${verse.reference}`}
        className="min-h-12 flex-row items-center gap-2 px-1 active:opacity-70"
      >
        <Text className="flex-1 text-sm font-semibold leading-5 text-gray-800 dark:text-gray-100">
          Today’s Verse <Text className="font-normal text-gray-600 dark:text-gray-400">· {verse.reference}</Text>
        </Text>
        <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={16} color="#8A939F" />
        </View>
      </Pressable>
      {expanded ? (
        <View className="px-1">
          <Text style={{ fontFamily: serifFont }} className="text-[16px] leading-[25px] text-gray-900 dark:text-gray-100">
            {verse.text[translation]}
          </Text>
          <Pressable onPress={onRead} accessibilityRole="button" className="min-h-11 self-start justify-center active:opacity-70">
            <Text className="text-[13px] font-semibold text-brand-blue dark:text-blue-300">Read in context ›</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
