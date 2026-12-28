import { Link, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { serifTitle } from "../../constants/fonts";
import { PlanCover } from "../plans/plan-cover";
import { localDateString } from "../../lib/date";
import { doneDays, getPlan, isDayOpen, isWeeklyPlan, nextDay, planLengthLabel, planUnitTitle, readingsLabel, weeklyConnectionSuggestion, type StudyPlan } from "../../lib/plans";
import { listStudies, methodInfo } from "../../lib/study-journal";
import { STUDY_CATEGORIES, studyShelves, type StudyCategory } from "../../lib/study-library";
import { useEffectiveStudyProgress } from "../../lib/couple-study";
import { useAppStore } from "../../store/useAppStore";
import { CARD, GrowChips, GrowList, GrowRow, RowPill, UpNextCard } from "./ui";

/** Whether today's plan day is open and not yet done, for the dot on Studies. */
export function studyDayWaiting(activePlanId: string | null, planProgress: Record<string, Parameters<typeof nextDay>[1]>) {
  const plan = getPlan(activePlanId);
  if (!plan) return false;
  const progress = planProgress[plan.id];
  const next = nextDay(plan, progress);
  if (isWeeklyPlan(plan)) return next !== null && weeklyConnectionSuggestion(plan, progress, localDateString())?.week === next;
  return next !== null && isDayOpen(plan, progress, next, localDateString());
}

/**
 * Studies in Grow: pick up an active study, study on your own, or browse by purpose.
 */
export function StudiesSection({ onYourStudies }: { onYourStudies: () => void }) {
  const router = useRouter();
  const { activePlanId, progress: planProgress } = useEffectiveStudyProgress();
  const savedPlans = useAppStore((s) => s.savedPlans);
  const studyEntries = useAppStore((s) => s.studyEntries);
  const { active, inProgress, completed, saved, library } = studyShelves(activePlanId, planProgress, savedPlans);

  const openPlan = (plan: StudyPlan, day?: number | null, connection?: number) =>
    router.push({ pathname: "/study/plans/[id]", params: { id: plan.id, ...(day ? { day: String(day) } : {}), ...(connection ? { connection: String(connection) } : {}) } });
  const studyAny = () => router.push("/journal/entry");

  const studies = listStudies(studyEntries);
  const passageDrafts = studies.filter((s) => !s.finishedAt).slice(0, 2);

  return (
    <View>
      {active ? <PlanUpNext plan={active} onOpen={openPlan} /> : null}
      <PlanList label="In progress" plans={inProgress} planProgress={planProgress} onOpen={openPlan} />
      <GrowList label="Study a passage" action={studies.length > 0 ? "Your studies" : undefined} onAction={onYourStudies}>
        <GrowRow icon="create-outline" title="Study any passage" sub="SOAP, Listen and pray, or Inductive" onPress={studyAny} />
        {passageDrafts.map((s) => {
          const open = () => router.push({ pathname: "/journal/entry", params: { id: s.id } });
          return (
            <GrowRow
              key={s.id}
              icon="book-outline"
              title={s.reference}
              sub={`${methodInfo(s.method).name} · in progress`}
              onPress={open}
              right={<RowPill label="Continue" onPress={open} accessibilityLabel={`Continue your study of ${s.reference}`} />}
            />
          );
        })}
      </GrowList>

      {(saved.length > 0 || completed.length > 0) && (
        <View className="mb-4">
          <StudyShelf title="Saved for later" icon="bookmark-outline" plans={saved} planProgress={planProgress} onOpen={openPlan} />
          <StudyShelf title="Completed" icon="checkmark-circle-outline" plans={completed} planProgress={planProgress} onOpen={openPlan} />
        </View>
      )}
      <StudyLibrary library={library} onOpen={openPlan} />
    </View>
  );
}

function StudyLibrary({
  library,
  onOpen,
}: {
  library: ReturnType<typeof studyShelves>["library"];
  onOpen: (plan: StudyPlan) => void;
}) {
  const [selected, setSelected] = useState<StudyCategory>(() =>
    STUDY_CATEGORIES.find((category) => library[category.id].length > 0)?.id ?? "start",
  );
  const description = STUDY_CATEGORIES.find((category) => category.id === selected)?.description;
  const plans = library[selected];

  return (
    <View className="mb-7">
      <View className="flex-row items-center justify-between" style={{ gap: 12 }}>
        <Text accessibilityRole="header" style={serifTitle} className="flex-shrink text-[22px] leading-8 text-gray-900 dark:text-white">
          Study library
        </Text>
        <Link href="/study/library" asChild>
          <Pressable accessibilityRole="link" accessibilityLabel="See all studies" className="min-h-[44px] justify-center active:opacity-60">
            <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300">See all</Text>
          </Pressable>
        </Link>
      </View>
      <Text className="text-[13px] leading-5 text-gray-500 dark:text-gray-400 mb-3">
        Find a guided study for where you are today.
      </Text>
      <GrowChips<StudyCategory> items={[...STUDY_CATEGORIES]} value={selected} onChange={setSelected} />
      <Text className="text-[13px] leading-5 text-gray-600 dark:text-gray-300 mb-3">{description}</Text>
      {plans.length > 0 ? (
        <View className="flex-row flex-wrap" style={{ marginHorizontal: -6 }}>
          {plans.map((plan) => (
            <View key={plan.id} style={{ width: "50%", paddingHorizontal: 6, paddingBottom: 12 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${plan.title}, ${planLengthLabel(plan)}, ${plan.tag}`}
                onPress={() => onOpen(plan)}
                className={`${CARD} flex-1 overflow-hidden active:opacity-70`}
              >
                <PlanCover plan={plan} rounded={0} style={{ aspectRatio: 16 / 9 }} />
                <View className="px-3 py-3" style={{ gap: 4 }}>
                  <Text className="text-[14px] leading-5 font-semibold text-gray-900 dark:text-white">{plan.title}</Text>
                  <Text className="text-[12px] leading-4 text-gray-600 dark:text-gray-300">{planLengthLabel(plan)} · {plan.tag}</Text>
                </View>
              </Pressable>
            </View>
          ))}
        </View>
      ) : (
        <Text className={`${CARD} px-4 py-3 text-[13px] leading-5 text-gray-600 dark:text-gray-300`}>
          No new studies here right now. Try another category or revisit a study you’ve saved or completed.
        </Text>
      )}
    </View>
  );
}

function StudyShelf({
  title,
  icon,
  plans,
  planProgress,
  onOpen,
}: {
  title: string;
  icon: "bookmark-outline" | "checkmark-circle-outline";
  plans: StudyPlan[];
  planProgress: Record<string, Parameters<typeof nextDay>[1]>;
  onOpen: (plan: StudyPlan) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  if (plans.length === 0) return null;
  return (
    <View className="mb-3">
      <View className={CARD}>
        <GrowRow
          icon={icon}
          color={icon === "checkmark-circle-outline" ? "green" : "earth"}
          title={title}
          sub={`${plans.length} ${plans.length === 1 ? "study" : "studies"}`}
          onPress={() => setExpanded((open) => !open)}
          expanded={expanded}
          chevron={expanded ? "chevron-up" : "chevron-down"}
        />
      </View>
      {expanded ? (
        <View className="mt-2">
          <PlanList plans={plans} planProgress={planProgress} onOpen={onOpen} />
        </View>
      ) : null}
    </View>
  );
}

function PlanUpNext({
  plan,
  onOpen,
}: {
  plan: StudyPlan;
  onOpen: (plan: StudyPlan, day?: number | null, connection?: number) => void;
}) {
  const { progress: planProgress } = useEffectiveStudyProgress();
  const progress = planProgress[plan.id];
  const total = plan.days.length;
  const done = doneDays(progress).length;
  const next = nextDay(plan, progress);

  if (next === null) return null;

  const day = plan.days[next - 1];
  if (isWeeklyPlan(plan)) {
    const connection = weeklyConnectionSuggestion(plan, progress, localDateString())!;
    const betweenStudies = connection.week !== next && !!progress?.done[connection.week];
    const openConnection = () => onOpen(plan, connection.week, connection.day);
    return (
      <UpNextCard
        stackActions
        context={plan.title}
        title={betweenStudies ? plan.days[connection.week - 1].daily[connection.day - 1].title : day.title}
        line={betweenStudies ? `Week ${connection.week} complete · Day ${connection.day} connection` : `Week ${next} of ${total} · ${readingsLabel(day.readings)}`}
        progress={done > 0 ? done / total : undefined}
        action={betweenStudies ? "Daily connection · optional" : `Open Week ${next}`}
        onAction={betweenStudies ? openConnection : () => onOpen(plan, next)}
        link={betweenStudies ? `Open Week ${next} whenever ready` : "Daily connection · optional"}
        onLink={betweenStudies ? () => onOpen(plan, next) : openConnection}
      />
    );
  }
  const open = isDayOpen(plan, progress, next, localDateString());
  if (!open) {
    const last = next - 1;
    return (
      <UpNextCard
        context={plan.title}
        title={day.title}
        line={`Day ${next} of ${total} opens tomorrow. Day ${last} is done.`}
        progress={done / total}
        action={`Look back at Day ${last}`}
        onAction={() => onOpen(plan, last)}
        link="See plan"
        onLink={() => onOpen(plan)}
      />
    );
  }
  return (
    <UpNextCard
      context={plan.title}
      title={day.title}
      line={`Day ${next} of ${total} · ${readingsLabel(day.readings)}`}
      progress={done > 0 ? done / total : undefined}
      action={`Start Day ${next}`}
      onAction={() => onOpen(plan, next)}
      link="See plan"
      onLink={() => onOpen(plan)}
    />
  );
}

function PlanList({
  label,
  plans,
  planProgress,
  onOpen,
}: {
  label?: string;
  plans: StudyPlan[];
  planProgress: Record<string, Parameters<typeof nextDay>[1]>;
  onOpen: (plan: StudyPlan) => void;
}) {
  if (plans.length === 0) return null;
  return (
    <GrowList label={label}>
      {plans.map((p) => {
        const total = p.days.length;
        const next = nextDay(p, planProgress[p.id]);
        const status = next === null ? "Finished" : label === "In progress" ? `${planUnitTitle(p)} ${next} of ${total}` : planLengthLabel(p);
        return (
          <GrowRow
            key={p.id}
            art={<PlanCover plan={p} rounded={9} style={{ width: 54, height: 54, marginRight: 12 }} />}
            title={p.title}
            sub={`${status} · ${p.tag}`}
            onPress={() => onOpen(p)}
          />
        );
      })}
    </GrowList>
  );
}
