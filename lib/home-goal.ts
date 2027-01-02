import { STUDY_PLANS, type StudyPlan } from "../data/study/plans";

/**
 * The goal someone picks the first time they open Omeora ("What brings you here?"). It only
 * decides the main card on Home; every other part of the app stays where it is.
 */
export type HomeGoal = "read" | "understand" | "grow" | "memorize" | "new";

export interface GoalOption {
  id: HomeGoal;
  title: string;
  desc: string;
  /** Finishes "Home will start you with …" on the goal screen. */
  hint: string;
  /** Finishes "Your goal: …" on Home. */
  label: string;
}

export const GOAL_OPTIONS: GoalOption[] = [
  {
    id: "read",
    title: "Read the Bible more",
    desc: "A chapter a day, and a streak to keep you going",
    hint: "the Gospel of Mark, one chapter a day",
    label: "read the Bible more",
  },
  {
    id: "understand",
    title: "Understand what I read",
    desc: "Key passages with questions that help it make sense",
    hint: "Meet Jesus in John, a 7-day guided study",
    label: "understand the Bible",
  },
  {
    id: "grow",
    title: "Grow closer to God",
    desc: "Read slowly, pray, and journal what you learn",
    hint: "Psalms of Comfort, a psalm to pray each day",
    label: "grow closer to God",
  },
  {
    id: "memorize",
    title: "Memorize Scripture",
    desc: "Learn verses by heart with a few minutes of practice",
    hint: "The gospel in six verses, with short daily reviews",
    label: "memorize Scripture",
  },
  {
    id: "new",
    title: "I'm new and not sure where to start",
    desc: "One simple step a day, and room to ask anything",
    hint: "First Steps of Faith, made for new believers",
    label: "",
  },
];

export function isHomeGoal(v: unknown): v is HomeGoal {
  return GOAL_OPTIONS.some((o) => o.id === v);
}

export function goalOption(goal: HomeGoal): GoalOption {
  return GOAL_OPTIONS.find((o) => o.id === goal)!;
}

/** "Your goal: understand the Bible", or "You're new here". */
export function goalHeading(goal: HomeGoal): string {
  return goal === "new" ? "You're new here" : `Your goal: ${goalOption(goal).label}`;
}

/** Guided studies for each goal that has them, the first one to start with. */
export const GOAL_PLANS: Partial<Record<HomeGoal, string[]>> = {
  understand: ["meet-jesus-john", "sermon-on-the-mount", "romans-7-days", "james-faith-works", "genesis-beginnings"],
  grow: ["psalms-of-comfort", "learning-to-pray", "peace-anxious-hearts", "forgiven-forgiving", "sermon-on-the-mount"],
  new: ["first-steps", "big-questions", "meet-jesus-john", "big-story", "who-god-says"],
};

/** Why a study is on the main card, one line under it. */
export const PLAN_WHY: Record<string, string> = {
  "rooted-together": "A year to grow closer through weekly Scripture study and optional daily conversation.",
  "jesus-thread-2027": "The whole Bible in 2027, a little from the Old Testament, the New and the Psalms or Proverbs each day, with the episode one tap away.",
  "meet-jesus-john": "Seven key scenes from John, so you see who Jesus is and how the Gospel fits together.",
  "first-steps": "Made for new believers: the basics of following Jesus in one week. Any question you have, Ask Ora is right below.",
  "psalms-of-comfort": "Each psalm comes with questions to pray through, so reading turns into time with God, not a task to check off.",
  "sermon-on-the-mount": "Jesus' best-known teaching, a few readings on what it looks like to follow him.",
  "romans-7-days": "The gospel explained step by step, from the letter that lays it out most fully.",
  "big-story": "Seven readings from creation to the new creation, so the whole Bible starts to fit together.",
  "mark-servant-king": "The shortest Gospel, two chapters a day, so you read a whole book from start to finish.",
  "james-faith-works": "A short, practical letter, one chapter a day, on faith that shows up in real life.",
  "genesis-beginnings": "The first twelve chapters of the Bible, where so much of the rest begins.",
  "learning-to-pray": "Each day pairs a passage on prayer with questions you can pray through, not just answer.",
  "peace-anxious-hearts": "For when worry won't let go: seven passages that point you back to the God who cares for you.",
  "forgiven-forgiving": "How much God has forgiven you, and how that grace makes forgiving others possible.",
  "who-god-says": "What God says is true of you in Christ, one passage a day.",
  "big-questions": "Real-life questions, like is God real or am I enough, each answered from Scripture. Any follow-up, ask right from the day.",
};

/** The book someone with the "read more" goal starts in: Mark, the shortest Gospel. */
export const FIRST_BOOK = "mark";

interface Progress {
  done: Record<string, string>;
  updatedAt: number;
}

const doneCount = (p: Progress | undefined) => (p ? Object.keys(p.done).length : 0);
const isFinished = (plan: StudyPlan, p: Progress | undefined) => doneCount(p) >= plan.days.length;
const byId = (id: string) => STUDY_PLANS.find((p) => p.id === id);

export type GoalPlanCard =
  | { kind: "plan"; plan: StudyPlan }
  | { kind: "finished"; plan: StudyPlan; next: StudyPlan[] };

/**
 * Which guided study the main card shows for a goal. A study someone is following always comes
 * first, even one outside the goal (they chose it). Otherwise a study for the goal that was left
 * part way; then, once one is finished, that one with what to do next; else the goal's first.
 */
export function goalPlanCard(
  goal: HomeGoal | null,
  activePlanId: string | null,
  progress: Record<string, Progress>,
): GoalPlanCard | null {
  const active = activePlanId ? byId(activePlanId) : undefined;
  if (active) return { kind: "plan", plan: active };
  const ids = goal ? GOAL_PLANS[goal] : undefined;
  if (!ids) return null;
  const plans = ids.map(byId).filter((p): p is StudyPlan => !!p);
  const unfinished = plans.filter((p) => !isFinished(p, progress[p.id]));
  const partWay = unfinished.find((p) => doneCount(progress[p.id]) > 0);
  if (partWay) return { kind: "plan", plan: partWay };
  const finished = plans
    .filter((p) => isFinished(p, progress[p.id]))
    .sort((a, b) => (progress[b.id]?.updatedAt ?? 0) - (progress[a.id]?.updatedAt ?? 0));
  if (finished.length) return { kind: "finished", plan: finished[0], next: unfinished.slice(0, 2) };
  return plans[0] ? { kind: "plan", plan: plans[0] } : null;
}
