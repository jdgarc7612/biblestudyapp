/**
 * The Study journal: guided ways to study one passage, written privately and kept per account.
 * Three methods: SOAP (quick and simple), Listen and pray (id "prayerful": slow reading that turns
 * into prayer, run by app/listen.tsx, anchored in what the text says) and Inductive study (observe, interpret, connect,
 * apply). Plain helpers (no React, no Supabase) so they can be tested.
 */
import type { TranslationId } from "./bible-types";
import type { Reflection } from "./reflect";
import { BOOKS, chapterTitle, formatReference, getBook } from "./bible";

export type StudyMethod = "soap" | "prayerful" | "inductive";
export type SoapStep = "scripture" | "observation" | "application" | "prayer";
export type PrayerfulStep = "read" | "reflect" | "respond" | "rest";
export type InductiveStep = "observe" | "interpret" | "connect" | "apply";
export type StudyStep = SoapStep | PrayerfulStep | InductiveStep;

export interface StudyStepInfo {
  id: StudyStep;
  letter: string;
  /** An Ionicons name shown instead of the letter. */
  icon?: string;
  title: string;
  prompt: string;
  /** A line under the prompt saying what the step is for. */
  help: string;
  placeholder: string;
  /** Questions to get going, shown behind the Hint button. Free, no AI. */
  tips: string[];
  /** Writing something here is needed to finish the study. */
  required: boolean;
  /** Show the passage open on this step (it can always be opened). */
  showPassage?: boolean;
  /** Short labels shown above the writing box; a tap starts a line with one. */
  guide?: string[];
}
export type SoapStepInfo = StudyStepInfo;

export interface StudyMethodInfo {
  id: StudyMethod;
  name: string;
  /** One line on what the method is like, for choosing one. */
  tagline: string;
  /** Roughly how long it takes. */
  time: string;
  /** Said on the first screen of a study. */
  intro: string;
  steps: StudyStepInfo[];
  /** Steps whose writing makes the best one-line preview, best first. */
  preview: StudyStep[];
}

export const SOAP_STEPS: StudyStepInfo[] = [
  {
    id: "scripture",
    letter: "S",
    title: "Scripture",
    prompt: "Read the passage slowly, maybe twice.",
    help: "Then copy out the words that stand out to you. Writing them helps them sink in.",
    placeholder: "The words that stood out to me",
    tips: [
      "Read it once straight through, then again slower.",
      "Which phrase did you read twice without meaning to?",
      "Is there a word you'd underline if this were your own Bible?",
    ],
    required: false,
    showPassage: true,
  },
  {
    id: "observation",
    letter: "O",
    title: "Observation",
    prompt: "What do you notice in this passage?",
    help: "Stay with what the text actually says before deciding what it means for you.",
    placeholder: "I notice…",
    tips: [
      "Who is speaking, and to whom?",
      "Which words or ideas repeat?",
      "What does this show about God, or about Jesus?",
      "What comes just before and after it?",
    ],
    required: true,
  },
  {
    id: "application",
    letter: "A",
    title: "Application",
    prompt: "How does this apply to your life today?",
    help: "Think of one real situation, relationship or habit this speaks to.",
    placeholder: "This week I can…",
    tips: [
      "Is there a promise to trust, a command to follow, or an example to learn from?",
      "Where in your week does this meet you?",
      "Is there something to stop, start, or keep doing?",
    ],
    required: true,
  },
  {
    id: "prayer",
    letter: "P",
    title: "Prayer",
    prompt: "Write a prayer in response.",
    help: "Talk to God about what you read: thanks, confession, or asking for help to live it.",
    placeholder: "Lord…",
    tips: [
      "Thank God for something this passage shows about him.",
      "Ask for help with the application you just wrote.",
      "Pray it back in your own words.",
    ],
    required: true,
  },
];

