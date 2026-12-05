import type { BookHeadings, HeadingEntry } from "./headings";
import { seededShuffle } from "./blank-words";

/**
 * The quick check at the end of a chapter in Read: a few simple questions built from the chapter
 * itself (its text and the BSB section headings), so there is no AI call and no cost. Questions
 * are the same all day for a chapter and change the next time it's read on another day.
 */

export interface QuickCheckQuestion {
  kind: "heading" | "order" | "blank";
  prompt: string;
  /** A verse with its missing word shown as a blank (fill-in questions only). */
  passage?: string;
  choices: string[];
  /** Index of the right choice. */
  answer: number;
  /** The verse the answer is in, so the reader can jump there. */
  verse: number;
}

export interface QuickCheckInput {
  bookName: string;
  chapter: number;
  verses: { verse: number; text: string }[];
  /** The whole book's headings, used for this chapter's and as other chapters' wrong answers. */
  headings: BookHeadings;
  /** Changes the questions from one day to the next (a local date is enough). */
  seed: string;
}

const MAX_QUESTIONS = 3;

const STOPWORDS = new Set(
  (
    "about above after again against also among another because been before being below between " +
    "both came come could does doing down during each even every from further have having here " +
    "herself himself into itself just know like made make many more most much must myself never " +
    "only other ourselves over said same says shall should some such than that their theirs them " +
    "themselves then there these they this those through thus told unto until upon very want were " +
    "what when where which while whom whose will with within without would your yours yourself " +
    "yourselves thee thou thine thy hath hast doth didst shalt wilt saith also unto ye yea nay " +
    "behold thereof therefore wherefore whereby herein lest away again whom whose went gave took " +
    "said tell told going let them unto beside besides toward towards around across along behind " +
    "beyond inside outside under rather still perhaps indeed surely truly whatever whoever anyone " +
    "everyone something nothing everything done come comes coming went though although whether " +
    "neither either since among amongst always often once twice"
  ).split(" ")
);

/** A rough word ending, so wrong answers look like the same kind of word ("added" vs "fulfilled"). */
function ending(word: string): string {
  if (word.endsWith("ing")) return "ing";
  if (word.endsWith("eth")) return "eth";
  if (word.endsWith("ed")) return "ed";
  if (word.endsWith("ly")) return "ly";
  if (word.endsWith("s") && !word.endsWith("ss")) return "s";
  return "";
}

