import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { AccessibilityInfo, Platform, Pressable, Text, View } from "react-native";

import { serifFont } from "../../constants/fonts";
import { growHref } from "../../constants/nav";
import { liveItForChapter } from "../../lib/live-it";
import { liveItStepId } from "../../lib/nudge-reminders";
import type { ThemeColors } from "../../lib/reading-prefs";
import { useAppStore } from "../../store/useAppStore";

/** One optional, editorially written response in the chapter's own reading flow. */
export function LiveItCard({
  book, chapter, dark, theme, fontSize, onSeeVerse,
}: {
  book: string;
  chapter: number;
  dark: boolean;
  theme: ThemeColors | null;
  fontSize: number;
  onSeeVerse: (verse: number) => void;
}) {
  const router = useRouter();
  const enabled = useAppStore((s) => s.liveItCard);
  const saveStep = useAppStore((s) => s.saveLiveItStep);
  const deleteStep = useAppStore((s) => s.deleteStep);
  const [index, setIndex] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const [recentlySaved, setRecentlySaved] = useState<string | null>(null);
  const suggestions = liveItForChapter(book, chapter);
  const suggestion = suggestions[index];
  const id = suggestion ? liveItStepId(suggestion.id) : "";
  const step = useAppStore((s) => s.liveItSteps[id]);
  const saved = Boolean(step && !step.deleted);

  if (!enabled || dismissed || !suggestion) return null;

  const ink = theme?.text ?? (dark ? "#F4ECE2" : "#30261E");
  const accent = dark ? "#EDC18F" : "#78461D";
  const wash = theme?.background ?? (dark ? "#28221D" : "#FBF5EB");
  const stroke = dark ? "#5C4938" : "#E5D4BF";
  const buttonBg = dark ? "#EDC18F" : "#78461D";
  const buttonInk = dark ? "#2A1D12" : "#FFFFFF";
  const newSave = saved && recentlySaved === id;
  const seeSaved = (addReminder = false) =>
    router.push({ pathname: "/nudge", params: { id, ...(addReminder ? { saved: "1" } : {}) } });
  const save = () => {
    const result = saveStep(suggestion.id, suggestion.text);
    if (!result) return;
    setRecentlySaved(result);
    if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility("Step saved");
  };
  const textAction = (label: string, onPress: () => void, muted = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="min-h-[44px] justify-center self-start pr-1 active:opacity-65"
    >
      <Text className="text-[14px] font-semibold" style={{ color: muted ? ink : accent }}>{label}</Text>
    </Pressable>
  );

  return (
    <View className="mt-8 rounded-2xl px-4 pt-4 pb-2" style={{ backgroundColor: wash, borderWidth: 1, borderColor: stroke }}>
      <View className="flex-row items-center" style={{ gap: 8 }}>
        <View className="w-8 h-8 rounded-full items-center justify-center" style={{ backgroundColor: `${accent}19` }}>
          <Ionicons name="book-outline" size={16} color={accent} accessible={false} />
        </View>
        <Text className="text-[11px] font-bold uppercase tracking-wide" style={{ color: accent }}>Live It</Text>
      </View>
      <Text accessibilityRole="header" className="mt-2 text-[19px] font-semibold" style={{ color: ink }}>One way to respond</Text>
      <Text
        className="mt-2"
        style={{ color: ink, fontFamily: serifFont, fontSize, lineHeight: Math.round(fontSize * 1.55) }}
      >
        {saved ? step.text : suggestion.text}
      </Text>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`Go to ${suggestion.verse.reference}`}
        onPress={() => onSeeVerse(suggestion.verse.start)}
        className="min-h-[44px] self-start justify-center active:opacity-65"
      >
        <Text className="text-[13px] font-semibold" style={{ color: accent }}>From {suggestion.verse.reference}</Text>
      </Pressable>
      {saved ? (
        <>
          <View className="flex-row items-center" style={{ gap: 7 }}>
            <Ionicons name="checkmark-circle-outline" size={16} color={accent} accessible={false} />
            <Text accessibilityLiveRegion="polite" aria-live="polite" className="flex-1 text-[14px] font-semibold" style={{ color: accent }}>
              {step.status === "acted" ? "You took this step" : step.status === "let_go" ? "You let this step go" : "Step saved"}
            </Text>
          </View>
          <View className="flex-row flex-wrap" style={{ columnGap: 16 }}>
            {newSave ? textAction("Add a reminder", () => seeSaved(true)) : textAction("Open saved step", () => seeSaved())}
            {newSave ? textAction("See your steps", () => router.push(growHref("pray"))) : null}
            {newSave ? textAction("Undo", () => {
              deleteStep(id);
              setRecentlySaved(null);
            }, true) : null}
          </View>
        </>
      ) : (
        <View className="flex-row flex-wrap items-center" style={{ columnGap: 16, rowGap: 4 }}>
          <Pressable
            accessibilityRole="button"
            onPress={save}
            className="min-h-[44px] justify-center rounded-xl px-3.5 py-2.5 active:opacity-75"
            style={{ backgroundColor: buttonBg }}
          >
            <Text className="text-[14px] font-semibold" style={{ color: buttonInk }}>Save this step</Text>
          </Pressable>
          {textAction("Make it mine", () => router.push({ pathname: "/nudge", params: { live: suggestion.id } }))}
        </View>
      )}
      <View className="flex-row flex-wrap" style={{ columnGap: 16 }}>
        {suggestions.length > 1 ? textAction("Show another", () => {
          setIndex((current) => (current + 1) % suggestions.length);
          setRecentlySaved(null);
        }) : null}
        {textAction("Not now", () => setDismissed(true), true)}
      </View>
    </View>
  );
}
