/**
 * First letter: type the first letter of every word of a verse, in order. Some words are shown
 * as dim hints (more at Warm-up, none at Mastery); the rest are blanks. Pure helpers, so the
 * exercise's rules can be tested without a screen.
 */
import { wordCore } from "./blank-words";

export interface LetterWord {
  /** The word as printed, with its punctuation ("“God’s"). */
  text: string;
  /** What follows it: a space, or a dash that joins it to the next word. */
  after: string;
  /** The letter or digit to type (lowercase), or null for punctuation standing alone. */
  expected: string | null;
}

/** Hint words per level: Warm-up shows about two-thirds, Recall about a third, Mastery none. */
export const HINT_FRACTIONS = [2 / 3, 1 / 3, 0] as const;

/** Wrong letters on one word before it's shown and counted as missed. */
export const MAX_TRIES = 3;

const foldAccents = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "");

/** The first letter or digit of a word, lowercase, skipping quotes and other leading marks. */
export function expectedLetter(word: string): string | null {
  const match = foldAccents(word).match(/[\p{L}\p{N}]/u);
  return match ? match[0].toLowerCase() : null;
}

/**
 * A verse's words. Whitespace and em/en dashes split words ("love—it" is two), while a hyphen
 * keeps a compound together ("full-grown" expects f).
 */
export function letterWords(text: string): LetterWord[] {
  const words: LetterWord[] = [];
  for (const piece of text.trim().split(/(\s+|[—–])/)) {
    if (!piece) continue;
    if (/^\s+$/.test(piece) || piece === "—" || piece === "–") {
      const last = words[words.length - 1];
      if (last) last.after += /^\s+$/.test(piece) ? " " : piece;
      continue;
    }
    words.push({ text: piece, after: "", expected: expectedLetter(piece) });
  }
  return words;
}

/** A key that counts as an answer: a letter or a digit. Spaces and punctuation are ignored. */
export function isAnswerKey(key: string): boolean {
  return /^[\p{L}\p{N}]$/u.test(key);
}

export function lettersMatch(expected: string, typed: string): boolean {
  return expectedLetter(typed) === expected;
}

