import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { LayoutAnimation, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import type { ScrollViewInstance } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeAreaView } from "../../../../components/safe-area-view";

import { GroupAnswers, TogetherCard, useStudyingTogether } from "../../../../components/friends/together";
import { AnswerBox } from "../../../../components/plans/answer-box";
import { WeeklyPlanScreen } from "../../../../components/plans/weekly-plan-screen";
import { PlanHero } from "../../../../components/plans/plan-cover";
import { PlanProgressBar } from "../../../../components/plans/progress-bar";
import { ReadingText } from "../../../../components/plans/reading-text";
import { StudyText } from "../../../../components/plans/study-text";
import { StudyReadingSettings } from "../../../../components/plans/study-reading-settings";
import { studyLayout } from "../../../../lib/study-layout";
import { loadPassageText, ReflectBox } from "../../../../components/study/reflect-box";
import { serifFont } from "../../../../constants/fonts";
import { localDateString } from "../../../../lib/date";
import {
  doneDays,
  getPlan,
  isDayOpen,
  isWeeklyPlan,
  nextDay,
  planAnswerId,
  readingsLabel,
  type PlanDay,
  STUDY_PLANS,
} from "../../../../lib/plans";
import { planReflectionId } from "../../../../lib/reflect";
import { useAppStore } from "../../../../store/useAppStore";
import { BackButton } from "../../../../components/back-button";
import { useDuo } from "../../../../hooks/use-duo";
import { AI_PURPLE } from "../../../../constants/ai";
import { PLAN_ABOUT } from "../../../../data/study/plan-about";

const BLUE = "#4A6FA5";
const EARTH = "#C19A6B";

/** The web build is static: one page per plan. */
export async function generateStaticParams(): Promise<{ id: string }[]> {
  return STUDY_PLANS.map((p) => ({ id: p.id }));
}

/**
 * One guided study. Before you start it reads like an info page (cover, what to expect, save for
 * later, preview day 1); after, it's the day list with today's reading and questions.
 */
export default function PlanScreen() {
  const { id, day, connection } = useLocalSearchParams<{ id: string; day?: string; connection?: string }>();
  const plan = getPlan(id);
  if (!plan) return <Redirect href="/study" />;
  if (isWeeklyPlan(plan)) return <WeeklyPlanScreen key={`${plan.id}:${day ?? ""}:${connection ?? ""}`} plan={plan} weekParam={day} connectionParam={connection} />;
  return <DailyPlanScreen key={plan.id} />;
}

