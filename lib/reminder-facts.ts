/**
 * The few facts the reminder server needs to send a reminder only when there's something to do:
 * when memory verses next fall due, the last day read, and the current guided study. Dates are
 * the person's local calendar dates. Counts and dates only: no verses, answers, notes or journal.
 */
import { getPlan, isWeeklyPlan, nextDay } from "./plans";
import { dueDateOf, isNewSrs } from "./srs";
import type { MemoryCard } from "./memory";
import type { PlanProgress } from "../store/useAppStore";

export interface ReminderFacts {
  time_zone: string;
  memory_due_on: string | null;
  memory_done_on: string | null;
  last_read_on: string | null;
  read_streak: number;
  study_plan_id: string | null;
  study_title: string | null;
  study_next_day: number | null;
  study_done_on: string | null;
  translation: string;
  memory_cards: number;
  memory_new: number;
  last_study_on: string | null;
}

export interface FactsSource {
  memoryDeck: MemoryCard[];
  memoryReviewDoneDate: string | null;
  lastReadDate: string | null;
  currentReadStreak: number;
  activePlanId: string | null;
  planProgress: Record<string, PlanProgress>;
  translation: string;
}

export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Chicago";
  } catch {
    return "America/Chicago";
  }
}

export function reminderFacts(s: FactsSource, timeZone: string = deviceTimeZone()): ReminderFacts {
  let memoryDue: string | null = null;
  let memoryNew = 0;
  for (const card of s.memoryDeck) {
    if (isNewSrs(card.srs)) {
      memoryNew++;
      continue;
    }
    const due = dueDateOf(card.srs);
    if (!memoryDue || due < memoryDue) memoryDue = due;
  }
  // Existing server reminders are daily. Do not publish the weekly plan title or schedule.
  const activePlan = getPlan(s.activePlanId);
  const plan = isWeeklyPlan(activePlan) ? undefined : activePlan;
  const progress = plan ? s.planProgress[plan.id] : undefined;
  const next = plan ? nextDay(plan, progress) : null;
  const doneDates = progress ? Object.values(progress.done).sort() : [];
  let lastStudy: string | null = null;
  for (const p of Object.values(s.planProgress)) {
    for (const d of Object.values(p.done)) if (!lastStudy || d > lastStudy) lastStudy = d;
  }
  return {
    time_zone: timeZone,
    memory_due_on: memoryDue,
    memory_done_on: s.memoryReviewDoneDate,
    last_read_on: s.lastReadDate,
    read_streak: s.currentReadStreak,
    study_plan_id: plan && next ? plan.id : null,
    study_title: plan && next ? plan.title.slice(0, 80) : null,
    study_next_day: next,
    study_done_on: doneDates[doneDates.length - 1] ?? null,
    translation: s.translation,
    memory_cards: s.memoryDeck.length,
    memory_new: memoryNew,
    last_study_on: lastStudy,
  };
}
