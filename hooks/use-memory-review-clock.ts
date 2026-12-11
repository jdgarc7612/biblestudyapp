import { useIsFocused } from "@react-navigation/native";
import { useEffect, useState } from "react";
import { AppState } from "react-native";

import { nextLearningReviewAt, type MemoryCard } from "../lib/memory";

/** Recheck the queue when the next short wait ends or the local day rolls over. */
export function useMemoryReviewClock(deck: MemoryCard[]): Date {
  const focused = useIsFocused();
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!focused) return;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      if (AppState.currentState === "background" || AppState.currentState === "inactive") return;
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
      const next = Math.min(midnight, nextLearningReviewAt(deck, now) ?? midnight);
      setTick((tick) => tick + 1);
      timer = setTimeout(refresh, Math.max(1, next - now.getTime()));
    };
    refresh();
    const appState = AppState.addEventListener("change", refresh);
    return () => {
      clearTimeout(timer);
      appState?.remove();
    };
  }, [deck, focused]);
  return new Date();
}
