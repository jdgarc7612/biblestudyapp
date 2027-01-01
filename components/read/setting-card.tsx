import { useState } from "react";
import { LayoutAnimation, Platform, Pressable, Text, UIManager, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { serifFont } from "../../constants/fonts";
import { track } from "../../lib/activity";
import type { ContextNote } from "../../data/study/context-notes";
import { languageOf, strongsLabel, useLexiconEntry } from "../../lib/original-language";
import { hasPlaces } from "../../data/study/places/geo";
import { PlacesRow } from "./places";
import { CARD, KICKER, SquareIcon } from "../grow/ui";
import { ScriptureText } from "./scripture-text";

const BLUE = "#4A6FA5";

if (Platform.OS === "android") UIManager.setLayoutAnimationEnabledExperimental?.(true);

/**
 * "Setting" card above a chapter: one line until opened, then the historical and cultural
 * background, a word or two from the Hebrew or Greek worth noticing, and (in the Gospels and
 * Acts so far) a "Places and map" row that opens only when tapped.
 */
export function SettingCard({
  note,
  bookId,
  onWord,
  onGoDeeper,
  places = false,
  themeText,
}: {
  note: ContextNote;
  bookId: string;
  onWord: (verse: number, strongs: number) => void;
  /** Opens the chapter's Go Deeper study; the button shows only when this is given. */
  onGoDeeper?: () => void;
  /** Show the chapter's "Places and map" row, where the chapter has places. */
  places?: boolean;
  /** The reading theme's text color, when a theme is on, so the row tints from it instead of gray. */
  themeText?: string;
}) {
  const [open, setOpen] = useState(false);
  const toggle = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    if (!open) track("setting_card", `${bookId} ${note.chapter}`);
    setOpen((o) => !o);
  };
  const range = note.start ? `vv. ${note.start}–${note.end ?? note.start} · ` : "";

  return (
    <View
      className={`${themeText ? "rounded-2xl" : CARD} mt-2 mb-1 overflow-hidden`}
      style={themeText ? { backgroundColor: `${themeText}0F` } : undefined}
    >
      <Pressable
        onPress={toggle}
        className="flex-row items-center pl-3.5 pr-4 py-3 active:opacity-70"
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`Setting: ${note.title}`}
      >
        <SquareIcon icon="compass" color="earth" />
        <View className="flex-1 ml-3 mr-2">
          <Text className={KICKER}>
            {range ? <Text className="text-gray-500 dark:text-gray-400 font-medium">{range}</Text> : null}
            Setting
          </Text>
          <Text
            className="text-[15px] font-semibold text-gray-900 dark:text-white mt-0.5"
            style={themeText ? { color: themeText } : undefined}
            numberOfLines={open ? undefined : 1}
          >
            {note.title}
          </Text>
        </View>
        <Ionicons name={open ? "chevron-up" : "chevron-forward"} size={16} color="#9CA3AF" />
      </Pressable>
      {open && (
        <View className="px-4 pb-4">
          <ScriptureText
            text={note.setting}
            here={{ bookId, chapter: note.chapter }}
            style={{ fontFamily: serifFont }}
            className="text-[16px] leading-7 text-gray-700 dark:text-gray-300"
          />
          {note.words.length > 0 && (
            <>
              <Text className="text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-400 mt-4 mb-2">
                Words to notice
              </Text>
              <View style={{ gap: 8 }}>
                {note.words.map((w) => (
                  <WordRow key={`${w.v}-${w.s}`} bookId={bookId} verse={w.v} strongs={w.s} note={w.note} onPress={() => onWord(w.v, w.s)} />
                ))}
              </View>
            </>
          )}
          {places && hasPlaces(bookId, note.chapter) ? <PlacesRow bookId={bookId} chapter={note.chapter} /> : null}
          {onGoDeeper ? (
            <Pressable
              onPress={onGoDeeper}
              className="flex-row items-center justify-between mt-4 pt-3 active:opacity-70"
              style={{ borderTopWidth: 1, borderTopColor: themeText ? `${themeText}1A` : "#9CA3AF33" }}
              accessibilityRole="button"
              accessibilityLabel="Go deeper: context, theology and application"
            >
              <Text className="text-xs text-gray-500 dark:text-gray-400">Context, theology and application</Text>
              <View className="flex-row items-center">
                <Text className="text-sm font-semibold" style={{ color: BLUE }}>
                  Go Deeper
                </Text>
                <Ionicons name="arrow-forward" size={14} color={BLUE} style={{ marginLeft: 4 }} />
              </View>
            </Pressable>
          ) : null}
        </View>
      )}
    </View>
  );
}

function WordRow({
  bookId,
  verse,
  strongs,
  note,
  onPress,
}: {
  bookId: string;
  verse: number;
  strongs: number;
  note: string;
  onPress: () => void;
}) {
  const lang = languageOf(bookId);
  const entry = useLexiconEntry(lang, strongs);
  return (
    <Pressable
      onPress={onPress}
      className="rounded-xl bg-white dark:bg-gray-800 px-3.5 py-3 active:opacity-70"
      accessibilityLabel={`Study this word in verse ${verse}`}
    >
      <View className="flex-row items-baseline mb-1" style={{ gap: 8 }}>
        {entry ? (
          <Text style={{ fontFamily: serifFont }} className="text-lg text-gray-900 dark:text-white">
            {entry.l}
          </Text>
        ) : null}
        <Text className="text-xs italic text-gray-500 dark:text-gray-400">{entry?.t ?? strongsLabel(lang, strongs)}</Text>
        <View className="flex-1" />
        <Text className="text-[11px] font-semibold" style={{ color: BLUE }}>
          v. {verse}
        </Text>
        <Ionicons name="chevron-forward" size={12} color={BLUE} />
      </View>
      <Text className="text-sm leading-5 text-gray-700 dark:text-gray-300">{note}</Text>
    </Pressable>
  );
}
