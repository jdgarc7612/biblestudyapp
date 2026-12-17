import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { Pressable, Text, View } from "react-native";

import type { DuoLayout } from "../lib/duo";

/**
 * The tab bar as a column down the side, for the iPhone Duo (lib/duo.ts). It fills the strip
 * beside the front screen (below the time and Wi-Fi), and the same strip when the Duo is open
 * and sideways. Same tabs, icons and colors as the bottom bar.
 */
export function DuoTabRail({
  state,
  descriptors,
  navigation,
  layout,
  dark,
  colors,
  hidden = [],
}: BottomTabBarProps & {
  layout: DuoLayout;
  dark: boolean;
  colors: { active: string; inactive: string };
  /** Tabs turned off in the tab bar settings (lib/tab-bar.ts). */
  hidden?: string[];
}) {
  const edge = layout.tabs === "left" ? { borderRightWidth: 1 } : { borderLeftWidth: 1 };
  return (
    <View
      accessibilityRole="tablist"
      style={{
        width: layout.railWidth,
        backgroundColor: dark ? "#111827" : "#FFFFFF",
        borderColor: dark ? "#1F2937" : "#E5E7EB",
        ...edge,
        paddingTop: layout.railTop,
        paddingBottom: 12,
        justifyContent: "space-evenly",
        alignItems: "center",
      }}
    >
      {state.routes.map((route, index) => {
        if (hidden.includes(route.name)) return null;
        const { options } = descriptors[route.key];
        const focused = state.index === index;
        const color = focused ? colors.active : colors.inactive;
        const label = typeof options.title === "string" ? options.title : route.name;
        const onPress = () => {
          const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
        };
        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
            hitSlop={4}
            style={({ pressed }) => ({
              alignItems: "center",
              justifyContent: "center",
              width: layout.railWidth - 8,
              paddingVertical: 8,
              borderRadius: 16,
              opacity: pressed ? 0.6 : 1,
              backgroundColor: focused ? (dark ? "#4A6FA526" : "#4A6FA514") : "transparent",
            })}
          >
            {options.tabBarIcon?.({ focused, color, size: 24 })}
            <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ color, fontSize: 11, fontWeight: "600", marginTop: 4 }}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
