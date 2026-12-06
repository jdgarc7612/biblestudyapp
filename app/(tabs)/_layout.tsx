import { BottomTabBar } from "@react-navigation/bottom-tabs";
import { Label } from "@react-navigation/elements";
import { Tabs } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Platform } from "react-native";

import { DuoTabRail } from "../../components/duo-tab-rail";
import { AI_PURPLE } from "../../constants/ai";
import { GROW_TAB } from "../../constants/nav";
import { markTabPress } from "../../hooks/use-back";
import { useColorScheme } from "../../hooks/use-color-scheme";
import { useDuo } from "../../hooks/use-duo";

const COLORS = {
  active: "#4A6FA5", // soft blue
  inactive: "#9CA3AF",
};

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  // iPhone Duo only: the tabs move into a column down the side (lib/duo.ts). Every other phone
  // keeps the bottom bar.
  const duo = useDuo();
  const rail = duo && duo.tabs !== "bottom" ? duo : null;

  return (
    <Tabs
      tabBar={(props) =>
        rail ? <DuoTabRail {...props} layout={rail} dark={isDark} colors={COLORS} /> : <BottomTabBar {...props} />
      }
      // Choosing a tab starts a fresh way back; following a link adds to it (hooks/use-back.ts).
      screenListeners={{ tabPress: markTabPress }}
      screenOptions={{
        headerShown: false,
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
              tabBarLabel: ({ color, children }: { color: string; children: string }) => (
                <Label tintColor={color} maxFontSizeMultiplier={1.3} style={{ fontSize: 12, fontWeight: "600" }}>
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
            <Ionicons name="home" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="read"
        options={{
          title: "Read",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="book" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="study"
        options={{
          title: GROW_TAB,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="leaf" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="ai"
        options={{
          title: "Ask Ora",
          // Gray like the other tabs until selected, then AI purple.
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name="sparkles" size={size} color={focused ? AI_PURPLE : color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}