import type { PlanProgress } from "../store/useAppStore";
import { nextDay, STUDY_PLANS, type StudyPlan } from "./plans";

export const STUDY_CATEGORIES = [
  { id: "start", label: "Start here", description: "Get to know Jesus, the Bible, and the basics of faith." },
  { id: "scripture", label: "Explore Scripture", description: "Spend time in a book of the Bible or a passage you want to understand." },
  { id: "practice", label: "Everyday faith", description: "Make space for prayer, find encouragement, and put faith into practice." },
  { id: "family", label: "Marriage & Family", description: "Grow closer to God and each other through Scripture, prayer, and everyday connection." },
] as const;

export type StudyCategory = (typeof STUDY_CATEGORIES)[number]["id"];

export function studyCategory(plan: StudyPlan): StudyCategory {
  switch (plan.tag) {
    case "Marriage & Family":
      return "family";
    case "Great first plan":
    case "New to faith":
    case "Big questions":
      return "start";
    case "For hard days":
    case "Faith in practice":
    case "Grow closer":
      return "practice";
    default:
      return "scripture";
  }
}

/** Each study belongs to one shelf. Completion wins over the active pointer or a saved flag. */
export function studyShelves(
  activePlanId: string | null,
  progress: Record<string, PlanProgress>,
  savedPlans: Record<string, { saved: boolean; updatedAt: number }>,
) {
  let active: StudyPlan | undefined;
  const inProgress: StudyPlan[] = [];
  const completed: StudyPlan[] = [];
  const saved: StudyPlan[] = [];
  const library: Record<StudyCategory, StudyPlan[]> = { start: [], scripture: [], practice: [], family: [] };

  for (const plan of STUDY_PLANS) {
    const entry = progress[plan.id];
    if (nextDay(plan, entry) === null) completed.push(plan);
    else if (plan.id === activePlanId) active = plan;
    else if (entry) inProgress.push(plan);
    else if (savedPlans[plan.id]?.saved) saved.push(plan);
    // An unlisted plan shows only once someone has it (from its link or an invite).
    else if (!plan.unlisted) library[studyCategory(plan)].push(plan);
  }

  const recentProgress = (a: StudyPlan, b: StudyPlan) => progress[b.id].updatedAt - progress[a.id].updatedAt;
  inProgress.sort(recentProgress);
  completed.sort(recentProgress);
  saved.sort((a, b) => savedPlans[b.id].updatedAt - savedPlans[a.id].updatedAt);
  return { active, inProgress, completed, saved, library };
}

/** Search discovery metadata, never private answers or study notes. */
export function findStudies(query: string): StudyPlan[] {
  const tokens = searchWords(query);
  return STUDY_PLANS.filter((plan) => {
    if (plan.unlisted) return false;
    const category = STUDY_CATEGORIES.find(({ id }) => id === studyCategory(plan));
    const words = searchWords([plan.title, plan.tag, plan.summary, category?.label, ...(plan.searchTerms ?? [])].join(" "));
    return tokens.every((token) => words.some((word) => word.startsWith(token)));
  });
}

function searchWords(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

export function catalogStudyStatus(
  plan: StudyPlan,
  progress: PlanProgress | undefined,
  active: boolean,
  saved: boolean,
): string | undefined {
  if (nextDay(plan, progress) === null) return "Completed";
  if (progress || active) return "In progress";
  if (saved) return "Saved";
}
