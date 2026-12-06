import { Image } from "react-native";

import { useColorScheme } from "../../hooks/use-color-scheme";

/**
 * Omeora's mark for Ask AI: the logo's own stylized O, with the flame in the AI purple instead of
 * the brand's earth. The art is the logo mark recolored (assets/images/omeora-mark-ai-*.png), in a
 * light and a dark version like the mark itself.
 */
export function LampMark({ size = 60 }: { size?: number }) {
  const dark = useColorScheme() === "dark";
  return (
    <Image
      source={dark ? require("../../assets/images/omeora-mark-ai-dark.png") : require("../../assets/images/omeora-mark-ai-light.png")}
      accessibilityRole="image"
      accessibilityLabel="Omeora"
      resizeMode="contain"
      style={{ width: size, height: size, marginLeft: -Math.round(size * 0.1) }}
    />
  );
}
