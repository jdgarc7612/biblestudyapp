import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import type { ScrollViewInstance } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeAreaView } from "../../components/safe-area-view";

import { FirstLetterRecall, TIERS, type LetterTier } from "../../components/memory/first-letter-recall";
import { LearnFlow } from "../../components/memory/learn-flow";
import { ListenRecall } from "../../components/memory/listen-recall";
import { METHODS, STITCH_METHOD } from "../../components/memory/methods";
import { ReciteRecall } from "../../components/memory/recite-recall";
import { ReferenceQuiz } from "../../components/memory/reference-quiz";
import { StitchRecall } from "../../components/memory/stitch-recall";
import { TypingRecall } from "../../components/memory/typing-recall";
import { WordBankRecall, type BlankLevel } from "../../components/memory/word-bank-recall";
import { WordOrderRecall } from "../../components/memory/word-order-recall";
import { localDateString } from "../../lib/date";
import { getPack } from "../../data/study/memory-packs";
import {
  buildReviewQueue,
  canStitch,
  displayMemoryMethod,
  isDue,
  isNew,
  isPerfectSession,
  optionalReferenceCard,
  passageMembers,
  passageOrder,
  smartMethod,
  sortDeck,
  stitchOrder,
  type MemoryCard,
  type MemoryMethod,
  type RecallMethod,
  type RecallResult,
  type SessionKind,
} from "../../lib/memory";
import type { Grade } from "../../lib/srs";
import { sessionRecap, type SessionRecap } from "../../lib/session-recap";
import { formatWait, formatWaitSpoken, isTimedReview } from "../../lib/srs";
import { useAppStore } from "../../store/useAppStore";
import { AI_PURPLE } from "../../constants/ai";

const BLUE = "#4A6FA5";

type Exercise = Exclude<MemoryMethod, "smart" | "type">;
type CheckedAttempt = { at: Date; method: RecallMethod; result: RecallResult };

const LEVELS: { id: BlankLevel; label: string }[] = [
  { id: "light", label: "A few" },
  { id: "more", label: "More" },
  { id: "all", label: "All" },
];

/**
 * A Memory session.
 * - Review (default): today's due verses plus a few new ones, snapshotted when it opens.
 * - Practice (?mode=practice, optionally &ids=a,b, &collection=pack-peace, or &passage=<id> for a
 *   long passage's verses in order and then the whole): extra rehearsal that never pushes a verse
 *   further out.
 * A long passage and its verses are kept together in order wherever they come up.
 */
type SessionParams = { mode?: string; ids?: string; collection?: string; passage?: string; fresh?: string; exercise?: string };

export default function MemorySessionScreen() {
  const params = useLocalSearchParams<SessionParams>();
  // Snapshot only after the saved deck is loaded. A cold web link must not freeze an empty queue.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const off = useAppStore.persist.onFinishHydration(() => setReady(true));
    if (useAppStore.persist.hasHydrated()) setReady(true);
    return off;
  }, []);
  if (!ready) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-white dark:bg-gray-900">
        <ActivityIndicator accessibilityLabel="Opening Memory" color={BLUE} />
      </SafeAreaView>
    );
  }
  const sessionKey = JSON.stringify([params.mode, params.ids, params.collection, params.passage, params.fresh, params.exercise]);
  return <MemorySession key={sessionKey} params={params} />;
}

