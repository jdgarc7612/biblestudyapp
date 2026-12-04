import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";

import { PlanCover, PlanHero } from "../../../components/plans/plan-cover";
import { PlanProgressBar } from "../../../components/plans/progress-bar";
import { StudyPassageCard } from "../../../components/study/journal-card";
import { JournalSection } from "../../../components/grow/journal-section";
import { PraySection } from "../../../components/grow/pray-section";
import { GROW_SECTIONS, GROW_TAB, isGrowSection, type GrowSection } from "../../../constants/nav";
import { MemoryPanel } from "../../../components/study/memory-panel";
import { serifFont } from "../../../constants/fonts";
import { localDateString } from "../../../lib/date";
import { doneDays, getPlan, isDayOpen, nextDay, readingsLabel, STUDY_PLANS, type StudyPlan } from "../../../lib/plans";
import { buildReviewQueue, isDue, newRemainingToday, reviewNudgeCount } from "../../../lib/memory";
import { useAppStore } from "../../../store/useAppStore";
import { BackButton } from "../../../components/back-button";

const BLUE = "#4A6FA5";
const EARTH = "#C19A6B";

/** The section a link asks for: `section`, or the older `tab` ("plans" or "memory"). */
function sectionFrom(section?: string, tab?: string): GrowSection | null {
  if (isGrowSection(section)) return section;
  if (tab === "memory") return "memory";
  if (tab === "plans") return "studies";
  return null;
}

/**
 * The Grow tab (route /study): everything you practise, in four sections. Today's plan day and
 * memory review sit on top, then Studies, Pray, Memory and Journal.
 */
