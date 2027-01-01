/**
 * Badges: what each one is for, how far along someone is, and which tier they've earned.
 *
 * Everything here is worked out from what the app already keeps (streaks, studies, memory verses,
 * prayers, journal, Ask Ora history, friends) plus the dated log of chapters read (`readLog`) and a
 * few small counts kept only for badges (`badgeLog`, see lib/badge-log.ts).
 * Earned tiers are also kept in `milestonesAchieved` as "badge:<id>:<tier>", so a badge stays
 * earned if, say, a journal entry is later deleted.
 */
import { BOOKS } from "./bible";
import { localDateString } from "./date";
import { listEntries, listPrayers, type JournalEntry, type PrayerRequest } from "./journal";
import { isSecure, type MemoryCard } from "./memory";
import { challengeProgress, type MemoryChallenge } from "./memory-challenge";
import { doneDays, getPlan, isWeeklyPlan, nextDay, planUnit, STUDY_PLANS } from "./plans";
import { listStudies, STUDY_METHODS, type StudyEntry } from "./study-journal";

export type BadgeArea = "reading" | "studies" | "memory" | "prayer" | "journal" | "ai" | "friends" | "seasons";
export type BadgeGlyph =
  | "lamp"
  | "book"
  | "bible"
  | "shelf"
  | "lyre"
  | "lens"
  | "summit"
  | "laurel"
  | "highlight"
  | "signpost"
  | "sprout"
  | "heart"
  | "cards"
  | "target"
  | "flag"
  | "hands"
  | "dove"
  | "olive"
  | "stillwater"
  | "candle"
  | "quill"
  | "journal"
  | "margin"
  | "marker"
  | "ask"
  | "bookmark"
  | "scroll"
  | "letters"
  | "pair"
  | "together"
  | "megaphone"
  | "wreath"
  | "cross"
  | "sunrise"
  | "star"
  | "calendar"
  | "trail"
  | "tablets"
  | "sealed"
  | "steps"
  | "anchor";

export const BADGE_AREAS: { id: BadgeArea; name: string; color: string; for: string }[] = [
  { id: "reading", name: "Reading", color: "#4A6FA5", for: "A daily habit in the Word, and finishing whole books." },
  { id: "studies", name: "Studies", color: "#B08552", for: "Going deeper: finishing guided and passage studies." },
  { id: "memory", name: "Memory", color: "#5F8A4C", for: "Hiding the Word in your heart, verse by verse." },
  { id: "prayer", name: "Prayer", color: "#B4664D", for: "Faithfulness in prayer, and remembering how God answered." },
  { id: "journal", name: "Journal and notes", color: "#4E5D78", for: "Writing what you're learning, in the margins and the journal." },
  { id: "ai", name: "Ask Ora", color: "#7B5CC4", for: "Bringing real questions, and keeping the answers that help." },
  { id: "friends", name: "Friends", color: "#3B8584", for: "Studying and encouraging one another." },
  { id: "seasons", name: "Seasons", color: "#A33F45", for: "The church year, and years walked with Omeora." },
];

export const AREA_COLOR = Object.fromEntries(BADGE_AREAS.map((a) => [a.id, a.color])) as Record<BadgeArea, string>;

/** Everything the badges are worked out from. */
export interface BadgeFacts {
  readAny: boolean;
  longestRead: number;
  longestMemory: number;
  /** Guided studies finished, by plan id. */
  finishedPlans: string[];
  passageStudies: number;
  methodsUsed: number;
  verses: number;
  /** Longest memory card, in verses. */
  longestPassage: number;
  prayers: number;
  answered: number;
  answeredDifferently: number;
  entries: number;
  notes: number;
  highlightBooks: number;
  aiAsked: number;
  aiSaved: number;
  friends: number;
  /** Guided studies finished that you did in a group with others. */
  studiedTogether: number;
  nudgesSent: number;
  /** Whole years since the account was made, or 0 for a guest. */
  years: number;
  /** Chapters whose quick check was passed. */
  quickChecks: number;
  /** Days a memory review was finished without a miss. */
  perfectRecalls: number;
  /** Memory challenges with every verse learned. */
  challengesFinished: number;
  /** Listen and pray times finished. */
  stillTimes: number;
  /** Days with prayer in Omeora: writing, checking in on or marking a prayer answered, or Listen and pray. */
  prayerDays: number;
  /** Verses opened from an Ask Ora answer's citations. */
  citedOpened: number;
  /** Hebrew and Greek words looked up. */
  originalWords: number;
  // From the dated log of chapters read
  booksRead: number;
  readingDays: number;
  bibleChapters: number;
  lawComplete: boolean;
  prisonLetters: boolean;
  guidedDays: number;
  secureMemory: number;
  gospels: boolean;
  psalmsProverbs: boolean;
  newTestament: boolean;
  wholeBible: boolean;
  advent: boolean;
  holyWeek: boolean;
  risen: boolean;
}

