import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect, useIsFocused } from "expo-router";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { AccessibilityInfo, AppState, Platform, Pressable, Text, View } from "react-native";

import { serifFont, serifTitle } from "../../constants/fonts";
import { growHref } from "../../constants/nav";
import { useAccount } from "../../lib/auth/account";
import { checkInCueKey, type CheckInKind } from "../../lib/home-check-in-cues";
import { takeHomeNudgeCompletion } from "../../lib/home-nudge-completion";
import { setNudgeReminder } from "../../lib/nudge-lock-screen";
import { snoozeAt } from "../../lib/nudge-reminders";
import { homeNudgeCard, isFinished, NUDGE_PURPOSE, type WalkStep, type WalkStepItem } from "../../lib/nudges";
import { deviceTimeZone } from "../../lib/reminder-facts";
import { useAppStore } from "../../store/useAppStore";
import { CARD, KICKER } from "../grow/ui";
import { WhyNote } from "../ui/why-note";
import { NUDGE_FILL } from "../nudge-button";
import { NudgeCheckInIcon } from "./check-in-icons";

const WARM_CARD = "rounded-2xl border border-[#E6CCAA] dark:border-[#76563B] bg-[#FFF7EB] dark:bg-[#2B231F]";
const WARM_TEXT = "text-[#805126] dark:text-[#F4C58F]";
const BUTTON = "min-h-[44px] justify-center active:opacity-65";

/** Only a personal, saved Nudge gets the spotlight. Live It is still a separate check-in. */
type CueProps = { reportCue: (kind: CheckInKind, key: string | null) => void; playingKey?: string };

export function HomeNudges(cue: CueProps) {
  const account = useAccount((state) => state.user?.id ?? "guest");
  return <HomeNudgeCards key={account} account={account} {...cue} />;
}

