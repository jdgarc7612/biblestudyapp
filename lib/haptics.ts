import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

import { useAppStore } from "../store/useAppStore";
import { pulseIfOn } from "./first-letter";

const enabled = () => useAppStore.getState().hapticOnMistake;

/** One short pulse for a wrong answer, unless "Vibrate on mistakes" is off. Never throws. */
export function errorHaptic() {
  pulseIfOn(enabled(), () => {
    if (Platform.OS === "web") {
      // iPhone Safari has no vibration; Android browsers do.
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(20);
      return;
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  });
}

/** The grade buttons' tap, under the same setting (phones only). */
export function gradeHaptic(again: boolean) {
  if (Platform.OS === "web") return;
  pulseIfOn(enabled(), () => {
    void Haptics.impactAsync(again ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  });
}
