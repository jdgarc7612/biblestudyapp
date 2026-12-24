import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { useState } from "react";
import { Pressable, Text, View, useWindowDimensions } from "react-native";

import type { DuoLayout } from "../lib/duo";

/**
 * The tabs for the iPhone Duo's status strip (lib/duo.ts): the same floating pill as the bottom
 * bar (components/pill-tab-bar.tsx), stood upright at the foot of the strip, below the time and
 * Wi-Fi. It looks the same on every screen: icons with their labels, a little tighter where the
 * strip is short.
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
  const { height: windowHeight } = useWindowDimensions();
  // The rail's own height, once laid out: the window can read short on the Duo's inner screen.
  const [measured, setMeasured] = useState(0);
  const height = measured || windowHeight;
  const routes = state.routes.filter((r) => !hidden.includes(r.name));
  const pillWidth = Math.min(68, layout.railWidth - 12);
  const room = height - layout.railTop - 28;
  const gap = 4;
  const itemHeight = Math.max(48, Math.min(58, Math.floor((room - 12 - gap * (routes.length - 1)) / routes.length)));
  return (
    <View
      onLayout={(e) => {
        const h = Math.round(e.nativeEvent.layout.height);
        setMeasured((prev) => (prev === h ? prev : h));
      }}
      style={{
        width: layout.railWidth,
        backgroundColor: dark ? "#111827" : "#FFFFFF",
        paddingTop: layout.railTop,
        paddingBottom: 16,
        justifyContent: "flex-end",
        alignItems: "center",
      }}
    >
      <View
        accessibilityRole="tablist"
        style={{
          width: pillWidth,
          borderRadius: pillWidth / 2,
          padding: 5,
          gap,
          backgroundColor: dark ? "rgba(31,41,55,0.96)" : "rgba(255,255,255,0.97)",
          borderWidth: 1,
          borderColor: dark ? "#2D3748" : "#E5E7EB",
          shadowColor: "#000",
          shadowOpacity: dark ? 0.4 : 0.12,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 6 },
          elevation: 8,
        }}
      >
        {routes.map((route) => {
          const index = state.routes.indexOf(route);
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
              style={({ pressed }) => ({
                height: itemHeight,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: (pillWidth - 10) / 2,
                opacity: pressed ? 0.6 : 1,
                backgroundColor: focused ? (dark ? "#4A6FA533" : "#4A6FA51A") : "transparent",
              })}
            >
              {options.tabBarIcon?.({ focused, color, size: 22 })}
              <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ color, fontSize: 10, fontWeight: "600", marginTop: 3 }}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