function MemorySession({ params }: { params: SessionParams }) {
  const router = useRouter();
  const kind: SessionKind = params.mode === "practice" ? "practice" : "review";
  const focusedReview = kind === "review" && !!params.ids;

  const memoryDeck = useAppStore((s) => s.memoryDeck);
  const defaultMethod = useAppStore((s) => s.memoryMethod);
  const memoryLists = useAppStore((s) => s.memoryLists);
  const currentStreak = useAppStore((s) => s.currentMemoryStreak);
  const saveMemoryAttempt = useAppStore((s) => s.saveMemoryAttempt);
  const markMemoryReviewDone = useAppStore((s) => s.markMemoryReviewDone);
  const restoreMemoryCard = useAppStore((s) => s.restoreMemoryCard);
  const awardPerfectRecallBonus = useAppStore((s) => s.awardPerfectRecallBonus);

  // The queue is fixed when the session opens, so grading never reshuffles it.
  const [queue] = useState(() => {
    const deck = useAppStore.getState().memoryDeck;
    if (kind === "review") return stitchOrder(buildReviewQueue(deck, new Date(), params.ids?.split(",")), deck);
    if (params.passage) return passageOrder(params.passage, deck);
    if (params.ids) {
      const wanted = params.ids.split(",");
      return wanted.filter((id) => deck.some((c) => c.id === id));
    }
    const pool = params.collection ? deck.filter((c) => c.collections.includes(params.collection!)) : deck;
    return stitchOrder(sortDeck(pool).map((c) => c.id), deck);
  });

  const [index, setIndex] = useState(0);
  const [history, setHistory] = useState<{ before: MemoryCard; grade: Grade; accuracy?: number }[]>([]);
  const card = memoryDeck.find((c) => c.id === queue[index]);
  const isComplete = queue.length === 0 || index >= queue.length;

  // Per-card state, reset when the card changes.
  const [chosen, setChosen] = useState<Exercise | null>(null);
  const [level, setLevel] = useState<BlankLevel>("more");
  const [tier, setTier] = useState<LetterTier>(1);
  const [checked, setChecked] = useState<CheckedAttempt | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [retry, setRetry] = useState<"off" | "typing" | "done">("off");
  const usedHelp = useRef(false);
  const [helpTaken, setHelpTaken] = useState(false);
  const markHelp = () => {
    usedHelp.current = true;
    setHelpTaken(true);
  };
  const savedAttempt = useRef(false);
  const resetCard = (alreadySawAnswer = false) => {
    usedHelp.current = alreadySawAnswer;
    setHelpTaken(alreadySawAnswer);
    savedAttempt.current = false;
    setChosen(null);
    setChecked(null);
    setRetry("off");
    setAttempt((a) => a + 1);
  };

  const learning = !!card && isNew(card);
  // A long passage whose verses were just practiced (or a passage session) is put together in order.
  const passageWarm =
    !!card && canStitch(card) && (params.passage === card.id || passageMembers(card, memoryDeck).some((m) => history.some((h) => h.before.id === m.id)));
  const pickFor = (c: MemoryCard): Exercise => {
    // Real reviews always have a way to graduate from clues to unaided recall.
    if (kind === "review") return "flashcard";
    if (params.exercise === "reference") return "reference";
    if (passageWarm) return "stitch";
    if (defaultMethod === "smart" || defaultMethod === "stitch") {
      const pick = displayMemoryMethod(smartMethod(c));
      // Remembering the address is an optional exercise, never an automatic detour.
      return pick === "reference" || pick === "smart" ? "flashcard" : pick;
    }
    return defaultMethod === "type" ? "flashcard" : defaultMethod;
  };
  const method: Exercise | "learn" =
    checked ? (checked.method === "type" ? "flashcard" : checked.method)
      : !card ? "flashcard" : learning ? "learn" : (chosen ?? pickFor(card));
  const chooseMethod = (next: Exercise) => {
    if (method === next) return;
    if (method !== "flashcard" || next !== "flashcard") markHelp();
    setChosen(next);
    setAttempt((a) => a + 1);
  };

  // Smart sets the cue level from how the verse is doing.
  useEffect(() => {
    if (!card || learning) return;
    const weak = card.srs.state !== 2;
    setLevel(weak ? "light" : "more");
    setTier(card.srs.scheduled_days >= 21 ? 2 : weak ? 0 : 1);
  }, [card?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const finishAttempt = (accuracy?: number, negationChanged = false) => {
    if (!card || savedAttempt.current) return;
    savedAttempt.current = true;
    const at = new Date();
    const saved = saveMemoryAttempt(card.id, kind, { method, accuracy, negationChanged, usedHelp: usedHelp.current }, at);
    if (!saved) return;
    const { before, result } = saved;
    setChecked({ at, method, result });
    setHistory((h) => [...h, { before, grade: result.grade, accuracy: result.accuracy }]);
  };

  const nextCard = () => {
    setIndex(index + 1);
    resetCard();
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const undo = () => {
    if (isComplete) return;
    const last = history.at(-1);
    if (!last) return;
    restoreMemoryCard(last.before);
    setHistory((h) => h.slice(0, -1));
    setIndex(checked ? index : Math.max(0, index - 1));
    // Undo can restore scheduling, not erase having seen the answer.
    resetCard(true);
  };

  const bonusChecked = useRef(false);
  useEffect(() => {
    if (!isComplete || bonusChecked.current || kind !== "review") return;
    bonusChecked.current = true;
    // A focused review or a practice with clues must not hide other verses that still need review.
    const deck = useAppStore.getState().memoryDeck;
    const now = new Date();
    const proved = new Set(history.filter((entry) => entry.accuracy !== undefined).map((entry) => entry.before.id));
    if (!deck.some((card) => isDue(card, now) && !proved.has(card.id))) markMemoryReviewDone();
    if (history.length === queue.length && isPerfectSession(history)
      && (!focusedReview || buildReviewQueue(deck, now).length === 0)) awardPerfectRecallBonus();
  }, [isComplete, kind, history, queue.length, focusedReview, awardPerfectRecallBonus, markMemoryReviewDone]);

  const close = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/study", params: { section: "memory" } }));
  const done = () => focusedReview
    ? close()
    : router.dismissTo({ pathname: "/study", params: { section: "memory" } });
  const leavingForHelp = () => {
    markHelp();
    if (!checked && method === "flashcard") setAttempt((a) => a + 1);
  };
  const openInRead = () => {
    if (!card) return;
    leavingForHelp();
    router.push({
      pathname: "/read/[book]/[chapter]",
      params: { book: card.book, chapter: String(card.chapter), v: String(card.start), ...(card.end !== card.start ? { e: String(card.end) } : {}) },
    });
  };
  const askAbout = () => {
    if (!card) return;
    leavingForHelp();
    router.push({
      pathname: "/ai",
      params: {
        verseRef: card.verseReference,
        verseText: card.verseText,
        translation: card.translation,
        question: "Help me understand this verse so I can memorize it. Suggest a memory aid that doesn't change its meaning.",
      },
    });
  };

  const sessionTitle =
    kind === "review"
      ? "Review"
      : params.passage
        ? "Practice · In order"
        : params.collection
          ? `Practice · ${getPack(params.collection)?.title ?? memoryLists[params.collection]?.name ?? "Collection"}`
          : "Practice";
  // Typing recall: once the keyboard is up, scroll so the Check button sits above it.
  const scrollRef = useRef<ScrollViewInstance>(null);
  const keyboardScroll = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearKeyboardScroll = () => {
    if (keyboardScroll.current) clearTimeout(keyboardScroll.current);
  };
  useEffect(() => () => clearKeyboardScroll(), []);
  const showCheckButton = () => {
    clearKeyboardScroll();
    keyboardScroll.current = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 300);
  };

  // The reference quiz asks for the address, so it stays hidden until answered.
  const hideReference = method === "reference" && !checked;
  const bonus = isComplete && kind === "review" && !focusedReview && history.length > 0 && currentStreak > 0 && currentStreak % 3 === 0
    ? optionalReferenceCard(memoryDeck, queue)
    : null;

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top", "bottom"]}>
      <View className="px-5 pt-2 pb-3" style={{ maxWidth: 720, width: "100%", alignSelf: "center" }}>
        <View className="flex-row items-center justify-between">
          <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel="End session" className="p-1 active:opacity-60">
            <Ionicons name="close" size={24} color={BLUE} />
          </Pressable>
          <View className="items-center">
            <Text className="text-xs font-semibold uppercase tracking-wide text-brand-earth">{sessionTitle}</Text>
            {!isComplete && (
              <Text className="text-sm font-semibold text-gray-500 dark:text-gray-400 mt-0.5" accessibilityLabel={`Verse ${index + 1} of ${queue.length}`}>
                {index + 1} of {queue.length}
              </Text>
            )}
          </View>
          <Pressable
            onPress={undo}
            disabled={history.length === 0 || isComplete}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Undo the last recall result"
            accessibilityState={{ disabled: history.length === 0 || isComplete }}
            className="p-1 active:opacity-60"
            style={{ opacity: history.length === 0 || isComplete ? 0 : 1 }}
          >
            <Ionicons name="arrow-undo" size={22} color={BLUE} />
          </Pressable>
        </View>
        {!isComplete && (
          <View className="h-1 rounded-full bg-gray-100 dark:bg-gray-800 mt-3 overflow-hidden">
            <View className="h-1 rounded-full" style={{ width: `${(index / queue.length) * 100}%`, backgroundColor: BLUE }} />
          </View>
        )}
      </View>

      {isComplete ? (
        <Complete
          kind={kind}
          reviewed={history.length}
          recap={sessionRecap(
            history.filter((h) => h.accuracy !== undefined).map((h) => ({ id: h.before.id, grade: h.grade })),
            (id) => memoryDeck.find((c) => c.id === id)?.srs.due
          )}
          queueEmpty={queue.length === 0}
          focusedReview={focusedReview}
          practicedDue={history.some(({ before, accuracy }) => accuracy === undefined
            && memoryDeck.some((current) => current.id === before.id && isDue(current)))}
          stillDue={memoryDeck.filter((c) => isDue(c)).length}
          streak={currentStreak}
          onDone={done}
          onPractice={() => router.replace({ pathname: "/memory/review", params: {
            mode: "practice", fresh: String(Date.now()), ...(focusedReview ? { ids: params.ids } : {}),
          } })}
          deckSize={memoryDeck.length}
          onReference={bonus ? () => router.replace({
            pathname: "/memory/review",
            params: { mode: "practice", ids: bonus.id, exercise: "reference" },
          }) : undefined}
        />
      ) : card ? (
        <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 12, paddingBottom: method === "flashcard" ? 96 : 48, maxWidth: 720, width: "100%", alignSelf: "center" }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View className="flex-row items-baseline mb-4">
            <Text className="text-lg font-bold text-brand-blue" accessibilityRole="header">
              {hideReference ? "Which verse is this?" : card.verseReference}
            </Text>
            <Text className="text-xs font-semibold text-gray-400 dark:text-gray-400 ml-2">{card.translation}</Text>
          </View>

          {!learning && !checked && (
            <MethodPicker value={method as Exercise} stitch={canStitch(card)} onChange={chooseMethod} />
          )}
          {!learning && !checked && method === "blanks" && (
            <Segments label="Blanks" options={LEVELS} value={level} onChange={(v) => { setLevel(v); setAttempt((a) => a + 1); }} />
          )}
          {!learning && !checked && method === "firstLetter" && (
            <Segments
              label="Level"
              options={TIERS.map((t, i) => ({ id: i as LetterTier, label: t.label }))}
              value={tier}
              note={TIERS[tier].hint}
              onChange={(v) => { setTier(v); setAttempt((a) => a + 1); }}
            />
          )}

          {!checked && method !== "learn" && (
            <Text className="mb-3 text-sm leading-5 text-gray-600 dark:text-gray-300">
              {method === "flashcard"
                ? kind === "review" && !helpTaken
                  ? "Type the verse from memory. Your first check sets the next review."
                  : "Type the verse from memory. This is extra practice."
                : "This practice counts toward your streak, without moving the next review."}
            </Text>
          )}
          <View key={`${card.id}-${attempt}`} className="mt-2">
            {method === "learn" && <LearnFlow card={card} onAsk={askAbout} onComplete={finishAttempt} />}
            {method === "flashcard" && (
              <TypingRecall
                text={card.verseText}
                onInputFocus={showCheckButton}
                onPeek={markHelp}
                onComplete={(accuracy, negationChanged) => {
                  if (checked) setRetry("done");
                  else finishAttempt(accuracy, negationChanged);
                }}
              />
            )}
            {method === "blanks" && (
              <WordBankRecall text={card.verseText} seed={card.id} level={level} onComplete={finishAttempt} />
            )}
            {method === "firstLetter" && (
              <FirstLetterRecall text={card.verseText} tier={tier} onComplete={finishAttempt} />
            )}
            {method === "wordOrder" && (
              <WordOrderRecall
                reference={card.verseReference}
                text={card.verseText}
                seed={`${card.id}-${attempt}`}
                onComplete={finishAttempt}
              />
            )}
            {method === "listen" && (
              <ListenRecall
                reference={card.verseReference}
                text={card.verseText}
                audio={card}
                onComplete={() => finishAttempt()}
                onRecite={() => chooseMethod("recite")}
              />
            )}
            {method === "recite" && (
              <ReciteRecall reference={card.verseReference} text={card.verseText} audio={card} onComplete={() => finishAttempt()} />
            )}
            {method === "reference" && <ReferenceQuiz card={card} deck={memoryDeck} onComplete={finishAttempt} />}
            {method === "stitch" && <StitchRecall card={card} warm={passageWarm} onComplete={finishAttempt} />}
          </View>

          {checked && (
            <View className="mt-6" style={{ gap: 10 }}>
              <AttemptReceipt checked={checked} />
              {method === "flashcard" && retry !== "typing" && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setRetry("typing");
                    setAttempt((a) => a + 1);
                    scrollRef.current?.scrollTo({ y: 0, animated: true });
                  }}
                  className="min-h-12 items-center justify-center rounded-2xl border border-brand-blue/30 px-4 py-3 active:opacity-60"
                >
                  <Text className="text-sm font-semibold text-brand-blue">Try again for practice</Text>
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                onPress={nextCard}
                className="min-h-12 items-center justify-center rounded-2xl bg-brand-blue px-4 py-3 active:opacity-80"
              >
                <Text className="text-base font-semibold text-white">{index + 1 === queue.length ? "Finish session" : "Next verse"}</Text>
              </Pressable>
            </View>
          )}

          <View className="flex-row justify-center mt-10" style={{ gap: 24 }}>
            <SecondaryLink icon="book-outline" label="Open in Read" onPress={openInRead} />
            {method !== "learn" && <SecondaryLink icon="sparkles-outline" iconColor={AI_PURPLE} label="Ask about this verse" onPress={askAbout} />}
          </View>
        </ScrollView>
        </KeyboardAvoidingView>
      ) : (
        <View className="flex-1 items-center justify-center px-8">
          <Text className="text-base text-gray-500 dark:text-gray-400 text-center mb-6">This verse was removed from your deck.</Text>
          <Pressable
            onPress={nextCard}
            accessibilityRole="button"
            accessibilityLabel="Skip to the next verse"
            className="rounded-2xl bg-brand-blue px-8 py-3.5 active:opacity-80"
          >
            <Text className="text-base font-semibold text-white">Skip</Text>
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

function AttemptReceipt({ checked }: { checked: CheckedAttempt }) {
  const { result, method, at } = checked;
  const first = result.accuracy === undefined ? null : result.accuracy === 1 ? 100 : Math.min(99, Math.round(result.accuracy * 100));
  const { srs } = result.card;
  const reviewed = result.card.log.at(-1)?.kind === "review";
  const grade = reviewed ? GRADE_NAMES.find(([id]) => id === result.grade)?.[1] : undefined;
  const title = reviewed ? `Review saved · ${grade}` : method === "learn" ? "First practice saved" : "Practice saved";
  const due = new Date(srs.due);
  const next = isTimedReview(srs) || localDateString(due) === localDateString(at)
    ? `in ${formatWaitSpoken(at, srs.due)}`
    : `on ${due.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(at.getFullYear() !== due.getFullYear() ? { year: "numeric" } : {}) })}`;
  const detail = result.scheduled
    ? `Next review ${next}.${method === "flashcard" ? " Retrying here won’t change it." : ""}`
    : isDue(result.card, at)
      ? "This verse is still due. A Flashcard review without hints will set its next date."
      : "This counts toward your streak without changing your next review date.";
  return (
    <View className="rounded-2xl bg-gray-50 px-4 py-3 dark:bg-gray-800" accessibilityLiveRegion="polite">
      <Text className="text-sm font-semibold text-gray-900 dark:text-white">{title}</Text>
      <Text className="mt-1 text-sm leading-5 text-gray-600 dark:text-gray-300">
        {first === null ? "" : `First check: ${first}% accurate. `}{detail}
      </Text>
    </View>
  );
}

function MethodPicker({ value, stitch, onChange }: { value: Exercise; stitch: boolean; onChange: (m: Exercise) => void }) {
  const options = [...(stitch ? [STITCH_METHOD] : []), ...METHODS.filter((m) => m.id !== "smart")];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 4 }} className="mb-3">
      {options.map((m) => {
        const on = m.id === value;
        return (
          <Pressable
            key={m.id}
            onPress={() => onChange(m.id as Exercise)}
            accessibilityRole="button"
            accessibilityLabel={`Practice with ${m.label}`}
            accessibilityState={{ selected: on }}
            className="flex-row items-center rounded-full px-3.5 py-2 active:opacity-70"
            style={on ? { backgroundColor: BLUE } : { borderWidth: 1, borderColor: "#9CA3AF55" }}
          >
            <Ionicons name={m.icon} size={14} color={on ? "#FFFFFF" : "#6B7280"} />
            <Text className="text-[13px] font-semibold ml-1.5" style={{ color: on ? "#FFFFFF" : "#6B7280" }}>
              {m.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function Segments<T extends string | number>({
  label,
  options,
  value,
  note,
  onChange,
}: {
  label: string;
  options: { id: T; label: string }[];
  value: T;
  /** A few words on what the chosen option means. */
  note?: string;
  onChange: (v: T) => void;
}) {
  return (
    <View className="flex-row items-center mb-4">
      <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400 mr-3">{label}</Text>
      <View className="flex-row rounded-xl bg-gray-100 dark:bg-gray-800 p-0.5">
        {options.map((o) => {
          const on = o.id === value;
          return (
            <Pressable
              key={String(o.id)}
              onPress={() => onChange(o.id)}
              accessibilityRole="button"
              accessibilityLabel={`${label}: ${o.label}`}
              accessibilityState={{ selected: on }}
              className="rounded-lg px-3 py-1.5"
              style={on ? { backgroundColor: BLUE } : undefined}
            >
              <Text className="text-xs font-semibold" style={{ color: on ? "#FFFFFF" : "#6B7280" }}>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {note ? <Text className="text-xs text-gray-500 dark:text-gray-400 ml-3 flex-shrink">{note}</Text> : null}
    </View>
  );
}

function SecondaryLink({ icon, iconColor = "#9CA3AF", label, onPress }: { icon: keyof typeof Ionicons.glyphMap; iconColor?: string; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={label} hitSlop={8} className="flex-row items-center active:opacity-60">
      <Ionicons name={icon} size={14} color={iconColor} />
      <Text className="text-[13px] font-semibold text-gray-500 dark:text-gray-400 ml-1.5">{label}</Text>
    </Pressable>
  );
}

const GRADE_NAMES: [keyof SessionRecap["counts"], string][] = [
  ["again", "Again"],
  ["hard", "Hard"],
  ["good", "Good"],
  ["easy", "Easy"],
];

function Complete({
  kind,
  reviewed,
  recap,
  queueEmpty,
  focusedReview,
  practicedDue,
  stillDue,
  streak,
  deckSize,
  onDone,
  onPractice,
  onReference,
}: {
  kind: SessionKind;
  reviewed: number;
  recap: SessionRecap;
  queueEmpty: boolean;
  focusedReview: boolean;
  practicedDue: boolean;
  stillDue: number;
  streak: number;
  deckSize: number;
  onDone: () => void;
  onPractice: () => void;
  onReference?: () => void;
}) {
  const caughtUp = queueEmpty && kind === "review";
  const onlyPractice = kind === "review" && practicedDue && recap.total === 0;
  return (
    <View className="flex-1 items-center justify-center px-8" style={{ maxWidth: 520, width: "100%", alignSelf: "center" }}>
      <View className="w-16 h-16 rounded-full bg-brand-earth/15 items-center justify-center mb-5">
        <Ionicons name={caughtUp ? "leaf" : "checkmark"} size={28} color="#C19A6B" />
      </View>
      <Text className="text-2xl font-bold text-gray-900 dark:text-white mb-2 text-center" accessibilityRole="header">
        {caughtUp ? (focusedReview ? "This verse isn’t due" : "All caught up") : onlyPractice ? "Practice saved" : kind === "review" ? "Review complete" : "Practice complete"}
      </Text>
      <Text className="text-base text-gray-500 dark:text-gray-400 text-center leading-6">
        {caughtUp
          ? focusedReview ? "You can still practice it without postponing its review." : "Nothing is due right now. A little extra practice won't push any verse further out."
          : onlyPractice ? "A verse practiced with hints stays due until you review it without hints."
          : `You went over ${reviewed} ${reviewed === 1 ? "verse" : "verses"}${
              recap.total ? `, and ${recap.solid} of ${recap.total} felt solid` : ""
            }.`}
      </Text>

      {!caughtUp && recap.total > 0 && (
        <View
          className="flex-row justify-center mt-6"
          style={{ gap: 18 }}
          accessible
          accessibilityLabel={`Your grades: ${GRADE_NAMES.map(([g, name]) => `${name} ${recap.counts[g]}`).join(", ")}`}
        >
          {GRADE_NAMES.map(([g, name]) => (
            <View key={g} className="items-center">
              <Text className="text-lg font-semibold text-gray-800 dark:text-gray-100">{recap.counts[g]}</Text>
              <Text className="text-xs text-gray-500 dark:text-gray-400">{name}</Text>
            </View>
          ))}
        </View>
      )}

      {!caughtUp && (
        <View className="flex-row w-full mt-6" style={{ gap: 10 }}>
          <Stat value={String(streak)} label="Day streak" spoken={`${streak} day streak`} />
          <Stat value={String(stillDue)} label="Still due" spoken={`${stillDue} still due`} />
          {recap.nextDue ? (
            <Stat
              value={formatWait(new Date(), recap.nextDue)}
              label="Next back in"
              spoken={`The first of these comes back in ${formatWaitSpoken(new Date(), recap.nextDue)}`}
            />
          ) : null}
        </View>
      )}

      <Pressable onPress={onDone} accessibilityRole="button" accessibilityLabel="Done, back to Memory" className="w-full rounded-2xl bg-brand-blue py-4 items-center mt-8 active:opacity-80">
        <Text className="text-base font-semibold text-white">Done</Text>
      </Pressable>
      {onReference && (
        <Pressable onPress={onReference} accessibilityRole="button" hitSlop={8} className="mt-4 px-4 py-2 active:opacity-60">
          <Text className="text-sm font-semibold text-brand-blue">Where is this from? · Optional</Text>
        </Pressable>
      )}
      {caughtUp && deckSize > 0 && (
        <Pressable onPress={onPractice} accessibilityRole="button" accessibilityLabel="Practice anyway" hitSlop={8} className="mt-4 active:opacity-60">
          <Text className="text-sm font-semibold text-brand-blue">Practice anyway</Text>
        </Pressable>
      )}
    </View>
  );
}

function Stat({ value, label, spoken }: { value: string; label: string; spoken: string }) {
  return (
    <View className="flex-1 rounded-2xl bg-gray-50 dark:bg-gray-800 py-4 items-center" accessible accessibilityLabel={spoken}>
      <Text className="text-2xl font-bold text-gray-900 dark:text-white">{value}</Text>
      <Text className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{label}</Text>
    </View>
  );
}
