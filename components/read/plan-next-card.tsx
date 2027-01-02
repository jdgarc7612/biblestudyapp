import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";

import { serifFont } from "../../constants/fonts";
import { nextDay, planReadingParams, type PlanDayFlow } from "../../lib/plans";
import type { ThemeColors } from "../../lib/reading-prefs";
import { useAppStore } from "../../store/useAppStore";

const BLUE = "#4A6FA5";

/**
 * At the end of a reading opened from a plan day: straight on to the day's next reading, or,
 * after the last one, mark the day done and go back to the plan. Without this, the reader just
 * carries on into the next chapter of the Bible.
 */
export function PlanNextCard({
  flow,
  dark,
  themeColors,
}: {
  flow: PlanDayFlow;
  dark: boolean;
  themeColors: ThemeColors | null;
}) {
  const router = useRouter();
  const { plan, day, index, count, next } = flow;
  const progress = useAppStore((s) => s.planProgress[plan.id]);
  const following = useAppStore((s) => s.activePlanId === plan.id);
  const startPlan = useAppStore((s) => s.startPlan);
  const setPlanDayDone = useAppStore((s) => s.setPlanDayDone);
  const doneOn = progress?.done[day];
  const total = plan.days.length;
  const dayName = plan.kind === "reading" ? plan.days[day - 1].title : `Day ${day}`;
  const accent = themeColors?.accent ?? BLUE;
  const text = themeColors?.text;

  const toNext = () => {
    if (!next) return;
    router.replace({ pathname: "/read/[book]/[chapter]", params: planReadingParams(next.first, plan.id, day) });
  };
  const backToPlan = () => {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: "/study/plans/[id]", params: { id: plan.id, day: String(day) } });
  };
  const markDone = () => {
    if (!following && nextDay(plan, progress) !== null) startPlan(plan.id, total);
    setPlanDayDone(plan.id, day, true, total);
  };

  return (
    <View
      className="rounded-3xl border border-brand-blue/20 bg-brand-blue/5 dark:bg-brand-blue/15 px-5 py-4 mt-10"
      style={themeColors ? { borderColor: `${accent}40`, backgroundColor: `${accent}12` } : undefined}
    >
      <Text
        className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400"
        style={text ? { color: text, opacity: 0.6 } : undefined}
      >
        {plan.title} · {dayName} · {index + 1} of {count}
      </Text>

      {next ? (
        <>
          <Text
            style={[{ fontFamily: serifFont }, text ? { color: text } : null]}
            className="text-xl text-gray-900 dark:text-white mt-1.5"
          >
            Next: {next.label}
          </Text>
          <Pressable
            onPress={toNext}
            accessibilityRole="button"
            accessibilityLabel={`Keep reading: ${next.label}`}
            className="flex-row items-center justify-center rounded-2xl py-3 mt-3.5 active:opacity-80"
            style={{ backgroundColor: accent }}
          >
            <Text className="text-[15px] font-semibold text-white mr-1.5">Keep reading</Text>
            <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
          </Pressable>
        </>
      ) : (
        <>
          <Text
            style={[{ fontFamily: serifFont }, text ? { color: text } : null]}
            className="text-xl text-gray-900 dark:text-white mt-1.5"
          >
            {doneOn ? `${dayName} is done` : `That's all of ${dayName}'s reading`}
          </Text>
          {!doneOn && (
            <Pressable
              onPress={markDone}
              accessibilityRole="button"
              className="flex-row items-center justify-center rounded-2xl py-3 mt-3.5 active:opacity-80"
              style={{ backgroundColor: accent }}
            >
              <Ionicons name="checkmark-circle-outline" size={17} color="#FFFFFF" />
              <Text className="text-[15px] font-semibold text-white ml-2">Mark {dayName} done</Text>
            </Pressable>
          )}
        </>
      )}

      <Pressable onPress={backToPlan} hitSlop={8} accessibilityRole="button" className="self-center mt-3 active:opacity-60">
        <Text className="text-sm font-semibold" style={{ color: dark && !themeColors ? "#93C5FD" : accent }}>
          {doneOn && !next ? "Back to the plan" : `Back to ${dayName}`}
        </Text>
      </Pressable>
    </View>
  );
}
