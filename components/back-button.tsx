import { Ionicons } from "@expo/vector-icons";
import type { Href } from "expo-router";
import { useEffect, useRef } from "react";
import { Animated, Pressable, Text, View } from "react-native";

import { useBack, useForward } from "../hooks/use-back";

const BLUE = "#4A6FA5";

/**
 * A screen's back control. After following a link it names where it goes ("‹ John 3") and returns
 * there, even from another tab; otherwise it's the plain chevron it always was.
 *
 * After going back, a quiet forward chevron appears beside it, like a browser's, so two places
 * (a verse and its cross-reference, a chapter and an answer) can be flipped between. It names
 * where it goes only when back has no name of its own, so the bar never carries two labels.
 *
 * `onlyAfterLink`: for a tab's first screen (Home, Read, Study, Ask AI, Profile), which has no back
 * of its own. It shows only when a link brought someone here (or there's somewhere to go forward).
 */
export function BackButton({
  fallback,
  label: ownLabel,
  onlyAfterLink = false,
  className = "p-1",
}: {
  fallback?: Href;
  /** What the plain back says when no link brought someone here (e.g. "Memory"). */
  label?: string;
  onlyAfterLink?: boolean;
  className?: string;
}) {
  const back = useBack(fallback);
  const forward = useForward();
  const showBack = !onlyAfterLink || !!back.label;
  if (!showBack && !forward.label) return null;
  const label = back.label ?? ownLabel;
  return (
    <View className={`flex-row items-center ${className}`}>
      {showBack ? (
        <Pressable
          onPress={back.goBack}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={label ? `Back to ${label}` : "Back"}
          className="flex-row items-center active:opacity-60"
          style={{ maxWidth: 150 }}
        >
          <Ionicons name="chevron-back" size={label ? 20 : 24} color={BLUE} />
          {label ? (
            <Text numberOfLines={1} className="text-sm font-semibold text-brand-blue dark:text-blue-300 ml-0.5 shrink">
              {label}
            </Text>
          ) : null}
        </Pressable>
      ) : null}
      {forward.label ? (
        <ForwardButton label={forward.label} named={!showBack || !label} onPress={forward.goForward} />
      ) : null}
    </View>
  );
}

function ForwardButton({ label, named, onPress }: { label: string; named: boolean; onPress: () => void }) {
  // Fades in, so it reads as something that just became possible rather than part of the bar.
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: false }).start();
  }, [fade]);
  return (
    <Animated.View style={{ opacity: fade }}>
      <Pressable
        onPress={onPress}
        hitSlop={{ top: 12, bottom: 12, left: 6, right: 12 }}
        accessibilityRole="button"
        accessibilityLabel={`Forward to ${label}`}
        className={`flex-row items-center active:opacity-60 ${named ? "ml-1" : "ml-3 pl-3 border-l border-gray-200 dark:border-gray-700"}`}
        style={{ maxWidth: 150 }}
      >
        {named ? (
          <Text numberOfLines={1} className="text-sm font-semibold text-brand-blue dark:text-blue-300 mr-0.5 shrink">
            {label}
          </Text>
        ) : null}
        <Ionicons name="chevron-forward" size={20} color={named ? BLUE : "#9CA3AF"} />
      </Pressable>
    </Animated.View>
  );
}
