import { Platform } from "react-native";

/**
 * The app's one serif: Literata, loaded at startup (lib/app-fonts.ts), so every device shows the
 * same book face instead of whatever serif it happens to have. On the web it's registered as the
 * "Literata" family with its regular and semibold faces, so bold headings use the real semibold.
 */
export const serifFont = Platform.select({
  ios: "Literata_400Regular",
  android: "Literata_400Regular",
  default: "Literata, Georgia, serif",
});

/** Georgia, for readers who pick it in Reader settings. */
export const georgiaFont = Platform.select({
  ios: "Georgia",
  android: "serif",
  default: "Georgia, serif",
});

/**
 * Literata semibold, for editorial titles (a greeting, a card's title). A style object, because
 * native needs the semibold face by name while the web picks it by weight.
 */
export const serifTitle = Platform.select({
  ios: { fontFamily: "Literata_600SemiBold" },
  android: { fontFamily: "Literata_600SemiBold" },
  default: { fontFamily: "Literata, Georgia, serif", fontWeight: "600" as const },
});

/**
 * iPhone app only: a smaller run inside a paragraph (a verse number, a reference, a time) keeps the
 * paragraph's line height. A text-xs class brings its own 16pt line height, and iOS takes a whole
 * paragraph's line spacing from its first run, so a verse number at the start squeezed every line
 * of the passage. The web lays out inline text by itself, so it gets nothing.
 */
export const nativeLineHeight = (lineHeight: number) => (Platform.OS === "web" ? undefined : { lineHeight });
