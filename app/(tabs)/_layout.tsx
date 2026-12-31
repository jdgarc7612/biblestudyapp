import { Label } from "expo-router/react-navigation";
import { Tabs } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Platform, type ColorValue } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DuoTabRail } from "../../components/duo-tab-rail";
import { PillTabBar } from "../../components/pill-tab-bar";
import { AI_PURPLE } from "../../constants/ai";
import { GROW_TAB } from "../../constants/nav";
import { markTabPress } from "../../hooks/use-back";
import { useColorScheme } from "../../hooks/use-color-scheme";
import { useDuo } from "../../hooks/use-duo";
import { MIDDLE_TABS } from "../../lib/tab-bar";
import { useAppStore } from "../../store/useAppStore";

const COLORS = {
  active: "#4A6FA5", // soft blue
  inactive: "#9CA3AF",
};

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  // The tabs float in a pill at the bottom (components/pill-tab-bar.tsx). On the iPhone Duo, where
  // the status strip can hold them, the same pill stands upright in the strip (lib/duo.ts).
  const duo = useDuo();
  const rail = duo && duo.tabs !== "bottom" ? duo : null;
  // The front screen turned sideways keeps its tabs along the bottom, so the screens themselves
  // stay out of the status strip at the side (time, battery and camera).
  const insets = useSafeAreaInsets();
  const sideStrip = duo?.screen === "cover" && duo.landscape
    ? { paddingLeft: insets.left >= 40 ? insets.left : 0, paddingRight: insets.right >= 40 ? insets.right : 0 }
    : null;
  // The tabs between Home and Profile are the ones you picked (app/tab-bar.tsx). A tab you turned
  // off still opens from a link; it just leaves the bar.
  const picked = useAppStore((s) => s.tabBar);
  const hidden: string[] = MIDDLE_TABS.filter((t) => !picked.includes(t));
  const shown = (name: string) => (hidden.includes(name) ? { href: null } : {});

  return (
    <Tabs
      tabBar={(props) =>
        rail ? <DuoTabRail {...props} layout={rail} dark={isDark} colors={COLORS} hidden={hidden} /> : (
          <PillTabBar {...props} dark={isDark} colors={COLORS} hidden={hidden} />
        )
      }
      // Choosing a tab starts a fresh way back; following a link adds to it (hooks/use-back.ts).
      screenListeners={{ tabPress: markTabPress }}
      screenOptions={{
        headerShown: false,
        ...(sideStrip ? { sceneStyle: { ...sideStrip, backgroundColor: isDark ? "#111827" : "#FFFFFF" } } : {}),
        tabBarPosition: rail ? rail.tabs : "bottom",
        tabBarActiveTintColor: COLORS.active,
        tabBarInactiveTintColor: COLORS.inactive,
        tabBarStyle: {
          backgroundColor: isDark ? "#111827" : "#FFFFFF",
          borderTopColor: isDark ? "#1F2937" : "#E5E7EB",
          borderTopWidth: 1,
          // Phones need room for the home indicator. On the web a fixed height squeezed the
          // labels until they were cut off, so there the bar sizes itself.
          ...(Platform.OS === "web" ? { height: 72, paddingBottom: 10 } : { height: 84, paddingBottom: 28 }),
          paddingTop: 8,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: "600",
        },
        // Large system text sizes: iPhone keeps tab labels fixed and shows them in its large content
        // viewer on a long press; on Android they grow, so cap them before they break the bar.
        ...(Platform.OS === "android"
          ? {
              tabBarLabel: ({ color, children }: { color: ColorValue; children: string }) => (
                <Label tintColor={color as string} maxFontSizeMultiplier={1.3} style={{ fontSize: 12, fontWeight: "600" }}>
                  {children}
                </Label>
              ),
            }
          : null),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home" size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="read"
        options={{
          ...shown("read"),
          title: "Read",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="book" size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="study"
        options={{
          ...shown("study"),
          title: GROW_TAB,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="leaf" size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="ai"
        options={{
          ...shown("ai"),
          title: "Ask Ora",
          // Gray like the other tabs until selected, then AI purple.
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name="sparkles" size={size} color={focused ? AI_PURPLE : (color as string)} />
          ),
        }}
      />
      <Tabs.Screen
        name="circles"
        options={{
          ...shown("circles"),
          title: "Circles",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="people" size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person" size={size} color={color as string} />
          ),
        }}
      />
    </Tabs>
  );
}