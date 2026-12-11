import { useIsFocused } from "@react-navigation/native";
import { useEffect, useState } from "react";
import { AppState } from "react-native";

import { nextLearningReviewAt, type MemoryCard } from "../lib/memory";

/** Recheck the queue when the next short wait ends or the local day rolls over. */
export function useMemoryReviewClock(deck: MemoryCard[]): Date {
  const focused = useIsFocused();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!focused) return;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      if (AppState.currentState === "background" || AppState.currentState === "inactive") return;
      const at = new Date();
      const midnight = new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1).getTime();
      const next = Math.min(midnight, nextLearningReviewAt(deck, at) ?? midnight);
      setNow(at);
      timer = setTimeout(refresh, Math.max(1, next - at.getTime()));
    };
    refresh();
    const appState = AppState.addEventListener("change", refresh);
    return () => {
      clearTimeout(timer);
      appState?.remove();
    };
  }, [deck, focused]);
  return now;
}
