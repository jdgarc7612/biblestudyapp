import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useRef } from "react";
import { Animated, Easing, Platform, View } from "react-native";

import { CHECK_IN_DURATION_MS, type CheckInKind } from "../../lib/home-check-in-cues";
import { ICON_COLORS } from "../grow/ui";
import { NUDGE_FILL } from "../nudge-button";

function useIconMotion(kind: CheckInKind, play: boolean) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!play) return;
    const run = Animated.timing(progress, {
      toValue: 1, duration: CHECK_IN_DURATION_MS[kind], easing: Easing.linear,
      useNativeDriver: Platform.OS !== "web", isInteraction: false,
    });
    run.start();
    return () => { run.stop(); progress.setValue(0); };
  }, [kind, play, progress]);
  return progress;
}

const GLYPH = 15;
const HALF = GLYPH / 2;
const BOX_HEIGHT = 20;
const STEP = [
  { at: [0, 0.14, 0.31, 0.43, 1], lift: [0, -2.8, 0.45, 0, 0], lean: ["0deg", "-9deg", "3deg", "0deg", "0deg"], shine: [0, 0, 1, 0.38, 0] },
  { at: [0, 0.4, 0.55, 0.72, 0.86, 1], lift: [0, 0, -2.8, 0.45, 0, 0], lean: ["0deg", "0deg", "9deg", "-3deg", "0deg", "0deg"], shine: [0, 0, 0, 1, 0.38, 0] },
];

/** Ionicons' bundled footsteps glyph has a clean vertical split between its two feet. */
export function NudgeCheckInIcon({ play = false }: { play?: boolean }) {
  const progress = useIconMotion("nudge", play);
  return (
    <View
      aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      className="h-7 w-7 rounded-full items-center justify-center bg-[#F5E3CA] dark:bg-[#493426]"
    >
      {play ? (
        <View testID="nudge-footsteps-playing" style={{ width: GLYPH, height: BOX_HEIGHT }}>
          {STEP.map(({ at, lift, lean, shine }, i) => (
            <Animated.View key={i} testID={`nudge-step-${i}`} style={{
              position: "absolute", left: i * HALF, top: 0, width: HALF, height: BOX_HEIGHT,
              transform: [
                { translateY: progress.interpolate({ inputRange: at, outputRange: lift }) },
                { rotate: progress.interpolate({ inputRange: at, outputRange: lean }) },
              ],
            }}>
              <View style={{ width: HALF, height: BOX_HEIGHT, overflow: "hidden" }}>
                <View style={{ position: "absolute", left: -i * HALF, width: GLYPH, height: BOX_HEIGHT, justifyContent: "center" }}>
                  <Ionicons name="footsteps" size={GLYPH} color={NUDGE_FILL} />
                </View>
                <Animated.View style={{
                  position: "absolute", left: -i * HALF, width: GLYPH, height: BOX_HEIGHT, justifyContent: "center",
                  opacity: progress.interpolate({ inputRange: at, outputRange: shine }),
                }}>
                  <Ionicons name="footsteps" size={GLYPH} color="#D99453" />
                </Animated.View>
              </View>
            </Animated.View>
          ))}
        </View>
      ) : <Ionicons name="footsteps" size={GLYPH} color={NUDGE_FILL} />}
    </View>
  );
}

export function PrayerCheckInIcon({ play = false }: { play?: boolean }) {
  const progress = useIconMotion("prayer", play);
  return (
    <View
      aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      className="items-center justify-center"
      style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: ICON_COLORS.rose }}
    >
      <Animated.View testID={play ? "prayer-heartbeat-playing" : undefined} style={{ transform: [{ scale: progress.interpolate({
        inputRange: [0, 0.16, 0.32, 0.49, 0.71, 1],
        outputRange: [1, 1.2, 1, 1.13, 1, 1],
      }) }] }}>
        <Ionicons name="heart" size={15} color="#FFFFFF" />
      </Animated.View>
    </View>
  );
}
