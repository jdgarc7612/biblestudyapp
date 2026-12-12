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
  { at: [0, 0.16, 0.29, 0.45, 1], lift: [0, -3.6, 0.45, 0, 0], lean: ["0deg", "-9deg", "3deg", "0deg", "0deg"], shine: [0, 0.3, 1, 0.72, 0] },
  { at: [0, 0.36, 0.53, 0.67, 0.83, 1], lift: [0, 0, -3.6, 0.45, 0, 0], lean: ["0deg", "0deg", "9deg", "-3deg", "0deg", "0deg"], shine: [0, 0, 0.3, 1, 0.72, 0] },
];

function IconHighlight({ kind, progress }: { kind: CheckInKind; progress: Animated.Value }) {
  const nudge = kind === "nudge";
  return <Animated.View style={{
    position: "absolute", top: 0, right: 0, bottom: 0, left: 0, borderRadius: nudge ? 14 : 8,
    borderWidth: 1, borderColor: nudge ? "#D99453" : "#FFE0EC",
    backgroundColor: nudge ? "#D9945333" : "#FFE0EC33",
    opacity: progress.interpolate({
      inputRange: [0, 0.14, 0.28, 0.39, 0.54, 0.70, 0.85, 1],
      outputRange: [0, 0.8, 0.9, 0.46, 0.8, 0.9, 0.32, 0],
    }),
  }} />;
}

/** Ionicons' bundled footsteps glyph has a clean vertical split between its two feet. */
export function NudgeCheckInIcon({ play = false }: { play?: boolean }) {
  const progress = useIconMotion("nudge", play);
  return (
    <View
      aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      className="h-7 w-7 rounded-full items-center justify-center bg-[#F5E3CA] dark:bg-[#493426]"
    >
      {play && <IconHighlight kind="nudge" progress={progress} />}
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
      {play && <IconHighlight kind="prayer" progress={progress} />}
      <Animated.View testID={play ? "prayer-heartbeat-playing" : undefined} style={{ transform: [{ scale: progress.interpolate({
        inputRange: [0, 0.16, 0.24, 0.39, 0.54, 0.63, 0.82, 1],
        outputRange: [1, 1.28, 1.28, 1, 1.20, 1.20, 1, 1],
      }) }] }}>
        <Ionicons name="heart" size={15} color="#FFFFFF" />
      </Animated.View>
    </View>
  );
}
