import content from "./rooted-together-content.json";
import type { WeeklyStudyPlan, WeeklyStudyWeek } from "./weekly-plan";

export const ROOTED_TOGETHER_ID = "rooted-together";
export const ROOTED_TOGETHER_WEEKS = 52;

/** Only a complete manuscript enters the catalog; no unfinished/synthetic weeks ship.
 * Once published, preserve week/question ordinals because existing progress and answers use them. */
export const ROOTED_TOGETHER_PLAN: WeeklyStudyPlan | null = content.length === ROOTED_TOGETHER_WEEKS && content.every((week) => week.daily.length === 6 && Array.isArray((week as Partial<WeeklyStudyWeek>).activities) && (week as Partial<WeeklyStudyWeek>).activities?.length === 3)
  ? {
      id: ROOTED_TOGETHER_ID,
      title: "Rooted Together",
      tag: "Marriage & Family",
      summary: "A guided year of Scripture, prayer, honest conversation and practical ways to care for one another. Make space for one weekly study and small moments of connection throughout the week.",
      headline: "Grow in Christ. Grow closer together.",
      edition: "Omeora Originals",
      searchTerms: ["married", "couples", "marriage", "relationships", "communication", "family discipleship", "prayer"],
      icon: "heart",
      cadence: "weekly",
      coupleMode: true,
      seasons: [
        { title: "Foundations", firstWeek: 1, lastWeek: 13 },
        { title: "Connection and repair", firstWeek: 14, lastWeek: 26 },
        { title: "The realities of life", firstWeek: 27, lastWeek: 39 },
        { title: "Purpose and perseverance", firstWeek: 40, lastWeek: 52 },
      ],
      days: content as unknown as WeeklyStudyWeek[],
    }
  : null;
