import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import type { TextStyle } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { Sheet } from "../memory/sheet";
import { serifFont, nativeLineHeight } from "../../constants/fonts";
import { getCachedBook, loadBook, TRANSLATIONS, type BookText, type FoundReference, type TranslationId } from "../../lib/bible";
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
 * the same popup. It loads the book itself when it opens and keeps what arrives in state: the book
 * cache lives outside React, and the React Compiler would otherwise keep showing the spinner.
 */
export function VersePopup({
  target,
  translation,
  onClose,
  onOpenChapter,
}: {
  target: FoundReference | null;
  translation: TranslationId;
  onClose: () => void;
  onOpenChapter?: (ref: FoundReference) => void;
}) {
  const bookId = target?.book.id;
  const key = bookId ? `${translation}:${bookId}` : "";
  // Each translation's copy of the book, as the cache held it once this one's arrived.
  const [loaded, setLoaded] = useState<{ key: string; books: Partial<Record<TranslationId, BookText>> } | null>(null);
  const [failedKey, setFailedKey] = useState("");

  useEffect(() => {
    if (!bookId) return;
    let active = true;
    loadBook(translation, bookId).then(
      () => {
        if (!active) return;
        const books: Partial<Record<TranslationId, BookText>> = {};
        for (const t of TRANSLATIONS) {
          const b = getCachedBook(t.id, bookId);
          if (b) books[t.id] = b;
        }
        setLoaded({ key: `${translation}:${bookId}`, books });
      },
      () => {
        if (active) setFailedKey(`${translation}:${bookId}`);
      },
    );
    return () => {
      active = false;
    };
  }, [bookId, translation]);

  const books = loaded?.key === key ? loaded.books : undefined;
  const failed = !!key && failedKey === key && !books;
  const span = target ? verseSpan(target) : null;
  // The reader's translation first; a verse only another one numbers this way comes from that one.
  const has = (t: TranslationId) => {
    const c = target ? (books?.[t] ?? getCachedBook(t, target.book.id))?.c[target.chapter - 1] : undefined;
    return c && (!span || span.end <= c.length) ? c : undefined;
  };
  const from = has(translation) ? translation : (TRANSLATIONS.find((t) => has(t.id))?.id ?? translation);
  const chapter = has(from);
  const ready = !!target && !!(books?.[translation] ?? getCachedBook(translation, target.book.id));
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
      ) : failed || ready ? (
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
