import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { DEEP_EARTH } from "./journal/journal-ui";
import { useAppStore } from "../store/useAppStore";

const TIP_MS = 6000;

/**
 * The small icon in the top bar of Home, Read and Grow that saves a nudge in two taps. The first
 * time it's seen it shows a "Save a nudge" tip, once. In Read, `book` and `chapter` attach the
 * open chapter (easy to remove). `tint` and `background` match a reading theme.
 */
export function NudgeButton({ book, chapter, tint, background }: { book?: string; chapter?: number; tint?: string; background?: string }) {
  const router = useRouter();
  const tipSeen = useAppStore((s) => s.nudgeTipSeen);
  const markTipSeen = useAppStore((s) => s.markNudgeTipSeen);
  const [focused, setFocused] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );

  const showTip = focused && !tipSeen;
  useEffect(() => {
    if (!showTip) return;
    const t = setTimeout(markTipSeen, TIP_MS);
    return () => clearTimeout(t);
  }, [showTip, markTipSeen]);

  const open = () => {
    markTipSeen();
    router.push({ pathname: "/nudge", params: book && chapter ? { book, chapter: String(chapter) } : {} });
  };

  return (
    <View style={{ zIndex: 20 }}>
      <Pressable
        onPress={open}
        hitSlop={6}
        className={`w-9 h-9 rounded-full items-center justify-center active:opacity-70 ${background ? "" : "bg-[#F4F5F7] dark:bg-[#1C2433]"}`}
        style={background ? { backgroundColor: background } : undefined}
        accessibilityRole="button"
        accessibilityLabel="Save a nudge"
      >
        <Ionicons name="footsteps-outline" size={18} color={tint ?? DEEP_EARTH} />
      </Pressable>
      {showTip ? (
        <Pressable
          onPress={open}
          className="absolute right-0 rounded-xl px-3 py-2 bg-gray-900 dark:bg-white"
          style={{ top: 44, width: 120, alignItems: "center", elevation: 6, shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <View className="absolute -top-1 right-3.5 w-2.5 h-2.5 rotate-45 bg-gray-900 dark:bg-white" />
          <Text numberOfLines={1} className="text-[13px] font-semibold text-white dark:text-gray-900">
            Save a nudge
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
