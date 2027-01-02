import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "../../../components/safe-area-view";

import { JournalSection } from "../../../components/grow/journal-section";
import { PraySection } from "../../../components/grow/pray-section";
import { StudiesSection, studyDayWaiting } from "../../../components/grow/studies-section";
import { GROW_SECTIONS, GROW_TAB, isGrowSection, type GrowSection } from "../../../constants/nav";
import { MemoryPanel } from "../../../components/study/memory-panel";
import { nextCheckIn } from "../../../lib/journal";
import { dueStep } from "../../../lib/nudges";
import { reviewNudgeCount } from "../../../lib/memory";
import { useEffectiveStudyProgress } from "../../../lib/couple-study";
import { useAppStore } from "../../../store/useAppStore";
import { BackButton } from "../../../components/back-button";
import { serifTitle } from "../../../constants/fonts";
import { NudgeButton, NudgeTip } from "../../../components/nudge-button";
import { useMemoryReviewClock } from "../../../hooks/use-memory-review-clock";
import { useNudgeTip } from "../../../hooks/use-nudge-tip";

const EARTH = "#C19A6B";

/** The section a link asks for: `section`, or the older `tab` ("plans" or "memory"). */
function sectionFrom(section?: string, tab?: string): GrowSection | null {
  if (isGrowSection(section)) return section;
  if (tab === "memory") return "memory";
  if (tab === "plans") return "studies";
  return null;
}

/**
 * The Grow tab (route /study): everything you practise, in four sections built from the same parts
 * (components/grow/ui.tsx). A dot on a section's name means something waits there today.
 */
export default function GrowScreen() {
  const router = useRouter();
  const { section, tab, show } = useLocalSearchParams<{ section?: string; tab?: string; show?: string }>();
  const [side, setSide] = useState<GrowSection>(sectionFrom(section, tab) ?? "studies");
  // Pray has its own visible Nudges card; don’t cover it with the shortcut hint.
  const nudgeTip = useNudgeTip("grow", side !== "pray");
  useEffect(() => {
    const next = sectionFrom(section, tab);
    if (next) setSide(next);
  }, [section, tab, show]);
  // Keep the address in step, so a later link to a section always lands there.
  const choose = (next: GrowSection) => {
    setSide(next);
    router.setParams({ section: next });
  };

  const { activePlanId, progress: planProgress } = useEffectiveStudyProgress();
  const prayers = useAppStore((s) => s.prayerRequests);
  const walkSteps = useAppStore((s) => s.walkSteps);
  const liveItSteps = useAppStore((s) => s.liveItSteps);
  const memoryDeck = useAppStore((s) => s.memoryDeck);
  const reviewDoneDate = useAppStore((s) => s.memoryReviewDoneDate);
  const memoryNow = useMemoryReviewClock(memoryDeck);
  const waiting: Record<GrowSection, boolean> = {
    studies: studyDayWaiting(activePlanId, planProgress),
    pray: nextCheckIn(prayers) !== null || dueStep(walkSteps) !== null || dueStep(liveItSteps) !== null,
    memory: reviewNudgeCount(memoryDeck, reviewDoneDate, null, memoryNow) > 0,
    journal: false,
  };

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <ScrollView automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 40, maxWidth: 720, width: "100%", alignSelf: "center" }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onScrollBeginDrag={() => {
          if (nudgeTip.open) nudgeTip.dismiss();
        }}
      >
        {nudgeTip.open ? (
          <Pressable
            onPress={nudgeTip.dismiss}
            accessibilityRole="button"
            accessibilityLabel="Dismiss"
            style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, zIndex: 5 }}
          />
        ) : null}
        <View style={{ zIndex: 20 }}>
        <BackButton onlyAfterLink className="self-start -ml-1 mb-3" />
        <View className="flex-row items-center justify-between mt-1" style={{ zIndex: 10 }}>
          <Text style={serifTitle} className="text-[30px] leading-10 text-gray-900 dark:text-white">
            {GROW_TAB}
          </Text>
          <NudgeButton />
        </View>
        {nudgeTip.open ? (
          <NudgeTip
            align="end"
            onDismiss={nudgeTip.dismiss}
            onOpen={() => {
              nudgeTip.dismiss();
              router.push("/nudge");
            }}
          />
        ) : null}
        </View>
        <View className="mb-4" />

        <View className="flex-row rounded-xl bg-[#EEF0F3] dark:bg-gray-800 p-[3px] mb-3" accessibilityRole="tablist">
          {GROW_SECTIONS.map(({ id, label }) => {
            const on = id === side;
            return (
              <Pressable
                key={id}
                onPress={() => choose(id)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={waiting[id] ? `${label}, something for today` : label}
                className={`flex-1 flex-row items-center justify-center rounded-[9px] py-2 ${on ? "bg-white dark:bg-[#33415A]" : ""}`}
                style={[
                  { gap: 5 },
                  on ? { shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 } : undefined,
                ]}
              >
                <Text
                  className={`text-[13px] font-semibold ${on ? "text-gray-900 dark:text-white" : "text-gray-500 dark:text-[#C9CED6]"}`}
                  numberOfLines={1}
                  // Four tabs share one row: with the largest text they'd cut to "Studi…", so they
                  // grow a little with the text size and then shrink to fit.
                  maxFontSizeMultiplier={1.3}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                >
                  {label}
                </Text>
                {waiting[id] && <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: EARTH }} />}
              </Pressable>
            );
          })}
        </View>
        <Text className="text-[13px] leading-5 text-gray-500 dark:text-gray-400 mb-5 px-1">
          {GROW_SECTIONS.find((s) => s.id === side)?.purpose}
        </Text>

        {side === "studies" ? (
          <StudiesSection onYourStudies={() => router.setParams({ section: "journal", show: "studies" })} />
        ) : side === "pray" ? (
          <PraySection />
        ) : side === "memory" ? (
          <MemoryPanel now={memoryNow} />
        ) : (
          <JournalSection show={show} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
