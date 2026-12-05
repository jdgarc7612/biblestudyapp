import Ionicons from "@expo/vector-icons/Ionicons";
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
  pills = false,
  tint,
  className = "p-1",
}: {
  fallback?: Href;
  /** What the plain back says when no link brought someone here (e.g. "Memory"). */
  label?: string;
  onlyAfterLink?: boolean;
  /** Round arrow-only buttons, like a browser's, for the Reader's bar. Names go to screen readers only. */
  pills?: boolean;
  /** With `pills`: a reading theme's accent, to tint them to the page. */
  tint?: string;
  className?: string;
}) {
  const back = useBack(fallback);
  const forward = useForward();
  const showBack = !onlyAfterLink || !!back.label;
  if (!showBack && !forward.label) return null;
  if (pills) {
    const label = back.label ?? ownLabel;
    return (
      <NavPill
        className={className}
        tint={tint}
        back={showBack ? { label: label ? `Back to ${label}` : "Back", onPress: back.goBack } : null}
        forward={forward.label ? { label: `Forward to ${forward.label}`, onPress: forward.goForward } : null}
      />
    );
  }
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
            <Text numberOfLines={1} maxFontSizeMultiplier={1.3} className="text-sm font-semibold text-brand-blue dark:text-blue-300 ml-0.5 shrink">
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
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} className="text-sm font-semibold text-brand-blue dark:text-blue-300 mr-0.5 shrink">
            {label}
          </Text>
        ) : null}
        <Ionicons name="chevron-forward" size={20} color={named ? BLUE : "#9CA3AF"} />
      </Pressable>
    </Animated.View>
  );
}

/**
 * Back and forward in one pill, split by a hairline, like Safari's. An arrow with nowhere to go
 * stays in place but dims, so the pill never changes shape as you move around.
 */
function NavPill({
  back,
  forward,
  tint,
  className,
}: {
  back: { label: string; onPress: () => void } | null;
  forward: { label: string; onPress: () => void } | null;
  tint?: string;
  className: string;
}) {
  const color = tint ?? BLUE;
  return (
    <View
      className={`flex-row items-center rounded-full overflow-hidden ${tint ? "" : "bg-gray-100 dark:bg-gray-800"} ${className}`}
      style={[{ height: 36 }, tint ? { backgroundColor: `${tint}1F` } : null]}
    >
      <Arrow direction="back" action={back} color={color} />
      <View
        className={tint ? "" : "bg-gray-300 dark:bg-gray-600"}
        style={[{ width: 1, height: 18 }, tint ? { backgroundColor: `${tint}55` } : null]}
      />
      <Arrow direction="forward" action={forward} color={color} />
    </View>
  );
}

function Arrow({
  direction,
  action,
  color,
}: {
  direction: "back" | "forward";
  action: { label: string; onPress: () => void } | null;
  color: string;
}) {
  return (
    <Pressable
      onPress={action?.onPress}
      disabled={!action}
      hitSlop={{ top: 6, bottom: 6, left: direction === "back" ? 6 : 0, right: direction === "forward" ? 6 : 0 }}
      accessibilityRole="button"
      accessibilityLabel={action?.label ?? (direction === "back" ? "Back" : "Forward")}
      accessibilityState={{ disabled: !action }}
      className="h-full items-center justify-center active:opacity-50"
      style={{ width: 40, opacity: action ? 1 : 0.3 }}
    >
      <Ionicons name={direction === "back" ? "chevron-back" : "chevron-forward"} size={18} color={color} />
    </Pressable>
  );
}
