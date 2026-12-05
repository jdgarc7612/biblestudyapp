import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { LayoutAnimation, Platform, Pressable, Text, UIManager, View } from "react-native";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const EARTH = "#C19A6B";

/**
 * Why the app suggests or includes something, folded away until someone wants it. Reasons are
 * nice to have, not something everyone needs on every visit, so they cost one small line until
 * tapped. Use it for "why we chose this", never for steps someone needs to follow.
 */
export function WhyNote({
  label = "Why this?",
  children,
  divider = false,
  className = "",
}: {
  /** The question on the closed line, e.g. "Why these three?". */
  label?: string;
  children: string;
  /** A hairline above it, for the foot of a card. */
  divider?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const toggle = () => {
    LayoutAnimation.configureNext(LayoutAnimation.create(180, "easeInEaseOut", "opacity"));
    setOpen((o) => !o);
  };
  return (
    <View className={`${divider ? "mt-3 pt-2.5 border-t border-brand-blue/15" : ""} ${className}`}>
      <Pressable
        onPress={toggle}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={open ? `${label} Hide the reason` : label}
        className="flex-row items-center self-start py-0.5 active:opacity-60"
      >
        <Ionicons name="information-circle-outline" size={14} color={EARTH} />
        <Text className="text-xs font-semibold text-brand-earth ml-1">{label}</Text>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={12} color={EARTH} style={{ marginLeft: 3 }} />
      </Pressable>
      {open ? (
        <Text className="text-xs leading-[17px] text-gray-500 dark:text-gray-400 mt-1.5">{children}</Text>
      ) : null}
    </View>
  );
}
