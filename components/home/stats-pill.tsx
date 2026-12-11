import Ionicons from "@expo/vector-icons/Ionicons";
import { useIsFocused } from "@react-navigation/native";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, AppState, Easing, Platform, Pressable, Text, View } from "react-native";

import { useReduceMotion } from "../../hooks/use-reduce-motion";
import { useAccount } from "../../lib/auth/account";
import type { PendingStreakCelebrations } from "../../lib/streak-celebration";
import { useAppStore } from "../../store/useAppStore";

// Let people orient after returning from Read or Memory before starting the pulse.
const HOME_SETTLE_MS = 450;
const STREAK_PULSE_MS = 1200;
const SPARKS = [[-16, -12], [5, -16], [18, 7]] as const;
const STREAK_ACCENT = {
  book: { icon: "#4C86CC", number: "text-[#22558F] dark:text-[#A9CDFF]", spark: "#69A3EF", glow: "#679EE934" },
  flame: { icon: "#B77C36", number: "text-[#82501F] dark:text-[#FFD399]", spark: "#CC934E", glow: "#DEA76432" },
} as const;
type StreakAccent = (typeof STREAK_ACCENT)[keyof typeof STREAK_ACCENT];

export function HomeStatsPill({ day, read, memory, tokens, inView, expanded, onPress }: {
  day: string;
  read: number;
  memory: number;
  tokens: number;
  inView: boolean;
  expanded: boolean;
  onPress: () => void;
}) {
  const focused = useIsFocused();
  const [foreground, setForeground] = useState(() => AppState.currentState === "active");
  const visible = focused && inView && foreground;
  const ready = useAccount((state) => state.ready);
  const ownerId = useAccount((state) => state.user?.id ?? null);
  const pending = useAppStore((state) => state.streakCelebrations.pending);
  const take = useAppStore((state) => state.takeStreakCelebrations);
  const [burst, setBurst] = useState<PendingStreakCelebrations>({});

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => setForeground(state === "active"));
    setForeground(AppState.currentState === "active");
    return () => subscription?.remove();
  }, []);

  useEffect(() => {
    if (!visible) {
      setBurst((previous) => previous.read || previous.memory ? {} : previous);
      return;
    }
    if (!ready || (!pending.read && !pending.memory)) return;
    // Do not consume a pending celebration until Home has stayed visible for the full delay.
    const timer = setTimeout(() => {
      if (AppState.currentState !== "active") return;
      const earned = take(day, ownerId);
      if (earned.read || earned.memory) setBurst((previous) => ({ ...previous, ...earned }));
    }, HOME_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [day, ownerId, pending, ready, take, visible]);

  return (
    <Pressable
      onPress={onPress}
      className="min-h-[44px] flex-row items-center rounded-full bg-[#F4F5F7] dark:bg-[#1C2433] px-3 py-2 active:opacity-70"
      style={{ gap: 10 }}
      accessibilityRole="button"
      accessibilityLabel={`Reading streak ${read} days, memory streak ${memory} days, ${tokens} tokens`}
      accessibilityHint={expanded ? "Hides what each number means" : "Shows what each number means"}
      accessibilityState={{ expanded }}
    >
      <StreakStat icon="book" color="#4A6FA5" value={read} event={visible && burst.read?.count === read ? burst.read.day : undefined} />
      <StreakStat icon="flame" color="#C19A6B" value={memory} event={visible && burst.memory?.count === memory ? burst.memory.day : undefined} />
      <Stat icon="sparkles" color="#4A6FA5" value={tokens} />
    </Pressable>
  );
}

function Stat({ icon, color, value, accent }: {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  value: number;
  accent?: StreakAccent;
}) {
  return (
    <View className="flex-row items-center" style={{ gap: 3 }}>
      <Ionicons name={icon} size={13} color={accent?.icon ?? color} />
      <Text maxFontSizeMultiplier={1.3} className={`text-sm font-bold ${accent?.number ?? "text-gray-800 dark:text-gray-100"}`}>
        {value}
      </Text>
    </View>
  );
}

function StreakStat({ icon, color, value, event }: {
  icon: "book" | "flame";
  color: string;
  value: number;
  event?: string;
}) {
  const accent = STREAK_ACCENT[icon];
  const motion = useRef(new Animated.Value(0)).current;
  const played = useRef<string | null>(null);
  const reduced = useReduceMotion();
  const [lit, setLit] = useState(false);

  useEffect(() => {
    if (!event || played.current === event) return;
    if (reduced) {
      played.current = event;
      return;
    }
    let active = true;
    let animation: Animated.CompositeAnimation | undefined;
    // Check the OS setting before the first frame, including on a newly mounted Home.
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!active) return;
      played.current = event;
      if (reduce) return;
      setLit(true);
      animation = Animated.timing(motion, {
        toValue: 1, duration: STREAK_PULSE_MS, easing: Easing.linear, useNativeDriver: Platform.OS !== "web",
      });
      animation.start(({ finished }) => {
        if (active && finished) {
          setLit(false);
          motion.setValue(0);
        }
      });
    }).catch(() => {});
    return () => {
      active = false;
      animation?.stop();
      motion.setValue(0);
      setLit(false);
    };
  }, [event, motion, reduced]);

  return (
    <View style={{ position: "relative" }}>
      {lit ? (
        <Animated.View
          testID={`home-streak-${icon}-accent`}
          pointerEvents="none"
          aria-hidden
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            position: "absolute", top: -4, right: -5, bottom: -4, left: -5,
            borderRadius: 12, backgroundColor: accent.glow,
            opacity: motion.interpolate({ inputRange: [0, 0.16, 0.68, 1], outputRange: [0, 1, 1, 0] }),
          }}
        />
      ) : null}
      {lit ? (
        <View pointerEvents="none" aria-hidden accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: "absolute", top: "50%", left: "50%" }}>
          {SPARKS.map(([x, y]) => (
            <Animated.View key={x} style={{
              position: "absolute", left: -2, top: -2, width: 4, height: 4, borderRadius: 2, backgroundColor: accent.spark,
              opacity: motion.interpolate({ inputRange: [0, 0.22, 0.78], outputRange: [0, 0.9, 0], extrapolate: "clamp" }),
              transform: [
                { translateX: motion.interpolate({ inputRange: [0, 1], outputRange: [0, x] }) },
                { translateY: motion.interpolate({ inputRange: [0, 1], outputRange: [0, y] }) },
              ],
            }} />
          ))}
        </View>
      ) : null}
      <Animated.View testID={`home-streak-${icon}`} style={{ transform: [{ scale: motion.interpolate({
        inputRange: [0, 0.19, 0.6, 1], outputRange: [1, 1.22, 1.18, 1],
      }) }] }}>
        <Stat icon={icon} color={color} value={value} accent={lit ? accent : undefined} />
      </Animated.View>
    </View>
  );
}
