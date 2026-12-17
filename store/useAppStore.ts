import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { liveItStepId, snapQuarterHour } from "../lib/nudge-reminders";
import { track } from "../lib/activity";
import { analyticsEvent } from "../lib/analytics";
import { AI_DAILY_QUESTION_LIMIT } from "../lib/ai-config";
import { DEFAULT_TRANSLATION, TranslationId } from "../lib/bible-types";
import { localDateString } from "../lib/date";
import {
  activeStreakCelebrations, EMPTY_STREAK_CELEBRATIONS, queueStreakCelebration,
  scopeStreakCelebrations, type PendingStreakCelebrations, type StreakCelebrations,
} from "../lib/streak-celebration";
import { withBadgeEvent, type BadgeEventKind } from "../lib/badge-log";
import {
  DAILY_ROUTINE_TOKEN_CAP,
  DAILY_SESSION_TOKENS,
  EXTRA_QUESTION_COST,
  ONBOARDING_BONUS,
  PERFECT_RECALL_BONUS,
  RESTORE_COST_PER_DAY,
  restoreOffer,
  restoredStreak,
  type StreakBreak,
  STREAK_MILESTONES,
  StreakKind,
  updateStreakForToday,
} from "../lib/rewards";
import {
  addCard,
  migrateCard,
  scoreRecallAttempt,
  undoMemoryRecall,
  type RecallAttempt,
  type RecallResult,
  type SessionKind,
  type MemoryCard,
  type MemoryList,
  type MemoryMethod,
  type NewMemoryCard,
} from "../lib/memory";
import type { MemoryChallenge } from "../lib/memory-challenge";
import {
  addAnswer,
  answersFromChat,
  deleteAnswer,
  setAnswerSaved,
  type AiAnswer,
} from "../lib/ai-answers";
import { verseSuggestionsLeft } from "../lib/verse-suggest";
import { REFLECTIONS_PER_ITEM, type PlanReflection, type Reflection } from "../lib/reflect";
import storage from "../lib/storage";
import {
  clampTextSize,
  DEFAULT_READING_FONT,
  DEFAULT_TEXT_SIZE,
  getReadingFont,
  getReadingTheme,
  type ReadingFontId,
  type ReadingThemeId,
} from "../lib/reading-prefs";
import { DEFAULT_APPEARANCE, normalizeAppearance, type Appearance } from "../lib/appearance";
import { DEFAULT_TABS, normalizeTabs, type MiddleTab } from "../lib/tab-bar";
import type { HomeGoal } from "../lib/home-goal";
import {
  canFinish,
  dailyQuestionLimit,
  deletedStudy,
  hintsLeft,
  makeStudyId,
  methodInfo,
  newStudyEntry,
  stepText,
  withStepText,
  type Passage,
  type StudyEntry,
  type StudyMethod,
  type StudyStep,
} from "../lib/study-journal";
import {
  deletedEntry,
  deletedPrayer,
  makeJournalId,
  newJournalEntry,
  newPrayer,
  withCategory,
  withAnswer,
  withCheckIn,
  withVerse,
  type JournalEntry,
  type JournalVerse,
  type PrayerCategory,
  type PrayerRequest,
} from "../lib/journal";
import { cancelNudgePush, syncNudgeReminder } from "../lib/nudge-push";
import { getLiveItSuggestion, LIVE_IT_TEXT_LIMIT } from "../lib/live-it";
import {
  deletedStep,
  getSavedStep,
  savedStepKey,
  makeStepId,
  newLiveItStep,
  newNudge,
  withOutcome,
  withReminder,
  withStatus,
  withStepVerse,
  withText,
  type StepStatus,
  type WalkStep,
} from "../lib/nudges";
import { deletedReflection, makeReflectionId, newReflection, withReflectionNudge, type ChapterReflection } from "../lib/reflections";
import {
  applyHighlight,
  type HighlightColor,
  type SavedVerse,
  type VerseHighlight,
} from "../lib/verse-marks";

export type { MemoryCard, MemoryList, MemoryMethod, NewMemoryCard } from "../lib/memory";
export type { MemoryChallenge } from "../lib/memory-challenge";
export type { AiAnswer } from "../lib/ai-answers";
export type { StudyEntry } from "../lib/study-journal";

export interface MemoryReminder {
  enabled: boolean;
  /** Local time, 24-hour. */
  hour: number;
  minute: number;
  updatedAt: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  verseReference?: string;
  createdAt: string;
  /** For an answer: its entry in `aiAnswers` (history), so the bubble can save or delete it. */
  answerId?: string;
}

export type OnboardingBonusKey = "firstRead" | "firstCard" | "firstAiQuestion";

/** A personal study note on a verse or range. Empty text marks a deleted note, so a sync doesn't bring it back. */
export interface VerseNote {
  text: string;
  /** The reference as shown when the note was written, e.g. "John 3:16-17". */
  reference: string;
  updatedAt: number;
}

/** The passage someone last opened the study panel on; Home picks their study back up here. */
export interface StudyLocation {
  book: string;
  chapter: number;
  start: number;
  end: number;
}

/** Progress through one guided study: which days are done, and the local date each was marked. */
export interface PlanProgress {
  startedOn: string;
  done: Record<number, string>;
  updatedAt: number;
}

/**
 * An answer to a guided study's reflection question. Empty text marks a deleted answer.
 * Answers are private today; visibility is stored per answer so sharing can be added later.
 */
export interface PlanAnswer {
  text: string;
  updatedAt: number;
  visibility: "private";
}

export interface ReadingLocation {
  book: string;
  chapter: number;
  /** The verse near the top of the screen when reading stopped (an estimate). */
  verse?: number;
}

interface AppState {
  tokenBalance: number;
  memoryDeck: MemoryCard[];
  /** The method Memory sessions start with ("smart" picks per card); a session can switch. */
  memoryMethod: MemoryMethod;
  /** A light pulse on a wrong answer in Memory, and on a grade tap. This device only; on by default. */
  hapticOnMistake: boolean;
  /** The person's own named lists of memory verses, keyed "list-...". */
  memoryLists: Record<string, MemoryList>;
  /** Verses learned alongside family or a group (lib/memory-challenge.ts). Progress stays per person. */
  memoryChallenges: Record<string, MemoryChallenge>;
  /** Local date a Review session was last finished; Home stops reminding after that. */
  memoryReviewDoneDate: string | null;
  /** Local date the Home reminder was put away for the day (this device only). */
  memoryNudgeDismissedDate: string | null;
  /** The phone reminder (native app only; the web app reminds on Home). */
  memoryReminder: MemoryReminder;
  /** The conversation on the Ask AI tab (this device only; "New chat" clears it). */
  chatMessages: ChatMessage[];
  /** Every answer kept, saved or not (lib/ai-answers.ts), keyed by id. Synced. */
  aiAnswers: Record<string, AiAnswer>;
  displayName: string;

