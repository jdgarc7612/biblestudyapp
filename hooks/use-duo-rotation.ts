import { useEffect } from "react";
import { Dimensions, Platform } from "react-native";
import * as ScreenOrientation from "expo-screen-orientation";

import { isDuoScreen } from "../lib/duo";

/**
 * In the iPhone and Android apps, only the iPhone Duo turns sideways, so its open and sideways
 * layouts (lib/duo.ts) can show. Every other phone stays upright, as before. The app starts
 * upright (initialOrientation in app.json) and the Duo is unlocked once it is recognized.
 * The web app is left alone: the browser decides there.
 */
export function useDuoRotation() {
  useEffect(() => {
    if (Platform.OS === "web") return;
    const apply = () => {
      const s = Dimensions.get("screen");
      const duo = isDuoScreen(s.width, s.height, s.scale);
      const change = duo
        ? ScreenOrientation.unlockAsync()
        : ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
      change.catch(() => {});
    };
    apply();
    // Opening or closing the Duo swaps screens; check again so it stays unlocked either way.
    const sub = Dimensions.addEventListener("change", apply);
    return () => sub.remove();
  }, []);
}
