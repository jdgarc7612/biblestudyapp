import { colorScheme } from "nativewind";
import { useEffect } from "react";

import { useAppStore } from "../store/useAppStore";

/** Tells the styling (dark: classes) which look to use: the choice, or the phone's for Auto. */
export function useAppearanceSync() {
  const appearance = useAppStore((state) => state.appearance);
  useEffect(() => {
    colorScheme.set(appearance);
  }, [appearance]);
}
