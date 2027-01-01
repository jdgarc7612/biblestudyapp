import type { ReactNode } from "react";
import { useMemo } from "react";
import { Dimensions, Platform } from "react-native";
import { SafeAreaInsetsContext, SafeAreaProvider, useSafeAreaInsets, type Metrics } from "react-native-safe-area-context";

import { duoInsets, duoLayout } from "../lib/duo";
import { useStableWindow } from "../hooks/use-stable-window";

/**
 * iPhone Duo only: hands every screen the insets it should pad by (lib/duo.ts, duoInsets), so the
 * inner screen open sideways has no empty band at the top when the tabs sit in the status strip.
 * On every other phone the insets pass through unchanged.
 */
export function DuoSafeArea({ children }: { children: ReactNode }) {
  // Expo Router 58's web provider always reports zero insets, so on the web the Duo never saw its
  // status strip: the tabs fell back to the bottom and pages ran under the time (Josh, Dec 31).
  // The library's own provider measures the real ones again, as before the upgrade. It starts at
  // zero, as the exported page was drawn, then updates once the browser reports the insets.
  if (Platform.OS === "web") {
    return (
      <SafeAreaProvider style={{ flex: 1 }} initialMetrics={ZERO_METRICS}>
        <DuoInsets>{children}</DuoInsets>
      </SafeAreaProvider>
    );
  }
  return <DuoInsets>{children}</DuoInsets>;
}

const ZERO_METRICS: Metrics = { frame: { x: 0, y: 0, width: 0, height: 0 }, insets: { top: 0, right: 0, bottom: 0, left: 0 } };

function DuoInsets({ children }: { children: ReactNode }) {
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
