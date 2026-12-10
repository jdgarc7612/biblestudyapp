import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { serifFont } from "../../constants/fonts";
import { growHref } from "../../constants/nav";
import { useAccount } from "../../lib/auth/account";
import { setNudgeReminder } from "../../lib/nudge-lock-screen";
import { snoozeAt } from "../../lib/nudge-reminders";
import { homeNudgeCard, type WalkStepItem } from "../../lib/nudges";
import { deviceTimeZone } from "../../lib/reminder-facts";
import { useAppStore } from "../../store/useAppStore";
import { CARD, KICKER } from "../grow/ui";
import { NUDGE_FILL } from "../nudge-button";

const WARM_CARD = "rounded-2xl border border-[#E6CCAA] dark:border-[#76563B] bg-[#FFF7EB] dark:bg-[#2B231F]";
const WARM_TEXT = "text-[#805126] dark:text-[#F4C58F]";
const BUTTON = "min-h-[44px] justify-center active:opacity-65";

/** Only a personal, saved Nudge gets the spotlight. Live It is still a separate check-in. */
export function HomeNudges({ verse }: { verse: ReactNode }) {
  const account = useAccount((state) => state.user?.id ?? "guest");
  return <HomeNudgeCards key={account} verse={verse} />;
}

function HomeNudgeCards({ verse }: { verse: ReactNode }) {
  const router = useRouter();
  const steps = useAppStore((state) => state.walkSteps);
  const liveItSteps = useAppStore((state) => state.liveItSteps);
  const setStepStatus = useAppStore((state) => state.setStepStatus);
  const [letGo, setLetGo] = useState<WalkStepItem | null>(null);
  const nudge = homeNudgeCard(steps);
  const readingStep = homeNudgeCard(liveItSteps);
  const nudgeDue = letGo && letGo.origin !== "live_it" ? letGo : nudge.kind === "check-in" ? nudge.step : null;
  const liveItDue = letGo?.origin === "live_it" ? letGo
    : !nudgeDue && readingStep.kind === "check-in" ? readingStep.step : null;
  const open = (step: WalkStepItem, outcome?: "did" | "later") => router.push({
    pathname: "/nudge", params: { id: step.id, ...(outcome ? { outcome } : {}) },
  });

  const checkIn = (step: WalkStepItem, personal: boolean) => {
    const dismissed = letGo?.id === step.id;
    return (
      <View className={`${personal ? WARM_CARD : CARD} px-4 pt-3 pb-2 mt-4`}>
        {personal ? <Heading /> : <Text className={`${KICKER} mb-1.5`}>A step you saved</Text>}
        <StepText step={step} onPress={() => open(step)} />
        {dismissed ? (
          <View className="flex-row items-center mt-1">
            <Text className="text-[13px] leading-5 text-gray-700 dark:text-gray-300 flex-1">You let this one go.</Text>
            <Pressable accessibilityRole="button" className={`${BUTTON} px-2`} onPress={() => {
              setStepStatus(step.id, step.status);
              void setNudgeReminder(step.id, step.remindAt ?? null);
              setLetGo(null);
            }}>
              <Text className={`text-[13px] font-semibold ${personal ? WARM_TEXT : "text-brand-blue dark:text-blue-300"}`}>Undo</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <Text className="text-[13px] font-semibold text-gray-700 dark:text-gray-200 mt-2 mb-1">How did it go?</Text>
            <View className="flex-row flex-wrap items-center" style={{ columnGap: 6 }}>
              <Pressable accessibilityRole="button" className={`${BUTTON} px-4 rounded-full ${personal ? "bg-[#895626] dark:bg-[#F1C28B]" : "bg-white dark:bg-[#263043]"}`} onPress={() => open(step, "did")}>
                <Text className={`text-[14px] font-bold ${personal ? "text-white dark:text-[#382317]" : "text-gray-700 dark:text-gray-200"}`}>Did it</Text>
              </Pressable>
              <Pressable accessibilityRole="button" className={`${BUTTON} px-2`} onPress={() => open(step, "later")}>
                <Text className={`text-[13px] font-semibold ${personal ? WARM_TEXT : "text-gray-700 dark:text-gray-200"}`}>Not yet</Text>
              </Pressable>
              <Pressable accessibilityRole="button" className={`${BUTTON} px-2`} onPress={() => {
                setStepStatus(step.id, "let_go");
                setLetGo(step);
              }}>
                <Text className={`text-[13px] font-semibold ${personal ? WARM_TEXT : "text-gray-700 dark:text-gray-200"}`}>Let it go</Text>
              </Pressable>
            </View>
            <Pressable
              onPress={() => void setNudgeReminder(step.id, snoozeAt(Date.now(), deviceTimeZone()))}
              accessibilityRole="button"
              className={`self-start ${BUTTON}`}
            >
              <Text className={`text-[13px] font-semibold ${personal ? WARM_TEXT : "text-brand-blue dark:text-blue-300"}`}>Remind me later</Text>
            </Pressable>
          </>
        )}
      </View>
    );
  };

  return (
    <>
      {nudgeDue ? checkIn(nudgeDue, true) : nudge.kind === "list" ? (
        <View className={`${WARM_CARD} px-4 pt-3 pb-1 mt-4`}>
          <Heading />
          <StepText step={nudge.items[0]} onPress={() => open(nudge.items[0])} />
          <Pressable onPress={() => router.push(growHref("pray"))} accessibilityRole="link" className={`self-start ${BUTTON}`}>
            <Text className={`text-[13px] font-semibold ${WARM_TEXT}`}>View all nudges ›</Text>
          </Pressable>
        </View>
      ) : null}

      {verse}

      {liveItDue ? checkIn(liveItDue, false) : !nudgeDue && nudge.kind === "prompt" ? (
        <View className={`${CARD} px-4 py-4 mt-4`}>
          <Text className="text-[15px] leading-6 text-gray-800 dark:text-gray-100">Felt a nudge? Save it.</Text>
          <Pressable
            onPress={() => router.push("/nudge")}
            accessibilityRole="button"
            className={`self-start mt-2 rounded-full px-4 bg-[#895626] ${BUTTON}`}
          >
            <Text className="text-[14px] font-semibold text-white">Save a nudge</Text>
          </Pressable>
        </View>
      ) : null}
    </>
  );
}

function Heading() {
  return (
    <View className="flex-row items-center mb-1.5" style={{ gap: 8 }}>
      <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" className="h-7 w-7 rounded-full items-center justify-center bg-[#F5E3CA] dark:bg-[#493426]">
        <Ionicons name="footsteps" size={15} color={NUDGE_FILL} />
      </View>
      <Text accessibilityRole="header" className={`text-[13px] font-bold tracking-wide ${WARM_TEXT}`}>Your nudge</Text>
    </View>
  );
}

function StepText({ step, onPress }: { step: WalkStepItem; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={step.text} className={BUTTON}>
      <Text style={{ fontFamily: serifFont }} className="text-[17px] leading-6 text-gray-900 dark:text-gray-100" numberOfLines={3}>
        {step.text}
      </Text>
      {step.verse ? (
        <Text className="text-[12px] leading-5 text-gray-600 dark:text-gray-300 mt-1" numberOfLines={1}>
          {step.origin === "live_it" ? "Step from" : "With"} {step.verse.reference}
        </Text>
      ) : null}
    </Pressable>
  );
}
