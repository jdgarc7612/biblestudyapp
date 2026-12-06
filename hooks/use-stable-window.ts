import { useState } from "react";
import { Platform, useWindowDimensions } from "react-native";

import { isKeyboardResize } from "../lib/duo";

/**
 * The window size, ignoring the keyboard on the web. A keyboard-only shrink must not reach the
 * Duo layout (lib/duo.ts): that rebuilds the Read screen and the note field loses focus.
 * Native iOS doesn't resize the window for the keyboard. Native Android does, and the screen
 * should use that shorter height, so this only holds the size steady on the web.
 */
export function useStableWindow(): { width: number; height: number } {
  const raw = useWindowDimensions();
  const [held, setHeld] = useState(raw);
  if (
    Platform.OS === "web" &&
    (held.width !== raw.width || held.height !== raw.height) &&
    !isKeyboardResize(held, raw)
  ) {
    setHeld(raw);
  }
  return Platform.OS === "web" ? held : raw;
}
