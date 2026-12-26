import { useState, type ReactNode } from "react";
import { Pressable, type ViewStyle } from "react-native";

/**
 * One tab in the pill tab bar or the Duo rail. Its style is a plain object, never a function of
 * `pressed`: in the iPhone app (NativeWind wraps Pressable there) a style function was dropped, so
 * the tabs lost their flex and highlight and bunched up at the left of the pill. The pressed fade
 * comes from onPressIn/onPressOut instead.
 */
export function TabButton({
  style,
  onPress,
  onLongPress,
  selected,
  label,
  children,
}: {
  style: ViewStyle;
  onPress: () => void;
  onLongPress: () => void;
  selected: boolean;
  label: string;
  children: ReactNode;
}) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      style={{ ...style, opacity: pressed ? 0.6 : 1 }}
    >
      {children}
    </Pressable>
  );
}
