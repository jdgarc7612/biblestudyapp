import { useEffect, useState } from "react";
import type { TextStyle } from "react-native";
import * as Font from "expo-font";

import { Literata_400Regular } from "@expo-google-fonts/literata/400Regular";
import { Literata_600SemiBold } from "@expo-google-fonts/literata/600SemiBold";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { AtkinsonHyperlegibleNext_400Regular } from "@expo-google-fonts/atkinson-hyperlegible-next/400Regular";
import { AtkinsonHyperlegibleNext_600SemiBold } from "@expo-google-fonts/atkinson-hyperlegible-next/600SemiBold";

import { georgiaFont, serifFont } from "../constants/fonts";
import { getReadingFont } from "./reading-prefs";
import { useAppStore } from "../store/useAppStore";

/** Font files by family name. Each is fetched only when a reader picks that font. */
const FILES: Record<string, number> = {
  Literata_400Regular,
  Literata_600SemiBold,
  Inter_400Regular,
  Inter_600SemiBold,
  AtkinsonHyperlegibleNext_400Regular,
  AtkinsonHyperlegibleNext_600SemiBold,
};

const pending = new Map<string, Promise<void>>();

function load(family: string): Promise<void> {
  if (Font.isLoaded(family)) return Promise.resolve();
  let p = pending.get(family);
  if (!p) {
    p = Font.loadAsync({ [family]: FILES[family] }).catch(() => {
      // Offline or blocked: keep reading in the app serif and try again next time.
      pending.delete(family);
    });
    pending.set(family, p);
  }
  return p;
}

const GEORGIA_BOLD: TextStyle = { fontWeight: "700" };

/**
 * The Bible text font from Reader settings, ready to spread into a Text style. Until the chosen font
 * has downloaded (a moment, once), text shows in the app serif so nothing waits on it.
 */
export function useReadingFont(): { fontFamily: string; boldStyle: TextStyle; loading: boolean } {
  const font = getReadingFont(useAppStore((s) => s.readerFont));
  const boldStart = useAppStore((s) => s.readerBoldStart);
  const needed = [font.regular, boldStart ? font.bold : null].filter((f): f is string => !!f);
  const key = needed.join("|");
  // Readiness must be React state, not a forced redraw followed by an imperative
  // Font.isLoaded call in render. The React Compiler can memoize that external read
  // and leave already-mounted passages in the fallback even after the font loads.
  const [ready, setReady] = useState<{ key: string; families: string[] }>(() => ({
    key: "",
    families: [],
  }));

  useEffect(() => {
    let live = true;
    const families = key ? key.split("|") : [];
    Promise.all(families.map(load)).then(() => {
      if (live) setReady({ key, families: families.filter((f) => Font.isLoaded(f)) });
    });
    return () => {
      live = false;
    };
  }, [key]);

  const regularReady = !!font.regular && ready.families.includes(font.regular);
  const boldReady = !!font.bold && ready.families.includes(font.bold);
  return {
    // Georgia is on the device; any other font shows in the app's serif until it has loaded.
    fontFamily: !font.regular ? georgiaFont : regularReady ? font.regular : serifFont,
    // A separate SemiBold face, so the browser doesn't fake a heavier bold on top of it.
    boldStyle: regularReady && boldReady ? { fontFamily: font.bold!, fontWeight: "normal" } : GEORGIA_BOLD,
    loading: needed.length > 0 && ready.key !== key,
  };
}
