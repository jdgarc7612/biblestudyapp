import { createContext, useContext, useState, type ReactNode } from "react";
import { Text } from "react-native";
import type { StyleProp, TextStyle } from "react-native";
import { router } from "expo-router";

import { useAppStore } from "../../store/useAppStore";
import { findReferencesIn, loadBook, type FoundReference, type ReferenceContext } from "../../lib/bible";
import { referenceLabel } from "../../lib/verse-check";
import { REFERENCE_LINK_STYLE, VersePopup } from "./verse-popup";

/**
 * How "Read it in context" opens a passage on this screen. Return true when the screen handled it
 * (the Read screen selects a verse in the chapter that's already open); otherwise the chapter
 * opens in Read. A screen that shows sheets closes them here before the chapter opens.
 */
const OpenPassageContext = createContext<((ref: FoundReference) => boolean) | null>(null);

export function OpenPassageProvider({
  onOpen,
  children,
}: {
  onOpen: (ref: FoundReference) => boolean;
  children: ReactNode;
}) {
  return <OpenPassageContext.Provider value={onOpen}>{children}</OpenPassageContext.Provider>;
}

/** Opens a reference's chapter in Read, at its verses. */
export function openReferenceInRead(ref: FoundReference) {
  router.push({
    pathname: "/read/[book]/[chapter]",
    params: {
      book: ref.book.id,
      chapter: String(ref.chapter),
      ...(ref.verse ? { v: String(ref.verse), e: String(ref.endVerse ?? ref.verse) } : {}),
    },
  });
}

/**
 * Study text (Go Deeper, the Setting card, guided studies) with every verse it names tappable,
 * like the verses in Ora's answers: a tap shows the verse in the same popup, with "Read it in
 * context". `here` is the chapter the text is about, so "v. 6", "(vv. 3 to 5)" and "(7:50)" link
 * too. Draws one Text (pass its className and style) and the popup beside it.
 */
export function ScriptureText({
  text,
  here,
  className,
  style,
  numberOfLines,
}: {
  text: string;
  here?: ReferenceContext;
  className?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  const translation = useAppStore((s) => s.translation);
  const openOnScreen = useContext(OpenPassageContext);
  const [target, setTarget] = useState<FoundReference | null>(null);
  const [, setLoaded] = useState(0);
  const [failed, setFailed] = useState(false);
  const refs = findReferencesIn(text, here);

  const show = (ref: FoundReference) => {
    setFailed(false);
    setTarget(ref);
    loadBook(translation, ref.book.id).then(
      () => setLoaded((n) => n + 1),
      () => setFailed(true),
    );
  };

  const pieces: ReactNode[] = [];
  let cursor = 0;
  refs.forEach((ref, i) => {
    if (ref.index > cursor) pieces.push(text.slice(cursor, ref.index));
    pieces.push(
      <Text
        key={`r${i}`}
        onPress={() => show(ref)}
        accessibilityRole="link"
        accessibilityHint={`Shows ${referenceLabel(ref)}`}
        style={REFERENCE_LINK_STYLE}
      >
        {ref.text}
      </Text>,
    );
    cursor = ref.index + ref.length;
  });
  if (cursor < text.length) pieces.push(text.slice(cursor));

  return (
    <>
      <Text className={className} style={style} numberOfLines={numberOfLines}>
        {pieces}
      </Text>
      {refs.length ? (
        <VersePopup
          target={target}
          translation={translation}
          failed={failed}
          onClose={() => setTarget(null)}
          onOpenChapter={(ref) => {
            if (!openOnScreen?.(ref)) openReferenceInRead(ref);
          }}
        />
      ) : null}
    </>
  );
}
