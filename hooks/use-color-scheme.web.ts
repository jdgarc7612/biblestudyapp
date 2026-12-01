import { useEffect, useState } from "react";
import { useColorScheme as useSystemColorScheme } from "react-native";

import { resolveScheme, type Scheme } from "../lib/appearance";
import { useAppStore } from "../store/useAppStore";

/**
 * The app's look: the Appearance choice (lib/appearance.ts), or the browser's for Auto.
 * The page is rendered ahead of time, so the first render can't know the browser's setting.
 */
export function useColorScheme(): Scheme {
  const [hasHydrated, setHasHydrated] = useState(false);
  useEffect(() => {
    setHasHydrated(true);
  }, []);

  const system = useSystemColorScheme();
  const appearance = useAppStore((state) => state.appearance);
  return resolveScheme(appearance, hasHydrated ? system : "light");
}