function DailyPlanScreen() {
  const router = useRouter();
  /** `day` opens that day (from My notes). */
  const { id, day: dayParam } = useLocalSearchParams<{ id: string; day?: string }>();
  const plan = getPlan(id);
  const activePlanId = useAppStore((s) => s.activePlanId);
  const progress = useAppStore((s) => (id ? s.planProgress[id] : undefined));
  const startPlan = useAppStore((s) => s.startPlan);
  const restartPlan = useAppStore((s) => s.restartPlan);
  const setPlanDayDone = useAppStore((s) => s.setPlanDayDone);
  const leavePlan = useAppStore((s) => s.leavePlan);
  const isSaved = useAppStore((s) => (id ? !!s.savedPlans[id]?.saved : false));
  const toggleSavedPlan = useAppStore((s) => s.toggleSavedPlan);
  const scrollRef = useRef<ScrollViewInstance>(null);
  // iPhone Duo, open and sideways: the day's reading on the left screen, its questions on the right.
  const duo = useDuo();
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const usableWidth = Math.max(0, windowWidth - (duo?.railWidth ?? 0));
  const layout = studyLayout(usableWidth, fontScale);
  const split = duo?.split === "row" && layout.splitReadable;
  const compact = studyLayout(split ? usableWidth / 2 : usableWidth, fontScale).compact;
  const daysY = useRef(0);

  const next = plan ? nextDay(plan, progress) : null;
  const today = localDateString();
  const nextOpen = !!plan && next !== null && isDayOpen(plan, progress, next, today);
  const [openDay, setOpenDay] = useState<number | null>(dayParam ? Number(dayParam) : nextOpen ? next : null);
  const together = useStudyingTogether(id ?? "");

  if (!plan) return <Redirect href="/study" />;

  const total = plan.days.length;
  const doneCount = doneDays(progress).length;
  const finished = next === null;
  const following = activePlanId === plan.id;

  const toggleDay = (day: number) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpenDay((d) => (d === day ? null : day));
  };

  const markDone = (day: number, done: boolean) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    if (done && !following && !finished) startPlan(plan.id, total);
    // The day stays open; the next one opens tomorrow.
    setPlanDayDone(plan.id, day, done, total);
  };

  const preview = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpenDay(1);
    setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, daysY.current - 12), animated: true }), 60);
  };

  /** Not started yet: the page reads as the study's info page. */
  const fresh = doneCount === 0 && !following && !finished;
  const about = PLAN_ABOUT[plan.id] ?? [plan.summary];
  const manyChapters = plan.days.some((d) => d.readings.length > 1);
  const answers = plan.days.some((d) => d.answer?.length);
  const questionCount = plan.days[0]?.questions.length ?? 2;

  const ask = (label: string, question: string) =>
    router.push({ pathname: "/ai", params: { question: `About ${label}: ${question}` } });

  // Today's questions, answers and Mark done. On an open iPhone Duo held sideways they sit on the
  // right screen, beside the day's reading on the left (lib/duo.ts).
  const reflectSection = (n: number, day: PlanDay, label: string, doneOn: string | undefined) => (
    <>
    <DayLabel>Reflect</DayLabel>
    <Text className="text-xs text-gray-500 dark:text-gray-400 -mt-1 mb-2">
      {together
        ? "Your answers stay private unless you share one with your group."
        : "Your answers are private and kept in My notes."}
    </Text>
    <View style={{ gap: 6 }} className="mb-4">
      {day.questions.map((q, qi) => (
        <View key={q} className="rounded-xl bg-white/80 dark:bg-gray-900/40 px-3 py-3">
          <StudyText className="text-gray-800 dark:text-gray-100">{q}</StudyText>
          <AnswerBox id={planAnswerId(plan.id, n, qi + 1)} />
          <GroupAnswers planId={plan.id} day={n} question={qi + 1} answerId={planAnswerId(plan.id, n, qi + 1)} />
          <Pressable
            onPress={() => ask(label, q)}
            accessibilityRole="button"
            accessibilityLabel="Talk it through"
            hitSlop={6}
            className="flex-row items-center self-start mt-1.5 active:opacity-60"
          >
            <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name="sparkles" size={12} color={AI_PURPLE} />
            <Text className="text-xs font-semibold text-brand-blue dark:text-blue-300 ml-1">
              Talk it through
            </Text>
          </Pressable>
        </View>
      ))}
    </View>

    <DayReflect planId={plan.id} day={n} dayInfo={day} label={label} />

    {doneOn ? (
      <View className="justify-between" style={{ flexDirection: compact ? "column" : "row", gap: 8 }}>
        <Text className="text-sm text-gray-500 dark:text-gray-400">
          {doneOn === today ? "Done today" : `Done ${formatDay(doneOn)}`}
        </Text>
        <Pressable onPress={() => markDone(n, false)} hitSlop={8} className="active:opacity-60">
          <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300">Mark not done</Text>
        </Pressable>
      </View>
    ) : (
      <Pressable
        onPress={() => markDone(n, true)}
        accessibilityRole="button" accessibilityLabel={`Mark day ${n} done`}
        className="flex-row items-center justify-center rounded-2xl py-3 active:opacity-80"
        style={{ backgroundColor: BLUE }}
      >
        <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name="checkmark-circle-outline" size={17} color="#FFFFFF" />
        <Text className="text-[15px] font-semibold text-white ml-2 shrink text-center">Mark day {n} done</Text>
      </Pressable>
    )}
    </>
  );

  const paneDay = openDay !== null && plan.days[openDay - 1] && isDayOpen(plan, progress, openDay, today) ? openDay : null;
  const pane = split ? (
    <View className="flex-1 bg-gray-50 dark:bg-gray-800/40 border-l border-gray-100 dark:border-gray-800">
      {paneDay !== null ? (
        <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={{ padding: 20, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
          <Text className="text-xs font-semibold tracking-wide uppercase text-brand-earth mb-1">Day {paneDay}</Text>
          <Text style={{ fontFamily: serifFont }} className="text-2xl text-gray-900 dark:text-white mb-4">
            {plan.days[paneDay - 1].title}
          </Text>
          {reflectSection(
            paneDay,
            plan.days[paneDay - 1],
            readingsLabel(plan.days[paneDay - 1].readings),
            progress?.done[paneDay],
          )}
        </ScrollView>
      ) : (
        <View className="flex-1 items-center justify-center px-8">
          <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name="chatbubbles-outline" size={28} color="#C19A6B" />
          <Text className="text-[15px] text-center text-gray-500 dark:text-gray-400 mt-3">
            Open a day to read on the left and reflect here.
          </Text>
        </View>
      )}
    </View>
  ) : null;

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <View style={{ flex: 1, flexDirection: "row" }}>
      <View style={split ? { width: Math.round(windowWidth / 2 - (duo?.tabs === "left" ? duo.railWidth : 0)) } : { flex: 1 }}>
      <View className="flex-row items-center px-5 py-3 border-b border-gray-100 dark:border-gray-800">
        <BackButton fallback="/study" pills={compact} className="p-1 mr-2" />
        <Text accessibilityRole="header" className="text-lg font-bold text-gray-900 dark:text-white flex-1 min-w-0 mr-2">
          Guided study
        </Text>
        <StudyReadingSettings />
      </View>

      <ScrollView automaticallyAdjustKeyboardInsets
        ref={scrollRef}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 48, maxWidth: 720, width: "100%", alignSelf: "center" }}
        keyboardShouldPersistTaps="handled"
      >
        <PlanHero studyScreen plan={plan} eyebrow={`${total}-DAY STUDY`} />
        <View className="flex-row flex-wrap items-center mt-3">
          <Text className="text-sm text-gray-500 dark:text-gray-400">{total} days</Text>
          <Text className="text-sm text-gray-400 dark:text-gray-400 mx-2">·</Text>
          <Text className="text-sm font-medium text-brand-earth">{plan.tag}</Text>
        </View>
        {!fresh && <StudyText className="text-gray-600 dark:text-gray-300 mt-3">{plan.summary}</StudyText>}

        {doneCount > 0 && (
          <View className="mt-5">
            <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400">
              {finished ? `All ${total} days done` : `${doneCount} of ${total} days done`}
            </Text>
            <PlanProgressBar value={doneCount} max={total} className="mt-2" />
          </View>
        )}

        {finished ? (
          <View className="rounded-3xl bg-brand-earth/10 border border-brand-earth/25 px-5 py-4 mt-5">
            <View className="flex-row items-center mb-1">
              <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name="checkmark-circle" size={18} color={EARTH} />
              <Text className="text-[15px] font-bold text-gray-900 dark:text-white ml-2">You finished this plan</Text>
            </View>
            <Text className="text-sm leading-5 text-gray-600 dark:text-gray-300 mb-3">
              Well done. Pick another plan, or go through this one again.
            </Text>
            <View style={{ flexDirection: compact ? "column" : "row", gap: 8 }}>
              <Pressable
                onPress={() => router.replace("/study")}
                className="items-center rounded-2xl px-3 py-3 active:opacity-80"
                style={{ backgroundColor: BLUE, flex: compact ? undefined : 1 }}
              >
                <Text className="text-[15px] font-semibold text-white text-center">Find another plan</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  restartPlan(plan.id);
                  setOpenDay(1);
                }}
                className="items-center rounded-2xl px-4 py-3 bg-brand-blue/10 active:opacity-70"
              >
                <Text className="text-[15px] font-semibold text-brand-blue dark:text-blue-300">Start again</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          !following && (
            <Pressable
              onPress={() => {
                startPlan(plan.id, total);
                setOpenDay(next);
              }}
              accessibilityRole="button" accessibilityLabel={doneCount > 0 ? `Continue at day ${next}` : "Start this study"}
              className="flex-row items-center justify-center rounded-2xl py-3.5 mt-5 active:opacity-80"
              style={{ backgroundColor: BLUE }}
            >
              <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name="play" size={15} color="#FFFFFF" />
              <Text className="text-[15px] font-semibold text-white ml-2 shrink text-center">
                {doneCount > 0 ? `Continue at day ${next}` : "Start this study"}
              </Text>
            </Pressable>
          )
        )}

        {!fresh && <TogetherCard plan={plan} />}

        {fresh && (
          <>
            <View className="mt-2.5" style={{ flexDirection: compact ? "column" : "row", gap: 10 }}>
              <Pressable
                onPress={() => toggleSavedPlan(plan.id)}
                accessibilityRole="button" accessibilityLabel={isSaved ? "Saved" : "Save for later"}
                accessibilityState={{ selected: isSaved }}
                className="flex-row items-center justify-center rounded-2xl px-2 py-3 bg-gray-100 dark:bg-gray-800 active:opacity-70" style={{ flex: compact ? undefined : 1 }}
              >
                <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name={isSaved ? "bookmark" : "bookmark-outline"} size={15} color={isSaved ? EARTH : "#6B7280"} />
                <Text className="text-sm font-semibold text-gray-800 dark:text-gray-100 ml-1.5 shrink text-center">
                  {isSaved ? "Saved" : "Save for later"}
                </Text>
              </Pressable>
              <Pressable
                onPress={preview}
                accessibilityRole="button" accessibilityLabel="Preview Day 1"
                className="flex-row items-center justify-center rounded-2xl px-2 py-3 bg-gray-100 dark:bg-gray-800 active:opacity-70" style={{ flex: compact ? undefined : 1 }}
              >
                <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name="eye-outline" size={15} color="#6B7280" />
                <Text className="text-sm font-semibold text-gray-800 dark:text-gray-100 ml-1.5 shrink text-center">Preview Day 1</Text>
              </Pressable>
            </View>
            <TogetherCard plan={plan} />

            <Text className="text-lg font-semibold text-gray-900 dark:text-white mt-8 mb-2">What to expect</Text>
            <View style={{ gap: 10 }}>
              {about.map((para) => (
                <StudyText key={para} className="text-gray-700 dark:text-gray-300">{para}</StudyText>
              ))}
            </View>

            <Text className="text-lg font-semibold text-gray-900 dark:text-white mt-8 mb-3">Each day</Text>
            <View style={{ gap: 12 }}>
              {answers ? (
                <>
                  <EachDayRow icon="help-circle-outline" text="One real-life question, with a short answer from Scripture" />
                  <EachDayRow icon="book-outline" text="Read the few short passages the answer comes from" />
                </>
              ) : (
                <EachDayRow icon="book-outline" text={manyChapters ? "Read the day's passage, sometimes a few chapters" : "Read one passage"} />
              )}
              <EachDayRow icon="chatbubble-ellipses-outline" text={`Think through ${questionCount === 2 ? "two" : questionCount} questions, and write your answers if you like`} />
              <EachDayRow icon="sparkles" ai text="Reflect with Omeora when you want to go further" />
              <EachDayRow icon="calendar-outline" text="A new day opens each day, so it fits into a daily habit" />
            </View>

            <Text className="text-lg font-semibold text-gray-900 dark:text-white mt-8 -mb-3">The {total} days</Text>
          </>
        )}

        <View className="mt-7" style={{ gap: 10 }} onLayout={(e) => (daysY.current = e.nativeEvent.layout.y)}>
          {plan.days.map((day, i) => {
            const n = i + 1;
            const doneOn = progress?.done[n];
            const isNext = n === next;
            const locked = !isDayOpen(plan, progress, n, today);
            const isOpen = openDay === n && !locked;
            const label = readingsLabel(day.readings);
            return (
              <View
                key={n}
                className={`rounded-3xl ${
                  isOpen
                    ? "bg-brand-blue/10 dark:bg-brand-blue/20 border border-brand-blue/20"
                    : "border border-gray-100 dark:border-gray-800"
                }`}
              >
                <Pressable
                  onPress={() => toggleDay(n)}
                  disabled={locked}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isOpen, disabled: locked }}
                  accessibilityLabel={`Day ${n}, ${day.title}, ${label}${doneOn ? ", complete" : locked ? ", locked" : isNext && following ? ", up next" : ""}`}
                  className={`flex-row items-center px-4 py-3.5 active:opacity-70 ${locked ? "opacity-60" : ""}`}
                >
                  <View
                    className={`min-w-[32px] min-h-[32px] px-2 py-1 rounded-full items-center justify-center mr-3 ${
                      doneOn ? "" : isNext && !locked ? "bg-white dark:bg-gray-900 border border-brand-blue/40" : "bg-gray-100 dark:bg-gray-800"
                    }`}
                    style={doneOn ? { backgroundColor: BLUE } : undefined}
                  >
                    {doneOn ? (
                      <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name="checkmark" size={16} color="#FFFFFF" />
                    ) : locked ? (
                      <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name="lock-closed" size={13} color="#9CA3AF" />
                    ) : (
                      <Text className={`text-sm font-bold ${isNext ? "text-brand-blue" : "text-gray-500 dark:text-gray-400"}`}>
                        {n}
                      </Text>
                    )}
                  </View>
                  <View className="flex-1 min-w-0">
                    <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">{day.title}</Text>
                    <Text className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                      Day {n} · {label}
                      {isNext && locked ? " · Unlocks tomorrow" : isNext && following ? " · Up next" : ""}
                    </Text>
                  </View>
                  {!locked && <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name={isOpen ? "chevron-up" : "chevron-down"} size={16} color="#9CA3AF" />}
                </Pressable>

                {isOpen && (
                  <View className="px-4 pb-4">
                    {day.answer && (
                      <View className="mb-5">
                        <DayLabel>What the Bible says</DayLabel>
                        <View style={{ gap: 10 }}>
                          {day.answer.map((para) => (
                            <StudyText key={para} className="text-gray-800 dark:text-gray-100">{para}</StudyText>
                          ))}
                        </View>
                        <Pressable
                          onPress={() =>
                            router.push({ pathname: "/ai", params: { draft: `About "${day.title}" (${label}): ` } })
                          }
                          hitSlop={6}
                          accessibilityRole="button"
                          accessibilityLabel={`Ask Omeora about ${day.title}`}
                          className="flex-row items-center self-start mt-3 active:opacity-60"
                        >
                          <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name="sparkles" size={13} color={AI_PURPLE} />
                          <Text className="text-[13px] font-semibold ml-1" style={{ color: AI_PURPLE }}>
                            Ask about this question
                          </Text>
                        </Pressable>
                      </View>
                    )}

                    <DayLabel>{day.answer ? "Read the passages" : "Read"}</DayLabel>
                    <View style={{ gap: 8 }} className="mb-5">
                      {day.readings.map((r) => (
                        <ReadingText key={`${r.book}-${r.chapter}-${r.start ?? ""}`} reading={r} />
                      ))}
                    </View>

                    {split ? (
                      <Text className="text-xs text-gray-500 dark:text-gray-400">Reflect on the right.</Text>
                    ) : (
                      reflectSection(n, day, label, doneOn)
                    )}
                  </View>
                )}
              </View>
            );
          })}
        </View>

        {following && !finished && (
          <Pressable onPress={leavePlan} className="items-center mt-8 py-2 active:opacity-60">
            <Text className="text-sm text-gray-400 dark:text-gray-400">Stop following this plan on Home</Text>
          </Pressable>
        )}
      </ScrollView>
      </View>
      {pane}
      </View>
    </SafeAreaView>
  );
}

