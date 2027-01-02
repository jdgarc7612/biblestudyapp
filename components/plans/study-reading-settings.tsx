import { useState } from "react";
import { Pressable } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useColorScheme } from "../../hooks/use-color-scheme";
import { ReadingSettingsSheet } from "../read/reading-settings";

/** Same gear and preferences as Read, with chapter-only controls omitted. */
export function StudyReadingSettings() {
  const [open, setOpen] = useState(false);
  const dark = useColorScheme() === "dark";
  return <>
    <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel="Study reading settings"
      className="min-h-[44px] min-w-[44px] rounded-full items-center justify-center bg-gray-100 dark:bg-gray-800 active:opacity-70">
      <Ionicons name="settings-outline" size={22} color="#4A6FA5" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden />
    </Pressable>
    {open && <ReadingSettingsSheet scope="study" visible onClose={() => setOpen(false)} dark={dark} />}
  </>;
}