export interface BadgeDef {
  id: string;
  area: BadgeArea;
  glyph: BadgeGlyph;
  name: string;
  /** The goal for each tier, lowest first. One goal means an untiered badge. */
  goals: number[];
  /** The unit shown in the metal tip under the number ("days"). Leave out for no number. */
  unit?: string;
  /** What earns the next tier (or the badge), for the list of all badges. */
  what: (goal: number) => string;
  value: (f: BadgeFacts) => number;
  /** A verse the badge calls to mind. */
  ref?: string;
}

const yes = (b: boolean) => (b ? 1 : 0);
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const BADGES: BadgeDef[] = [
  // Reading
  { id: "read-streak", area: "reading", glyph: "lamp", name: "Reading streak", goals: [7, 30, 100, 365], unit: "days", what: (g) => `Read ${g} days in a row`, value: (f) => f.longestRead, ref: "Psalm 119:105" },
  { id: "first-chapter", area: "reading", glyph: "book", name: "First chapter", goals: [1], what: () => "Read your first chapter in Omeora", value: (f) => yes(f.readAny) },
  { id: "whole-book", area: "reading", glyph: "bible", name: "Whole books", goals: [1, 5, 20], unit: "books", what: (g) => `Read every chapter of ${g} ${plural(g, "book", "books")} of the Bible`, value: (f) => f.booksRead },
  { id: "gospels", area: "reading", glyph: "shelf", name: "The Gospels", goals: [1], what: () => "Read all of Matthew, Mark, Luke and John", value: (f) => yes(f.gospels), ref: "John 20:31" },
  { id: "psalms-proverbs", area: "reading", glyph: "lyre", name: "Psalms and Proverbs", goals: [1], what: () => "Read all 150 Psalms and 31 Proverbs", value: (f) => yes(f.psalmsProverbs) },
  { id: "read-with-care", area: "reading", glyph: "lens", name: "Read with care", goals: [10, 50, 100], unit: "chapters", what: (g) => `Pass the quick check after ${g} chapters`, value: (f) => f.quickChecks, ref: "2 Timothy 2:15" },
  { id: "through-bible", area: "reading", glyph: "summit", name: "Through the Bible", goals: [1, 2], what: (g) => (g === 1 ? "Read the whole New Testament" : "Read the whole Bible"), value: (f) => (f.wholeBible ? 2 : f.newTestament ? 1 : 0), ref: "2 Timothy 3:16" },
  { id: "days-in-the-word", area: "reading", glyph: "calendar", name: "Days in the Word", goals: [14, 60, 180, 365], unit: "days", what: (g) => `Read on ${g} different days, not necessarily in a row`, value: (f) => f.readingDays },
  { id: "chapters-explored", area: "reading", glyph: "trail", name: "Chapters explored", goals: [25, 100, 300, 600], unit: "chapters", what: (g) => `Read ${g} different chapters of the Bible`, value: (f) => f.bibleChapters },
  { id: "books-of-moses", area: "reading", glyph: "tablets", name: "Books of Moses", goals: [1], what: () => "Read Genesis, Exodus, Leviticus, Numbers and Deuteronomy", value: (f) => yes(f.lawComplete) },
  { id: "prison-letters", area: "reading", glyph: "sealed", name: "Letters from prison", goals: [1], what: () => "Read Ephesians, Philippians, Colossians and Philemon", value: (f) => yes(f.prisonLetters) },
  // Studies
  { id: "studies-finished", area: "studies", glyph: "laurel", name: "Studies finished", goals: [5, 10, 14], unit: "studies", what: (g) => `Finish ${g} guided studies`, value: (f) => f.finishedPlans.length },
  { id: "passage-studies", area: "studies", glyph: "highlight", name: "Passage studies", goals: [5, 15, 40], unit: "studies", what: (g) => `Finish ${g} passage studies`, value: (f) => f.passageStudies },
  { id: "every-method", area: "studies", glyph: "signpost", name: "Every method", goals: [Object.keys(STUDY_METHODS).length], what: () => "Finish a passage study with each study method", value: (f) => f.methodsUsed },
  { id: "guided-days", area: "studies", glyph: "steps", name: "Day by day", goals: [10, 30, 75], unit: "days", what: (g) => `Finish ${g} different days across guided studies`, value: (f) => f.guidedDays },
  // Memory
  { id: "memory-streak", area: "memory", glyph: "sprout", name: "Memory streak", goals: [7, 30, 100], unit: "days", what: (g) => `Practice memory verses ${g} days in a row`, value: (f) => f.longestMemory },
  { id: "verses-hidden", area: "memory", glyph: "heart", name: "Verses hidden", goals: [10, 25, 50, 100], unit: "verses", what: (g) => `Add ${g} verses to memorize`, value: (f) => f.verses, ref: "Psalm 119:11" },
  { id: "whole-passage", area: "memory", glyph: "cards", name: "A whole passage", goals: [1], what: () => "Memorize a passage of 5 or more verses, like Psalm 23", value: (f) => yes(f.longestPassage >= 5) },
  { id: "perfect-recall", area: "memory", glyph: "target", name: "Perfect recall", goals: [10], unit: "reviews", what: (g) => `Finish a memory review without a miss on ${g} days`, value: (f) => f.perfectRecalls },
  { id: "challenge-finished", area: "memory", glyph: "flag", name: "Challenge finished", goals: [1], what: () => "Learn every verse of a memory challenge with friends", value: (f) => yes(f.challengesFinished > 0), ref: "Colossians 3:16" },
  { id: "steady-recall", area: "memory", glyph: "anchor", name: "Steady recall", goals: [5, 20, 50], unit: "cards", what: (g) => `Build strong recall on ${g} memory cards`, value: (f) => f.secureMemory },
  // Prayer
  { id: "first-prayer", area: "prayer", glyph: "hands", name: "First prayer", goals: [1], what: () => "Write your first prayer", value: (f) => yes(f.prayers > 0) },
  { id: "answered", area: "prayer", glyph: "dove", name: "Answered", goals: [1, 10, 25], unit: "answered", what: (g) => (g === 1 ? "Mark your first answered prayer" : `Mark ${g} prayers answered`), value: (f) => f.answered, ref: "Psalm 66:19" },
  { id: "your-will", area: "prayer", glyph: "olive", name: "Your will be done", goals: [1], what: () => "Record a prayer God answered differently than you asked", value: (f) => yes(f.answeredDifferently > 0), ref: "Luke 22:42" },
  { id: "be-still", area: "prayer", glyph: "stillwater", name: "Be still", goals: [1, 10, 30], unit: "times", what: (g) => (g === 1 ? "Finish your first Listen and pray" : `Finish Listen and pray ${g} times`), value: (f) => f.stillTimes, ref: "Psalm 46:10" },
  { id: "pray-without-ceasing", area: "prayer", glyph: "candle", name: "Pray without ceasing", goals: [7, 30, 100], unit: "days", what: (g) => `Pray in Omeora on ${g} different days`, value: (f) => f.prayerDays, ref: "1 Thessalonians 5:17" },
  // Journal and notes
  { id: "first-entry", area: "journal", glyph: "quill", name: "First entry", goals: [1], what: () => "Write your first journal entry", value: (f) => yes(f.entries > 0) },
  { id: "journal", area: "journal", glyph: "journal", name: "Journal", goals: [10, 50, 100], unit: "entries", what: (g) => `Write ${g} journal entries`, value: (f) => f.entries },
  { id: "margins", area: "journal", glyph: "margin", name: "In the margins", goals: [25, 100], unit: "notes", what: (g) => `Write ${g} verse notes`, value: (f) => f.notes },
  { id: "highlighter", area: "journal", glyph: "marker", name: "Highlighter", goals: [10], unit: "books", what: (g) => `Highlight verses in ${g} different books`, value: (f) => f.highlightBooks },
  // Ask Ora
  { id: "first-question", area: "ai", glyph: "ask", name: "First question", goals: [1], what: () => "Ask Omeora your first question", value: (f) => yes(f.aiAsked > 0), ref: "Matthew 7:7" },
  { id: "kept-answers", area: "ai", glyph: "bookmark", name: "Kept answers", goals: [10], unit: "saved", what: (g) => `Save ${g} answers worth coming back to`, value: (f) => f.aiSaved },
  { id: "bereans", area: "ai", glyph: "scroll", name: "Like the Bereans", goals: [25], unit: "verses", what: (g) => `Open ${g} verses that answers cite, to see for yourself`, value: (f) => f.citedOpened, ref: "Acts 17:11" },
  { id: "original-words", area: "ai", glyph: "letters", name: "Original words", goals: [10], unit: "words", what: (g) => `Look up ${g} Hebrew or Greek words`, value: (f) => f.originalWords },
  // Friends
  { id: "first-friend", area: "friends", glyph: "pair", name: "First friend", goals: [1], what: () => "Add your first friend", value: (f) => yes(f.friends > 0) },
  { id: "together", area: "friends", glyph: "together", name: "Better together", goals: [1], what: () => "Finish a guided study with friends", value: (f) => yes(f.studiedTogether > 0), ref: "Ecclesiastes 4:9" },
  { id: "encourager", area: "friends", glyph: "megaphone", name: "Encourager", goals: [10], unit: "sent", what: (g) => `Send friends ${g} encouragements in your studies`, value: (f) => f.nudgesSent, ref: "1 Thessalonians 5:11" },
  // Seasons
  { id: "advent", area: "seasons", glyph: "wreath", name: "Advent", goals: [1], what: () => "Read every day from December 1 to 24", value: (f) => yes(f.advent) },
  { id: "holy-week", area: "seasons", glyph: "cross", name: "Holy Week", goals: [1], what: () => "Read every day from Palm Sunday to Easter", value: (f) => yes(f.holyWeek) },
  { id: "risen", area: "seasons", glyph: "sunrise", name: "He is risen", goals: [1], what: () => "Read a resurrection chapter on Easter Sunday", value: (f) => yes(f.risen), ref: "Matthew 28:6" },
  { id: "years", area: "seasons", glyph: "star", name: "Years with Omeora", goals: [1, 2, 3], unit: "years", what: (g) => `${g} ${plural(g, "year", "years")} since you joined`, value: (f) => f.years },
];