  // Reading
  translation: TranslationId;
  lastRead: ReadingLocation | null;
  /** Bible text size in Read (lib/reading-prefs.ts TEXT_SIZES index). This device only. */
  readerTextSize: number;
  /** Bold the first letters of each word in Read (lib/reading-prefs.ts boldStartSegments). This device only. */
  readerBoldStart: boolean;
  /** Playback speed of the audio Bible in Read (constants/audio.ts AUDIO_RATES). This device only. */
  audioRate: number;
  /** Bible text font in Read (lib/reading-prefs.ts READING_FONTS). This device only. */
  readerFont: ReadingFontId;
  /** Offer a quick check at the end of each chapter in Read (lib/quick-check.ts). This device only. */
  chapterQuickCheck: boolean;
  /** Show the Reflect card at the end of each chapter in Read (components/read/reflect-card.tsx). Kept under its first name, Live It. */
  liveItCard: boolean;
  setLiveItCard: (on: boolean) => void;
  /** Dark, light or Auto (lib/appearance.ts). This device only. */
  appearance: Appearance;
  /** The tabs between Home and Profile (lib/tab-bar.ts). This device only. */
  tabBar: MiddleTab[];
  setTabBar: (tabs: MiddleTab[]) => void;
  /** The reading theme in use (lib/reading-prefs.ts). Synced. */
  readingTheme: ReadingThemeId;
  /** Reading themes bought in the Rewards Shop. Synced. */
  ownedReadingThemes: ReadingThemeId[];
  /** What brings them here (lib/home-goal.ts): sets the main card on Home. Synced. Null until asked. */
  homeGoal: HomeGoal | "skipped" | null;

  // Study notes, keyed by verse range id ("john-3-16-17").
  verseNotes: Record<string, VerseNote>;
  lastStudy: StudyLocation | null;

  // Read tab marks (lib/verse-marks.ts), keyed by verse range id. Saved verses are not Memory.
  verseHighlights: Record<string, VerseHighlight>;
  savedVerses: Record<string, SavedVerse>;

  // Guided studies (data/study/plans.ts): the plan Home follows, and progress per plan.
  activePlanId: string | null;
  planProgress: Record<string, PlanProgress>;
  /** Keyed "planId/day/question" (day and question from 1), see lib/plans.ts. */
  planAnswers: Record<string, PlanAnswer>;
  /** Reflect with AI on a plan day's answers, keyed "plan-id/day" (lib/reflect.ts). */
  planReflections: Record<string, PlanReflection>;
  /** Studies saved for later from their info page, keyed by plan id. Unsaving keeps a dated record so it syncs. */
  savedPlans: Record<string, { saved: boolean; updatedAt: number }>;

  /** Study journal entries (lib/study-journal.ts), keyed "study-...". Private, synced. */
  studyEntries: Record<string, StudyEntry>;
  /** Local date a study was last finished, which adds a bonus Ask AI question that day. */
  aiStudyBonusDate: string | null;
  /** Suggest verses on journal entries: the day of the last tap and how many that day (lib/verse-suggest.ts). */
  verseSuggestDate: string | null;
  verseSuggestUsed: number;
  /** Local date an extra Ask AI question was bought in the Rewards Shop (one a day). */
  aiShopBonusDate: string | null;

  /** Journal (lib/journal.ts): free entries and prayers. Private, synced, never logged or sent to AI. */
  journalEntries: Record<string, JournalEntry>;
  prayerRequests: Record<string, PrayerRequest>;
  /** Nudges (lib/nudges.ts), and Live It steps saved before Reflect replaced Live It's card. Private, synced, never logged or sent to AI. */
  walkSteps: Record<string, WalkStep>;
  liveItSteps: Record<string, WalkStep>;
  liveItOwnerId: string | null;
  /** Reflect answers (lib/reflections.ts), kept with their chapter. Private, synced, never logged or sent to AI. */
  chapterReflections: Record<string, ChapterReflection>;
  /** The one-time "Save a nudge" tip on the nudge icon has been seen (this device only). */
  nudgeTipSeen: boolean;
  /** When Home last showed the nudge tip, so it waits a week. This device only. */
  nudgeTipShownAt: number | null;

  // Read streak
  currentReadStreak: number;
  longestReadStreak: number;
  lastReadDate: string | null;
  /** No longer used: Restore streak replaced freezes (kept so older synced copies still load). */
  readStreakFreezesAvailable: number;

  // Memory streak
  currentMemoryStreak: number;
  longestMemoryStreak: number;
  lastMemoryCompletionDate: string | null;
  memoryStreakFreezesAvailable: number;
  /** Streaks that ended today after a gap you can still restore (this device only). */
  streakBreaks: Partial<Record<StreakKind, StreakBreak | null>>;
  /** Device only; sync does not create or replay Home animation events. */
  streakCelebrations: StreakCelebrations;

  // Earning caps / anti-gaming
  tokensEarnedToday: number;
  tokensEarnedTodayDate: string | null;
  perfectRecallBonusDate: string | null;
  milestonesAchieved: string[];
  /** Chapters read, by local date ("2026-12-05": ["john:3"]). A day with none was read before the log began. Synced. */
  readLog: Record<string, string[]>;
  /** Nudges sent to friends in shared studies (counts toward the Encourager badge). Synced. */
  nudgesSent: number;
  /**
   * Small things counted for badges, by kind, each a list of unique keys (so the same chapter's
   * quick check on the same day counts once). Kinds are in lib/badges.ts BADGE_EVENTS. Synced.
   */
  badgeLog: Record<string, string[]>;
  onboardingBonusesClaimed: OnboardingBonusKey[];

  // AI usage: a free daily cap on live questions (stored on this device).
  aiFreeQuestionsAskedToday: number;
  aiFreeQuestionsAskedTodayDate: string | null;

  // Account sync (see lib/sync.ts). Cards removed on any device, so a sync doesn't bring them back.
  deletedCardIds: string[];
  /** The account this device last synced with; null while browsing as a guest. */
  syncedUserId: string | null;
  /** When synced data last changed on this device (ms). */
  syncUpdatedAt: number;

