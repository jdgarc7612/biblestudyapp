import { Asset } from "expo-asset";

import { Literata_400Regular } from "@expo-google-fonts/literata/400Regular";
import { Literata_400Regular_Italic } from "@expo-google-fonts/literata/400Regular_Italic";
import { Literata_600SemiBold } from "@expo-google-fonts/literata/600SemiBold";

export const MAX_FONT_WAIT_MS = 1500;

const FACES: { file: number; weight: number; style: "normal" | "italic" }[] = [
  { file: Literata_400Regular, weight: 400, style: "normal" },
  { file: Literata_400Regular_Italic, weight: 400, style: "italic" },
  { file: Literata_600SemiBold, weight: 600, style: "normal" },
];

/**
 * Registers Literata as one "Literata" family with its real regular, italic and semibold faces, so
 * the browser uses the semibold for bold headings instead of faking it. The browser fetches a face
 * only when a page uses it, and shows Georgia until it arrives (font-display: swap).
 */
function registerLiterata() {
  if (typeof document === "undefined" || document.getElementById("omeora-literata")) return;
  try {
    const css = FACES.map(
      (f) =>
        `@font-face{font-family:"Literata";src:url("${Asset.fromModule(f.file).uri}") format("truetype");` +
        `font-weight:${f.weight};font-style:${f.style};font-display:swap}`
    ).join("\n");
    const style = document.createElement("style");
    style.id = "omeora-literata";
    style.textContent = css;
    document.head.appendChild(style);
  } catch {
    // Without it, text stays in Georgia.
  }
}

registerLiterata();

/** On the web nothing waits for the font: text shows in Georgia and swaps to Literata. */
export function useAppFonts(): boolean {
  return true;
}
