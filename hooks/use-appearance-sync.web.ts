import { colorScheme } from "nativewind";
import { useEffect } from "react";

import { PAGE_BACKGROUND, resolveScheme } from "../lib/appearance";
import { useAppStore } from "../store/useAppStore";

/**
 * Tells the page which look to use. On the web the dark: classes follow a "dark" class on the
 * page (tailwind darkMode "class"), so Auto has to watch the browser's setting itself.
 * app/+html.tsx sets the same class before the app loads, so the page doesn't flash.
 */
export function useAppearanceSync() {
  const appearance = useAppStore((state) => state.appearance);
  useEffect(() => {
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    const apply = () => {
      const scheme = resolveScheme(appearance, media?.matches ? "dark" : "light");
      colorScheme.set(scheme);
      document.documentElement.style.colorScheme = scheme;
      document.documentElement.style.backgroundColor = PAGE_BACKGROUND[scheme];
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", PAGE_BACKGROUND[scheme]);
    };
    apply();
    if (appearance !== "system" || !media) return;
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [appearance]);
}
