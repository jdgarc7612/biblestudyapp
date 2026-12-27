/**
 * The Read tab's verse overflow: what opens from More on the verse bar (or when the bar is dragged
 * up). Compare versions, Bookmark, Copy and Share, then "Your activity" on the verses when there is
 * any (scrolled into view when a verse's mark opened it). The bar above it (Memorize, Note, Ask,
 * Study, Highlight, More) stays as it is.
 */
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Animated, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import type { ScrollViewInstance } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { serifFont } from "../../constants/fonts";
import { track } from "../../lib/activity";
import { TRANSLATIONS, useChapter, type TranslationId } from "../../lib/bible";
import type { VerseActivityItem } from "../../lib/verse-activity";
import { VerseActivity } from "./verse-activity";
import { SEPARATOR, SquareIcon, type IconColor } from "../grow/ui";

const BLUE = "#4A6FA5";
const COMPARE_ORDER: TranslationId[] = ["BSB", "WEB", "KJV"];

export type SheetStatus = { tone: "ok" | "error"; text: string } | null;

export function VerseActionSheet({
  reference,
  translation,
  bookId,
  chapter,
  start,
  end,
  saved,
  status,
  maxHeight,
  onToggleSave,
  onCopy,
  onShare,
  onReadIn,
  activity,
  activitySummary,
  onOpenActivity,
  focus = null,
  onCompare,
}: {
  reference: string;
  translation: TranslationId;
  bookId: string;
  chapter: number;
  start: number;
  end: number;
  saved: boolean;
  status: SheetStatus;
  maxHeight: number;
  onToggleSave: () => void;
  onCopy: () => void;
  onShare: () => void;
  onReadIn: (translation: TranslationId) => void;
  /** What the reader has done on these verses already (lib/verse-activity.ts). */
  activity: VerseActivityItem[];
  activitySummary: string;
  onOpenActivity: (item: VerseActivityItem) => void;
  /** Set when a verse's mark opened the sheet: that kind of activity comes first, in view. */
  focus?: VerseActivityItem["kind"] | null;
  /** iPhone Duo, open and sideways: Compare opens the whole chapter in another version beside it. */
  onCompare?: () => void;
}) {
  const [mode, setMode] = useState<"actions" | "compare">("actions");
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrolledFor = useRef<string | null>(null);
  useEffect(() => {
    if (!focus) scrolledFor.current = null;
  }, [focus]);
  const appear = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(appear, { toValue: 1, duration: 220, useNativeDriver: Platform.OS !== "web" }).start();
  }, [appear]);
  // A new selection starts back on the actions.
  useEffect(() => setMode("actions"), [bookId, chapter, start, end]);

  return (
    <Animated.View
      style={{
        opacity: appear,
        transform: [{ translateY: appear.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
      }}
    >
      <ScrollView ref={scrollRef} style={{ maxHeight }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 18 }} bounces={false}>
        {mode === "compare" ? (
          <CompareVersions
            reference={reference}
            translation={translation}
            bookId={bookId}
            chapter={chapter}
            start={start}
            end={end}
            onBack={() => setMode("actions")}
            onReadIn={onReadIn}
          />
        ) : (
          <View className="rounded-2xl bg-[#F4F5F7] dark:bg-[#1C2433] overflow-hidden">
            <SheetAction
              icon="git-compare-outline"
              color="blue"
              label="Compare versions"
              sub="BSB, WEB and KJV side by side"
              onPress={() => {
                track("verse_compare", reference);
                if (onCompare) onCompare();
                else setMode("compare");
              }}
              accessibilityLabel={`Compare ${reference} in BSB, WEB and KJV`}
            />
            <SheetAction
              icon={saved ? "bookmark" : "bookmark-outline"}
              color="earth"
              label={saved ? "Bookmarked" : "Bookmark"}
              sub={saved ? "Tap to remove the bookmark" : "Keep it with your notes"}
              onPress={onToggleSave}
              accessibilityLabel={saved ? `Remove the bookmark on ${reference}` : `Bookmark ${reference}`}
              accessibilityState={{ selected: saved }}
              divider
            />
            <SheetAction
              icon="copy-outline"
              color="blue"
              label="Copy"
              sub="With its reference"
              onPress={onCopy}
              accessibilityLabel={`Copy ${reference} with its reference`}
              divider
            />
            <SheetAction icon="share-outline" color="blue" label="Share" onPress={onShare} accessibilityLabel={`Share ${reference}`} divider />
          </View>
        )}

        <View style={{ minHeight: 22 }} className="items-center justify-center mt-3" accessibilityLiveRegion="polite">
          {status ? (
            <View className="flex-row items-center">
              <Ionicons
                name={status.tone === "ok" ? "checkmark-circle" : "alert-circle"}
                size={14}
                color={status.tone === "ok" ? "#16A34A" : "#DC2626"}
              />
              <Text
                className={`text-xs font-semibold ml-1.5 ${status.tone === "ok" ? "text-green-700 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}
              >
                {status.text}
              </Text>
            </View>
          ) : null}
        </View>

        {mode === "actions" ? (
          <View
            onLayout={(e) => {
              // Opened from a verse's mark: bring "Your activity" into view.
              if (!focus || scrolledFor.current === reference) return;
              scrolledFor.current = reference;
              const y = e.nativeEvent.layout.y;
              setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, y - 8), animated: true }), 60);
            }}
          >
            <VerseActivity items={activity} summary={activitySummary} reference={reference} focus={focus} onOpen={onOpenActivity} />
          </View>
        ) : null}
      </ScrollView>
    </Animated.View>
  );
}

function SheetAction({
  icon,
  color,
  label,
  sub,
  onPress,
  accessibilityLabel,
  accessibilityState,
  divider = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  color: IconColor;
  label: string;
  sub?: string;
  onPress: () => void;
  accessibilityLabel: string;
  accessibilityState?: { selected?: boolean };
  divider?: boolean;
}) {
  return (
    <View>
      {divider ? <View className={`${SEPARATOR} ml-[58px]`} /> : null}
      <Pressable
        onPress={onPress}
        className="flex-row items-center pl-4 pr-4 py-2.5 active:opacity-60"
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={accessibilityState}
      >
        <View className="mr-3">
          <SquareIcon icon={icon} color={color} />
        </View>
        <View className="flex-1">
          <Text maxFontSizeMultiplier={1.3} className="text-[15px] font-semibold text-gray-900 dark:text-white">
            {label}
          </Text>
          {sub ? (
            <Text maxFontSizeMultiplier={1.3} className="text-[12px] text-gray-500 dark:text-gray-400 mt-0.5">
              {sub}
            </Text>
          ) : null}
        </View>
      </Pressable>
    </View>
  );
}

/** The selection in each bundled translation. Side by side on a wide screen, stacked on a phone. */
function CompareVersions({
  reference,
  translation,
  bookId,
  chapter,
  start,
  end,
  onBack,
  onReadIn,
}: {
  reference: string;
  translation: TranslationId;
  bookId: string;
  chapter: number;
  start: number;
  end: number;
  onBack: () => void;
  onReadIn: (translation: TranslationId) => void;
}) {
  const { width } = useWindowDimensions();
  const wide = width >= 720;
  const bsb = useChapter("BSB", bookId, chapter);
  const web = useChapter("WEB", bookId, chapter);
  const kjv = useChapter("KJV", bookId, chapter);
  const byId = { BSB: bsb, WEB: web, KJV: kjv };

  return (
    <View>
      <View className="flex-row items-center mb-3">
        <Pressable
          onPress={onBack}
          hitSlop={10}
          className="p-1 mr-2 active:opacity-60"
          accessibilityRole="button"
          accessibilityLabel={`Back to actions for ${reference}`}
        >
          <Ionicons name="chevron-back" size={20} color={BLUE} />
        </Pressable>
        <Text className="text-base font-semibold text-gray-900 dark:text-white flex-1">Compare versions</Text>
        <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300">{reference}</Text>
      </View>
      <View style={{ flexDirection: wide ? "row" : "column", gap: 10 }}>
        {COMPARE_ORDER.map((id) => {
          const state = byId[id];
          const info = TRANSLATIONS.find((t) => t.id === id);
          const verses = state.verses.filter((v) => v.verse >= start && v.verse <= end);
          const reading = id === translation;
          return (
            <View
              key={id}
              className={`rounded-2xl border px-4 py-3 ${reading ? "border-brand-blue/40 bg-brand-blue/5 dark:bg-blue-300/10" : "border-gray-100 dark:border-gray-800"}`}
              style={wide ? { flex: 1 } : undefined}
            >
              <View className="flex-row items-center mb-1.5">
                <Text className="text-xs font-bold text-brand-earth mr-2">{id}</Text>
                <Text className="text-[11px] text-gray-400 dark:text-gray-400 flex-1" numberOfLines={1}>
                  {info?.name}
                </Text>
                {reading ? (
                  <Text className="text-[11px] font-semibold text-brand-blue dark:text-blue-300">Reading</Text>
                ) : (
                  <Pressable
                    onPress={() => onReadIn(id)}
                    hitSlop={8}
                    className="active:opacity-60"
                    accessibilityRole="button"
                    accessibilityLabel={`Switch the reader to the ${info?.name ?? id}`}
                  >
                    <Text className="text-[11px] font-semibold text-brand-blue dark:text-blue-300">Read in {id}</Text>
                  </Pressable>
                )}
              </View>
              {state.loading ? (
                <ActivityIndicator color={BLUE} style={{ marginVertical: 8 }} />
              ) : state.error ? (
                <Text className="text-sm text-gray-500 dark:text-gray-400">This version didn&apos;t load.</Text>
              ) : verses.length === 0 ? (
                <Text className="text-sm italic text-gray-500 dark:text-gray-400">
                  {start === end ? "This verse isn't" : "These verses aren't"} in the {id} text.
                </Text>
              ) : (
                <Text style={{ fontFamily: serifFont }} className="text-[15px] leading-6 text-gray-800 dark:text-gray-100">
                  {verses.map((v, i) => (
                    <Text key={v.verse}>
                      {start !== end ? <Text className="text-[11px] font-bold text-brand-earth">{v.verse} </Text> : null}
                      {v.text}
                      {i < verses.length - 1 ? " " : ""}
                    </Text>
                  ))}
                </Text>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}