export const PRAYERFUL_STEPS: StudyStepInfo[] = [
  {
    id: "read",
    letter: "1",
    icon: "ear-outline",
    title: "Notice",
    prompt: "Read slowly. What stands out to you?",
    help: "Read the passage twice, the second time slower, out loud if you can. Write the word or phrase that stops you.",
    placeholder: "The phrase that stood out",
    tips: [
      "Read it once for the whole, then again a phrase at a time.",
      "Where did you slow down without meaning to?",
      "Is there a word that comforted, surprised or unsettled you?",
    ],
    required: true,
    showPassage: true,
  },
  {
    id: "reflect",
    letter: "2",
    icon: "bulb-outline",
    title: "Why it matters",
    prompt: "Why might this matter for you today?",
    help: "Stay with your phrase: what it means in this passage, what it shows about God, and where it meets your life right now.",
    placeholder: "It matters because…",
    tips: [
      "What does the phrase mean in the verses around it?",
      "What does it show about who God is, or what Jesus has done?",
      "Is it a promise, a comfort, a call or a warning?",
      "Where does it touch something going on in your life right now?",
    ],
    required: true,
    showPassage: true,
  },
  {
    id: "respond",
    letter: "3",
    icon: "heart-outline",
    title: "Pray it back",
    prompt: "Turn the passage into prayer.",
    help: "Four short parts: what it teaches you about God, what to thank him for, what to confess, and what to ask.",
    placeholder: "Father…",
    tips: [
      "Start with the words of the passage, and make them yours.",
      "Is there something to thank him for, or to confess?",
      "Ask him for help to trust or obey what the passage says.",
    ],
    guide: ["Learn:", "Thank:", "Confess:", "Ask:"],
    required: true,
  },
  {
    id: "rest",
    letter: "4",
    icon: "leaf-outline",
    title: "Carry it",
    prompt: "Be still with him for a moment.",
    help: "Rest in what this passage says is true. Then, if you like, note one way to carry it into your day.",
    placeholder: "Today I'll carry…",
    tips: [
      "Say your phrase quietly to yourself a few times.",
      "What's one moment today you could remember it?",
      "Could you send it to someone who needs it?",
    ],
    required: false,
  },
];

export const INDUCTIVE_STEPS: StudyStepInfo[] = [
  {
    id: "observe",
    letter: "O",
    title: "Observe",
    prompt: "What does the passage say?",
    help: "Look closely before deciding what it means. Note the facts, as many as you can find.",
    placeholder: "Who: …",
    tips: [
      "Who is speaking, who is listening, and who is talked about?",
      "Which words or ideas repeat?",
      "Look for contrasts, comparisons, lists, commands and promises.",
      "Watch the small words: therefore, but, so that, because.",
    ],
    required: true,
    showPassage: true,
    guide: ["Who:", "What happens:", "Where and when:", "Repeated words:", "Contrasts:", "Small words:"],
  },
  {
    id: "interpret",
    letter: "I",
    title: "Interpret",
    prompt: "What did it mean to its first readers?",
    help: "Use the setting and the verses around it. Then put the main point in one sentence of your own.",
    placeholder: "Main point: …",
    tips: [
      "Why might the writer have said this, to these people, then?",
      "How does it fit what comes just before and after?",
      "What would they have understood by the key words?",
      "If you could underline one sentence as the point, which would it be?",
    ],
    required: true,
    guide: ["For them then:", "Main point:", "A question I still have:"],
  },
  {
    id: "connect",
    letter: "C",
    title: "Connect",
    prompt: "Where else does Scripture speak to this?",
    help: "Let Scripture explain Scripture. Open a few related passages below and note how they fill out this one.",
    placeholder: "This connects to…",
    tips: [
      "Does the New Testament quote or explain this passage?",
      "Does this point forward to Jesus, or back to an Old Testament promise?",
      "Is there a passage that seems to say the opposite? How do they fit together?",
    ],
    required: false,
  },
  {
    id: "apply",
    letter: "A",
    title: "Apply",
    prompt: "How should this change you?",
    help: "Start from the main point you found. Think about what to believe, how to pray and what to do.",
    placeholder: "Because this is true, I…",
    tips: [
      "Is there a truth about God to believe more deeply?",
      "Is there a sin to turn from, or a command to obey?",
      "Who could you encourage with this, this week?",
    ],
    required: true,
  },
];

export const STUDY_METHODS: Record<StudyMethod, StudyMethodInfo> = {
  soap: {
    id: "soap",
    name: "SOAP study",
    tagline: "Scripture, Observation, Application, Prayer. Simple and steady.",
    time: "About 10 minutes",
    intro: "Four short steps, one at a time. Take as long as you like; it saves as you write.",
    steps: SOAP_STEPS,
    preview: ["application", "observation", "prayer", "scripture"],
  },
  prayerful: {
    id: "prayerful",
    name: "Listen and pray",
    tagline: "Be still, read slowly, notice what stands out, and pray it back.",
    time: "About 10 minutes",
    intro:
      "Prayer that starts by listening. Be still, read a short passage twice, notice the phrase that stands out, then pray it back to God. He speaks through his Word, so stay with what the passage says.",
    steps: PRAYERFUL_STEPS,
    preview: ["reflect", "read", "respond", "rest"],
  },
  inductive: {
    id: "inductive",
    name: "Inductive study",
    tagline: "Observe, interpret, connect, apply. Dig into what the text really says.",
    time: "About 25 minutes",
    intro:
      "Study the passage the way a careful reader would: gather the facts, work out what it meant to its first readers, see how the rest of Scripture fills it out, then let it change you.",
    steps: INDUCTIVE_STEPS,
    preview: ["interpret", "apply", "observe", "connect"],
  },
};