/** One badge per guided study finished, drawn in the studies colour with the study's name. */
export function studyBadge(planId: string): BadgeDef | null {
  const plan = getPlan(planId);
  if (!plan) return null;
  return { id: `study-${planId}`, area: "studies", glyph: "book", name: plan.title, goals: [1], what: () => `Finish every ${planUnit(plan)} of this guided study`, value: (f) => yes(f.finishedPlans.includes(planId)) };
}

// ---- Tiers -------------------------------------------------------------------------------------

/** Metal for a tier: 1 bronze, 2 silver, 3 gold. A two-tier badge goes bronze then gold. */
export function tierMetal(tier: number, tiers: number): 1 | 2 | 3 {
  if (tiers === 2) return tier >= 2 ? 3 : 1;
  return Math.min(3, Math.max(1, tier)) as 1 | 2 | 3;
}

/** How many tiers the value reaches (0 = not earned). */
export function tierFor(def: BadgeDef, value: number): number {
  return def.goals.filter((g) => value >= g).length;
}

export const badgeKey = (id: string, tier: number) => `badge:${id}:${tier}`;

/** The best tier of each badge kept in milestonesAchieved. */
export function storedTiers(milestones: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of milestones) {
    const match = /^badge:(.+):(\d+)$/.exec(m);
    if (!match) continue;
    out[match[1]] = Math.max(out[match[1]] ?? 0, Number(match[2]));
  }
  // Streak milestones from before badges: "read-30" and "memory-7".
  for (const m of milestones) {
    const old = /^(read|memory)-(\d+)$/.exec(m);
    if (!old) continue;
    const def = BADGES.find((b) => b.id === `${old[1]}-streak`)!;
    out[def.id] = Math.max(out[def.id] ?? 0, tierFor(def, Number(old[2])));
  }
  return out;
}

