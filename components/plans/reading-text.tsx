import { useRouter } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, Pressable, Text, useWindowDimensions, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { serifFont } from "../../constants/fonts";
import { useChapter } from "../../lib/bible";
import { useReadingFont } from "../../lib/reading-font";
import { boldStartSegments } from "../../lib/reading-prefs";
import { studyTextSize, studyLayout } from "../../lib/study-layout";
import { readingLabel, type PlanReading } from "../../lib/plans";
import { READ_ENGAGEMENT_SECONDS } from "../../lib/rewards";
import { useAppStore } from "../../store/useAppStore";

const BLUE = "#4A6FA5";

/** A plan day's passage, printed right in the plan so the reading and questions sit together. */
export function ReadingText({ reading, planDay }: { reading: PlanReading; planDay?: { planId: string; day: number } }) {
  const router = useRouter();
  const translation = useAppStore((s) => s.translation);
  const chapter = useChapter(translation, reading.book, reading.chapter);
  const { fontFamily, boldStyle } = useReadingFont();
  const size = studyTextSize(useAppStore((s) => s.readerTextSize));
  const boldStart = useAppStore((s) => s.readerBoldStart);
  const { width, fontScale } = useWindowDimensions();
  const { compact } = studyLayout(width, fontScale);
  const start = reading.start ?? 1;
  const end = reading.end ?? reading.start ?? 999;
  const verses = chapter.verses.filter((v) => v.verse >= start && v.verse <= end);

  // Reading the passage here counts toward the read streak, the same as in the Bible tab:
  // once it has been on screen for 20 seconds.
  const logReadEngagement = useAppStore((s) => s.logReadEngagement);
  const shown = verses.length > 0;
  useEffect(() => {
    if (!shown) return;
    // A whole chapter also goes in the reading log; part of one doesn't finish it.
    const whole = reading.start === undefined ? { book: reading.book, chapter: reading.chapter } : undefined;
    const timer = setTimeout(() => logReadEngagement(whole), READ_ENGAGEMENT_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [shown, logReadEngagement, reading.book, reading.chapter, reading.start]);

  const openInBible = () =>
    router.push({
      pathname: "/read/[book]/[chapter]",
      params: {
        book: reading.book,
        chapter: String(reading.chapter),
        ...(reading.start != null ? { v: String(reading.start), e: String(reading.end ?? reading.start) } : {}),
        // From a plan day, the end of the reading leads on to the day's next one.
        ...(planDay ? { plan: planDay.planId, pd: String(planDay.day) } : {}),
      },
    });

  return (
    <View className="rounded-2xl bg-white dark:bg-gray-900/60 px-4 pt-3.5 pb-3">
      <View className="mb-2" style={{ flexDirection: compact ? "column" : "row", alignItems: compact ? "flex-start" : "center", flexWrap: compact ? "nowrap" : "wrap", gap: 4 }}>
        <Text style={{ fontFamily: serifFont, flexShrink: 1, flexGrow: compact ? 0 : 1 }} className="text-[17px] font-semibold text-gray-900 dark:text-white">
          {readingLabel(reading)}
        </Text>
        <Pressable
          onPress={openInBible}
          hitSlop={8}
          accessibilityRole="link"
          accessibilityLabel={`Open ${readingLabel(reading)} in Bible`}
          className="flex-row items-center min-h-[44px] active:opacity-60" style={{ flexShrink: 1, alignSelf: compact ? "flex-start" : "center" }}
        >
          <Text className="text-xs font-semibold text-brand-blue dark:text-blue-300 mr-0.5 shrink">Open in Bible</Text>
          <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name="arrow-forward" size={12} color={BLUE} />
        </Pressable>
      </View>

      {chapter.loading && verses.length === 0 ? (
        <ActivityIndicator color={BLUE} style={{ marginVertical: 16 }} />
      ) : chapter.error ? (
        <Pressable onPress={chapter.retry} className="py-3 active:opacity-60">
          <Text className="text-sm text-gray-500 dark:text-gray-400">
            Couldn&apos;t load this passage. <Text className="font-semibold text-brand-blue">Try again</Text>
          </Text>
        </Pressable>
      ) : (
        <Text style={{ fontFamily, ...size }} className="text-gray-800 dark:text-gray-200">
          {verses.map((v) => (
            <Text key={v.verse}>
              <Text className="font-semibold text-brand-earth" style={{ fontSize: Math.round(size.fontSize * 0.67), lineHeight: size.lineHeight }}>
                {v.verse}{" "}
              </Text>
              {boldStart ? boldStartSegments(v.text).map((piece, i) => i % 2 ? <Text key={i} style={boldStyle}>{piece}</Text> : piece) : v.text}{" "}
            </Text>
          ))}
        </Text>
      )}
    </View>
  );
}
