import { useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";
import type { TextStyle } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { REFERENCE_LINK_STYLE, VersePopup } from "../read/verse-popup";
import { localDateString } from "../../lib/date";
import { useAppStore } from "../../store/useAppStore";
import { BOLD, EMPHASIS, ITALIC } from "../../lib/emphasis";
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
  verseCheckNote,
  type VerseCount,
} from "../../lib/verse-check";

/** Splits a run of text so Bible references become their own tappable pieces. */
function renderWithReferences(
  text: string,
  keyPrefix: string,
  onReferencePress?: (ref: FoundReference) => void,
  emphasis?: "bold" | "italic",
  isMissing?: (ref: FoundReference) => boolean
) {
  const weight =
    emphasis === "bold"
      ? ({ fontWeight: "700" } as const)
      : emphasis === "italic"
        ? ({ fontStyle: "italic" } as const)
        : undefined;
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
        style={[weight, REFERENCE_LINK_STYLE]}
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

/**
 * Renders **bold** and *italic* segments and blank-line-separated paragraphs from plain text.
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
        const parts = paragraph.split(EMPHASIS).filter(Boolean);
        return (
          <Text
            key={pIndex}
            style={[style, pIndex < paragraphs.length - 1 ? { marginBottom: 10 } : undefined]}
            className={className}
          >
            {parts.flatMap((part, i) => {
              const boldMatch = part.match(BOLD);
              if (boldMatch) return renderWithReferences(boldMatch[1], `${i}`, onPress, "bold", isMissing);
              const italicMatch = part.match(ITALIC);
              if (italicMatch) return renderWithReferences(italicMatch[1], `${i}`, onPress, "italic", isMissing);
              return renderWithReferences(part, `${i}`, onPress, undefined, isMissing);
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
        <VersePopup
          target={preview}
          translation={translation}
          onClose={() => setPreview(null)}
          onOpenChapter={onReferencePress}
        />
      ) : null}
    </View>
  );
}
