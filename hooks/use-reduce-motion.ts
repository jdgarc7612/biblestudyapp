import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

/** Whether the system's Reduce Motion setting is on, kept up to date. */
export function useReduceMotion(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then(
      (enabled) => {
        if (live) setOn(enabled);
      },
      () => {}
    );
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setOn);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return on;
}
