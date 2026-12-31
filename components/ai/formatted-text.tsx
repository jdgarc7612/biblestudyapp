import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { TextStyle } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { Sheet } from "../memory/sheet";
import { serifFont, nativeLineHeight } from "../../constants/fonts";
import { localDateString } from "../../lib/date";
import { useAppStore } from "../../store/useAppStore";
import {
  findReferences,
  getCachedBook,
  loadBook,
  TRANSLATIONS,
  type FoundReference,
  type TranslationId,
} from "../../lib/bible";
import {
  bookIdsIn,
  checkReferences,
  referenceExists,
  referenceLabel,
  verseCheckNote,
  verseSpan,
  type VerseCount,
} from "../../lib/verse-check";

/** Splits a run of text so Bible references become their own tappable pieces. */
function renderWithReferences(
  text: string,
  keyPrefix: string,
  onReferencePress?: (ref: FoundReference) => void,
  bold = false,
  isMissing?: (ref: FoundReference) => boolean
) {
  const weight = bold ? ({ fontWeight: "700" } as const) : undefined;
  if (!onReferencePress) {
    return [
      <Text key={keyPrefix} style={weight}>
        {text}
      </Text>,
    ];
  }
  // A reference the verse check couldn't find stays plain text, never a link.
  const refs = findReferences(text).filter((ref) => !isMissing?.(ref));
  const out = [];
  let cursor = 0;
  refs.forEach((ref, i) => {
    if (ref.index > cursor) {
      out.push(
        <Text key={`${keyPrefix}-t${i}`} style={weight}>
          {text.slice(cursor, ref.index)}
        </Text>
      );
    }
    out.push(
      <Text
        key={`${keyPrefix}-r${i}`}
        onPress={() => onReferencePress(ref)}
        accessibilityRole="link"
        accessibilityHint={`Opens ${ref.book.name} ${ref.chapter}`}
        style={[weight, { color: "#4A6FA5", textDecorationLine: "underline", textDecorationColor: "#4A6FA566" }]}
      >
        {ref.text}
      </Text>
    );
    cursor = ref.index + ref.length;
  });
  if (cursor < text.length) {
    out.push(
      <Text key={`${keyPrefix}-end`} style={weight}>
        {text.slice(cursor)}
      </Text>
    );
  }
  return out;
}

/**
 * The verse check for one answer: loads the books it names, in the reader's translation, and
 * counts verses. A verse missing there is looked up in the other translations before it's called
 * missing, since verse numbering differs slightly between them.
 */
function useVerseCheck(text: string, translation: TranslationId | undefined) {
  const [, setLoaded] = useState(0);
  const [othersFor, setOthersFor] = useState("");
  const books = useMemo(() => (translation ? bookIdsIn(text) : []), [text, translation]);
  const count: VerseCount = (bookId, chapter) => {
    if (!translation) return undefined;
    const own = getCachedBook(translation, bookId)?.c[chapter - 1]?.length;
    if (own === undefined) return undefined;
    const others = TRANSLATIONS.map((t) => getCachedBook(t.id, bookId)?.c[chapter - 1]?.length ?? 0);
    return Math.max(own, ...others);
  };
  const raw = translation ? checkReferences(text, count) : null;
  const booksKey = books.join(",");
  // Hold the result back until the other translations have had their say.
  const check = raw && raw.missing.length && othersFor !== booksKey ? { ...raw, pending: true } : raw;

  useEffect(() => {
    if (!translation || !books.length) return;
    let active = true;
    Promise.all(books.map((b) => loadBook(translation, b).catch(() => null))).then(() => {
      if (active) setLoaded((n) => n + 1);
    });
    return () => {
      active = false;
    };
  }, [books, translation]);

  // Only when something looks missing: load the other translations and check again.
  const needsOthers = !!raw && raw.missing.length > 0;
  useEffect(() => {
    if (!needsOthers || !translation) return;
    let active = true;
    const others = TRANSLATIONS.filter((t) => t.id !== translation);
    Promise.all(books.flatMap((b) => others.map((t) => loadBook(t.id, b).catch(() => null)))).then(() => {
      if (active) setOthersFor(booksKey);
    });
    return () => {
      active = false;
    };
  }, [needsOthers, books, booksKey, translation]);

  return { check, count };
}

