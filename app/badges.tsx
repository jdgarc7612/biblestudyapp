import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "../components/safe-area-view";

import { BackButton } from "../components/back-button";
import { BadgeArt } from "../components/badges/badge-art";
import { BadgeCelebration } from "../components/badges/badge-celebrations";
import { Sheet } from "../components/friends/ui";
import { serifFont } from "../constants/fonts";
import { useBadges } from "../hooks/use-badges";
import { BADGE_AREAS, BADGES, tierMetal, type BadgeState } from "../lib/badges";

// A sample award, not a change to the reader's progress or the app-wide award queue.
const previewDef = BADGES.find((badge) => badge.id === "studies-finished")!;
const previewGoal = previewDef.goals[0];
const PREVIEW: BadgeState = {
  def: previewDef, tier: 1, value: previewGoal, next: previewDef.goals[1],
  label: { number: String(previewGoal), unit: previewDef.unit! },
};

const METAL_NAME = { 1: "Bronze", 2: "Silver", 3: "Gold" } as const;

/** Where a badge stands, in a few words: the tier earned, or how close the next one is. */
function standing(b: BadgeState): string {
  const { def, tier, value, next } = b;
  if (next === null) {
    return def.goals.length > 1 ? `${METAL_NAME[tierMetal(tier, def.goals.length)]} · every tier earned` : "Earned";
  }
  const progress = next > 1 ? `${Math.min(value, next)} of ${next}` : null;
  if (tier > 0) return `${METAL_NAME[tierMetal(tier, def.goals.length)]}${progress ? ` · ${progress} for the next` : ""}`;
  return progress ?? "Not yet";
}

/** Profile > Badges: every badge by area, earned ones in colour, the rest greyed with what earns them. */
export default function BadgesScreen() {
  const badges = useBadges();
  const [open, setOpen] = useState<BadgeState | null>(null);
  const [preview, setPreview] = useState(false);
  const earned = badges.filter((b) => b.tier > 0).length;

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 16, paddingBottom: 48, maxWidth: 720, width: "100%", alignSelf: "center" }} showsVerticalScrollIndicator={false}>
        <BackButton className="self-start -ml-1 mb-3" />
        <Text style={{ fontFamily: serifFont }} className="text-[30px] leading-9 text-gray-900 dark:text-white">
          Badges
        </Text>
        <Text className="text-[15px] leading-[22px] text-gray-500 dark:text-gray-400 mt-1 mb-2">
          {earned} of {badges.length} earned. Tap any badge to see how to earn it or reach the next tier.
        </Text>

        <Pressable
          accessibilityRole="button"
          onPress={() => setPreview(true)}
          className="self-start min-h-[44px] justify-center mb-4 active:opacity-70"
        >
          <Text className="text-[14px] font-semibold text-brand-blue">Preview celebration</Text>
        </Pressable>

        {BADGE_AREAS.map((area) => {
          const list = badges.filter((b) => b.def.area === area.id);
          if (list.length === 0) return null;
          return (
            <View key={area.id} className="mb-7">
              <View className="flex-row items-center mb-0.5" style={{ gap: 8 }}>
                <View className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: area.color }} />
                <Text style={{ fontFamily: serifFont }} className="text-[19px] text-gray-900 dark:text-white">
                  {area.name}
                </Text>
              </View>
              <Text className="text-[13px] leading-[18px] text-gray-500 dark:text-gray-400 mb-3">{area.for}</Text>
              <View className="flex-row flex-wrap" style={{ marginHorizontal: -4 }}>
                {list.map((b) => (
                  <Pressable
                    key={b.def.id}
                    onPress={() => setOpen(b)}
                    accessibilityRole="button"
                    accessibilityLabel={`${b.def.name}, ${standing(b)}`}
                    className="items-center px-1 mb-4 active:opacity-70"
                    style={{ width: "33.33%" }}
                  >
                    <BadgeArt badge={b} size={72} />
                    <Text className="text-[13px] leading-[17px] font-semibold text-center text-gray-900 dark:text-white mt-1.5" numberOfLines={2}>
                      {b.def.name}
                    </Text>
                    <Text className="text-[11.5px] leading-[15px] text-center text-gray-500 dark:text-gray-400 mt-0.5" numberOfLines={2}>
                      {standing(b)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          );
        })}
      </ScrollView>

      {preview ? <BadgeCelebration badge={PREVIEW} preview onClose={() => setPreview(false)} /> : null}
      {open ? (
        <Sheet visible onClose={() => setOpen(null)}>
          <View className="items-center pt-2 pb-1">
            <BadgeArt badge={open} size={120} />
            <Text style={{ fontFamily: serifFont }} className="text-[22px] text-gray-900 dark:text-white mt-3 text-center">
              {open.def.name}
            </Text>
            <Text className="text-[13px] font-semibold text-brand-earth mt-1">{standing(open)}</Text>
          </View>
          <View className="mt-4" style={{ gap: 8 }}>
            {open.def.goals.map((goal, i) => {
              const done = open.tier > i;
              return (
                <View key={goal} className="flex-row items-center" style={{ gap: 10 }}>
                  <View
                    className={`w-5 h-5 rounded-full items-center justify-center ${done ? "bg-brand-blue" : "border border-gray-300 dark:border-gray-600"}`}
                  >
                    {done ? <Text className="text-white text-[11px] font-bold">✓</Text> : null}
                  </View>
                  <Text className={`flex-1 text-[15px] leading-[21px] ${done ? "text-gray-900 dark:text-white" : "text-gray-500 dark:text-gray-400"}`}>
                    {open.def.what(goal)}
                  </Text>
                </View>
              );
            })}
          </View>
          {open.def.ref ? (
            <Text className="text-[13px] text-gray-400 dark:text-gray-400 mt-4 text-center">{open.def.ref}</Text>
          ) : null}
        </Sheet>
      ) : null}
    </SafeAreaView>
  );
}
