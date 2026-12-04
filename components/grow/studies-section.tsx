import { useRouter } from "expo-router";
import { View } from "react-native";

import { PlanCover } from "../plans/plan-cover";
import { localDateString } from "../../lib/date";
import { doneDays, getPlan, isDayOpen, nextDay, readingsLabel, STUDY_PLANS, type StudyPlan } from "../../lib/plans";
import { listStudies, methodInfo } from "../../lib/study-journal";
import { useAppStore } from "../../store/useAppStore";
import { GrowList, GrowRow, RowPill, UpNextCard } from "./ui";

/** Whether today's plan day is open and not yet done, for the dot on Studies. */
export function studyDayWaiting(activePlanId: string | null, planProgress: Record<string, Parameters<typeof nextDay>[1]>) {
  const plan = getPlan(activePlanId);
  if (!plan) return false;
  const progress = planProgress[plan.id];
  const next = nextDay(plan, progress);
  return next !== null && isDayOpen(plan, progress, next, localDateString());
}

/**
 * Studies in Grow: the plan day up next, studying a passage on your own, then the guided studies.
 */
export function StudiesSection({ onYourStudies }: { onYourStudies: () => void }) {
  const router = useRouter();
  const activePlanId = useAppStore((s) => s.activePlanId);
  const planProgress = useAppStore((s) => s.planProgress);
  const savedPlans = useAppStore((s) => s.savedPlans);
  const studyEntries = useAppStore((s) => s.studyEntries);
  const active = getPlan(activePlanId);

  const openPlan = (plan: StudyPlan, day?: number | null) =>
    router.push({ pathname: "/study/plans/[id]", params: { id: plan.id, ...(day ? { day: String(day) } : {}) } });
  const studyAny = () => router.push("/journal/entry");

  const isStarted = (p: StudyPlan) => doneDays(planProgress[p.id]).length > 0;
  const others = STUDY_PLANS.filter((p) => p.id !== active?.id);
  const started = others.filter(isStarted);
  const saved = others
    .filter((p) => !isStarted(p) && savedPlans[p.id]?.saved)
    .sort((a, b) => (savedPlans[b.id]?.updatedAt ?? 0) - (savedPlans[a.id]?.updatedAt ?? 0));
  const fresh = others.filter((p) => !isStarted(p) && !savedPlans[p.id]?.saved);
  // With no plan followed, Up next suggests one (saved first), and it leaves the list below.
  const suggested = active ? undefined : (saved[0] ?? fresh[0]);

  const studies = listStudies(studyEntries);
  const inProgress = studies.filter((s) => !s.finishedAt).slice(0, 2);

  return (
    <View>
      {active ? (
        <PlanUpNext plan={active} onOpen={openPlan} onStudyAny={studyAny} />
      ) : suggested ? (
        <UpNextCard
          context={`${suggested.days.length} days · ${suggested.tag}`}
          title={suggested.title}
          line={suggested.summary}
          action="See this study"
          onAction={() => openPlan(suggested)}
        />
      ) : (
        <UpNextCard title="Study any passage" line="Go through a passage step by step, at your own pace." action="Start a study" onAction={studyAny} />
      )}

      <GrowList label="Study a passage" action={studies.length > 0 ? "Your studies" : undefined} onAction={onYourStudies}>
        <GrowRow icon="create-outline" title="Study any passage" sub="SOAP, Listen and pray, or Inductive" onPress={studyAny} />
        {inProgress.map((s) => {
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

      <PlanList label="Saved for later" plans={saved.filter((p) => p !== suggested)} planProgress={planProgress} onOpen={openPlan} />
      <PlanList label="Started" plans={started} planProgress={planProgress} onOpen={openPlan} />
      <PlanList
        label={active || saved.length > 0 || started.length > 0 ? "More guided studies" : "Guided studies"}
        plans={fresh.filter((p) => p !== suggested)}
        planProgress={planProgress}
        onOpen={openPlan}
      />
    </View>
  );
}

function PlanUpNext({
  plan,
  onOpen,
  onStudyAny,
}: {
  plan: StudyPlan;
  onOpen: (plan: StudyPlan, day?: number | null) => void;
  onStudyAny: () => void;
}) {
  const progress = useAppStore((s) => s.planProgress[plan.id]);
  const total = plan.days.length;
  const done = doneDays(progress).length;
  const next = nextDay(plan, progress);

  if (next === null) {
    return (
      <UpNextCard
        context={plan.title}
        title={`You finished ${plan.title}`}
        line="Pick another guided study below, or study a passage on your own."
        progress={1}
        action="Study any passage"
        onAction={onStudyAny}
        link="See plan"
        onLink={() => onOpen(plan)}
      />
    );
  }

  const day = plan.days[next - 1];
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
  label: string;
  plans: StudyPlan[];
  planProgress: Record<string, Parameters<typeof nextDay>[1]>;
  onOpen: (plan: StudyPlan) => void;
}) {
  if (plans.length === 0) return null;
  return (
    <GrowList label={label}>
      {plans.map((p) => {
        const total = p.days.length;
        const done = doneDays(planProgress[p.id]).length;
        const next = nextDay(p, planProgress[p.id]);
        const status = next === null ? "Finished" : done > 0 ? `Day ${next} of ${total}` : `${total} days`;
        return (
          <GrowRow
            key={p.id}
            art={<PlanCover plan={p} rounded={10} style={{ width: 44, height: 44, marginRight: 12 }} />}
            title={p.title}
            sub={`${status} · ${p.tag}`}
            onPress={() => onOpen(p)}
          />
        );
      })}
    </GrowList>
  );
}
