import type { PlanDay, StudyPlan } from "./plans";

/** Optional conversation. No response or completion is recorded by the app. */
export interface DailyConnection {
  title: string;
  questions: string[];
}

export interface WeeklyStudyWeek extends PlanDay {
  intro: string;
  devotional: string[];
  prayer: string;
  practice: string;
  activities: { title: string; description: string; alternative: string }[];
  daily: DailyConnection[];
}

export interface StudySeason {
  title: string;
  firstWeek: number;
  lastWeek: number;
}

export interface WeeklyStudyPlan extends StudyPlan {
  cadence: "weekly";
  days: WeeklyStudyWeek[];
  seasons: StudySeason[];
  /** Optional display metadata for an editorial series or a future licensed publisher. */
  edition?: string;
  headline?: string;
  /** Only purpose-built couple plans synchronize shared completion. */
  coupleMode?: boolean;
}

/** Stable ordinal IDs still use the existing plan/day/question storage and sync schema. */
export function isWeeklyPlan(plan: StudyPlan | undefined): plan is WeeklyStudyPlan {
  return plan?.cadence === "weekly";
}
