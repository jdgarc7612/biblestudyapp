import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, Text, View } from "react-native";

import { APPEARANCE_OPTIONS } from "../lib/appearance";
import { useAppStore } from "../store/useAppStore";
import { useColorScheme } from "../hooks/use-color-scheme";

const BLUE = "#4A6FA5";

/** Dark / Light / Auto, as one segmented control. Used in Profile and Reader settings (the gear in Read). */
export function AppearancePicker() {
  const appearance = useAppStore((state) => state.appearance);
  const setAppearance = useAppStore((state) => state.setAppearance);
  const dark = useColorScheme() === "dark";

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Appearance"
      className="flex-row rounded-2xl bg-gray-100 dark:bg-gray-950 p-1"
      style={{ gap: 4 }}
    >
      {APPEARANCE_OPTIONS.map((option) => {
        const active = appearance === option.id;
        return (
          <Pressable
            key={option.id}
            onPress={() => setAppearance(option.id)}
            accessibilityRole="radio"
            accessibilityLabel={option.id === "system" ? "Auto, match this device" : option.label}
            accessibilityState={{ selected: active, checked: active }}
            className={`flex-1 flex-row items-center justify-center rounded-xl py-2.5 active:opacity-70 ${
              active ? "bg-white dark:bg-gray-700" : ""
            }`}
            style={
              active
                ? { shadowColor: "#000", shadowOpacity: dark ? 0 : 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } }
                : undefined
            }
          >
            <Ionicons name={option.icon} size={15} color={active ? BLUE : dark ? "#9CA3AF" : "#6B7280"} />
            <Text
              className={`text-sm font-semibold ml-1.5 ${
                active ? "text-gray-900 dark:text-white" : "text-gray-500 dark:text-gray-400"
              }`}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