/** The order methods are offered in. */
export const METHOD_ORDER: StudyMethod[] = ["soap", "prayerful", "inductive"];

export function methodInfo(method: StudyMethod | undefined): StudyMethodInfo {
  return (method && STUDY_METHODS[method]) || STUDY_METHODS.soap;
}

export function stepsFor(entry: { method?: StudyMethod }): StudyStepInfo[] {
  return methodInfo(entry.method).steps;
}

const ALL_STEPS = [...SOAP_STEPS, ...PRAYERFUL_STEPS, ...INDUCTIVE_STEPS];

export function soapStep(id: StudyStep): StudyStepInfo {
  return ALL_STEPS.find((s) => s.id === id) ?? SOAP_STEPS[0];
}
export const studyStep = soapStep;

const SOAP_FIELDS = new Set<StudyStep>(["scripture", "observation", "application", "prayer"]);

/** What's written for one step. SOAP keeps its four fields; other methods use `answers`. */
export function stepText(entry: Pick<StudyEntry, "method" | SoapStep | "answers">, step: StudyStep): string {
  if (entry.method === "soap" && SOAP_FIELDS.has(step)) return entry[step as SoapStep] ?? "";
  return entry.answers?.[step] ?? "";
}

/** The entry with one step's writing changed (not timestamped). */
export function withStepText(entry: StudyEntry, step: StudyStep, text: string): StudyEntry {
  if (entry.method === "soap" && SOAP_FIELDS.has(step)) return { ...entry, [step]: text };
  return { ...entry, answers: { ...entry.answers, [step]: text } };
}

/** The method most recently used, to offer it first next time. */
export function lastMethod(entries: Record<string, StudyEntry> | undefined): StudyMethod {
  return listStudies(entries)[0]?.method ?? "soap";
}

/**
 * AI hints a free reader can ask for in one study. Hints don't count toward the daily Ask AI
 * questions. Plus (not built yet) will lift this: pass `unlimited` once it exists.
 */
export const FREE_HINTS_PER_STUDY = 3;

export function hintLimit(unlimited = false): number {
  return unlimited ? Number.POSITIVE_INFINITY : FREE_HINTS_PER_STUDY;
}

export function hintsLeft(entry: Pick<StudyEntry, "hintsUsed">, unlimited = false): number {
  return Math.max(0, hintLimit(unlimited) - (entry.hintsUsed ?? 0));
}

/** Extra Ask AI questions for finishing a study, at most once a day. */
export const STUDY_BONUS_QUESTIONS = 1;

/** Extra Ask AI questions bought in the Rewards Shop, at most once a day. */
export const SHOP_BONUS_QUESTIONS = 1;

/**
 * Today's Ask AI question limit, counting the bonus if a study was finished today and the extra
 * question if one was bought in the Rewards Shop today.
 */
export function dailyQuestionLimit(
  base: number,
  bonusDate: string | null | undefined,
  today: string,
  shopDate?: string | null
): number {
  return (
    base +
    (bonusDate === today ? STUDY_BONUS_QUESTIONS : 0) +
    (shopDate === today ? SHOP_BONUS_QUESTIONS : 0)
  );
}

/**
 * One study of one passage. Entries are private; `visibility` is stored so sharing could be added
 * later. A deleted entry keeps only its passage and a `deleted` mark, so a sync doesn't bring it back.
 */
export interface StudyEntry {
  method: StudyMethod;
  book: string;
  chapter: number;
  start: number;
  end: number;
  /** "John 3:16-21", as shown when the study began. */
  reference: string;
  translation: TranslationId;
  scripture: string;
  observation: string;
  application: string;
  prayer: string;
  /** Writing for Listen and pray and Inductive studies, by step. */
  answers?: Partial<Record<StudyStep, string>>;
  /** AI hints already shown, by step, so reopening a study never calls the AI again. */
  hints: Partial<Record<StudyStep, string>>;
  hintsUsed: number;
  /** Reflect with AI on the finished study (lib/reflect.ts), and how many were asked for. */
  reflection?: Reflection;
  reflectionsUsed?: number;
  createdAt: number;
  updatedAt: number;
  finishedAt: number | null;
  visibility: "private";
  deleted?: boolean;
}

