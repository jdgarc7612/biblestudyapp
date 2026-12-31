import type { BottomTabBarProps } from "expo-router/js-tabs";
import { useState } from "react";
import { View, useWindowDimensions } from "react-native";

import type { DuoLayout } from "../lib/duo";
import { TabButton } from "./tab-button";

/** Points from the screen edge to the middle of the front screen's time, Control Center and camera. */
const FRONT_STATUS_CENTER = 48;

/**
 * The tabs for the iPhone Duo's status strip (lib/duo.ts): a slim upright pill of icons at the foot
 * of the strip, below the time and Wi-Fi, the way YouVersion and TikTok do it on the Duo (Josh,
 * Dec 31). The selected tab sits in a filled circle. Labels stay for VoiceOver.
 */
export function DuoTabRail({
  state,
  descriptors,
  emitter,
  navigateToTab,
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
  const pillWidth = Math.min(50, layout.railWidth - 12);
  const item = pillWidth - 10;
  // On the front screen, line the pill up under the time, Control Center and camera, which sit
  // about 48 points in from the edge, a little wider than the strip iOS reports (Josh, Dec 31;
  // YouVersion lines up the same way). The open screen keeps the pill centered in the strip.
  const edgeGap = layout.screen === "cover" ? Math.max(0, Math.min(layout.railWidth - pillWidth, FRONT_STATUS_CENTER - pillWidth / 2)) : null;
  const room = height - layout.railTop - layout.railBottom - 12;
  // Roomy spacing like the apps it follows, tightening only where the strip is short.
  const gap = Math.max(4, Math.min(14, Math.floor((room - 10 - item * routes.length) / Math.max(1, routes.length - 1))));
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
        paddingBottom: layout.railBottom,
        justifyContent: "flex-end",
        alignItems: edgeGap === null ? "center" : layout.tabs === "left" ? "flex-start" : "flex-end",
      }}
    >
      <View
        accessibilityRole="tablist"
        style={{
          width: pillWidth,
          ...(edgeGap === null ? {} : layout.tabs === "left" ? { marginLeft: edgeGap } : { marginRight: edgeGap }),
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
            const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigateToTab(route.key);
          };
          return (
            <TabButton
              key={route.key}
              onPress={onPress}
              onLongPress={() => emitter.emit({ type: "tabLongPress", target: route.key })}
              selected={focused}
              label={options.tabBarAccessibilityLabel ?? label}
              style={{
                width: item,
                height: item,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: item / 2,
                backgroundColor: focused ? (dark ? "#4A6FA54D" : "#4A6FA526") : "transparent",
              }}
            >
              {options.tabBarIcon?.({ focused, color, size: 22 })}
            </TabButton>
          );
        })}
      </View>
    </View>
  );
}
