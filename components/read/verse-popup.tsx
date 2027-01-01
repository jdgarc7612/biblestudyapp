import { ActivityIndicator, Pressable, Text, View } from "react-native";
import type { TextStyle } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { Sheet } from "../memory/sheet";
import { serifFont, nativeLineHeight } from "../../constants/fonts";
import { getCachedBook, TRANSLATIONS, type FoundReference, type TranslationId } from "../../lib/bible";
import { referenceLabel, verseSpan } from "../../lib/verse-check";

/** How a tappable verse reference looks everywhere: the same blue, softly underlined. */
export const REFERENCE_LINK_STYLE: TextStyle = {
  color: "#4A6FA5",
  textDecorationLine: "underline",
  textDecorationColor: "#4A6FA566",
};

/**
 * The verse a tapped reference points at, in the reader's translation, with a way into the
 * chapter. Shared by Ora's answers and every other place the app names a verse, so they all open
 * the same popup. The book should be loading (loadBook) when it opens; it shows when it arrives.
 */
export function VersePopup({
  target,
  translation,
  onClose,
  onOpenChapter,
  failed = false,
}: {
  target: FoundReference | null;
  translation: TranslationId;
  onClose: () => void;
  onOpenChapter?: (ref: FoundReference) => void;
  /** The book couldn't load (offline on the web): say so instead of spinning. */
  failed?: boolean;
}) {
  const span = target ? verseSpan(target) : null;
  // The reader's translation first; a verse only another one numbers this way comes from that one.
  const has = (t: TranslationId) => {
    const c = target ? getCachedBook(t, target.book.id)?.c[target.chapter - 1] : undefined;
    return c && (!span || span.end <= c.length) ? c : undefined;
  };
  const from = has(translation) ? translation : (TRANSLATIONS.find((t) => has(t.id))?.id ?? translation);
  const chapter = has(from);
  const loaded = !!target && !!getCachedBook(translation, target.book.id);
  const MAX = 12;
  const verses = chapter
    ? span
      ? chapter.slice(span.start - 1, span.end).map((t, i) => ({ n: span.start + i, t }))
      : chapter.slice(0, 3).map((t, i) => ({ n: i + 1, t }))
    : [];
  const shown = verses.slice(0, MAX);
  const more = verses.length > shown.length || (!span && (chapter?.length ?? 0) > 3);

  return (
    <Sheet visible={!!target} title={target ? referenceLabel(target) : ""} subtitle={from} onClose={onClose}>
      {chapter ? (
        <Text
          className="text-[17px] text-gray-800 dark:text-gray-100 mt-1"
          style={{ fontFamily: serifFont, lineHeight: 27 }}
          accessibilityRole="text"
        >
          {shown.map((v) => (
            <Text key={v.n}>
              <Text className="text-xs text-gray-400" style={nativeLineHeight(27)}>{v.n} </Text>
              {v.t}{" "}
            </Text>
          ))}
          {more ? <Text className="text-gray-400">…</Text> : null}
        </Text>
      ) : failed || loaded ? (
        <Text className="text-sm leading-5 text-gray-500 dark:text-gray-400 mt-1">
          {failed ? "This passage couldn't load. Check your connection and try again." : "This verse isn't in this translation."}
        </Text>
      ) : (
        <View className="py-5 items-start">
          <ActivityIndicator color="#4A6FA5" />
        </View>
      )}
      {target && onOpenChapter ? (
        <Pressable
          onPress={() => {
            onClose();
            onOpenChapter(target);
          }}
          accessibilityRole="button"
          className="flex-row items-center self-start mt-5 rounded-full px-4 py-2.5 active:opacity-70"
          style={{ backgroundColor: "#4A6FA51A" }}
        >
          <Ionicons name="book-outline" size={15} color="#4A6FA5" />
          <Text className="text-sm font-semibold ml-2" style={{ color: "#4A6FA5" }}>
            Read it in context
          </Text>
        </Pressable>
      ) : null}
    </Sheet>
  );
}
