import { useEffect, useMemo } from "react";
import { Dimensions, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { duoLayout, type DuoLayout } from "../lib/duo";
import { useStableWindow } from "./use-stable-window";

/**
 * The iPhone Duo layout for the current screen and posture (lib/duo.ts), or null on every other
 * phone. Updates live as the Duo is opened, closed or turned. The keyboard does not count as a
 * turn (hooks/use-stable-window.ts).
 */
export function useDuo(): DuoLayout | null {
  const win = useStableWindow();
  const insets = useSafeAreaInsets();
  const screen = Dimensions.get("screen");
  const layout = useMemo(
    () => duoLayout({ width: screen.width, height: screen.height, scale: screen.scale }, win, insets),
    [screen.width, screen.height, screen.scale, win, insets],
  );

  // Lets the page's CSS keep sheets out of the strip the rail sits in (DUO_HEAD_STYLE).
  const rail = layout && layout.tabs !== "bottom" ? layout.tabs : null;
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const root = document.documentElement;
    if (rail) root.setAttribute("data-duo-rail", rail);
    else root.removeAttribute("data-duo-rail");
  }, [rail]);

  return layout;
}