function HomeNudgeCards({ account, reportCue, playingKey }: CueProps & { account: string }) {
  const router = useRouter();
  const steps = useAppStore((state) => state.walkSteps);
  const liveItSteps = useAppStore((state) => state.liveItSteps);
  const setStepStatus = useAppStore((state) => state.setStepStatus);
  const [letGo, setLetGo] = useState<WalkStepItem | null>(null);
  const [completed, setCompleted] = useState(false);
  useFocusEffect(useCallback(() => {
    const id = takeHomeNudgeCompletion(account);
    const { walkSteps, liveItSteps } = useAppStore.getState();
    const step = id ? walkSteps[id] : undefined;
    const at = Date.now();
    if (!step || step.deleted || step.status !== "acted" || homeNudgeCard(walkSteps, at).kind !== "prompt"
      || homeNudgeCard(liveItSteps, at).kind === "check-in") return;
    setCompleted(true);
    if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility("Nudge marked done");
    const timer = setTimeout(() => setCompleted(false), 3500);
    return () => {
      clearTimeout(timer);
      setCompleted(false);
    };
  }, [account]));
  const now = useReminderDisplayClock(steps);
  const nudge = homeNudgeCard(steps, now);
  const readingStep = homeNudgeCard(liveItSteps, now);
  const nudgeDue = letGo && letGo.origin !== "live_it" ? letGo : nudge.kind === "check-in" ? nudge.step : null;
  const liveItDue = letGo?.origin === "live_it" ? letGo
    : !nudgeDue && readingStep.kind === "check-in" ? readingStep.step : null;
  const cueKey = nudgeDue?.remindAt && letGo?.id !== nudgeDue.id
    ? checkInCueKey("nudge", nudgeDue.id, nudgeDue.remindAt) : null;
  useEffect(() => {
    reportCue("nudge", cueKey);
    return () => reportCue("nudge", null);
  }, [reportCue, cueKey]);
  const open = (step: WalkStepItem, outcome?: "did" | "later") => router.push({
    pathname: "/nudge", params: { id: step.id, ...(step.origin === "nudge" ? { fromHome: "1" } : {}), ...(outcome ? { outcome } : {}) },
  });

  const checkIn = (step: WalkStepItem, personal: boolean) => {
    const dismissed = letGo?.id === step.id;
    return (
      <View className={`${personal ? WARM_CARD : CARD} px-4 pt-3 pb-2 mt-4`}>
        {personal ? <Heading play={cueKey !== null && playingKey === cueKey} /> : <Text className={`${KICKER} mb-1.5`}>A step you saved</Text>}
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

      {liveItDue ? checkIn(liveItDue, false) : !nudgeDue && nudge.kind === "prompt" ? (
        completed ? (
          <View className={`${CARD} mt-4 min-h-[52px] flex-row items-center gap-2.5 px-3 py-2`}>
            <View aria-hidden className="h-7 w-7 items-center justify-center rounded-full bg-[#F7E9D7] dark:bg-[#47301E]">
              <Text className={`text-[16px] font-bold ${WARM_TEXT}`}>✓</Text>
            </View>
            <Text className="flex-1 text-[14px] font-semibold text-gray-800 dark:text-gray-100" accessibilityLiveRegion="polite">
              Nudge marked done
            </Text>
          </View>
        ) : (
          <SaveNudgeCard onSave={() => router.push("/nudge")} />
        )
      ) : null}
    </>
  );
}

const NUDGE_WHY =
  "When you sense God prompting you to do something, or to stop doing something, it’s easy to lose it by tomorrow. Save it in your own words and it comes back here, so you can act on it or let it go. Nudges are private and separate from the steps in your reading.";

/** Home's invitation to save a nudge when none is open: the warm nudge card, one action, and its reason folded away. */
function SaveNudgeCard({ onSave }: { onSave: () => void }) {
  return (
    <View testID="home-save-nudge" className={`${WARM_CARD} px-5 pt-4 pb-4 mt-4`}>
      <View className="flex-row items-center" style={{ gap: 12 }}>
        <View className="w-10 h-10 rounded-full items-center justify-center bg-[#F5E3CA] dark:bg-[#493426]">
          <Ionicons name="footsteps" size={19} color={NUDGE_FILL} />
        </View>
        <View className="flex-1">
          <Text className={`text-[13px] font-bold tracking-wide ${WARM_TEXT}`}>Nudges</Text>
          <Text accessibilityRole="header" style={serifTitle} className="text-[19px] leading-6 text-gray-900 dark:text-white mt-0.5">
            Felt a nudge?
          </Text>
        </View>
      </View>
      <Text className="text-sm leading-5 text-gray-700 dark:text-gray-300 mt-2.5">{NUDGE_PURPOSE}</Text>
      <Pressable
        onPress={onSave}
        accessibilityRole="button"
        className="mt-3.5 h-11 rounded-xl items-center justify-center bg-[#895626] dark:bg-[#F1C28B] active:opacity-80"
      >
        <Text className="text-[15px] font-semibold text-white dark:text-[#382317]">Save a nudge</Text>
      </Pressable>
      <WhyNote className="mt-3 pt-2.5 border-t border-[#E6CCAA] dark:border-[#5A4230]">{NUDGE_WHY}</WhyNote>
    </View>
  );
}

/** Refresh the shown card if a personal reminder comes due while Home is open. */
function useReminderDisplayClock(steps: Record<string, WalkStep>): number {
  const focused = useIsFocused();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!focused) return;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      if (AppState.currentState === "background" || AppState.currentState === "inactive") return;
      const at = Date.now();
      let next = Infinity;
      for (const step of Object.values(steps)) {
        if (!step.deleted && !isFinished(step) && step.remindAt && step.remindAt > at) next = Math.min(next, step.remindAt);
      }
      setNow(at);
      if (Number.isFinite(next)) timer = setTimeout(refresh, Math.min(2_147_483_647, next - at));
    };
    refresh();
    const subscription = AppState.addEventListener("change", refresh);
    return () => { clearTimeout(timer); subscription?.remove(); };
  }, [focused, steps]);
  return now;
}

function Heading({ play }: { play?: boolean }) {
  return (
    <View className="flex-row items-center mb-1.5" style={{ gap: 8 }}>
      <NudgeCheckInIcon play={play} />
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
