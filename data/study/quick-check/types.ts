/** One written Quick Check question about what a chapter says. */
export interface QuickCheckItem {
  /** The question, about what the chapter says (never its section headings). */
  q: string;
  /** The right answer. */
  right: string;
  /** Two wrong answers: real ways a reader might misread the chapter. */
  wrong: [string, string];
  /** One line on why the right answer is right, shown after answering. */
  why: string;
  /** The verse the answer rests on. */
  v: number;
}

export interface QuickCheckChapter {
  chapter: number;
  questions: QuickCheckItem[];
}
