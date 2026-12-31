import { useEffect } from "react";
import { Dimensions, Platform } from "react-native";
import * as ScreenOrientation from "expo-screen-orientation";

import { DUO_SCREEN, isDuoScreen } from "../lib/duo";

/**
 * In the iPhone and Android apps, only the iPhone Duo's inner screen turns sideways, so its open
 * sideways layouts (lib/duo.ts) can show. The front screen stays upright, as YouVersion and TikTok
 * do on the Duo (Josh, Dec 31), and so does every other phone. The app starts upright
 * (initialOrientation in app.json). The web app is left alone: the browser decides there.
 */
export function useDuoRotation() {
  useEffect(() => {
    if (Platform.OS === "web") return;
    const apply = () => {
      const s = Dimensions.get("screen");
      const w = Dimensions.get("window");
      const open = isDuoScreen(s.width, s.height, s.scale) && Math.max(s.width, s.height, w.width, w.height) > DUO_SCREEN.height + 8;
      const change = open
        ? ScreenOrientation.unlockAsync()
        : ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
      change.catch(() => {});
    };
    apply();
    // Opening or closing the Duo swaps screens: unlock when it opens, back to upright when it closes.
    const sub = Dimensions.addEventListener("change", apply);
    return () => sub.remove();
  }, []);
}
