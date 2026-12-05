import { Image } from "expo-image";
import type { ReactNode } from "react";
import { Text, View, type StyleProp, type ViewStyle } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { serifFont } from "../../constants/fonts";
import { planCover, planCoverLabel } from "../../lib/plan-covers";
import type { StudyPlan } from "../../lib/plans";

const EARTH = "#C19A6B";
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
}: {
  plan: StudyPlan;
  /** Small caps line over the title, like "7-DAY STUDY". */
  eyebrow: string;
  /** Anything to show under the title inside the cover, like a progress bar. */
  children?: ReactNode;
  titleSize?: number;
}) {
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
      <View style={{ position: "absolute", left: 18, right: 18, bottom: 16, gap: 4 }}>
        <Text style={{ fontSize: 11, fontWeight: "600", letterSpacing: 2, color: "#F8E7C4" }}>{eyebrow}</Text>
        <Text
          style={{ fontFamily: serifFont, fontSize: titleSize, lineHeight: titleSize * 1.12, color: "#FBF6EC" }}
          numberOfLines={2}
          accessibilityRole="header"
        >
          {plan.title}
        </Text>
        {children}
      </View>
    </View>
  );
}
