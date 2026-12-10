import type { QuickCheckChapter } from "../data/study/quick-check/types";
import { seededShuffle } from "./blank-words";

/**
 * The quick check at the end of a chapter in Read: a few questions about what the chapter says,
 * written ahead of time for each chapter (data/study/quick-check), so there is no AI call and no
 * running cost. The wrong answers are real ways a reader might misread the chapter, and each
 * answer comes with one line on why and the verse it rests on.
 */

export interface QuickCheckQuestion {
  prompt: string;
  choices: string[];
  /** Index of the right choice. */
  answer: number;
  /** One line on why the right answer is right. */
  why: string;
  /** The verse the answer rests on, so the reader can jump there. */
  verse: number;
}

/**
 * The chapter's questions with their choices in an order that changes from day to day (seed), so
 * the right answer isn't always in the same place. Returns none when the chapter has none written.
 */
export function buildQuickCheck(chapter: QuickCheckChapter | null | undefined, seed: string): QuickCheckQuestion[] {
  if (!chapter) return [];
  return chapter.questions.map((item, i) => {
    const choices = seededShuffle([item.right, ...item.wrong], `${chapter.chapter}-${i}-${seed}`);
    return { prompt: item.q, choices, answer: choices.indexOf(item.right), why: item.why, verse: item.v };
  });
}

/** On an explicit step change, reveal the card heading only if it was scrolled off the top. */
export function quickCheckScrollTarget(cardTop: number | null, currentOffset: number): number | null {
  if (cardTop === null || cardTop >= currentOffset) return null;
  return Math.max(0, cardTop - 12);
}
