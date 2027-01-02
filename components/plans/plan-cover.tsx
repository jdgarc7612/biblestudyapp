import { Image } from "expo-image";
import type { ReactNode } from "react";
import { Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { serifFont } from "../../constants/fonts";
import { planCover, planCoverLabel } from "../../lib/plan-covers";
import { studyLayout } from "../../lib/study-layout";
import type { StudyPlan } from "../../lib/plans";

const EARTH = "#C19A6B";
const EDITORIAL_SCRIM = require("../../assets/study-covers/editorial-title-scrim.png");
const SCRIM = require("../../assets/study-covers/scrim.png");

/** A study's illustrated cover, cropped to fill its box. Falls back to the study's icon. */
export function PlanCover({
  plan,
  style,
  rounded = 16,
}: {
  plan: StudyPlan;
  style?: StyleProp<ViewStyle>;
  rounded?: number;
}) {
  const source = planCover(plan.id);
  return (
    <View
      style={[{ borderRadius: rounded, overflow: "hidden", backgroundColor: "#1B2335" }, style]}
      accessible={!!source}
      accessibilityRole={source ? "image" : undefined}
      accessibilityLabel={source ? planCoverLabel(plan.id) : undefined}
    >
      {source ? (
        <Image source={source} contentFit="cover" transition={200} style={{ width: "100%", height: "100%" }} />
      ) : (
        <View className="flex-1 items-center justify-center bg-brand-earth/15">
          <Ionicons name={plan.icon} size={28} color={EARTH} />
        </View>
      )}
    </View>
  );
}

/** The wide cover with the title set over it, for the study you're following and the info page. */
export function PlanHero({
  plan,
  eyebrow,
  children,
  titleSize = 27,
  studyScreen = false,
}: {
  plan: StudyPlan;
  /** Small caps line over the title, like "7-DAY STUDY". */
  eyebrow: string;
  /** Anything to show under the title inside the cover, like a progress bar. */
  children?: ReactNode;
  titleSize?: number;
  /** Study screens keep the title readable outside the artwork at large system text sizes. */
  studyScreen?: boolean;
}) {
  const { width, fontScale } = useWindowDimensions();
  const editorial = plan.id === "rooted-together" && !children;
  const editorialSize = width < 360 ? 25 : 30;
  if (studyScreen && studyLayout(width, fontScale).coverTitleBelow) {
    return <View style={{ gap: 10 }}>
      <PlanCover plan={plan} style={{ aspectRatio: 16 / 9, width: "100%" }} rounded={18} />
      <Text className="text-xs font-semibold tracking-wide text-brand-earth">{eyebrow}</Text>
      <Text accessibilityRole="header" style={{ fontFamily: serifFont, fontSize: titleSize, lineHeight: titleSize * 1.3 }} className="text-gray-900 dark:text-white">{plan.title}</Text>
      {children}
    </View>;
  }
  return (
    <View style={{ aspectRatio: 16 / 9, borderRadius: 18, overflow: "hidden" }}>
      <PlanCover plan={plan} rounded={0} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
      <Image
        source={SCRIM}
        contentFit="fill"
        style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "65%" }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
      {editorial && <Image source={EDITORIAL_SCRIM} contentFit="fill" style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />}
      {editorial ? (
        <View style={{ position: "absolute", left: 15, right: 15, bottom: 11, gap: 5, alignItems: "center" }}>
          <Text style={{ fontFamily: serifFont, fontSize: editorialSize, lineHeight: editorialSize * 1.16, letterSpacing: 0.15, color: "#FBF1DB", textAlign: "center", textShadowColor: "rgba(0,0,0,0.6)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 }} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">{plan.title}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 9.5, lineHeight: 14, fontWeight: "600", letterSpacing: 1.45, color: "#D9BA8F", textAlign: "center" }}>{eyebrow}</Text>
        </View>
      ) : <View style={{ position: "absolute", left: 18, right: 18, bottom: 16, gap: 4 }}>
        <Text style={{ fontSize: 11, fontWeight: "600", letterSpacing: 2, color: "#F8E7C4" }}>{eyebrow}</Text>
        <Text
          style={{ fontFamily: serifFont, fontSize: titleSize, lineHeight: titleSize * 1.12, color: "#FBF6EC" }}
          numberOfLines={2}
          accessibilityRole="header"
        >
          {plan.title}
        </Text>
        {children}
      </View>}
    </View>
  );
}
