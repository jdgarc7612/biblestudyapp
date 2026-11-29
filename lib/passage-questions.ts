import type { DeepDiveChapter } from "../data/study/deep-dive/types";

export interface PassageQuestion {
  /** Short text on the chip. */
  label: string;
  /** What is sent to Ask AI. */
  question: string;
}

/** Below this many verses a passage is "a verse or two", and chapter-wide themes may not fit it. */
const SHORT_PASSAGE = 5;

/**
 * Ask AI suggestions for the passage Home is showing, built from the chapter's Go Deeper study
 * (bundled, so no AI call): what is happening, then the study's own topics in that passage.
 * Points anchored to a verse in the passage come first; chapter-wide themes are added only for
 * longer readings, where they fit. Three at most.
 */
export function passageQuestions(
  passage: { start: number; end: number; reference: string },
  study: DeepDiveChapter | null | undefined,
): PassageQuestion[] {
  if (!study) return [];
  const ref = passage.reference;
  const out: PassageQuestion[] = [{ label: "What's happening here?", question: `What's happening in ${ref}?` }];
  const topics: string[] = study.context
    .filter((c) => c.v !== undefined && c.v >= passage.start && c.v <= passage.end)
    .map((c) => c.heading);
  if (passage.end - passage.start + 1 >= SHORT_PASSAGE) topics.push(...study.theology.map((t) => t.title));
  for (const t of topics) {
    if (out.length >= 3) break;
    if (out.some((q) => q.label === t)) continue;
    out.push({ label: t, question: `Tell me more about "${t}" in ${ref}.` });
  }
  if (out.length < 3) out.push({ label: "What does this mean for me?", question: `How can I live out ${ref} this week?` });
  return out;
}
