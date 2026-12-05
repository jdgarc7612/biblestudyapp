/**
 * Light or dark: the whole app's look, picked in Profile or Reader settings (the gear in Read). Dark is the
 * default, and "Auto" follows the phone. This device only, since phones and computers differ.
 */

export type Appearance = "dark" | "light" | "system";
export type Scheme = "dark" | "light";

export const DEFAULT_APPEARANCE: Appearance = "dark";

export const APPEARANCE_OPTIONS: { id: Appearance; label: string; icon: "moon" | "sunny" | "phone-portrait-outline" }[] = [
  { id: "dark", label: "Dark", icon: "moon" },
  { id: "light", label: "Light", icon: "sunny" },
  { id: "system", label: "Auto", icon: "phone-portrait-outline" },
];

export function normalizeAppearance(value: unknown): Appearance {
  return value === "light" || value === "dark" || value === "system" ? value : DEFAULT_APPEARANCE;
}

/** The look to paint: the choice, or the phone's own setting for Auto. */
export function resolveScheme(appearance: Appearance, system: string | null | undefined): Scheme {
  if (appearance === "system") return system === "dark" ? "dark" : "light";
  return appearance;
}

/** Page and browser-bar color for each look (matches bg-white / dark:bg-gray-900). */
export const PAGE_BACKGROUND: Record<Scheme, string> = { dark: "#111827", light: "#FFFFFF" };

/** The store key the web page reads before the app loads, so it opens in the right look. */
export const STORAGE_KEY = "biblestudyapp-storage";