export interface BadgeState {
  def: BadgeDef;
  /** Tier earned, 0 when not yet. */
  tier: number;
  value: number;
  /** The goal of the next tier, or null when every tier is earned. */
  next: number | null;
  /** The number shown in the metal tip, with its unit, or null. */
  label: { number: string; unit: string } | null;
}

export function badgeStates(facts: BadgeFacts, stored: Record<string, number> = {}): BadgeState[] {
  const defs = [...BADGES];
  // Every guided study badge is discoverable, not just those a reader already earned.
  // Unlisted plans (like a Bible-in-a-year companion) don't have a badge of their own.
  const studyDefs = STUDY_PLANS.filter((p) => !p.unlisted).map((p) => studyBadge(p.id)).filter((d): d is BadgeDef => !!d);
  const afterStudies = defs.findIndex((d) => d.id === "guided-days") + 1;
  defs.splice(afterStudies, 0, ...studyDefs);
  return defs.map((def) => {
    const value = def.value(facts);
    const tier = Math.max(tierFor(def, value), stored[def.id] ?? 0);
    const next = tier < def.goals.length ? def.goals[tier] : null;
    const shown = def.goals[Math.max(0, tier - 1)];
    const label = def.unit && tier > 0 && shown > 1 ? { number: String(shown), unit: shown === 1 ? def.unit.replace(/s$/, "") : def.unit } : null;
    return { def, tier, value, next, label };
  });
}