/** Reflect with AI on the day's answers, once they've written something. */
function DayReflect({ planId, day, dayInfo, label }: { planId: string; day: number; dayInfo: PlanDay; label: string }) {
  const translation = useAppStore((s) => s.translation);
  const planAnswers = useAppStore((s) => s.planAnswers);
  const id = planReflectionId(planId, day);
  const saved = useAppStore((s) => s.planReflections[id]);
  const savePlanReflection = useAppStore((s) => s.savePlanReflection);
  const answers = dayInfo.questions.map((q, qi) => ({
    prompt: q,
    text: planAnswers[planAnswerId(planId, day, qi + 1)]?.text ?? "",
  }));
  return (
    <ReflectBox
      kind="plan"
      reference={label}
      translation={translation}
      answers={answers}
      saved={saved}
      used={saved?.used ?? 0}
      getPassage={() => loadPassageText(translation, dayInfo.readings)}
      onSave={(r) => savePlanReflection(id, r)}
    />
  );
}

function EachDayRow({ icon, text, ai }: { icon: keyof typeof Ionicons.glyphMap; text: string; ai?: boolean }) {
  return (
    <View className="flex-row items-center">
      <View
        className={`w-10 h-10 rounded-xl items-center justify-center mr-3.5 ${ai ? "" : "bg-brand-earth/15"}`}
        style={ai ? { backgroundColor: `${AI_PURPLE}22` } : undefined}
      >
        <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name={icon} size={18} color={ai ? AI_PURPLE : EARTH} />
      </View>
      <Text className="flex-1 text-[15px] leading-5 text-gray-800 dark:text-gray-100">{text}</Text>
    </View>
  );
}

function DayLabel({ children }: { children: string }) {
  return (
    <Text className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2">
      {children}
    </Text>
  );
}

function formatDay(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
