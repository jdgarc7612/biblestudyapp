import { Pressable, ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { serifFont, nativeLineHeight } from "../../constants/fonts";
import { formatReference, getBook, useChapter, type TranslationId } from "../../lib/bible";
import { PRAYER_CATEGORIES, type PrayerCategory } from "../../lib/journal";
import { type Passage } from "../../lib/study-journal";

export const BLUE = "#4A6FA5";
export const EARTH = "#C19A6B";
export const DEEP_EARTH = "#8A6A44";

function CategoryChip({
  label,
  icon,
  on,
  onPress,
  role,
}: {
  label: string;
  icon?: string;
  on: boolean;
  onPress: () => void;
  role: "tab" | "radio";
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityState={{ selected: on, checked: role === "radio" ? on : undefined }}
      hitSlop={4}
      className={`flex-row items-center rounded-full px-3 py-1.5 active:opacity-70 border ${on ? "" : "border-gray-200 dark:border-gray-700"}`}
      style={on ? { backgroundColor: `${EARTH}26`, borderColor: `${EARTH}80` } : undefined}
    >
      {icon ? <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={13} color={on ? DEEP_EARTH : "#9CA3AF"} /> : null}
      <Text
        className={`text-[13px] font-semibold ${icon ? "ml-1.5" : ""} ${on ? "" : "text-gray-600 dark:text-gray-300"}`}
        style={on ? { color: DEEP_EARTH } : undefined}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** One tap to say what a prayer is for. Tapping the chosen one again clears it. */
export function PrayerCategoryPicker({
  value,
  onChange,
}: {
  value: PrayerCategory | null | undefined;
  onChange: (category: PrayerCategory | null) => void;
}) {
  return (
    <View className="flex-row flex-wrap" style={{ gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel="What this prayer is for">
      {PRAYER_CATEGORIES.map((c) => (
        <CategoryChip
          key={c.id}
          label={c.label}
          icon={c.icon}
          on={value === c.id}
          onPress={() => onChange(value === c.id ? null : c.id)}
          role="radio"
        />
      ))}
    </View>
  );
}

/** All, then each category: pray through one group at a time. Scrolls sideways on a narrow screen. */
export function PrayerCategoryFilter({
  value,
  onChange,
}: {
  value: PrayerCategory | "all";
  onChange: (category: PrayerCategory | "all") => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      className="mb-5 -mx-5"
      contentContainerStyle={{ paddingHorizontal: 20, gap: 6 }}
      accessibilityRole="tablist"
      accessibilityLabel="Show prayers for"
    >
      <CategoryChip label="All" on={value === "all"} onPress={() => onChange("all")} role="tab" />
      {PRAYER_CATEGORIES.map((c) => (
        <CategoryChip key={c.id} label={c.label} icon={c.icon} on={value === c.id} onPress={() => onChange(c.id)} role="tab" />
      ))}
    </ScrollView>
  );
}

export function shortDate(at: number) {
  return new Date(at).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

export function longDate(at: number) {
  return new Date(at).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

/** A passage's words in the reader's translation, from the bundled Bible. */
export function usePassageWords(p: Passage | null | undefined, translation: TranslationId) {
  const chapter = useChapter(translation, p?.book ?? "genesis", p?.chapter ?? 1);
  if (!p) return "";
  return chapter.verses
    .filter((v) => v.verse >= p.start && v.verse <= p.end)
    .map((v) => v.text)
    .join(" ");
}

/** One verse quoted from the bundled Bible, with a small lead line above it. */
export function QuotedVerse({
  lead,
  book,
  chapter,
  verse,
  translation,
}: {
  lead: string;
  book: string;
  chapter: number;
  verse: number;
  translation: TranslationId;
}) {
  const data = useChapter(translation, book, chapter);
  const text = data.verses.find((v) => v.verse === verse)?.text;
  if (!text) return null;
  return (
    <View className="rounded-2xl px-4 py-3" style={{ backgroundColor: `${EARTH}12`, borderWidth: 1, borderColor: `${EARTH}33` }}>
      <Text className="text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: "#8A6A44" }}>
        {lead}
      </Text>
      <Text style={{ fontFamily: serifFont }} className="text-[15px] leading-6 text-gray-800 dark:text-gray-100">
        {text} <Text className="text-xs text-gray-500 dark:text-gray-400" style={nativeLineHeight(24)}>{formatReference(getBook(book)?.name ?? "", chapter, verse)}</Text>
      </Text>
    </View>
  );
}
