import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { useEffect, useRef } from "react";
import { Animated, Platform, Pressable, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PILL_HEIGHT, PILL_TOP_GAP, pillAreaHeight, pillBottomGap, useReaderChrome } from "../lib/reader-chrome";

const NATIVE = Platform.OS !== "web";

/**
 * The tabs as a floating pill at the bottom of the screen. On most screens it keeps its own row,
 * so nothing slides under it. In the chapter reader it floats over the text and slides away while
 * you scroll down to read, coming back when you scroll up (lib/reader-chrome.ts).
 */
export function PillTabBar({
  state,
  descriptors,
  navigation,
  dark,
  colors,
  hidden = [],
}: BottomTabBarProps & {
  dark: boolean;
  colors: { active: string; inactive: string };
  /** Tabs turned off in the tab bar settings (lib/tab-bar.ts). */
  hidden?: string[];
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const overlay = useReaderChrome((s) => s.overlay);
  const away = useReaderChrome((s) => s.overlay && s.hidden);
  const drop = pillAreaHeight(insets.bottom) + 16;
  const shift = useRef(new Animated.Value(away ? drop : 0)).current;
  const opacity = useRef(new Animated.Value(away ? 0 : 1)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(shift, { toValue: away ? drop : 0, duration: 220, useNativeDriver: NATIVE }),
      Animated.timing(opacity, { toValue: away ? 0 : 1, duration: 200, useNativeDriver: NATIVE }),
    ]).start();
  }, [away, drop, shift, opacity]);

  const routes = state.routes.filter((r) => !hidden.includes(r.name));
  const pillWidth = Math.min(width - 32, routes.length * 92);

  return (
    <View
      pointerEvents="box-none"
      style={
        overlay
          ? { position: "absolute", left: 0, right: 0, bottom: 0 }
          : { backgroundColor: dark ? "#111827" : "#FFFFFF" }
      }
    >
      <Animated.View
        accessibilityRole="tablist"
        pointerEvents={away ? "none" : "auto"}
        accessibilityElementsHidden={away}
        importantForAccessibility={away ? "no-hide-descendants" : "auto"}
        style={{
          alignSelf: "center",
          width: pillWidth,
          height: PILL_HEIGHT,
          marginTop: PILL_TOP_GAP,
          marginBottom: pillBottomGap(insets.bottom),
          borderRadius: PILL_HEIGHT / 2,
          padding: 5,
          flexDirection: "row",
          gap: 2,
          backgroundColor: dark ? "rgba(31,41,55,0.96)" : "rgba(255,255,255,0.97)",
          borderWidth: 1,
          borderColor: dark ? "#2D3748" : "#E5E7EB",
          shadowColor: "#000",
          shadowOpacity: dark ? 0.4 : 0.12,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 8 },
          elevation: 10,
          opacity,
          transform: [{ translateY: shift }],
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
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: (PILL_HEIGHT - 10) / 2,
                opacity: pressed ? 0.6 : 1,
                backgroundColor: focused ? (dark ? "#4A6FA533" : "#4A6FA51A") : "transparent",
              })}
            >
              {options.tabBarIcon?.({ focused, color, size: 22 })}
              <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ color, fontSize: 11, fontWeight: "600", marginTop: 3 }}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </Animated.View>
    </View>
  );
}
