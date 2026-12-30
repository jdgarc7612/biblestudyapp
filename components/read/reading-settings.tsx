import { ActivityIndicator, Pressable, ScrollView, Switch, Text, useWindowDimensions, View } from "react-native";
import { Modal } from "../duo-modal";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";

import { serifFont } from "../../constants/fonts";
import { useReadingFont } from "../../lib/reading-font";
import { boldStartSegments, READING_FONTS, READING_THEMES, readingThemeColors, TEXT_SIZES } from "../../lib/reading-prefs";
import { AppearancePicker } from "../appearance-picker";
import { useAppStore } from "../../store/useAppStore";

const BLUE = "#4A6FA5";
const EARTH = "#C19A6B";

const PREVIEW = "In the beginning was the Word, and the Word was with God, and the Word was God.";

/** Reader settings (the gear in Read): Bible text size and font, your reading themes, and the optional reading aids. */
export function ReadingSettingsSheet({
  visible,
  onClose,
  dark,
  scope = "reader",
}: {
  visible: boolean;
  onClose: () => void;
  dark: boolean;
  scope?: "reader" | "study";
}) {
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const study = scope === "study";
  const stackFonts = width < 360 || fontScale >= 1.25;
  const textSize = useAppStore((state) => state.readerTextSize);
  const setTextSize = useAppStore((state) => state.setReaderTextSize);
  const readingTheme = useAppStore((state) => state.readingTheme);
  const owned = useAppStore((state) => state.ownedReadingThemes);
  const setReadingTheme = useAppStore((state) => state.setReadingTheme);
  const boldStart = useAppStore((state) => state.readerBoldStart);
  const setBoldStart = useAppStore((state) => state.setReaderBoldStart);
  const readerFont = useAppStore((state) => state.readerFont);
  const setReaderFont = useAppStore((state) => state.setReaderFont);
  const readingFont = useReadingFont();
  const liveIt = useAppStore((state) => state.liveItCard);
  const setLiveIt = useAppStore((state) => state.setLiveItCard);
  const quickCheck = useAppStore((state) => state.chapterQuickCheck);
  const setQuickCheck = useAppStore((state) => state.setChapterQuickCheck);

  const size = TEXT_SIZES[textSize] ?? TEXT_SIZES[2];
  const colors = study ? null : readingThemeColors(readingTheme, owned, dark);
  const smaller = textSize > 0;
  const larger = textSize < TEXT_SIZES.length - 1;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessible={false} className="flex-1 justify-end" style={{ backgroundColor: "#00000066" }} onPress={onClose}>
        <Pressable className="bg-white dark:bg-gray-900 rounded-t-3xl pt-5" style={{ maxHeight: "92%" }} accessible={false} accessibilityViewIsModal>
          <View className="self-center w-10 h-1 rounded-full bg-gray-200 dark:bg-gray-700 mb-5" />
          <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 36 }} showsVerticalScrollIndicator={false}>
          <View className="flex-row items-center mb-4" style={{ gap: 8 }}>
            <Text accessibilityRole="header" className="flex-1 text-lg font-bold text-gray-900 dark:text-white">{study ? "Study reading settings" : "Reader settings"}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close reading settings" className="min-w-[44px] min-h-[44px] items-center justify-center rounded-full bg-gray-100 dark:bg-gray-800 active:opacity-70">
              <Ionicons name="close" size={22} color={BLUE} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
            </Pressable>
          </View>
          {study && <Text className="text-sm leading-5 text-gray-600 dark:text-gray-300 mb-4">Your text size and font are shared with the Bible reader and guided studies. Your device’s accessibility text size still applies.</Text>}

          {/* Live preview in the chosen size and theme. */}
          <View
            className={`rounded-2xl px-4 py-3 mb-5 ${colors ? "" : "bg-gray-50 dark:bg-gray-800"}`}
            style={colors ? { backgroundColor: colors.background } : undefined}
          >
            <Text
              numberOfLines={study || fontScale >= 1.25 ? undefined : 3}
              style={{ fontFamily: readingFont.fontFamily, fontSize: size.fontSize, lineHeight: size.lineHeight, ...(colors ? { color: colors.text } : null) }}
              className={colors ? "" : "text-gray-900 dark:text-gray-100"}
            >
              <Text style={{ fontSize: Math.round(size.fontSize * 0.67), lineHeight: size.lineHeight, fontWeight: "700", color: colors?.accent ?? EARTH }}>
                1{" "}
              </Text>
              {boldStart
                ? boldStartSegments(PREVIEW).map((piece, i) =>
                    i % 2 ? (
                      <Text key={i} style={readingFont.boldStyle}>
                        {piece}
                      </Text>
                    ) : (
                      piece
                    )
                  )
                : PREVIEW}
            </Text>
            {readingFont.loading ? (
              <ActivityIndicator size="small" color={colors?.accent ?? BLUE} style={{ position: "absolute", top: 10, right: 12 }} />
            ) : null}
          </View>

          <Text className="text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-400 mb-2">
            Text size · {size.label}
          </Text>
          <View className="flex-row items-center rounded-2xl bg-gray-50 dark:bg-gray-800 px-2 py-1.5 mb-5">
            <Pressable
              onPress={() => smaller && setTextSize(textSize - 1)}
              disabled={!smaller}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Smaller text"
              accessibilityState={{ disabled: !smaller }}
              className="min-w-[44px] min-h-[44px] items-center justify-center active:opacity-60"
              style={{ opacity: smaller ? 1 : 0.3 }}
            >
              <Text allowFontScaling={false} style={{ fontFamily: serifFont, fontSize: 15 }} className="text-gray-700 dark:text-gray-200">A</Text>
            </Pressable>
            <View accessibilityRole="radiogroup" accessibilityLabel="Text size" className="flex-1 flex-row items-center justify-between px-2" style={{ minWidth: 0 }}>
              {TEXT_SIZES.map((s, i) => (
                <Pressable
                  key={s.label}
                  onPress={() => setTextSize(i)}
                  hitSlop={8}
                  accessibilityRole="radio"
                  accessibilityLabel={`${s.label} text`}
                  accessibilityState={{ checked: i === textSize }}
                  aria-checked={i === textSize}
                  className="items-center justify-center"
                  style={{ width: 28, height: 28 }}
                >
                  <View
                    className="rounded-full"
                    style={{
                      width: i === textSize ? 14 : 8,
                      height: i === textSize ? 14 : 8,
                      backgroundColor: i <= textSize ? BLUE : dark ? "#4B5563" : "#D1D5DB",
                    }}
                  />
                </Pressable>
              ))}
            </View>
            <Pressable
              onPress={() => larger && setTextSize(textSize + 1)}
              disabled={!larger}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Larger text"
              accessibilityState={{ disabled: !larger }}
              className="min-w-[44px] min-h-[44px] items-center justify-center active:opacity-60"
              style={{ opacity: larger ? 1 : 0.3 }}
            >
              <Text allowFontScaling={false} style={{ fontFamily: serifFont, fontSize: 24 }} className="text-gray-700 dark:text-gray-200">A</Text>
            </Pressable>
          </View>

          <Text className="text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-400 mb-2">
            Font
          </Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="Font" className="flex-row flex-wrap mb-5" style={{ gap: 8 }}>
            {READING_FONTS.map((font) => {
              const active = font.id === readerFont;
              return (
                <Pressable
                  key={font.id}
                  onPress={() => setReaderFont(font.id)}
                  accessibilityRole="radio"
                  accessibilityLabel={`${font.name} font, ${font.note}`}
                  accessibilityState={{ checked: active }}
                  aria-checked={active}
                  className="min-h-[44px] rounded-2xl bg-gray-50 dark:bg-gray-800 px-3.5 py-2.5 active:opacity-70"
                  style={{ flexBasis: stackFonts ? "100%" : "47%", flexGrow: 1, minWidth: 0, borderWidth: 1.5, borderColor: active ? BLUE : "transparent" }}
                >
                  <Text className="text-[15px] font-semibold text-gray-900 dark:text-gray-100">{font.name}</Text>
                  <Text className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">{font.note}</Text>
                </Pressable>
              );
            })}
          </View>

          {!study && <>
          <Text className="text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-400 mb-2">
            Appearance
          </Text>
          <View className="mb-5">
            <AppearancePicker />
          </View>

          <Text className="text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-400 mb-2">
            Reading theme
          </Text>
          <View className="flex-row" style={{ gap: 8 }}>
            {READING_THEMES.map((theme) => {
              const isOwned = theme.cost === 0 || owned.includes(theme.id);
              const active = isOwned && readingTheme === theme.id;
              const swatch = dark ? theme.dark : theme.light;
              return (
                <Pressable
                  key={theme.id}
                  onPress={() => {
                    if (isOwned) {
                      setReadingTheme(theme.id);
                    } else {
                      onClose();
                      router.push("/shop");
                    }
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isOwned ? `${theme.name} theme` : `${theme.name} theme, ${theme.cost} tokens in the Rewards Shop`
                  }
                  accessibilityState={{ selected: active }}
                  className="flex-1 items-center rounded-2xl py-2.5 active:opacity-70"
                  style={{ borderWidth: 1.5, borderColor: active ? BLUE : "transparent" }}
                >
                  <View
                    className={`w-10 h-10 rounded-full items-center justify-center ${swatch ? "" : "bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700"}`}
                    style={swatch ? { backgroundColor: swatch.background, borderWidth: 1, borderColor: `${swatch.accent}55` } : undefined}
                  >
                    {isOwned ? (
                      <Text style={{ fontFamily: serifFont, fontSize: 15, ...(swatch ? { color: swatch.text } : null) }} className={swatch ? "" : "text-gray-900 dark:text-gray-100"}>
                        Aa
                      </Text>
                    ) : (
                      <Ionicons name="lock-closed" size={14} color={swatch?.accent ?? "#9CA3AF"} />
                    )}
                  </View>
                  <Text className="text-[11px] font-semibold text-gray-700 dark:text-gray-200 mt-1.5">{theme.name}</Text>
                  {!isOwned ? (
                    <Text className="text-xs text-gray-400 dark:text-gray-400">{theme.cost} tokens</Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          </>}
          <Text className="text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-400 mt-5 mb-1">
            Reading aids
          </Text>
          <AidRow
            title="Bold start"
            detail={study ? "Bolds the first letters of Scripture words to guide your eyes" : "Bolds the first letters of each word to guide your eyes"}
            value={boldStart}
            onChange={setBoldStart}
            dark={dark}
          />
          {!study && <>
          <AidRow
            title="Quick check"
            detail="A few simple questions at the end of each chapter"
            value={quickCheck}
            onChange={setQuickCheck}
            dark={dark}
          />
          <AidRow
            title="Reflect"
            detail="A question to answer at the end of each chapter"
            value={liveIt}
            onChange={setLiveIt}
            dark={dark}
          />
          </>}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function AidRow({
  title,
  detail,
  value,
  onChange,
  dark,
}: {
  title: string;
  detail: string;
  value: boolean;
  onChange: (on: boolean) => void;
  dark: boolean;
}) {
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityHint={detail}
      accessibilityState={{ checked: value }}
      className="flex-row items-center py-2.5 active:opacity-70"
    >
      <View className="flex-1 pr-3">
        <Text className="text-[15px] font-semibold text-gray-900 dark:text-gray-100">{title}</Text>
        <Text className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{detail}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: dark ? "#374151" : "#D1D5DB", true: BLUE }}
        thumbColor="#FFFFFF"
        {...({ activeThumbColor: "#FFFFFF" } as object)}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      />
    </Pressable>
  );
}