  setTokenBalance: (amount: number) => void;
  addTokens: (amount: number) => void;
  spendTokens: (amount: number) => boolean;
  /** Adds a verse (false if it's already there or its text is empty). Collection tags merge into an existing card. */
  addToMemoryDeck: (card: NewMemoryCard) => boolean;
  /** Adds several (a pack); returns how many were new. */
  addManyToMemoryDeck: (cards: NewMemoryCard[]) => number;
  removeFromMemoryDeck: (id: string) => void;
  /** Score and save one completed attempt against the current copy of the card. */
  saveMemoryAttempt: (id: string, kind: SessionKind, attempt: RecallAttempt, now: Date) =>
    { before: MemoryCard; result: RecallResult } | undefined;
  /** Puts a card back exactly as it was (undo in a session). */
  restoreMemoryCard: (card: MemoryCard) => void;
  setCardCollections: (id: string, collections: string[]) => void;
  setMemoryMethod: (method: MemoryMethod) => void;
  setHapticOnMistake: (on: boolean) => void;
  /** Records that a Review session was finished today. */
  markMemoryReviewDone: () => void;
  dismissMemoryNudge: () => void;
  setMemoryReminder: (reminder: Omit<MemoryReminder, "updatedAt">) => void;
  /** Creates one of the person's own lists and returns its id. */
  createMemoryList: (name: string) => string;
  renameMemoryList: (id: string, name: string) => void;
  deleteMemoryList: (id: string) => void;
  /** Saves a challenge this person started or joined (the verses are added separately). */
  saveMemoryChallenge: (challenge: MemoryChallenge) => void;
  /** Leaves a challenge: its tag comes off the cards, the cards and their progress stay. */
  leaveMemoryChallenge: (id: string) => void;
  addChatMessage: (message: ChatMessage) => void;
  clearChat: () => void;
  /** Keeps an answer in history and returns its id. Never calls the AI. */
  recordAiAnswer: (id: string, entry: Pick<AiAnswer, "question" | "answer" | "reference" | "rangeId" | "translation">) => void;
  setAiAnswerSaved: (id: string, saved: boolean) => void;
  deleteAiAnswer: (id: string) => void;
  setDisplayName: (name: string) => void;
  setTranslation: (translation: TranslationId) => void;
  setLastRead: (location: ReadingLocation) => void;
  setReaderTextSize: (index: number) => void;
  setReaderBoldStart: (on: boolean) => void;
  setAudioRate: (rate: number) => void;
  setReaderFont: (id: ReadingFontId) => void;
  setChapterQuickCheck: (on: boolean) => void;
  setAppearance: (appearance: Appearance) => void;
  setReadingTheme: (id: ReadingThemeId) => void;
  setHomeGoal: (goal: HomeGoal | "skipped") => void;
  /** Buys a reading theme with tokens and starts using it. False if it can't be bought. */
  purchaseReadingTheme: (id: ReadingThemeId) => boolean;
  /**
   * Records today's extra Ask AI question. With `charge`, spends the tokens (false if there aren't
   * enough); without, only marks the day (it was already bought on another device).
   */
  markExtraQuestionBought: (charge: boolean) => boolean;
  /** Saves (or, with empty text, deletes) the note on a verse range. */
  saveVerseNote: (id: string, reference: string, text: string) => void;
  setLastStudy: (location: StudyLocation) => void;
  /** Highlights (or, with null, clears) verses start-end of one chapter. */
  setVerseHighlight: (book: string, chapter: number, start: number, end: number, color: HighlightColor | null) => void;
  /** Adds a verse or range to Saved. Never touches the Memory deck. */
  saveVerse: (id: string, entry: Pick<SavedVerse, "reference" | "translation" | "text">) => void;
  unsaveVerse: (id: string) => void;
  /**
   * Saves a journal entry's writing and verse; with no id, makes a new one (only if there's
   * something written). Returns the entry's id, or null when nothing was made.
   */
  saveJournalEntry: (id: string | null, text: string, verse?: JournalVerse | null) => string | null;
  deleteJournalEntry: (id: string) => void;
  /**
   * Saves a prayer's words; with no id, adds a new one, optionally with the passage it was prayed
   * from and what stood out. Returns its id, or null if empty.
   */
  savePrayer: (
    id: string | null,
    text: string,
    category?: PrayerCategory | null,
    from?: { verse?: JournalVerse; heard?: string }
  ) => string | null;
  /** Ties a prayer to a passage or, with null, to none. */
  setPrayerVerse: (id: string, verse: JournalVerse | null) => void;
  /** Checks on a prayer that's still being prayed: it comes back for its next check-in later. */
  checkInPrayer: (id: string) => void;
  /** Files a prayer under a category or, with null, under none. */
  setPrayerCategory: (id: string, category: PrayerCategory | null) => void;
  /** Marks a prayer answered (with a note on how, and whether differently) or, with null, back to still praying. */
  setPrayerAnswered: (id: string, answered: { note?: string; differently?: boolean } | null) => void;
  deletePrayer: (id: string) => void;
  /** Saves a nudge's words; with no id, adds a new one, optionally with a passage. Returns its id, or null if empty. */
  saveLiveItStep: (sourceId: string, text: string) => string | null;
  editLiveItStep: (id: string, text: string) => void;
  saveNudge: (id: string | null, text: string, verse?: JournalVerse) => string | null;
  /** Saves an answer to one of a chapter's Reflect questions. Returns its id, or null if empty and not allowed empty. */
  saveReflection: (book: string, chapter: number, question: number, text: string, allowEmpty?: boolean) => string | null;
  /** Keeps the nudge saved from an answer's pause with that answer. */
  linkReflectionNudge: (id: string, nudgeId: string) => void;
  deleteReflection: (id: string) => void;
  /** Ties a nudge to a passage or, with null, to none. */
  setStepVerse: (id: string, verse: JournalVerse | null) => void;
  /** When to come back to a nudge, or null for no reminder. `line` is the notification line, if they edited it. */
  setStepReminder: (id: string, at: number | null, line?: string | null) => void;
  /** Did it, not yet, let it go, or back to open; with a note on how it went when done. */
  setStepStatus: (id: string, status: StepStatus, note?: string) => void;
  setStepOutcome: (id: string, note: string) => void;
  deleteStep: (id: string) => void;
  markNudgeTipSeen: () => void;
  /** Records that Home showed the nudge tip, so it doesn't return for a week. */
  markNudgeTipShown: (at: number) => void;
  /** Makes a plan the active one, starting it fresh if it's new or already finished. */
  startPlan: (id: string, totalDays: number) => void;
  /** Starts a plan over from day 1. */
  restartPlan: (id: string) => void;
  /** Marks a day done (or not). Finishing the last day ends the plan. */
  setPlanDayDone: (id: string, day: number, done: boolean, totalDays: number) => void;
  /** Stops following the active plan on Home; its progress is kept. */
  leavePlan: () => void;
  /** Saves a study for later, or takes it off the saved list. */
  toggleSavedPlan: (id: string) => void;
  /** Saves (or, with empty text, deletes) an answer to a reflection question. */
  savePlanAnswer: (id: string, text: string) => void;
  /** Keeps a plan day's AI reflection and counts it. False when none are left. */
  savePlanReflection: (id: string, reflection: Reflection) => boolean;
  /** Keeps a study's AI reflection and counts it. False when none are left. */
  saveStudyReflection: (id: string, reflection: Reflection) => boolean;
  /** Starts a new study of a passage with a method (SOAP by default) and returns its id. */
  startStudy: (passage: Passage, method?: StudyMethod) => string;
  /** Saves writing in one step of a study. */
  saveStudyStep: (id: string, step: StudyStep, text: string) => void;
  /** Counts one Suggest verses tap for today. False when none are left (lib/verse-suggest.ts). */
  recordVerseSuggestion: () => boolean;
  /** Keeps an AI hint on the study and counts it. False when none are left. */
  recordStudyHint: (id: string, step: StudyStep, hint: string) => boolean;
  /** Finishes a study. Returns true when this earned today's bonus Ask AI question. */
  finishStudy: (id: string) => boolean;
  /** Deletes a study; only a small mark stays so a sync does not bring it back. */
  deleteStudy: (id: string) => void;

