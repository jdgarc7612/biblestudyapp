import type { ReactNode } from "react";
import { Pressable, type ViewStyle } from "react-native";

/**
 * One tab in the pill tab bar or the Duo rail. Its layout and highlight come from className, the
 * way every other button in the app is styled: in the iPhone app (NativeWind wraps Pressable
 * there) a Pressable styled only through `style` lost that style, so the tabs bunched up at the
 * left of the pill with no highlight. `style` is kept for values worked out at run time.
 */
export function TabButton({
  focused,
  dark,
  style,
  onPress,
  onLongPress,
  label,
  children,
}: {
  focused: boolean;
  dark: boolean;
  style?: ViewStyle;
  onPress: () => void;
  onLongPress: () => void;
  label: string;
  children: ReactNode;
}) {
  // Full class names written out so Tailwind keeps them.
  const highlight = focused ? (dark ? "bg-[#4A6FA533]" : "bg-[#4A6FA51A]") : "bg-transparent";
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={label}
      className={`flex-1 items-center justify-center rounded-full active:opacity-60 ${highlight}`}
      style={style}
    >
      {children}
    </Pressable>
  );
}
