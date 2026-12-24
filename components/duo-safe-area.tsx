import type { ReactNode } from "react";
import { useMemo } from "react";
import { Dimensions } from "react-native";
import { SafeAreaInsetsContext, useSafeAreaInsets } from "react-native-safe-area-context";

import { duoInsets, duoLayout } from "../lib/duo";
import { useStableWindow } from "../hooks/use-stable-window";

/**
 * iPhone Duo only: hands every screen the insets it should pad by (lib/duo.ts, duoInsets), so the
 * inner screen open sideways has no empty band at the top when the tabs sit in the status strip.
 * On every other phone the insets pass through unchanged.
 */
export function DuoSafeArea({ children }: { children: ReactNode }) {
  const raw = useSafeAreaInsets();
  const win = useStableWindow();
  const screen = Dimensions.get("screen");
  const insets = useMemo(
    () => duoInsets(duoLayout({ width: screen.width, height: screen.height, scale: screen.scale }, win, raw), raw),
    [screen.width, screen.height, screen.scale, win, raw],
  );
  // Always the same tree, so turning the phone never remounts the app.
  return <SafeAreaInsetsContext.Provider value={insets}>{children}</SafeAreaInsetsContext.Provider>;
}