/** Short function words that shouldn't be the only hints ("a", "I", "the", "of"). */
const isContentWord = (w: LetterWord) => wordCore(w.text).replace(/['’‘ʼ-]/g, "").length > 2;

/**
 * Which words are shown as hints for one attempt: a fresh random pick each time, from `random`
 * (seed it in tests). Hints are spread out, so there are no long runs of only hints or only
 * blanks, and when the verse has longer words, at least half the hints are among them.
 */
export function pickHints(words: LetterWord[], fraction: number, random: () => number = Math.random): number[] {
  const testable = words.map((w, i) => (w.expected ? i : -1)).filter((i) => i >= 0);
  const n = testable.length;
  const target = Math.min(n, Math.round(fraction * n));
  if (target <= 0) return [];
  if (target >= n) return testable;

  // Spread the smaller group (hints at Recall, blanks at Warm-up) evenly: split the words into
  // that many stretches and take one from each, leaning hints toward longer words.
  const content = testable.map((i) => isContentWord(words[i]));
  const hintsAreFewer = target <= n / 2;
  const fewer = hintsAreFewer ? target : n - target;
  const hint = new Array<boolean>(n).fill(!hintsAreFewer);
  let widest = 0;
  for (let j = 0; j < fewer; j++) {
    const from = Math.floor((j * n) / fewer);
    const to = Math.floor(((j + 1) * n) / fewer);
    widest = Math.max(widest, to - from);
    const weights: number[] = [];
    for (let k = from; k < to; k++) weights.push(content[k] === hintsAreFewer ? 2 : 1);
    let r = random() * weights.reduce((a, b) => a + b, 0);
    let k = from;
    for (const w of weights) {
      if (r < w) break;
      r -= w;
      k += 1;
    }
    hint[Math.min(k, to - 1)] = hintsAreFewer;
  }
  // Two picks from neighbouring stretches can touch, so the smaller group runs to 2 at most and
  // the larger one fills the gap between them.
  const maxHintRun = hintsAreFewer ? 2 : 2 * widest - 2;
  const maxBlankRun = hintsAreFewer ? 2 * widest - 2 : 2;

  // At least half the hints are real words when the verse allows it: swap a tiny hint for the
  // nearest longer word that isn't one, keeping the spread.
  if (n >= 6) {
    const needed = Math.min(Math.ceil(target / 2), content.filter(Boolean).length);
    let have = hint.filter((h, k) => h && content[k]).length;
    const tiny = hint.map((h, k) => (h && !content[k] ? k : -1)).filter((k) => k >= 0);
    for (let t = tiny.length - 1; t > 0; t--) {
      const j = Math.floor(random() * (t + 1));
      [tiny[t], tiny[j]] = [tiny[j], tiny[t]];
    }
    for (const k of tiny) {
      if (have >= needed) break;
      for (let d = 1; d < n; d++) {
        const swap = [k - d, k + d].find((m) => {
          if (m < 0 || m >= n || hint[m] || !content[m]) return false;
          const trial = [...hint];
          trial[k] = false;
          trial[m] = true;
          return longestRun(trial, true) <= maxHintRun && longestRun(trial, false) <= maxBlankRun;
        });
        if (swap !== undefined) {
          hint[k] = false;
          hint[swap] = true;
          have += 1;
          break;
        }
      }
    }
  }
  return testable.filter((_, k) => hint[k]);
}

function longestRun(flags: boolean[], value: boolean): number {
  let best = 0;
  let run = 0;
  for (const f of flags) {
    run = f === value ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/** How each word went: right on the first try, right after a wrong letter, or shown. */
export type LetterOutcome = "first" | "recovered" | "missed";

export interface LetterDrill {
  /** Outcome of each typable word so far, in order; its length is the current word's place. */
  outcomes: LetterOutcome[];
  /** Wrong letters on the current word. */
  tries: number;
}

export const startDrill = (): LetterDrill => ({ outcomes: [], tries: 0 });

/**
 * One key typed on the current word. `wrong` means a pulse and a flash; a third wrong letter
 * also shows the word and moves on.
 */
export function typeLetter(
  drill: LetterDrill,
  expected: string[],
  key: string
): { drill: LetterDrill; result: "ignored" | "correct" | "wrong" } {
  const current = expected[drill.outcomes.length];
  if (current === undefined || !isAnswerKey(key)) return { drill, result: "ignored" };
  if (lettersMatch(current, key)) {
    return { drill: { outcomes: [...drill.outcomes, drill.tries === 0 ? "first" : "recovered"], tries: 0 }, result: "correct" };
  }
  const tries = drill.tries + 1;
  if (tries >= MAX_TRIES) return { drill: { outcomes: [...drill.outcomes, "missed"], tries: 0 }, result: "wrong" };
  return { drill: { ...drill, tries }, result: "wrong" };
}

/** "I don't know": shows the current word, counted as missed. */
export function giveUp(drill: LetterDrill, expected: string[]): LetterDrill {
  if (drill.outcomes.length >= expected.length) return drill;
  return { outcomes: [...drill.outcomes, "missed"], tries: 0 };
}

export interface LetterScore {
  total: number;
  firstTry: number;
  recovered: number;
  missed: number;
  /** First-try words out of all of them; recovered words don't count. */
  accuracy: number;
}

export function scoreDrill(outcomes: LetterOutcome[], total: number): LetterScore {
  const firstTry = outcomes.filter((o) => o === "first").length;
  const recovered = outcomes.filter((o) => o === "recovered").length;
  const missed = outcomes.filter((o) => o === "missed").length;
  return { total, firstTry, recovered, missed, accuracy: total ? firstTry / total : 1 };
}

/** "18 of 20 first try · 2 recovered · 0 revealed" */
export function scoreLine(score: LetterScore): string {
  return `${score.firstTry} of ${score.total} first try · ${score.recovered} recovered · ${score.missed} revealed`;
}

/** Runs `pulse` only when the mistake vibration is switched on. */
export function pulseIfOn(enabled: boolean, pulse: () => void): boolean {
  if (!enabled) return false;
  try {
    pulse();
  } catch {
    // A buzz is a nicety; never let it break the exercise.
  }
  return true;
}