/** Plain letters of a word for comparing ("Lord's," -> "lord"). */
function norm(word: string): string {
  return word.toLowerCase().replace(/[’']s$/u, "").replace(/[^\p{L}]/gu, "");
}

interface Candidate {
  word: string;
  index: number;
  proper: boolean;
}

/** Words in a verse worth blanking: no small words, and capitals only where they aren't just a sentence start. */
function candidates(text: string): Candidate[] {
  const tokens = text.split(/\s+/).filter(Boolean);
  const out: Candidate[] = [];
  tokens.forEach((token, index) => {
    const match = token.match(/^[^\p{L}]*([\p{L}][\p{L}’']*[\p{L}])[^\p{L}]*$/u);
    if (!match) return;
    const word = match[1].replace(/[’']s$/u, "");
    const letters = norm(word);
    if (letters.length < 4 || STOPWORDS.has(letters)) return;
    const startsUpper = /^\p{Lu}/u.test(word);
    if (startsUpper) {
      const prev = tokens[index - 1];
      const sentenceStart = index === 0 || /[.!?:;“"‘(—]$/u.test(prev ?? "") || /^[“"‘(]/u.test(token);
      if (sentenceStart) return;
    }
    out.push({ word, index, proper: startsUpper });
  });
  return out;
}

function blankQuestion(
  verse: { verse: number; text: string },
  chapterWords: Map<string, Candidate & { verse: number }>,
  seed: string,
  used: Set<string>
): QuickCheckQuestion | null {
  const options = candidates(verse.text).filter((c) => {
    const n = norm(c.word);
    // Skip a word the verse repeats (the other copy would give it away) or one already asked.
    return !used.has(n) && verse.text.toLowerCase().split(n).length === 2;
  });
  if (options.length === 0) return null;
  // Prefer names and longer words; let the seed choose among the best few.
  const ranked = [...options].sort((a, b) => (b.proper ? 3 : 0) + b.word.length - ((a.proper ? 3 : 0) + a.word.length));
  const pick = seededShuffle(ranked.slice(0, 3), `${seed}-pick-${verse.verse}`)[0];
  const answer = norm(pick.word);
  const inVerse = new Set(candidates(verse.text).map((c) => norm(c.word)));
  const pool = seededShuffle(
    [...chapterWords.values()].filter((c) => {
      const n = norm(c.word);
      return (
        c.proper === pick.proper &&
        !inVerse.has(n) &&
        n.slice(0, 4) !== answer.slice(0, 4) &&
        Math.abs(n.length - answer.length) <= 4
      );
    }),
    `${seed}-wrong-${verse.verse}`
  );
  // Same kind of ending first (names don't need it), then anything left.
  const kind = ending(answer);
  const alike = pick.proper ? pool : pool.filter((c) => ending(norm(c.word)) === kind);
  const distractors = [...alike, ...pool.filter((c) => !alike.includes(c))].slice(0, 2);
  if (distractors.length < 2) return null;
  const display = (w: string) => (pick.proper ? w : w.toLowerCase());
  const words = verse.text.split(/\s+/).filter(Boolean);
  words[pick.index] = words[pick.index].replace(pick.word, "_____");
  const choices = seededShuffle([pick.word, ...distractors.map((d) => d.word)].map(display), `${seed}-order-${verse.verse}`);
  used.add(answer);
  return {
    kind: "blank",
    prompt: "Which word fills the gap?",
    passage: words.join(" "),
    choices,
    answer: choices.indexOf(display(pick.word)),
    verse: verse.verse,
  };
}

/** Up to three questions for a chapter, or fewer (even none) when the chapter can't support them. */
export function buildQuickCheck(input: QuickCheckInput): QuickCheckQuestion[] {
  const { bookName, chapter, verses, headings, seed } = input;
  const key = `${bookName}-${chapter}-${seed}`;
  const questions: QuickCheckQuestion[] = [];
  const shown = verses.filter((v) => v.text.trim().length > 0);
  if (shown.length === 0) return questions;
  const lastVerse = shown[shown.length - 1].verse;

  // Section headings of this chapter (a Psalms "Book" divider isn't a section).
  const own = (headings[String(chapter)] ?? []).filter(([verse, , level]) => level >= 1 && verse <= lastVerse);
  const sections = own.filter(([, , level]) => level === 1);
  const mine = sections.length > 0 ? sections : own;

  // 1. Which of these is in this chapter? Wrong answers are headings two or more chapters away.
  if (mine.length > 0) {
    const others: HeadingEntry[] = [];
    for (const [ch, list] of Object.entries(headings)) {
      if (Math.abs(Number(ch) - chapter) < 2) continue;
      for (const h of list) if (h[2] >= 1) others.push(h);
    }
    const ownTexts = new Set(own.map((h) => h[1]));
    const wrong = seededShuffle(
      others.filter((h) => !ownTexts.has(h[1])),
      `${key}-headings`
    ).filter((h, i, list) => list.findIndex((o) => o[1] === h[1]) === i);
    if (wrong.length >= 2) {
      const right = seededShuffle(mine, `${key}-right`)[0];
      const choices = seededShuffle([right[1], wrong[0][1], wrong[1][1]], `${key}-heading-order`);
      questions.push({
        kind: "heading",
        prompt: `Which of these is in ${bookName} ${chapter}?`,
        choices,
        answer: choices.indexOf(right[1]),
        verse: right[0],
      });
    }
  }

  // 2. What comes first? Needs two or more sections in the chapter.
  if (mine.length >= 2) {
    const picked = seededShuffle(mine, `${key}-first`).slice(0, 3);
    const earliest = picked.reduce((a, b) => (b[0] < a[0] ? b : a));
    const choices = picked.map((h) => h[1]);
    questions.push({
      kind: "order",
      prompt: "Which comes first in this chapter?",
      choices,
      answer: choices.indexOf(earliest[1]),
      verse: earliest[0],
    });
  }

  // 3. Fill in a missing word, as many as it takes to make three questions.
  const chapterWords = new Map<string, Candidate & { verse: number }>();
  for (const v of shown) {
    for (const c of candidates(v.text)) {
      const n = norm(c.word);
      if (!chapterWords.has(n)) chapterWords.set(n, { ...c, verse: v.verse });
    }
  }
  const used = new Set<string>();
  const tried = new Set<number>();
  // Verses that start a sentence read better on their own than the middle of a list.
  const starts = (t: string) => /^[“"‘']?\p{Lu}/u.test(t.trim());
  const order = seededShuffle(shown, `${key}-verses`);
  for (const v of [...order.filter((x) => starts(x.text)), ...order.filter((x) => !starts(x.text))]) {
    if (questions.length >= MAX_QUESTIONS) break;
    if (v.text.split(/\s+/).length < 6 || tried.has(v.verse)) continue;
    tried.add(v.verse);
    const q = blankQuestion(v, chapterWords, key, used);
    if (q) questions.push(q);
  }

  return questions.slice(0, MAX_QUESTIONS);
}
