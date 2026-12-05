import { daysBetweenLocalDates } from "./date";
import { listPrayers } from "./journal";
import { doneDays, getPlan, nextDay } from "./plans";
import { listStudies } from "./study-journal";
import type { PrayerRequest } from "./journal";
import type { StudyEntry } from "./study-journal";
import type { PlanProgress } from "../store/useAppStore";

/** "Your journey" on Profile: a few counts that say something about your walk, not your settings. */
export interface Journey {
  /** Verses in your memory deck. */
  verses: number;
  /** Guided studies you finished, plus passages you studied to the end. */
  studies: number;
  /** Prayers you marked answered. Only you ever see this one. */
  answered: number;
  /** Days in a row reading, counting only while it's still alive (read today or yesterday). */
  readStreak: number;
}

/** What friends may see of your journey: never prayers. */
export type SharedJourney = Pick<Journey, "verses" | "studies" | "readStreak">;

/** A streak counts while its last day is today or yesterday; after that it has ended. */
export function liveStreak(current: number, lastDate: string | null, today: string): number {
  if (!lastDate || current <= 0) return 0;
  const gap = daysBetweenLocalDates(lastDate, today);
  return gap >= 0 && gap <= 1 ? current : 0;
}

export function journeyCounts(
  s: {
    memoryDeck: unknown[];
    planProgress: Record<string, PlanProgress>;
    studyEntries: Record<string, StudyEntry>;
    prayerRequests: Record<string, PrayerRequest>;
    currentReadStreak: number;
    lastReadDate: string | null;
  },
  today: string
): Journey {
  const plansDone = Object.entries(s.planProgress).filter(([id, p]) => {
    const plan = getPlan(id);
    return !!plan && doneDays(p).length > 0 && nextDay(plan, p) === null;
  }).length;
  const passagesDone = listStudies(s.studyEntries).filter((e) => e.finishedAt).length;
  return {
    verses: s.memoryDeck.length,
    studies: plansDone + passagesDone,
    answered: listPrayers(s.prayerRequests).answered.length,
    readStreak: liveStreak(s.currentReadStreak, s.lastReadDate, today),
  };
}

export function sharedJourney(j: Journey): SharedJourney {
  return { verses: j.verses, studies: j.studies, readStreak: j.readStreak };
}