export interface Passage {
  book: string;
  chapter: number;
  start: number;
  end: number;
}

/** `end` for a study of a whole chapter, whatever its length. */
export const WHOLE_CHAPTER = 999;

export function passageReference(p: Passage): string {
  const book = getBook(p.book);
  if (!book) return "";
  if (p.start <= 1 && p.end >= WHOLE_CHAPTER) return chapterTitle(book.name, p.chapter);
  return formatReference(book.name, p.chapter, p.start, p.end);
}

export function makeStudyId(now: number = Date.now()): string {
  return `study-${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function newStudyEntry(
  p: Passage,
  translation: TranslationId,
  method: StudyMethod = "soap",
  now: number = Date.now()
): StudyEntry {
  return {
    method,
    book: p.book,
    chapter: p.chapter,
    start: p.start,
    end: Math.max(p.start, p.end),
    reference: passageReference(p),
    translation,
    scripture: "",
    observation: "",
    application: "",
    prayer: "",
    ...(method === "soap" ? {} : { answers: {} }),
    hints: {},
    hintsUsed: 0,
    createdAt: now,
    updatedAt: now,
    finishedAt: null,
    visibility: "private",
  };
}

export function newSoapEntry(p: Passage, translation: TranslationId, now: number = Date.now()): StudyEntry {
  return newStudyEntry(p, translation, "soap", now);
}

/** True once each required step has some writing. */
export function canFinish(entry: StudyEntry): boolean {
  return stepsFor(entry).every((s) => !s.required || stepText(entry, s.id).trim().length > 0);
}

/** The first step with nothing written yet, to pick a study back up there. */
export function resumeStep(entry: StudyEntry): number {
  const steps = stepsFor(entry);
  if (entry.finishedAt) return 0;
  const i = steps.findIndex((s) => s.required && !stepText(entry, s.id).trim());
  return i < 0 ? steps.length - 1 : i;
}

export interface StudyListItem extends StudyEntry {
  id: string;
}

/** Every study not deleted, newest change first. */
export function listStudies(entries: Record<string, StudyEntry> | undefined): StudyListItem[] {
  return Object.entries(entries ?? {})
    .filter(([, e]) => e && !e.deleted)
    .map(([id, e]) => ({ ...e, id }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Studies of this chapter whose verses overlap start-end. */
export function studiesCovering(
  entries: Record<string, StudyEntry> | undefined,
  book: string,
  chapter: number,
  start: number,
  end: number
): StudyListItem[] {
  return listStudies(entries).filter((e) => e.book === book && e.chapter === chapter && e.start <= end && e.end >= start);
}

/** Marks a study deleted: its writing is dropped and only a small mark stays for syncing. */
export function deletedStudy(entry: StudyEntry, now: number): StudyEntry {
  return {
    ...entry,
    scripture: "",
    observation: "",
    application: "",
    prayer: "",
    answers: undefined,
    hints: {},
    reflection: undefined,
    deleted: true,
    updatedAt: now,
  };
}

/** A short first line of what was written, for lists. */
export function studyPreview(entry: StudyEntry): string {
  const step = methodInfo(entry.method).preview.find((s) => stepText(entry, s).trim());
  return step ? stepText(entry, step).trim().replace(/\s+/g, " ").slice(0, 140) : "";
}

const BOOK_INDEX = new Map(BOOKS.map((b, i) => [b.id, i]));

/** Bible order, for anywhere studies are listed by passage. */
export function byStudyPassage(a: Passage, b: Passage) {
  return (BOOK_INDEX.get(a.book) ?? 0) - (BOOK_INDEX.get(b.book) ?? 0) || a.chapter - b.chapter || a.start - b.start;
}

/** Fixed hints for when the AI isn't available (offline build, or signed out). */
export function offlineHint(step: StudyStep): string {
  return soapStep(step).tips.join("\n");
}

/** The study's writing, step by step, for Reflect with AI. */
export function studyReflectAnswers(entry: StudyEntry) {
  return stepsFor(entry).map((s) => ({ prompt: `${s.title}: ${s.prompt}`, text: stepText(entry, s.id) }));
}
