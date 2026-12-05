import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import type { ThemeColors } from "../../lib/reading-prefs";
import { useAppStore } from "../../store/useAppStore";
import { TranslationSheet } from "./translation-picker";

/**
 * The Reader's one control for where you are: a single pill with the chapter on the left and the
 * translation on the right. Each half opens its own picker; no arrows, the pill shape says "tap".
 */
export function ReaderTitlePill({
  title,
  onChooseChapter,
  themeColors,
}: {
  title: string;
  onChooseChapter: () => void;
  themeColors?: ThemeColors | null;
}) {
  const translation = useAppStore((state) => state.translation);
  const [translationOpen, setTranslationOpen] = useState(false);
  const fill = themeColors ? `${themeColors.accent}1F` : undefined;
  const textStyle = themeColors ? { color: themeColors.text } : undefined;

  return (
    <>
      <View
        className={`flex-row items-center rounded-full overflow-hidden ${themeColors ? "" : "bg-gray-100 dark:bg-gray-800"}`}
        style={[{ height: 36 }, fill ? { backgroundColor: fill } : null]}
      >
        <Pressable
          onPress={onChooseChapter}
          accessibilityRole="button"
          accessibilityLabel={`${title}. Choose a book and chapter`}
          className="h-full justify-center pl-4 pr-3 active:opacity-60"
          style={{ maxWidth: 190 }}
        >
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} className="text-[15px] font-semibold text-gray-900 dark:text-white" style={textStyle}>
            {title}
          </Text>
        </Pressable>
        <View
          className={themeColors ? "" : "bg-gray-300 dark:bg-gray-600"}
          style={[{ width: 1, height: 18 }, themeColors ? { backgroundColor: `${themeColors.accent}55` } : null]}
        />
        <Pressable
          onPress={() => setTranslationOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`Translation: ${translation}. Change translation`}
          className="h-full justify-center pl-3 pr-4 active:opacity-60"
        >
          <Text maxFontSizeMultiplier={1.3} className="text-[13px] font-bold tracking-wide text-gray-600 dark:text-gray-300" style={themeColors ? { color: themeColors.accent } : undefined}>
            {translation}
          </Text>
        </Pressable>
      </View>
      <TranslationSheet visible={translationOpen} onClose={() => setTranslationOpen(false)} />
    </>
  );
}
