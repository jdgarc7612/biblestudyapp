import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { AI_PURPLE } from "../../constants/ai";
import { serifFont } from "../../constants/fonts";
import { suggestVerses } from "../../lib/ai-client";
import { findReferences, getCachedBook, loadBook } from "../../lib/bible";
import { localDateString } from "../../lib/date";
import type { JournalVerse } from "../../lib/journal";
import { resolveSuggestions, verseSuggestionsLeft, type SuggestedVerse } from "../../lib/verse-suggest";
import { useAppStore } from "../../store/useAppStore";

const MIN_CHARS = 12;

/**
 * "Suggest verses": on tap only, sends this one entry to the AI and shows two or three verses
 * with a line on why each fits. Tapping one ties it to the entry. Three a day, separate from
 * the daily Ask AI questions. The entry's text is never tracked.
 */
export function SuggestVersesButton({
  text,
  current,
  onPick,
}: {
  text: string;
  current: JournalVerse | null;
  onPick: (verse: JournalVerse) => void;
}) {
  const translation = useAppStore((s) => s.translation);
  const usedDate = useAppStore((s) => s.verseSuggestDate);
  const used = useAppStore((s) => s.verseSuggestUsed);
  const recordVerseSuggestion = useAppStore((s) => s.recordVerseSuggestion);
  const left = verseSuggestionsLeft(usedDate, used, localDateString());

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<SuggestedVerse[] | null>(null);

  const ask = async () => {
    if (loading) return;
    setMessage(null);
    if (text.trim().length < MIN_CHARS) {
      setMessage("Write a few words first, then I'll suggest verses for what you wrote.");
      return;
    }
    if (left <= 0) {
      setMessage("You've used today's 3 verse suggestions. You can add a verse yourself, or try again tomorrow.");
      return;
    }
    setLoading(true);
    const result = await suggestVerses({ text: text.trim(), verse: current?.reference, translation });
    if (!result.ok) {
      setLoading(false);
      setMessage(result.message);
      return;
    }
    // Load each book named, so a verse the chapter doesn't have is dropped.
    const books = new Set(result.suggestions.flatMap((s) => findReferences(s.reference).map((r) => r.book.id)));
    await Promise.all([...books].map((b) => loadBook(translation, b).catch(() => null)));
    const verses = resolveSuggestions(
      result.suggestions,
      (book, chapter) => getCachedBook(translation, book)?.c[chapter - 1]?.length,
      current
    );
    setLoading(false);
    if (!verses.length) {
      setMessage("I couldn't find verses for this one. Please try again.");
      return;
    }
    if (result.live) recordVerseSuggestion();
    setSuggestions(verses);
  };

  return (
    <>
      <Pressable
        onPress={ask}
        disabled={loading}
        accessibilityLabel={`Suggest verses for this entry. ${left} left today.`}
        className="flex-row items-center self-start rounded-full px-3 py-1.5 mb-4 active:opacity-70"
        style={{ backgroundColor: `${AI_PURPLE}1A` }}
      >
        {loading ? <ActivityIndicator size="small" color={AI_PURPLE} /> : <Ionicons name="sparkles-outline" size={13} color={AI_PURPLE} />}
        <Text className="text-xs font-semibold ml-1.5" style={{ color: AI_PURPLE }}>
          {loading ? "Finding verses…" : "Suggest verses"}
        </Text>
      </Pressable>

      {message || suggestions ? (
        <View className="w-full rounded-2xl px-4 py-3 mb-4" style={{ backgroundColor: `${AI_PURPLE}0F`, borderWidth: 1, borderColor: `${AI_PURPLE}33` }}>
          <View className="flex-row items-center mb-1">
            <Ionicons name="sparkles-outline" size={13} color={AI_PURPLE} />
            <Text className="text-xs font-semibold ml-1.5 flex-1" style={{ color: AI_PURPLE }}>
              {suggestions ? "Verses for this entry · tap one to add it" : "Suggest verses"}
            </Text>
            <Pressable
              onPress={() => {
                setSuggestions(null);
                setMessage(null);
              }}
              hitSlop={8}
              accessibilityLabel="Close suggestions"
            >
              <Ionicons name="close" size={16} color="#9CA3AF" />
            </Pressable>
          </View>
          {message ? <Text className="text-[13px] leading-5 text-gray-600 dark:text-gray-300 mt-1">{message}</Text> : null}
          {suggestions?.map((s, i) => (
            <Pressable
              key={s.verse.reference}
              onPress={() => {
                onPick(s.verse);
                setSuggestions(null);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Add ${s.verse.reference} to this entry`}
              className={`py-2.5 active:opacity-60 ${i === 0 ? "" : "border-t border-gray-200/70 dark:border-gray-700"}`}
            >
              <View className="flex-row items-center">
                <Text className="text-[13px] font-semibold text-brand-blue dark:text-blue-300 flex-1">{s.verse.reference}</Text>
                <Ionicons name="add-circle-outline" size={18} color={AI_PURPLE} />
              </View>
              <VerseWords verse={s.verse} />
              <Text className="text-[13px] leading-5 text-gray-500 dark:text-gray-400 mt-1">{s.why}</Text>
            </Pressable>
          ))}
          {suggestions ? (
            <Text className="text-[11px] text-gray-400 dark:text-gray-500 mt-1">
              {left === 0 ? "That was today's last suggestion." : `${left} more ${left === 1 ? "suggestion" : "suggestions"} today`}
            </Text>
          ) : null}
        </View>
      ) : null}
    </>
  );
}

function VerseWords({ verse }: { verse: JournalVerse }) {
  const translation = useAppStore((s) => s.translation);
  const chapter = getCachedBook(translation, verse.book)?.c[verse.chapter - 1];
  const words = chapter ? chapter.slice(verse.start - 1, verse.end).filter(Boolean).join(" ") : "";
  if (!words) return null;
  return (
    <Text style={{ fontFamily: serifFont }} className="text-[15px] leading-6 text-gray-700 dark:text-gray-200 mt-0.5" numberOfLines={3}>
      {words}
    </Text>
  );
}
