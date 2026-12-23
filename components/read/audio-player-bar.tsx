import Ionicons from "@expo/vector-icons/Ionicons";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { AUDIO_CREDIT } from "../../constants/audio";
import { closePlayer, cycleRate, stepVerse, togglePlay, useAudioBible } from "../../lib/audio-bible";
import type { ThemeColors } from "../../lib/reading-prefs";
import { useAppStore } from "../../store/useAppStore";

const BLUE = "#4A6FA5";

function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function rateLabel(rate: number): string {
  return `${Number.isInteger(rate) ? rate : rate.toFixed(2).replace(/0$/, "")}×`;
}

/**
 * The audio Bible's controls in Read, above the chapter arrows: where the reading is, time left
 * at the chosen speed, previous and next verse, play and pause, speed and close. A verse tap
 * opens the verse menu; "Play from here" there jumps playback to the selection.
 */
export function AudioPlayerBar({ title, themeColors }: { title: string; themeColors?: ThemeColors | null }) {
  const playing = useAudioBible((s) => s.playing);
  const loading = useAudioBible((s) => s.loading);
  const failed = useAudioBible((s) => s.failed);
  const time = useAudioBible((s) => s.time);
  const verse = useAudioBible((s) => s.verse);
  const duration = useAudioBible((s) => s.timings?.[0] ?? 0);
  const rate = useAppStore((s) => s.audioRate);
  const translation = useAppStore((s) => s.translation);
  const version = useAudioBible((s) => s.version);

  const accent = themeColors?.accent ?? BLUE;
  const chip = themeColors ? { backgroundColor: `${themeColors.accent}1F` } : undefined;
  const chipClass = themeColors ? "" : "bg-gray-100 dark:bg-gray-800";
  const progress = duration > 0 ? Math.min(1, time / duration) : 0;
  const where = verse ? `${title}:${verse}` : title;
  const caption = failed
    ? "Couldn't load the audio. Tap play to try again."
    : translation === version.toUpperCase()
      ? where
      : `${where} · read from the ${version.toUpperCase()}`;

  return (
    <View
      className="border-t border-gray-100 dark:border-gray-800"
      style={themeColors ? { borderTopColor: `${themeColors.accent}33`, backgroundColor: themeColors.background } : undefined}
    >
      <View
        className={themeColors ? "" : "bg-gray-100 dark:bg-gray-800"}
        style={[{ height: 2 }, chip]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View style={{ height: 2, width: `${progress * 100}%`, backgroundColor: accent }} />
      </View>
      <View className="flex-row items-center justify-between px-5 pt-2">
        <Text
          numberOfLines={1}
          className="flex-1 text-xs font-semibold text-gray-500 dark:text-gray-400"
          style={themeColors ? { color: themeColors.text, opacity: 0.7 } : undefined}
        >
          {caption}
        </Text>
        {duration > 0 && !failed ? (
          <Text
            className="text-xs text-gray-400 dark:text-gray-400 ml-3"
            style={[{ fontVariant: ["tabular-nums"] }, themeColors ? { color: themeColors.text, opacity: 0.55 } : null]}
            accessibilityLabel={`${clock((duration - time) / rate)} left at this speed`}
          >
            −{clock((duration - time) / rate)}
          </Text>
        ) : null}
      </View>
      {!failed && (
        <Text
          className="px-5 pt-1 text-xs text-gray-500 dark:text-gray-400"
          style={themeColors ? { color: themeColors.text, opacity: 0.8 } : undefined}
        >
          {AUDIO_CREDIT[version]}
        </Text>
      )}
      <View className="flex-row items-center px-4 pt-1.5 pb-2.5">
        <View className="flex-1 items-start">
          <Pressable
            onPress={cycleRate}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`Speed ${rate} times. Tap to change.`}
            className={`h-8 px-3 rounded-full items-center justify-center active:opacity-60 ${chipClass}`}
            style={chip}
          >
            <Text className="text-[13px] font-semibold" style={{ color: accent, fontVariant: ["tabular-nums"] }}>
              {rateLabel(rate)}
            </Text>
          </Pressable>
        </View>
        <View className="flex-row items-center" style={{ gap: 18 }}>
          <Pressable
            onPress={() => stepVerse(-1)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Previous verse"
            className="w-10 h-10 items-center justify-center active:opacity-50"
          >
            <Ionicons name="play-back" size={22} color={accent} />
          </Pressable>
          <Pressable
            onPress={togglePlay}
            accessibilityRole="button"
            accessibilityLabel={playing ? "Pause" : "Play"}
            className="w-12 h-12 rounded-full items-center justify-center active:opacity-80"
            style={{ backgroundColor: accent }}
          >
            {loading && !failed ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Ionicons
                name={playing ? "pause" : "play"}
                size={22}
                color="#FFFFFF"
                style={playing ? undefined : { marginLeft: 3 }}
              />
            )}
          </Pressable>
          <Pressable
            onPress={() => stepVerse(1)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Next verse"
            className="w-10 h-10 items-center justify-center active:opacity-50"
          >
            <Ionicons name="play-forward" size={22} color={accent} />
          </Pressable>
        </View>
        <View className="flex-1 items-end">
          <Pressable
            onPress={closePlayer}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Stop and close the audio"
            className={`w-8 h-8 rounded-full items-center justify-center active:opacity-60 ${chipClass}`}
            style={chip}
          >
            <Ionicons name="close" size={16} color={accent} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}
