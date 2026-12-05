import { useColorScheme as useSystemColorScheme } from "react-native";

import { resolveScheme, type Scheme } from "../lib/appearance";
import { useAppStore } from "../store/useAppStore";

/** The app's look: the Appearance choice (lib/appearance.ts), or the phone's for Auto. */
export function useColorScheme(): Scheme {
  const system = useSystemColorScheme();
  const appearance = useAppStore((state) => state.appearance);
  return resolveScheme(appearance, system);
}
