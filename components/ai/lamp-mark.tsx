import { View } from "react-native";

import { AI_PURPLE } from "../../constants/ai";
import { useColorScheme } from "../../hooks/use-color-scheme";

/** A flame: a drop with its point up, `w` wide, its round bottom centered `cy` from the top. */
function Flame({ w, cy, color, unit }: { w: number; cy: number; color: string; unit: number }) {
  const side = w * unit;
  return (
    <View
      style={{
        position: "absolute",
        left: 32 * unit - side / 2,
        top: cy * unit - side / 2,
        width: side,
        height: side,
        transform: [{ scaleY: 1.3 }, { translateY: -side * 0.06 }],
      }}
    >
      <View
        style={{
          width: side,
          height: side,
          backgroundColor: color,
          borderRadius: side / 2,
          borderTopLeftRadius: 0,
          transform: [{ rotate: "45deg" }],
        }}
      />
    </View>
  );
}

/**
 * Omeora's lamp, for Ask AI: the brand's ring in ink, with the flame in the AI purple. Drawn from
 * views on the phone apps; lamp-mark.web.tsx draws the same shape as SVG on the web.
 */
export function LampMark({ size = 60 }: { size?: number }) {
  const ink = useColorScheme() === "dark" ? "#E5E7EB" : "#1F2937";
  const unit = size / 64;
  const ring = 49 * unit;
  return (
    <View style={{ width: size, height: size }} accessible accessibilityRole="image" accessibilityLabel="Omeora lamp">
      <View
        style={{
          position: "absolute",
          left: 32 * unit - ring / 2,
          top: 32 * unit - ring / 2,
          width: ring,
          height: ring,
          borderRadius: ring / 2,
          borderWidth: 8 * unit,
          borderColor: ink,
          transform: [{ scaleY: 55 / 49 }],
        }}
      />
      <Flame w={19} cy={32} color={AI_PURPLE} unit={unit} />
      <Flame w={8.6} cy={35} color="#DDD3FE" unit={unit} />
    </View>
  );
}