export default function GrowScreen() {
  const router = useRouter();
  const { section, tab, show } = useLocalSearchParams<{ section?: string; tab?: string; show?: string }>();
  const [side, setSide] = useState<GrowSection>(sectionFrom(section, tab) ?? "studies");
  useEffect(() => {
    const next = sectionFrom(section, tab);
    if (next) setSide(next);
  }, [section, tab, show]);
  // Keep the address in step, so a later link to a section always lands there.
  const choose = (next: GrowSection) => {
    setSide(next);
    router.setParams({ section: next });
  };

  const activePlanId = useAppStore((s) => s.activePlanId);
  const planProgress = useAppStore((s) => s.planProgress);
  const savedPlans = useAppStore((s) => s.savedPlans);
  const memoryDeck = useAppStore((s) => s.memoryDeck);
  const reviewDoneDate = useAppStore((s) => s.memoryReviewDoneDate);
  const active = getPlan(activePlanId);
  const dueCount = memoryDeck.filter((c) => isDue(c)).length;
  const newLeft = newRemainingToday(memoryDeck);
  const queueSize = buildReviewQueue(memoryDeck).length;

  const openPlan = (plan: StudyPlan, day?: number | null) =>
    router.push({ pathname: "/study/plans/[id]", params: { id: plan.id, ...(day ? { day: String(day) } : {}) } });

  // Plans you've started (besides the one you're following), the ones saved for later, then the rest.
  const isStarted = (p: StudyPlan) => doneDays(planProgress[p.id]).length > 0;
  const others = STUDY_PLANS.filter((p) => p.id !== active?.id);
  const started = others.filter(isStarted);
  const saved = others
    .filter((p) => !isStarted(p) && savedPlans[p.id]?.saved)
    .sort((a, b) => (savedPlans[b.id]?.updatedAt ?? 0) - (savedPlans[a.id]?.updatedAt ?? 0));
  const fresh = others.filter((p) => !isStarted(p) && !savedPlans[p.id]?.saved);

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 40, maxWidth: 720, width: "100%", alignSelf: "center" }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <BackButton onlyAfterLink className="self-start -ml-1 mb-3" />
        <Text className="text-3xl font-bold text-gray-900 dark:text-white mt-1 mb-5">{GROW_TAB}</Text>

        <TodayCard
          active={active}
          onPlan={(day) => (active ? openPlan(active, day) : choose("studies"))}
          dueCount={dueCount}
          deckSize={memoryDeck.length}
          newLeft={newLeft}
          nudge={reviewNudgeCount(memoryDeck, reviewDoneDate, null) > 0}
          reviewedToday={reviewDoneDate === localDateString()}
          onMemory={() => (queueSize > 0 ? router.push("/memory/review") : choose("memory"))}
        />

        <View className="flex-row rounded-2xl bg-gray-100 dark:bg-gray-800 p-1 mt-6 mb-5" accessibilityRole="tablist">
          {GROW_SECTIONS.map(({ id, label }) => {
            const on = id === side;
            return (
              <Pressable
                key={id}
                onPress={() => choose(id)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                className="flex-1 flex-row items-center justify-center rounded-xl py-2.5"
                style={[{ gap: 5 }, on ? { backgroundColor: BLUE } : undefined]}
              >
                <Text className="text-[13px] font-semibold" style={{ color: on ? "#FFFFFF" : "#6B7280" }} numberOfLines={1}>
                  {label}
                </Text>
                {id === "memory" && dueCount > 0 && (
                  <View
                    className="rounded-full px-1.5 items-center justify-center"
                    style={{ minWidth: 18, height: 18, backgroundColor: on ? "#FFFFFF33" : EARTH }}
                  >
                    <Text className="text-[11px] font-bold text-white">{dueCount}</Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>

        {side === "studies" ? (
          <>
            <StudyPassageCard onSeeAll={() => router.setParams({ section: "journal", show: "studies" })} />
            <View className="h-6" />
            {active && (
              <>
                <SectionLabel>{"You're following"}</SectionLabel>
                <FollowingCard plan={active} progressDone={doneDays(planProgress[active.id]).length} next={nextDay(active, planProgress[active.id])} onPress={() => openPlan(active)} />
              </>
            )}
            {saved.length > 0 && (
              <>
                <SectionLabel top={!!active}>Saved for later</SectionLabel>
                <View style={{ gap: 14 }}>
                  {saved.map((p) => (
                    <PlanCard key={p.id} plan={p} progressDone={0} next={1} onPress={() => openPlan(p)} />
                  ))}
                </View>
              </>
            )}
            {started.length > 0 && (
              <>
                <SectionLabel top={!!active || saved.length > 0}>Started</SectionLabel>
                <View style={{ gap: 14 }}>
                  {started.map((p) => (
                    <PlanCard key={p.id} plan={p} progressDone={doneDays(planProgress[p.id]).length} next={nextDay(p, planProgress[p.id])} onPress={() => openPlan(p)} />
                  ))}
                </View>
              </>
            )}
            {fresh.length > 0 && (
              <SectionLabel top={!!active || saved.length > 0 || started.length > 0}>
                {active || saved.length > 0 || started.length > 0 ? "More plans" : "Pick a plan"}
              </SectionLabel>
            )}
            {!active && fresh.length > 0 && (
              <Text style={{ fontFamily: serifFont }} className="text-[16px] leading-7 text-gray-600 dark:text-gray-300 mb-4">
                A short reading each day, with a couple of questions to sit with. One new day opens each day.
              </Text>
            )}
            <View style={{ gap: 14 }}>
              {fresh.map((p) => (
                <PlanCard key={p.id} plan={p} progressDone={0} next={1} onPress={() => openPlan(p)} />
              ))}
            </View>
          </>
        ) : side === "pray" ? (
          <PraySection />
        ) : side === "memory" ? (
          <MemoryPanel />
        ) : (
          <JournalSection show={show} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Today's two habits: the next plan day, and memory verses due. */
function TodayCard({
  active,
  onPlan,
  dueCount,
  deckSize,
  newLeft,
  nudge,
  reviewedToday,
  onMemory,
}: {
  active: StudyPlan | undefined;
  onPlan: (day: number | null) => void;
  dueCount: number;
  deckSize: number;
  newLeft: number;
  /** Verses are due and Review hasn't been finished today. */
  nudge: boolean;
  reviewedToday: boolean;
  onMemory: () => void;
}) {
  const progress = useAppStore((s) => (active ? s.planProgress[active.id] : undefined));
  const today = localDateString();
  const next = active ? nextDay(active, progress) : null;
  const open = !!active && next !== null && isDayOpen(active, progress, next, today);
  const day = active && next ? active.days[next - 1] : null;

  let planTitle: string;
  let planSub: string;
  let planDone = false;
  if (!active) {
    planTitle = "Start a guided study";
    planSub = "Pick a plan below to build a daily habit";
  } else if (!day) {
    planTitle = `You finished ${active.title}`;
    planSub = "Pick another plan below";
    planDone = true;
  } else if (!open) {
    planTitle = "Done for today";
    planSub = `Day ${next} of ${active.title} opens tomorrow`;
    planDone = true;
  } else {
    planTitle = `Day ${next}: ${day.title}`;
    planSub = `${readingsLabel(day.readings)} · ${active.title}`;
  }

  const memoryTitle =
    deckSize === 0
      ? "Memorize a verse"
      : nudge
        ? `${dueCount} ${dueCount === 1 ? "verse" : "verses"} due today`
        : reviewedToday
          ? "Reviewed today"
          : dueCount > 0
            ? `${dueCount} ${dueCount === 1 ? "verse" : "verses"} to review`
            : newLeft > 0
              ? `${newLeft} new ${newLeft === 1 ? "verse" : "verses"} to learn`
              : "Memory all caught up";
  const memorySub =
    deckSize === 0
      ? "Tap a verse while reading and choose Memorize"
      : nudge
        ? "Not reviewed yet today · a few minutes keeps them fresh"
        : reviewedToday
          ? dueCount > 0
            ? `${dueCount} to go over again later · or practice anytime`
            : newLeft > 0
              ? `${newLeft} new ${newLeft === 1 ? "verse" : "verses"} ready to learn`
              : "Practice anytime; it won't change your schedule"
          : dueCount > 0 || newLeft > 0
            ? "A few minutes keeps them fresh"
            : `Practice any of your ${deckSize} anytime`;

  return (
    <View className="rounded-3xl bg-brand-blue/10 dark:bg-brand-blue/20 border border-brand-blue/20 overflow-hidden">
      <Text className="text-xs font-semibold uppercase tracking-wide text-brand-earth px-5 pt-4">Today</Text>
      <TodayRow
        icon={planDone ? "checkmark-circle" : "map"}
        iconBg={planDone ? EARTH : BLUE}
        title={planTitle}
        sub={planSub}
        onPress={() => onPlan(open ? next : null)}
      />
      <View className="h-px bg-brand-blue/15 mx-5" />
      <TodayRow
        icon={reviewedToday && !nudge ? "checkmark-circle" : "albums"}
        iconBg={nudge || reviewedToday || dueCount > 0 || newLeft > 0 ? EARTH : "#9CA3AF"}
        title={memoryTitle}
        sub={memorySub}
        action={nudge ? "Review" : undefined}
        onPress={onMemory}
      />
    </View>
  );
}

function TodayRow({
  icon,
  iconBg,
  title,
  sub,
  action,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
  title: string;
  sub: string;
  /** A filled button in place of the chevron, when this row is today's to-do. */
  action?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}${action ? `. ${action}` : ""}`}
      className="flex-row items-center px-5 py-3.5 active:opacity-70"
    >
      <View className="w-10 h-10 rounded-full items-center justify-center mr-3" style={{ backgroundColor: iconBg }}>
        <Ionicons name={icon} size={18} color="#FFFFFF" />
      </View>
      <View className="flex-1">
        <Text className="text-[15px] font-semibold text-gray-900 dark:text-white" numberOfLines={2}>
          {title}
        </Text>
        <Text className="text-xs text-gray-500 dark:text-gray-400 mt-0.5" numberOfLines={2}>
          {sub}
        </Text>
      </View>
      {action ? (
        <View className="rounded-full px-4 py-2 ml-2" style={{ backgroundColor: BLUE }}>
          <Text className="text-sm font-semibold text-white">{action}</Text>
        </View>
      ) : (
        <Ionicons name="chevron-forward" size={16} color={BLUE} />
      )}
    </Pressable>
  );
}

function SectionLabel({ children, top }: { children: string; top?: boolean }) {
  return (
    <Text className={`text-xs font-semibold uppercase tracking-wide text-brand-earth mb-2 ${top ? "mt-6" : ""}`}>
      {children}
    </Text>
  );
}

/** The study you're following: its cover, wide, with how far along you are. */
function FollowingCard({
  plan,
  progressDone,
  next,
  onPress,
}: {
  plan: StudyPlan;
  progressDone: number;
  next: number | null;
  onPress: () => void;
}) {
  const total = plan.days.length;
  const eyebrow = next === null ? "FINISHED" : progressDone > 0 ? `DAY ${next} OF ${total}` : `${total}-DAY STUDY`;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${plan.title}. ${eyebrow.toLowerCase()}`} className="active:opacity-90">
      <PlanHero plan={plan} eyebrow={eyebrow} titleSize={24}>
        {progressDone > 0 && (
          <View className="h-1 rounded-full overflow-hidden mt-2" style={{ backgroundColor: "rgba(255,255,255,0.22)" }}>
            <View className="h-full rounded-full" style={{ width: `${Math.min(100, (progressDone / total) * 100)}%`, backgroundColor: "#F8E7C4" }} />
          </View>
        )}
      </PlanHero>
    </Pressable>
  );
}

/** One study in the list: its cover, how long it is or how far you are, and who it suits. */
function PlanCard({
  plan,
  progressDone,
  next,
  onPress,
}: {
  plan: StudyPlan;
  progressDone: number;
  next: number | null;
  onPress: () => void;
}) {
  const total = plan.days.length;
  const status = next === null ? "Finished" : progressDone > 0 ? `Day ${next} of ${total}` : `${total} days`;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${plan.title}. ${status}. ${plan.tag}`}
      className="flex-row items-center active:opacity-80"
    >
      <PlanCover plan={plan} rounded={14} style={{ width: 88, height: 88, marginRight: 14 }} />
      <View className="flex-1">
        <Text className="text-[13px] text-gray-500 dark:text-gray-400">{status}</Text>
        <Text className="text-[16px] leading-5 font-semibold text-gray-900 dark:text-white mt-0.5" numberOfLines={2}>
          {plan.title}
        </Text>
        <Text className="text-xs font-medium text-brand-earth mt-1">{plan.tag}</Text>
        {progressDone > 0 && <PlanProgressBar value={progressDone} max={total} className="mt-2" />}
      </View>
      <Ionicons name="chevron-forward" size={16} color="#9CA3AF" style={{ marginLeft: 8 }} />
    </Pressable>
  );
}
