import { useEffect, useState } from "react";
import * as Font from "expo-font";

import { Literata_400Regular } from "@expo-google-fonts/literata/400Regular";
import { Literata_600SemiBold } from "@expo-google-fonts/literata/600SemiBold";

/** How long the splash waits for Literata before the app opens anyway. */
export const MAX_FONT_WAIT_MS = 1500;

const FONTS = { Literata_400Regular, Literata_600SemiBold };

/**
 * Loads the app's serif (constants/fonts.ts) at startup. True once it has loaded, failed, or taken
 * longer than MAX_FONT_WAIT_MS, so a slow or offline start never keeps the app closed.
 */
export function useAppFonts(): boolean {
  const [ready, setReady] = useState(() => Object.keys(FONTS).every((f) => Font.isLoaded(f)));

  useEffect(() => {
    if (ready) return;
    let live = true;
    const done = () => {
      if (live) setReady(true);
    };
    const timer = setTimeout(done, MAX_FONT_WAIT_MS);
    Font.loadAsync(FONTS).then(done, done);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [ready]);

  return ready;
}