/** First load (and a remote merge) establishes a baseline without replaying old awards. */
export function freshBadgeAwards(previous: BadgeState[] | null, current: BadgeState[], stored: Record<string, number>): BadgeState[] {
  if (!previous) return [];
  const had = new Map(previous.map((b) => [b.def.id, b.tier]));
  return current.filter((b) => b.tier > Math.max(had.get(b.def.id) ?? 0, stored[b.def.id] ?? 0));
}

/** The level a badge's tip shows, as words for beside a small badge ("30 days"), or null. */
export function badgeLevel(b: BadgeState): string | null {
  return b.label ? `${b.label.number} ${b.label.unit}` : null;
}

// ---- Facts -------------------------------------------------------------------------------------

/** "john:3" */
export const chapterKey = (book: string, chapter: number) => `${book}:${chapter}`;

/** Easter Sunday (Western), as a local date string. */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return localDateString(new Date(year, month - 1, day));
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() + days);
  return localDateString(d);
}

const RISEN_CHAPTERS = [chapterKey("matthew", 28), chapterKey("mark", 16), chapterKey("luke", 24), chapterKey("john", 20)];

/** What the dated reading log adds up to. */
export function readingLogFacts(readLog: Record<string, string[]>) {
  const read = new Set<string>();
  for (const chapters of Object.values(readLog)) for (const c of chapters) read.add(c);
  const done = (id: string) => {
    const book = BOOKS.find((b) => b.id === id);
    if (!book) return false;
    for (let c = 1; c <= book.chapters; c++) if (!read.has(chapterKey(id, c))) return false;
    return true;
  };
  const finished = BOOKS.filter((b) => done(b.id));
  const finishedIds = new Set(finished.map((b) => b.id));
  const all = (ids: string[]) => ids.every((id) => finishedIds.has(id));

  const days = new Set(Object.keys(readLog));
  const everyDay = (from: string, to: string) => {
    for (let d = from; d <= to; d = addDays(d, 1)) if (!days.has(d)) return false;
    return true;
  };
  const years = Array.from(new Set(Object.keys(readLog).map((d) => Number(d.slice(0, 4))))).filter((y) => y > 2000);
  const advent = years.some((y) => everyDay(`${y}-12-01`, `${y}-12-24`));
  const holyWeek = years.some((y) => {
    const easter = easterSunday(y);
    return everyDay(addDays(easter, -7), easter);
  });
  const risen = years.some((y) => (readLog[easterSunday(y)] ?? []).some((c) => RISEN_CHAPTERS.includes(c)));

  return {
    booksRead: finished.length,
    readingDays: days.size,
    bibleChapters: read.size,
    lawComplete: all(["genesis", "exodus", "leviticus", "numbers", "deuteronomy"]),
    prisonLetters: all(["ephesians", "philippians", "colossians", "philemon"]),
    gospels: all(["matthew", "mark", "luke", "john"]),
    psalmsProverbs: all(["psalms", "proverbs"]),
    newTestament: BOOKS.filter((b) => b.testament === "NT").every((b) => finishedIds.has(b.id)),
    wholeBible: finished.length === BOOKS.length,
    advent,
    holyWeek,
    risen,
  };
}

/** Whole years from one local date to another ("2025-12-05" to "2026-12-05" is 1). */
export function wholeYears(from: string, to: string): number {
  const years = Number(to.slice(0, 4)) - Number(from.slice(0, 4));
  return Math.max(0, to.slice(5) < from.slice(5) ? years - 1 : years);
}

