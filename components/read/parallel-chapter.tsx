/**
 * iPhone Duo, open and sideways: the same chapter in a second translation, on the right screen,
 * beside the one you're reading on the left. It flows as one paragraph, like the reader; the verses
 * you selected on the left are marked and brought into view here, and tapping a verse selects it.
 */
import { useEffect, useRef } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, View } from "react-native";
import type { ScrollViewInstance } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { serifFont } from "../../constants/fonts";
import { TRANSLATIONS, useChapter, type TranslationId } from "../../lib/bible";

const BLUE = "#4A6FA5";
export const PARALLEL_ORDER: TranslationId[] = ["BSB", "WEB", "KJV"];

/** The first translation, in compare order, that isn't the one being read. */
export function otherTranslation(reading: TranslationId): TranslationId {
  return PARALLEL_ORDER.find((id) => id !== reading) ?? "WEB";
}

export function ParallelChapter({
  translation,
  reading,
  bookId,
  chapter,
  title,
  start,
  end,
  onPick,
  onVerse,
  onClose,
}: {
  /** Shown here. */
  translation: TranslationId;
  /** In the reader on the left. */
  reading: TranslationId;
  bookId: string;
  chapter: number;
  title: string;
  start: number | null;
  end: number | null;
  onPick: (translation: TranslationId) => void;
  onVerse: (verse: number) => void;
  onClose: () => void;
}) {
  const state = useChapter(translation, bookId, chapter);
  const info = TRANSLATIONS.find((t) => t.id === translation);
  const scrollRef = useRef<ScrollViewInstance>(null);
  // Where the paragraph sits and how tall it is. A verse inside running text has no layout of its
  // own, so the selected verse's place is estimated from how much text comes before it.
  const para = useRef({ y: 0, height: 0 });

  // Bring the selected verses into view (again whenever the selection or translation changes).
  useEffect(() => {
    if (start === null || state.loading || state.error) return;
    const timer = setTimeout(() => {
      const { y, height } = para.current;
      if (!height) return;
      let before = 0;
      let total = 0;
      for (const v of state.verses) {
        const len = v.text.length + String(v.verse).length + 2;
        if (v.verse < start) before += len;
        total += len;
      }
      const at = y + (total ? (before / total) * height : 0);
      scrollRef.current?.scrollTo({ y: Math.max(0, at - 48), animated: true });
    }, 60);
    return () => clearTimeout(timer);
  }, [start, translation, state.loading, state.error, state.verses]);

  return (
    <View className="flex-1">
      <View className="flex-row items-center px-4 pt-3 pb-2 border-b border-gray-100 dark:border-gray-800">
        <View className="flex-row flex-1" style={{ gap: 6 }} accessibilityRole="tablist">
          {PARALLEL_ORDER.filter((id) => id !== reading).map((id) => {
            const on = id === translation;
            return (
              <Pressable
                key={id}
                onPress={() => onPick(id)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`Show ${TRANSLATIONS.find((t) => t.id === id)?.name ?? id} beside your reading`}
                className={`rounded-full px-3 py-1.5 active:opacity-70 ${on ? "" : "bg-gray-100 dark:bg-gray-800"}`}
                style={on ? { backgroundColor: BLUE } : undefined}
              >
                <Text className={`text-xs font-bold ${on ? "text-white" : "text-gray-600 dark:text-gray-300"}`}>{id}</Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          onPress={onClose}
          hitSlop={10}
          className="p-1 active:opacity-60"
          accessibilityRole="button"
          accessibilityLabel="Close the side-by-side translation"
        >
          <Ionicons name="close" size={20} color="#9CA3AF" />
        </Pressable>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 36 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={{ fontFamily: serifFont }} className="text-2xl text-gray-900 dark:text-white">
          {title}
        </Text>
        <Text className="text-xs text-gray-400 dark:text-gray-400 mt-1 mb-4">{info?.name ?? translation}</Text>
        {state.loading ? (
          <ActivityIndicator color={BLUE} style={{ marginVertical: 24 }} />
        ) : state.error ? (
          <Text className="text-sm text-gray-500 dark:text-gray-400">This version didn&apos;t load.</Text>
        ) : (
          <Text
            onLayout={(e) => (para.current = { y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height })}
            style={{ fontFamily: serifFont }}
            className="text-[16px] leading-7 text-gray-800 dark:text-gray-100"
          >
            {state.verses.map((v, i) => {
              const marked = start !== null && end !== null && v.verse >= start && v.verse <= end;
              return (
                <Text
                  key={v.verse}
                  onPress={() => onVerse(v.verse)}
                  accessibilityLabel={`Verse ${v.verse}. Select it in your reading`}
                  className={marked ? "bg-brand-blue/15 dark:bg-blue-300/20" : undefined}
                >
                  <Text className="text-[11px] font-bold text-brand-earth" style={Platform.OS === "web" ? undefined : { lineHeight: 28 }}>
                    {v.verse}{" "}
                  </Text>
                  {v.text}
                  {i < state.verses.length - 1 ? " " : ""}
                </Text>
              );
            })}
          </Text>
        )}
      </ScrollView>
    </View>
  );
}