/** The verse a tapped reference points at, in the reader's translation, with a way into the chapter. */
function VersePreview({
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
  const span = target ? verseSpan(target) : null;
  // The reader's translation first; a verse only another one numbers this way comes from that one.
  const has = (t: TranslationId) => {
    const c = target ? getCachedBook(t, target.book.id)?.c[target.chapter - 1] : undefined;
    return c && (!span || span.end <= c.length) ? c : undefined;
  };
  const from = has(translation) ? translation : (TRANSLATIONS.find((t) => has(t.id))?.id ?? translation);
  const chapter = has(from);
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

/**
 * Renders **bold** segments and blank-line-separated paragraphs from plain text.
 * When `onReferencePress` is given, Bible references (e.g. "Romans 8:28") become links.
 * When `translation` is given too, every reference is checked against the Bible: one that
 * doesn't exist stays unlinked and is named in a line under the text, and tapping a real one
 * shows the verse before opening the chapter.
 */
export function FormattedText({
  text,
  style,
  className,
  onReferencePress,
  translation,
}: {
  text: string;
  style?: TextStyle;
  className?: string;
  onReferencePress?: (ref: FoundReference) => void;
  translation?: TranslationId;
}) {
  const paragraphs = text.split(/\n\n+/);
  const { check, count } = useVerseCheck(text, onReferencePress ? translation : undefined);
  const [preview, setPreview] = useState<FoundReference | null>(null);
  const isMissing = check && !check.pending ? (ref: FoundReference) => referenceExists(ref, count) === false : undefined;
  const open = onReferencePress && translation ? setPreview : onReferencePress;
  // Opening a verse an answer cites counts toward the Like the Bereans badge.
  const onPress = open
    ? (ref: FoundReference) => {
        const verses = ref.verse ? `:${ref.verse}${ref.endVerse ? `-${ref.endVerse}` : ""}` : "";
        useAppStore.getState().noteBadgeEvent("cited-verse", `${localDateString()}|${ref.book.id}.${ref.chapter}${verses}`);
        open(ref);
      }
    : undefined;
  const note = check ? verseCheckNote(check) : "";
  const allReal = !!check && !check.missing.length;

  return (
    <View>
      {paragraphs.map((paragraph, pIndex) => {
        const parts = paragraph.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
        return (
          <Text
            key={pIndex}
            style={[style, pIndex < paragraphs.length - 1 ? { marginBottom: 10 } : undefined]}
            className={className}
          >
            {parts.flatMap((part, i) => {
              const boldMatch = part.match(/^\*\*([^*]+)\*\*$/);
              return boldMatch
                ? renderWithReferences(boldMatch[1], `${i}`, onPress, true, isMissing)
                : renderWithReferences(part, `${i}`, onPress, false, isMissing);
            })}
          </Text>
        );
      })}
      {note ? (
        <View className="flex-row items-start mt-3" accessibilityLabel={`Verse check. ${note}`}>
          <Ionicons
            name={allReal ? "checkmark-circle" : "alert-circle-outline"}
            size={14}
            color={allReal ? "#4A6FA5" : "#B45309"}
            style={{ marginTop: 1, marginRight: 6 }}
          />
          <Text className="flex-1 text-xs leading-4" style={{ color: allReal ? "#6B7280" : "#B45309" }}>
            {note}
          </Text>
        </View>
      ) : null}
      {translation && onReferencePress ? (
        <VersePreview
          target={preview}
          translation={translation}
          onClose={() => setPreview(null)}
          onOpenChapter={onReferencePress}
        />
      ) : null}
    </View>
  );
}