export interface BadgeSources {
  lastReadDate: string | null;
  longestReadStreak: number;
  longestMemoryStreak: number;
  memoryDeck: MemoryCard[];
  memoryChallenges: Record<string, Pick<MemoryChallenge, "verses">>;
  planProgress: Record<string, { done: Record<number, string> } & Record<string, unknown>>;
  studyEntries: Record<string, StudyEntry>;
  prayerRequests: Record<string, PrayerRequest>;
  journalEntries: Record<string, JournalEntry>;
  verseNotes: Record<string, { text: string }>;
  verseHighlights: Record<string, { color: string | null }>;
  aiAnswers: Record<string, { saved?: boolean; deleted?: boolean }>;
  onboardingBonusesClaimed: string[];
  readLog: Record<string, string[]>;
  nudgesSent: number;
  badgeLog: Record<string, string[]>;
  friends: number;
  /** Plan ids of the studies you're doing in a group. */
  groupPlans: string[];
  /** When the account was made (ISO), or null for a guest. */
  joinedAt: string | null;
}

export function badgeFacts(s: BadgeSources, today: string = localDateString()): BadgeFacts {
  const finishedPlans = Object.entries(s.planProgress ?? {})
    .filter(([id, p]) => {
      const plan = getPlan(id);
      return !!plan && doneDays(p as never).length > 0 && nextDay(plan, p as never) === null;
    })
    .map(([id]) => id);
  const studies = listStudies(s.studyEntries).filter((e) => e.finishedAt);
  const prayers = listPrayers(s.prayerRequests);
  const answered = prayers.answered;
  const highlightBooks = new Set(
    Object.entries(s.verseHighlights ?? {})
      .filter(([, h]) => h && h.color)
      .map(([id]) => id.split("-")[0])
  ).size;
  const answers = Object.values(s.aiAnswers ?? {});
  const joined = s.joinedAt ? localDateString(new Date(s.joinedAt)) : null;
  const log = s.badgeLog ?? {};
  const count = (kind: string) => (log[kind] ?? []).length;
  const deck = s.memoryDeck ?? [];
  const still = studies.filter((e) => e.method === "prayerful");
  const day = (t: number | null | undefined) => (t ? localDateString(new Date(t)) : null);
  const prayerDays = new Set<string>(log["prayer-day"] ?? []);
  const prayerTimes = [...prayers.open, ...answered].flatMap((p) => [p.createdAt, p.answeredAt, p.checkedAt]);
  for (const t of [...prayerTimes, ...still.map((e) => e.finishedAt)]) {
    const d = day(t);
    if (d) prayerDays.add(d);
  }
  return {
    readAny: !!s.lastReadDate,
    longestRead: s.longestReadStreak ?? 0,
    longestMemory: s.longestMemoryStreak ?? 0,
    finishedPlans,
    guidedDays: STUDY_PLANS.filter((p) => !isWeeklyPlan(p)).reduce((n, p) => n + p.days.filter((_, i) => !!s.planProgress?.[p.id]?.done[i + 1]).length, 0),
    secureMemory: deck.filter(isSecure).length,
    passageStudies: studies.length,
    methodsUsed: new Set(studies.map((e) => e.method ?? "soap")).size,
    verses: (s.memoryDeck ?? []).length,
    longestPassage: Math.max(0, ...deck.map((c) => c.end - c.start + 1)),
    prayers: prayers.open.length + answered.length,
    answered: answered.length,
    answeredDifferently: answered.filter((p) => p.answeredDifferently).length,
    entries: listEntries(s.journalEntries).length,
    notes: Object.values(s.verseNotes ?? {}).filter((n) => n && n.text).length,
    highlightBooks,
    aiAsked: answers.length > 0 || (s.onboardingBonusesClaimed ?? []).includes("firstAiQuestion") ? Math.max(1, answers.length) : 0,
    aiSaved: answers.filter((a) => a && a.saved && !a.deleted).length,
    friends: s.friends,
    studiedTogether: finishedPlans.filter((id) => s.groupPlans.includes(id)).length,
    nudgesSent: s.nudgesSent ?? 0,
    quickChecks: count("quick-check"),
    perfectRecalls: count("perfect-recall"),
    challengesFinished: Object.values(s.memoryChallenges ?? {}).filter((c) => {
      const p = challengeProgress(c, deck);
      return p.total > 0 && p.secure === p.total;
    }).length,
    stillTimes: still.length,
    prayerDays: prayerDays.size,
    citedOpened: count("cited-verse"),
    originalWords: count("original-word"),
    years: joined ? wholeYears(joined, today) : 0,
    ...readingLogFacts(s.readLog ?? {}),
  };
}