  /** Counts today toward the read streak and, with a chapter, adds it to the reading log. */
  logReadEngagement: (chapter?: { book: string; chapter: number }) => void;
  /** Keeps badges earned ("badge:<id>:<tier>") so they stay earned. */
  recordBadges: (keys: string[]) => void;
  noteNudgeSent: () => void;
  /** Counts one thing toward a badge, once per key. */
  noteBadgeEvent: (kind: BadgeEventKind, key: string) => void;
  logMemoryEngagement: () => void;
  scopeStreakCelebrations: (ownerId: string | null) => void;
  takeStreakCelebrations: (day: string, ownerId: string | null) => PendingStreakCelebrations;
  awardPerfectRecallBonus: () => void;
  /** Pays to restore a streak that ended after 1 or 2 missed days. False if it can't. */
  restoreStreak: (kind: StreakKind) => boolean;
  /** Turns down today's restore offer, so the streak starts over. */
  dismissStreakRestore: (kind: StreakKind) => void;
  claimOnboardingBonus: (key: OnboardingBonusKey) => void;
  aiQuestionsRemainingToday: () => number;
  recordAiQuestionAsked: () => void;
  /** The server's count of today's free questions for this account. */
  setAiQuestionsUsedToday: (used: number) => void;
  /** Back to a fresh guest profile on this device (after signing out or deleting the account). */
  resetLocalData: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => {
      const earnRoutineTokens = (amount: number) => {
        const today = localDateString();
        const state = get();
        const earnedToday = state.tokensEarnedTodayDate === today ? state.tokensEarnedToday : 0;
        const room = Math.max(0, DAILY_ROUTINE_TOKEN_CAP - earnedToday);
        const grant = Math.min(amount, room);
        set({
          tokenBalance: state.tokenBalance + grant,
          tokensEarnedToday: earnedToday + grant,
          tokensEarnedTodayDate: today,
        });
      };

      const checkMilestone = (kind: StreakKind, streakValue: number) => {
        const bonus = STREAK_MILESTONES[streakValue];
        if (!bonus) return;
        const key = `${kind}-${streakValue}`;
        const state = get();
        if (state.milestonesAchieved.includes(key)) return;
        set({
          tokenBalance: state.tokenBalance + bonus,
          milestonesAchieved: [...state.milestonesAchieved, key],
        });
      };

      return {
      tokenBalance: 0,
      memoryDeck: [],
      memoryMethod: "smart",
      hapticOnMistake: true,
      memoryLists: {},
      memoryChallenges: {},
      memoryReviewDoneDate: null,
      memoryNudgeDismissedDate: null,
      memoryReminder: { enabled: false, hour: 8, minute: 0, updatedAt: 0 },
      chatMessages: [],
      aiAnswers: {},
      displayName: "You",

      translation: DEFAULT_TRANSLATION,
      lastRead: null,
      readerTextSize: DEFAULT_TEXT_SIZE,
      readerBoldStart: false,
      audioRate: 1,
      readerFont: DEFAULT_READING_FONT,
      chapterQuickCheck: true,
      liveItCard: true,
      appearance: DEFAULT_APPEARANCE,
      tabBar: DEFAULT_TABS,
      readingTheme: "default",
      ownedReadingThemes: [],
      homeGoal: null,

      currentReadStreak: 0,
      longestReadStreak: 0,
      lastReadDate: null,
      readStreakFreezesAvailable: 0,

      currentMemoryStreak: 0,
      longestMemoryStreak: 0,
      lastMemoryCompletionDate: null,
      memoryStreakFreezesAvailable: 0,
      streakBreaks: {},
      streakCelebrations: EMPTY_STREAK_CELEBRATIONS,

      tokensEarnedToday: 0,
      tokensEarnedTodayDate: null,
      perfectRecallBonusDate: null,
      milestonesAchieved: [],
      readLog: {},
      nudgesSent: 0,
      badgeLog: {},
      onboardingBonusesClaimed: [],

      aiFreeQuestionsAskedToday: 0,
      aiFreeQuestionsAskedTodayDate: null,

      verseNotes: {},
      lastStudy: null,

      verseHighlights: {},
      savedVerses: {},

      activePlanId: null,
      planProgress: {},
      planAnswers: {},
      planReflections: {},
      savedPlans: {},

      studyEntries: {},
      aiStudyBonusDate: null,
      verseSuggestDate: null,
      verseSuggestUsed: 0,
      aiShopBonusDate: null,

      journalEntries: {},
      prayerRequests: {},
      walkSteps: {},
      liveItSteps: {},
      liveItOwnerId: null,
      chapterReflections: {},
      nudgeTipSeen: false,
      nudgeTipShownAt: null,

      deletedCardIds: [],
      syncedUserId: null,
      syncUpdatedAt: 0,

      setTokenBalance: (amount) => set({ tokenBalance: amount }),

      addTokens: (amount) =>
        set((state) => ({ tokenBalance: state.tokenBalance + amount })),

      spendTokens: (amount) => {
        const current = get().tokenBalance;
        if (current < amount) return false;
        set({ tokenBalance: current - amount });
        return true;
      },

      addToMemoryDeck: (card) => {
        const result = addCard(get().memoryDeck, card);
        if (result.deck === get().memoryDeck) return false;
        set((state) => ({
          memoryDeck: result.deck,
          deletedCardIds: state.deletedCardIds.filter((d) => d !== card.id),
        }));
        if (result.added) {
          get().claimOnboardingBonus("firstCard");
          track("memorize_add", card.id);
          analyticsEvent("verse_memorized", { verses: 1 });
        }
        return result.added;
      },

      addManyToMemoryDeck: (cards) => {
        let deck = get().memoryDeck;
        let added = 0;
        for (const card of cards) {
          const result = addCard(deck, card);
          deck = result.deck;
          if (result.added) added++;
        }
        const ids = new Set(cards.map((c) => c.id));
        set((state) => ({ memoryDeck: deck, deletedCardIds: state.deletedCardIds.filter((d) => !ids.has(d)) }));
        if (added > 0) {
          get().claimOnboardingBonus("firstCard");
          track("memorize_add", `${added} verses`);
          analyticsEvent("verse_memorized", { verses: added });
        }
        return added;
      },

      removeFromMemoryDeck: (id) =>
        set((state) => ({
          memoryDeck: state.memoryDeck.filter((c) => c.id !== id),
          deletedCardIds: [...state.deletedCardIds.filter((d) => d !== id), id].slice(-500),
        })),

      saveMemoryAttempt: (id, kind, attempt, now) => {
        const before = get().memoryDeck.find((c) => c.id === id);
        if (!before) return undefined;
        const result = scoreRecallAttempt(before, kind, attempt, now);
        set((state) => ({ memoryDeck: state.memoryDeck.map((c) => (c.id === id ? result.card : c)) }));
        get().logMemoryEngagement();
        track("memory_card", id);
        return { before, result };
      },

      restoreMemoryCard: (card) =>
        set((state) => ({
          memoryDeck: state.memoryDeck.map((c) => (c.id === card.id ? undoMemoryRecall(card, new Date()) : c)),
        })),

      setCardCollections: (id, collections) =>
        set((state) => ({
          memoryDeck: state.memoryDeck.map((c) =>
            c.id === id ? { ...c, collections: Array.from(new Set(collections)), updatedAt: Date.now() } : c
          ),
        })),

      setMemoryMethod: (method) => set({ memoryMethod: method }),
      setHapticOnMistake: (on) => set({ hapticOnMistake: on }),

      markMemoryReviewDone: () => {
        if (get().memoryReviewDoneDate !== localDateString()) {
          track("memory_review_done");
          analyticsEvent("memory_practice_complete");
        }
        set({ memoryReviewDoneDate: localDateString() });
      },
      dismissMemoryNudge: () => set({ memoryNudgeDismissedDate: localDateString() }),
      setMemoryReminder: (reminder) => set({ memoryReminder: { ...reminder, updatedAt: Date.now() } }),

      saveMemoryChallenge: (challenge) => {
        if (!get().memoryChallenges[challenge.id]) track("memory_challenge");
        set((state) => ({ memoryChallenges: { ...state.memoryChallenges, [challenge.id]: challenge } }));
      },

      leaveMemoryChallenge: (id) =>
        set((state) => {
          const challenge = state.memoryChallenges[id];
          if (!challenge) return {};
          const now = Date.now();
          return {
            memoryChallenges: { ...state.memoryChallenges, [id]: { ...challenge, left: true, updatedAt: now } },
            memoryDeck: state.memoryDeck.map((c) =>
              c.collections.includes(id) ? { ...c, collections: c.collections.filter((x) => x !== id), updatedAt: now } : c
            ),
          };
        }),

      createMemoryList: (name) => {
        const id = `list-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        const now = Date.now();
        set((state) => ({
          memoryLists: { ...state.memoryLists, [id]: { name: name.trim() || "My list", createdAt: now, updatedAt: now } },
        }));
        return id;
      },

      renameMemoryList: (id, name) =>
        set((state) => {
          const list = state.memoryLists[id];
          if (!list || !name.trim()) return state;
          return { memoryLists: { ...state.memoryLists, [id]: { ...list, name: name.trim(), updatedAt: Date.now() } } };
        }),

      deleteMemoryList: (id) =>
        set((state) => {
          const list = state.memoryLists[id];
          if (!list) return state;
          const now = Date.now();
          return {
            memoryLists: { ...state.memoryLists, [id]: { ...list, deleted: true, updatedAt: now } },
            memoryDeck: state.memoryDeck.map((c) =>
              c.collections.includes(id)
                ? { ...c, collections: c.collections.filter((x) => x !== id), updatedAt: now }
                : c
            ),
          };
        }),

      addChatMessage: (message) =>
        set((state) => ({ chatMessages: [...state.chatMessages, message] })),

      clearChat: () => set({ chatMessages: [] }),

      recordAiAnswer: (id, entry) => {
        // The verse reference only; never the question or the answer.
        track("ask_ai", entry.reference ?? null);
        set((state) => ({ aiAnswers: addAnswer(state.aiAnswers, id, entry, Date.now()) }));
      },

      setAiAnswerSaved: (id, saved) => {
        if (saved) track("answer_save");
        set((state) => ({ aiAnswers: setAnswerSaved(state.aiAnswers, id, saved, Date.now()) }));
      },

      deleteAiAnswer: (id) =>
        set((state) => ({
          aiAnswers: deleteAnswer(state.aiAnswers, id, Date.now()),
          // The bubble stays in the conversation; it just isn't linked to history any more.
          chatMessages: state.chatMessages.map((m) => (m.answerId === id ? { ...m, answerId: undefined } : m)),
        })),

      setDisplayName: (name) => set({ displayName: name }),

      setTranslation: (translation) => {
        if (translation !== get().translation) track("translation", translation);
        set({ translation });
      },

      setLastRead: (location) => set({ lastRead: location }),
      setReaderTextSize: (index) => set({ readerTextSize: clampTextSize(index) }),
      setReaderBoldStart: (on) => set({ readerBoldStart: on }),
      setAudioRate: (rate) => set({ audioRate: Math.min(2, Math.max(0.5, rate)) }),
      setReaderFont: (id) => set({ readerFont: getReadingFont(id).id }),
      setLiveItCard: (on) => set({ liveItCard: on }),
      setChapterQuickCheck: (on) => set({ chapterQuickCheck: on }),
      setAppearance: (appearance) => set({ appearance: normalizeAppearance(appearance) }),
      setTabBar: (tabs) => set({ tabBar: normalizeTabs(tabs) }),
      setReadingTheme: (id) => {
        const theme = getReadingTheme(id);
        if (theme.cost > 0 && !get().ownedReadingThemes.includes(theme.id)) return;
        set({ readingTheme: theme.id });
      },
      setHomeGoal: (goal) => {
        track("home_goal", goal);
        set({ homeGoal: goal });
      },
      purchaseReadingTheme: (id) => {
        const theme = getReadingTheme(id);
        const state = get();
        if (theme.cost === 0 || state.ownedReadingThemes.includes(theme.id)) return false;
        if (!state.spendTokens(theme.cost)) return false;
        track("shop_theme", theme.id);
        set((s) => ({ ownedReadingThemes: [...s.ownedReadingThemes, theme.id], readingTheme: theme.id }));
        return true;
      },
      markExtraQuestionBought: (charge) => {
        const today = localDateString();
        if (get().aiShopBonusDate === today) return false;
        if (charge && !get().spendTokens(EXTRA_QUESTION_COST)) return false;
        if (charge) track("shop_question", today);
        set({ aiShopBonusDate: today });
        return true;
      },

      setLastStudy: (location) => set({ lastStudy: location }),

      startPlan: (id, totalDays) => {
        if (get().activePlanId !== id) track("plan_start", id);
        set((state) => {
          const existing = state.planProgress[id];
          const finished = !!existing && Object.keys(existing.done).length >= totalDays;
          if (existing && !finished) return { activePlanId: id };
          return {
            activePlanId: id,
            planProgress: {
              ...state.planProgress,
              [id]: { startedOn: localDateString(), done: {}, updatedAt: Date.now() },
            },
          };
        });
      },

      restartPlan: (id) =>
        set((state) => ({
          activePlanId: id,
          planProgress: {
            ...state.planProgress,
            [id]: { startedOn: localDateString(), done: {}, updatedAt: Date.now() },
          },
        })),

      setPlanDayDone: (id, day, done, totalDays) => {
        if (done && !get().planProgress[id]?.done[day]) track("plan_day_done", `${id} day ${day}`);
        set((state) => {
          const existing = state.planProgress[id] ?? { startedOn: localDateString(), done: {}, updatedAt: 0 };
          const nextDone = { ...existing.done };
          if (done) nextDone[day] = localDateString();
          else delete nextDone[day];
          const finished = Object.keys(nextDone).length >= totalDays;
          return {
            activePlanId: finished && state.activePlanId === id ? null : state.activePlanId,
            planProgress: { ...state.planProgress, [id]: { ...existing, done: nextDone, updatedAt: Date.now() } },
          };
        });
      },

      leavePlan: () => set({ activePlanId: null }),

      toggleSavedPlan: (id) => {
        const saved = !get().savedPlans[id]?.saved;
        if (saved) track("plan_save", id);
        set((state) => ({ savedPlans: { ...state.savedPlans, [id]: { saved, updatedAt: Date.now() } } }));
      },

      savePlanAnswer: (id, text) =>
        set((state) => {
          const trimmed = text.trim();
          if ((state.planAnswers[id]?.text ?? "") === trimmed) return state;
          // Which question only; never what was written.
          if (trimmed && !state.planAnswers[id]?.text) track("plan_answer", id);
          return {
            planAnswers: {
              ...state.planAnswers,
              [id]: { text: trimmed, updatedAt: Date.now(), visibility: "private" },
            },
          };
        }),

      savePlanReflection: (id, reflection) => {
        const existing = get().planReflections[id];
        const used = existing?.used ?? 0;
        if (used >= REFLECTIONS_PER_ITEM) return false;
        set((state) => ({
          planReflections: {
            ...state.planReflections,
            [id]: { ...reflection, used: used + 1, updatedAt: Date.now() },
          },
        }));
        return true;
      },

      saveStudyReflection: (id, reflection) => {
        const entry = get().studyEntries[id];
        const used = entry?.reflectionsUsed ?? 0;
        if (!entry || entry.deleted || used >= REFLECTIONS_PER_ITEM) return false;
        set((state) => ({
          studyEntries: {
            ...state.studyEntries,
            [id]: { ...entry, reflection, reflectionsUsed: used + 1, updatedAt: Date.now() },
          },
        }));
        return true;
      },

      startStudy: (passage, method) => {
        const id = makeStudyId();
        const entry = newStudyEntry(passage, get().translation, method ?? "soap");
        // The passage and method only; never what's written.
        track("study_start", `${entry.reference} · ${methodInfo(entry.method).name}`);
        set((state) => ({ studyEntries: { ...state.studyEntries, [id]: entry } }));
        return id;
      },

      saveStudyStep: (id, step, text) =>
        set((state) => {
          const entry = state.studyEntries[id];
          if (!entry || entry.deleted) return state;
          const trimmed = text.trim();
          if (stepText(entry, step) === trimmed) return state;
          return { studyEntries: { ...state.studyEntries, [id]: { ...withStepText(entry, step, trimmed), updatedAt: Date.now() } } };
        }),

      recordVerseSuggestion: () => {
        const state = get();
        const today = localDateString();
        if (verseSuggestionsLeft(state.verseSuggestDate, state.verseSuggestUsed, today) <= 0) return false;
        // Counted only: the entry's text is never tracked.
        set({ verseSuggestDate: today, verseSuggestUsed: (state.verseSuggestDate === today ? state.verseSuggestUsed : 0) + 1 });
        return true;
      },

      recordStudyHint: (id, step, hint) => {
        const entry = get().studyEntries[id];
        if (!entry || entry.deleted || hintsLeft(entry) <= 0) return false;
        track("study_hint", step);
        set((state) => ({
          studyEntries: {
            ...state.studyEntries,
            [id]: { ...entry, hints: { ...entry.hints, [step]: hint }, hintsUsed: entry.hintsUsed + 1, updatedAt: Date.now() },
          },
        }));
        return true;
      },

      finishStudy: (id) => {
        const state = get();
        const entry = state.studyEntries[id];
        if (!entry || entry.deleted || !canFinish(entry)) return false;
        const today = localDateString();
        const earned = state.aiStudyBonusDate !== today;
        if (!entry.finishedAt) track("study_finish", `${entry.reference} · ${methodInfo(entry.method).name}`);
        set({
          studyEntries: { ...state.studyEntries, [id]: { ...entry, finishedAt: entry.finishedAt ?? Date.now(), updatedAt: Date.now() } },
          aiStudyBonusDate: today,
        });
        return earned;
      },

      deleteStudy: (id) =>
        set((state) => {
          const entry = state.studyEntries[id];
          if (!entry || entry.deleted) return state;
          return { studyEntries: { ...state.studyEntries, [id]: deletedStudy(entry, Date.now()) } };
        }),

      saveVerseNote: (id, reference, text) =>
        set((state) => {
          const trimmed = text.trim();
          const existing = state.verseNotes[id];
          if ((existing?.text ?? "") === trimmed) return state;
          // Which verse only; never the note itself.
          if (trimmed && !existing?.text) track("note_save", id);
          return {
            verseNotes: {
              ...state.verseNotes,
              [id]: { text: trimmed, reference, updatedAt: Date.now() },
            },
          };
        }),

      setVerseHighlight: (book, chapter, start, end, color) => {
        if (color) track("highlight", `${book} ${chapter}:${start}${end > start ? `-${end}` : ""} ${color}`);
        set((state) => ({
          verseHighlights: applyHighlight(state.verseHighlights, { book, chapter, start, end }, color, Date.now()),
        }));
      },

      saveVerse: (id, entry) => {
        track("verse_save", id);
        set((state) => {
          const now = Date.now();
          return { savedVerses: { ...state.savedVerses, [id]: { ...entry, savedAt: now, updatedAt: now } } };
        });
      },

      unsaveVerse: (id) =>
        set((state) => {
          const existing = state.savedVerses[id];
          if (!existing || existing.removed) return state;
          return { savedVerses: { ...state.savedVerses, [id]: { ...existing, removed: true, updatedAt: Date.now() } } };
        }),

      // Journal: nothing here is tracked, so no journal text or verse ever reaches activity.
      saveJournalEntry: (id, text, verse) => {
        const trimmed = text.trim();
        const existing = id ? get().journalEntries[id] : undefined;
        if (!existing || existing.deleted) {
          if (!trimmed) return null;
          const newId = makeJournalId("entry");
          set((state) => ({ journalEntries: { ...state.journalEntries, [newId]: newJournalEntry(trimmed, verse ?? undefined) } }));
          return newId;
        }
        const sameVerse = verse === undefined || JSON.stringify(verse ?? null) === JSON.stringify(existing.verse ?? null);
        if (existing.text === trimmed && sameVerse) return id;
        const next: JournalEntry = { ...existing, text: trimmed, updatedAt: Date.now() };
        if (verse === null) delete next.verse;
        else if (verse) next.verse = verse;
        set((state) => ({ journalEntries: { ...state.journalEntries, [id!]: next } }));
        return id;
      },

      deleteJournalEntry: (id) =>
        set((state) => {
          const entry = state.journalEntries[id];
          if (!entry || entry.deleted) return state;
          return { journalEntries: { ...state.journalEntries, [id]: deletedEntry(entry, Date.now()) } };
        }),

      savePrayer: (id, text, category, from) => {
        const trimmed = text.trim();
        const existing = id ? get().prayerRequests[id] : undefined;
        if (!existing || existing.deleted) {
          if (!trimmed) return null;
          const newId = makeJournalId("prayer");
          set((state) => ({ prayerRequests: { ...state.prayerRequests, [newId]: newPrayer(trimmed, Date.now(), category, from) } }));
          return newId;
        }
        if (!trimmed || existing.text === trimmed) return id;
        set((state) => ({ prayerRequests: { ...state.prayerRequests, [id!]: { ...existing, text: trimmed, updatedAt: Date.now() } } }));
        return id;
      },

      setPrayerAnswered: (id, answered) =>
        set((state) => {
          const prayer = state.prayerRequests[id];
          if (!prayer || prayer.deleted) return state;
          const now = Date.now();
          return { prayerRequests: { ...state.prayerRequests, [id]: withAnswer(prayer, answered ? { at: now, ...answered } : null, now) } };
        }),

      setPrayerVerse: (id, verse) =>
        set((state) => {
          const prayer = state.prayerRequests[id];
          if (!prayer || prayer.deleted) return state;
          return { prayerRequests: { ...state.prayerRequests, [id]: withVerse(prayer, verse, Date.now()) } };
        }),

      checkInPrayer: (id) =>
        set((state) => {
          const prayer = state.prayerRequests[id];
          if (!prayer || prayer.deleted || prayer.answeredAt) return state;
          return {
            prayerRequests: { ...state.prayerRequests, [id]: withCheckIn(prayer, Date.now()) },
            badgeLog: withBadgeEvent(state.badgeLog, "prayer-day", localDateString()),
          };
        }),

      setPrayerCategory: (id, category) =>
        set((state) => {
          const prayer = state.prayerRequests[id];
          if (!prayer || prayer.deleted || (prayer.category ?? null) === category) return state;
          return { prayerRequests: { ...state.prayerRequests, [id]: withCategory(prayer, category, Date.now()) } };
        }),

      deletePrayer: (id) =>
        set((state) => {
          const prayer = state.prayerRequests[id];
          if (!prayer || prayer.deleted) return state;
          return { prayerRequests: { ...state.prayerRequests, [id]: deletedPrayer(prayer, Date.now()) } };
        }),

      saveLiveItStep: (sourceId, text) => {
        const source = getLiveItSuggestion(sourceId);
        const trimmed = text.trim().slice(0, LIVE_IT_TEXT_LIMIT);
        if (!source || !trimmed) return null;
        const id = liveItStepId(source.id);
        const current = get().liveItSteps[id];
        if (current && !current.deleted) return id;
        const step = newLiveItStep(source.id, trimmed, source.verse, Math.max(Date.now(), (current?.updatedAt ?? 0) + 1));
        set((state) => ({ liveItSteps: { ...state.liveItSteps, [id]: step } }));
        return id;
      },

      editLiveItStep: (id, text) => {
        const trimmed = text.trim().slice(0, LIVE_IT_TEXT_LIMIT);
        if (!trimmed) return;
        set((state) => {
          const step = state.liveItSteps[id];
          if (!step || step.deleted || trimmed === step.text) return state;
          return { liveItSteps: { ...state.liveItSteps, [id]: withText(step, trimmed, Date.now()) } };
        });
      },

      saveNudge: (id, text, verse) => {
        const trimmed = text.trim();
        const existing = id ? get().walkSteps[id] : undefined;
        if (!existing || existing.deleted) {
          if (!trimmed) return null;
          const newId = makeStepId();
          set((state) => ({ walkSteps: { ...state.walkSteps, [newId]: newNudge(trimmed, Date.now(), verse) } }));
          // A count only: a nudge's words never leave the person's own account.
          analyticsEvent("nudge_saved");
          return newId;
        }
        if (!trimmed || trimmed === existing.text) return id;
        const next = withText(existing, trimmed, Date.now());
        set((state) => ({ walkSteps: { ...state.walkSteps, [id!]: withText(existing, trimmed, Date.now()) } }));
        // A future reminder is rescheduled. The words themselves are not logged.
        if (next.remindAt && next.remindAt > Date.now()) syncNudgeReminder(id!, next);
        return id;
      },

      saveReflection: (book, chapter, question, text, allowEmpty = false) => {
        if (!text.trim() && !allowEmpty) return null;
        const id = makeReflectionId();
        set((state) => ({ chapterReflections: { ...state.chapterReflections, [id]: newReflection(book, chapter, question, text, Date.now()) } }));
        return id;
      },

      linkReflectionNudge: (id, nudgeId) =>
        set((state) => {
          const r = state.chapterReflections[id];
          if (!r || r.deleted) return state;
          return { chapterReflections: { ...state.chapterReflections, [id]: withReflectionNudge(r, nudgeId, Date.now()) } };
        }),

      deleteReflection: (id) =>
        set((state) => {
          const r = state.chapterReflections[id];
          if (!r || r.deleted) return state;
          return { chapterReflections: { ...state.chapterReflections, [id]: deletedReflection(r, Date.now()) } };
        }),

      setStepVerse: (id, verse) =>
        set((state) => {
          const step = getSavedStep(state, id);
          if (!step || step.deleted) return state;
          return { [savedStepKey(id)]: { ...state[savedStepKey(id)], [id]: withStepVerse(step, verse, Date.now()) } };
        }),

      setStepReminder: (id, at, line) => {
        const step = getSavedStep(get(), id);
        if (!step || step.deleted) return;
        // A time still ahead snaps to the quarter hour. One that has passed stays, so Home can ask how it went.
        const when = at == null ? null : at <= Date.now() ? at : snapQuarterHour(at);
        const next = withReminder(step, when, Date.now(), line);
        set((state) => {
          const current = getSavedStep(state, id);
          if (!current || current.deleted) return state;
          return { [savedStepKey(id)]: { ...state[savedStepKey(id)], [id]: withReminder(current, when, Date.now(), line) } };
        });
        syncNudgeReminder(id, next);
      },

      setStepStatus: (id, status, note) => {
        const step = getSavedStep(get(), id);
        if (!step || step.deleted) return;
        const next = withStatus(step, status, Date.now(), note);
        set((state) => {
          const current = getSavedStep(state, id);
          if (!current || current.deleted) return state;
          return { [savedStepKey(id)]: { ...state[savedStepKey(id)], [id]: withStatus(current, status, Date.now(), note) } };
        });
        if (next.status === "acted" || next.status === "let_go") void cancelNudgePush(id);
      },

      setStepOutcome: (id, note) =>
        set((state) => {
          const step = getSavedStep(state, id);
          if (!step || step.deleted) return state;
          return { [savedStepKey(id)]: { ...state[savedStepKey(id)], [id]: withOutcome(step, note, Date.now()) } };
        }),

      deleteStep: (id) => {
        const step = getSavedStep(get(), id);
        if (!step || step.deleted) return;
        set((state) => {
          const current = getSavedStep(state, id);
          if (!current || current.deleted) return state;
          return { [savedStepKey(id)]: { ...state[savedStepKey(id)], [id]: deletedStep(current, Date.now()) } };
        });
        void cancelNudgePush(id);
      },

      markNudgeTipSeen: () => set({ nudgeTipSeen: true }),
      markNudgeTipShown: (at) => set({ nudgeTipShownAt: at, nudgeTipSeen: true }),

      logReadEngagement: (chapter) => {
        const today = localDateString();
        if (chapter) {
          const key = `${chapter.book}:${chapter.chapter}`;
          const log = get().readLog ?? {};
          const day = log[today] ?? [];
          if (!day.includes(key)) set({ readLog: { ...log, [today]: [...day, key] } });
        }
        const state = get();
        if (state.lastReadDate === today) return;
        const result = updateStreakForToday(
          {
            current: state.currentReadStreak,
            longest: state.longestReadStreak,
            lastDate: state.lastReadDate,
          },
          today
        );
        const isFirstEver = state.lastReadDate === null;
        set({
          currentReadStreak: result.current,
          longestReadStreak: result.longest,
          lastReadDate: result.lastDate,
          streakBreaks: { ...state.streakBreaks, read: result.broke },
          streakCelebrations: queueStreakCelebration(state.streakCelebrations, "read", { day: today, count: result.current }),
        });
        earnRoutineTokens(DAILY_SESSION_TOKENS);
        checkMilestone("read", result.current);
        if (isFirstEver) get().claimOnboardingBonus("firstRead");
      },

      recordBadges: (keys) => {
        const have = get().milestonesAchieved;
        const fresh = keys.filter((k) => !have.includes(k));
        if (fresh.length > 0) set({ milestonesAchieved: [...have, ...fresh] });
      },

      noteNudgeSent: () => set({ nudgesSent: (get().nudgesSent ?? 0) + 1 }),

      noteBadgeEvent: (kind, key) => {
        const next = withBadgeEvent(get().badgeLog, kind, key);
        if (next !== get().badgeLog) set({ badgeLog: next });
      },

      logMemoryEngagement: () => {
        const today = localDateString();
        const state = get();
        if (state.lastMemoryCompletionDate === today) return;
        const result = updateStreakForToday(
          {
            current: state.currentMemoryStreak,
            longest: state.longestMemoryStreak,
            lastDate: state.lastMemoryCompletionDate,
          },
          today
        );
        set({
          currentMemoryStreak: result.current,
          longestMemoryStreak: result.longest,
          lastMemoryCompletionDate: result.lastDate,
          streakBreaks: { ...state.streakBreaks, memory: result.broke },
          streakCelebrations: queueStreakCelebration(state.streakCelebrations, "memory", { day: today, count: result.current }),
        });
        earnRoutineTokens(DAILY_SESSION_TOKENS);
        checkMilestone("memory", result.current);
      },

      scopeStreakCelebrations: (ownerId) => {
        const current = get().streakCelebrations;
        const next = scopeStreakCelebrations(current, ownerId);
        if (next !== current) set({ streakCelebrations: next });
      },

      takeStreakCelebrations: (day, ownerId) => {
        const s = get();
        if (s.streakCelebrations.ownerId !== ownerId || !Object.keys(s.streakCelebrations.pending).length) return {};
        const ready = activeStreakCelebrations(s.streakCelebrations, ownerId, day, {
          read: { lastDay: s.lastReadDate, count: s.currentReadStreak },
          memory: { lastDay: s.lastMemoryCompletionDate, count: s.currentMemoryStreak },
        });
        set({ streakCelebrations: { ownerId, pending: {} } });
        return ready;
      },

      awardPerfectRecallBonus: () => {
        const today = localDateString();
        set({ badgeLog: withBadgeEvent(get().badgeLog, "perfect-recall", today) });
        if (get().perfectRecallBonusDate === today) return;
        set({ perfectRecallBonusDate: today });
        earnRoutineTokens(PERFECT_RECALL_BONUS);
      },

      restoreStreak: (kind) => {
        const today = localDateString();
        const state = get();
        const fields =
          kind === "read"
            ? { current: state.currentReadStreak, lastDate: state.lastReadDate }
            : { current: state.currentMemoryStreak, lastDate: state.lastMemoryCompletionDate };
        const offer = restoreOffer(fields, state.streakBreaks[kind], today);
        if (!offer || !get().spendTokens(offer.cost)) return false;
        const back = restoredStreak(fields, offer, today);
        const breaks = { ...state.streakBreaks, [kind]: null };
        if (kind === "read") {
          set((s) => ({
            currentReadStreak: back.current,
            lastReadDate: back.lastDate,
            longestReadStreak: Math.max(s.longestReadStreak, back.current),
            streakBreaks: breaks,
          }));
        } else {
          set((s) => ({
            currentMemoryStreak: back.current,
            lastMemoryCompletionDate: back.lastDate,
            longestMemoryStreak: Math.max(s.longestMemoryStreak, back.current),
            streakBreaks: breaks,
          }));
        }
        checkMilestone(kind, back.current);
        return true;
      },

      dismissStreakRestore: (kind) => {
        const state = get();
        const breaks = { ...state.streakBreaks, [kind]: null };
        // Before today's activity, the old count is what makes the offer; it goes to 0 so the
        // next day you log starts a new streak.
        const today = localDateString();
        if (kind === "read") {
          set({ streakBreaks: breaks, ...(state.lastReadDate !== today ? { currentReadStreak: 0 } : {}) });
        } else {
          set({ streakBreaks: breaks, ...(state.lastMemoryCompletionDate !== today ? { currentMemoryStreak: 0 } : {}) });
        }
      },

      claimOnboardingBonus: (key) => {
        const state = get();
        if (state.onboardingBonusesClaimed.includes(key)) return;
        set({
          tokenBalance: state.tokenBalance + ONBOARDING_BONUS,
          onboardingBonusesClaimed: [...state.onboardingBonusesClaimed, key],
        });
      },

      aiQuestionsRemainingToday: () => {
        const state = get();
        const askedToday =
          state.aiFreeQuestionsAskedTodayDate === localDateString()
            ? state.aiFreeQuestionsAskedToday
            : 0;
        return Math.max(0, dailyQuestionLimit(AI_DAILY_QUESTION_LIMIT, state.aiStudyBonusDate, localDateString(), state.aiShopBonusDate) - askedToday);
      },

      recordAiQuestionAsked: () => {
        const today = localDateString();
        const state = get();
        const askedToday =
          state.aiFreeQuestionsAskedTodayDate === today ? state.aiFreeQuestionsAskedToday : 0;
        set({
          aiFreeQuestionsAskedToday: askedToday + 1,
          aiFreeQuestionsAskedTodayDate: today,
        });
      },

      setAiQuestionsUsedToday: (used) =>
        set({ aiFreeQuestionsAskedToday: used, aiFreeQuestionsAskedTodayDate: localDateString() }),

      resetLocalData: () => {
        const fresh = useAppStore.getInitialState();
        const data: Partial<AppState> = {};
        for (const [key, value] of Object.entries(fresh)) {
          if (typeof value !== "function") (data as Record<string, unknown>)[key] = value;
        }
        // Light or dark belongs to the device, not the account, so it stays after signing out.
        delete (data as Record<string, unknown>).appearance;
        delete (data as Record<string, unknown>).tabBar;
        set(data);
      },
      };
    },
    {
      name: "biblestudyapp-storage",
      storage: createJSONStorage(() => storage),
      version: 6,
      migrate: (persisted, version) => {
        const state = { ...(persisted as Record<string, unknown>) };
        if (version < 1) {
          // v0 only had John in the WEB, and charged earned tokens for extra AI questions.
          state.translation = "WEB";
          state.lastRead = null;
          delete state.aiEarnedTokenQuestionsThisMonth;
          delete state.aiEarnedTokenQuestionsMonthDate;
          delete state.aiFreeDailyAllowance;
          delete state.aiEarnedTokenMonthlyCap;
        }
        if (version < 2) {
          // v1 scheduled memory with SM-2 and had global method/difficulty pickers. Cards move to
          // FSRS in place (lib/memory.ts migrateCard); nothing is reset.
          const deck = Array.isArray(state.memoryDeck) ? state.memoryDeck : [];
          state.memoryDeck = deck.map((c) => migrateCard(c as MemoryCard));
          state.memoryMethod = "smart";
          state.memoryLists = {};
          delete state.studyMode;
          delete state.typeSubMode;
          delete state.difficulty;
        }
        if (version < 3) {
          // v2 kept the Ask AI conversation on this device only. Its answers start the history.
          const chat = Array.isArray(state.chatMessages) ? (state.chatMessages as ChatMessage[]) : [];
          const kept = answersFromChat(chat);
          state.aiAnswers = kept;
          state.chatMessages = chat.map((m) => (m.role === "assistant" && kept[m.id] ? { ...m, answerId: m.id } : m));
        }
        if (version < 4) {
          // v3 sold streak freezes. Restore streak replaced them: each one held comes back as its price.
          const held = Number(state.readStreakFreezesAvailable ?? 0) + Number(state.memoryStreakFreezesAvailable ?? 0);
          if (held > 0) state.tokenBalance = Number(state.tokenBalance ?? 0) + held * RESTORE_COST_PER_DAY;
          state.readStreakFreezesAvailable = 0;
          state.memoryStreakFreezesAvailable = 0;
          state.streakBreaks = {};
        }
        if (version < 5) {
          // v4 had no reading log. The days of the streak running now count as days read, so a
          // season badge like Advent can still be earned; the chapters read before can't be known.
          const log: Record<string, string[]> = {};
          const last = typeof state.lastReadDate === "string" ? state.lastReadDate : null;
          const run = Math.min(Number(state.currentReadStreak ?? 0), 400);
          if (last) {
            const d = new Date(`${last}T00:00:00`);
            for (let i = 0; i < Math.max(1, run); i++) {
              log[localDateString(d)] = [];
              d.setDate(d.getDate() - 1);
            }
          }
          state.readLog = log;
          state.nudgesSent = 0;
        }
        if (version < 6) {
          // v5 let a verse go up to a year between reviews. Now the longest gap is 30 days, so a
          // verse scheduled further out comes due 30 days after its last review (lib/srs.ts capSrsGap).
          const deck = Array.isArray(state.memoryDeck) ? state.memoryDeck : [];
          state.memoryDeck = deck.map((c) => migrateCard(c as MemoryCard));
        }
        return state as unknown as AppState;
      },
    }
  )
);
