import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useRef } from "react";
import { Animated, Platform, Pressable } from "react-native";

const NATIVE = Platform.OS !== "web";

/**
 * A small round play button centered at the bottom of the chapter, above the previous and next
 * row. It fades down while the reader is scrolling down, and back when `visible` is true again.
 */
export function ListenFab({
  visible,
  label,
  onPress,
  color,
  background,
}: {
  visible: boolean;
  label: string;
  onPress: () => void;
  color: string;
  background: string;
}) {
  const opacity = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const shift = useRef(new Animated.Value(visible ? 0 : 14)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: visible ? 1 : 0, duration: 180, useNativeDriver: NATIVE }),
      Animated.timing(shift, { toValue: visible ? 0 : 14, duration: 180, useNativeDriver: NATIVE }),
    ]).start();
  }, [visible, opacity, shift]);

  return (
    <Animated.View
      pointerEvents={visible ? "box-none" : "none"}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? "auto" : "no-hide-descendants"}
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 14,
        alignItems: "center",
        opacity,
        transform: [{ translateY: shift }],
      }}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        className="items-center justify-center active:opacity-80"
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          backgroundColor: background,
          shadowColor: "#000",
          shadowOpacity: 0.16,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 2 },
          elevation: 4,
        }}
      >
        <Ionicons name="play" size={20} color={color} style={{ marginLeft: 2 }} />
      </Pressable>
    </Animated.View>
  );
}
