import { Image, Text, View } from "react-native";
import { serifTitle } from "../../constants/fonts";
import { useColorScheme } from "../../hooks/use-color-scheme";

/** The lockup's art is 486 x 168, three times its size on screen. */
const ORA_ASPECT = 486 / 168;

/**
 * Ora's name at the top of the Ask Ora screen: a small "Ask" in the app's serif above "ora", the
 * last three letters of the Omeora wordmark (assets/images/omeora-ora-*.png), with the flame in
 * the AI purple. "ora" stays lowercase like the wordmark; everywhere else the name is "Ora".
 */
export function OraLockup({ height = 44 }: { height?: number }) {
  const dark = useColorScheme() === "dark";
  return (
    <View className="items-center" accessible accessibilityRole="header" accessibilityLabel="Ask Ora">
      <Text style={serifTitle} className="text-[19px] leading-6 text-gray-500 dark:text-gray-400 mb-1">
        Ask
      </Text>
      <Image
        source={dark ? require("../../assets/images/omeora-ora-dark.png") : require("../../assets/images/omeora-ora-light.png")}
        resizeMode="contain"
        style={{ height, width: Math.round(height * ORA_ASPECT) }}
      />
    </View>
  );
}
