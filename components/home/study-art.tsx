import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";

import { useColorScheme } from "../../hooks/use-color-scheme";
import { planCover } from "../../lib/plan-covers";

const FEATHER = require("../../assets/study-covers/home-feather.png");

/** A cropped hint of the study cover, behind the text without taking up layout space. */
export function HomeStudyArt({ studyId }: { studyId: string }) {
  const dark = useColorScheme() === "dark";
  const source = planCover(studyId);
  if (!source) return null;

  return (
    <View
      testID="home-study-art"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      style={styles.crop}
    >
      <Image source={source} contentFit="cover" style={[styles.fill, { opacity: dark ? 0.31 : 0.19 }]} />
      <Image source={FEATHER} contentFit="fill" tintColor={dark ? "#1C2433" : "#F4F5F7"} style={styles.fill} />
    </View>
  );
}

const styles = StyleSheet.create({
  crop: {
    position: "absolute",
    top: 40,
    right: 0,
    width: "46%",
    maxWidth: 182,
    height: 91,
  },
  fill: { width: "100%", height: "100%", position: "absolute" },
});
