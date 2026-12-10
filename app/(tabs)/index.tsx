import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { AppState, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "../../components/safe-area-view";

import { BackButton } from "../../components/back-button";
import { writeParams } from "../../components/journal/journal-card";
import { growHref } from "../../constants/nav";
import { AI_PURPLE } from "../../constants/ai";
import { serifFont, serifTitle } from "../../constants/fonts";
import { CARD, GrowList, GrowRow, KICKER, type IconColor } from "../../components/grow/ui";
import { useSettled } from "../../hooks/use-nudge-tip";
import { chapterTitle, getBook } from "../../lib/bible";
import { localDateString } from "../../lib/date";
import {
  FIRST_BOOK,
  goalHeading,
  goalPlanCard,
  isHomeGoal,
  PLAN_WHY,
  type HomeGoal,
} from "../../lib/home-goal";
import { StorageNotice } from "../../components/home/storage-notice";
import { RestoreStreakCard } from "../../components/home/restore-streak";
import { liveStreak } from "../../lib/journey";
import { listPrayers, nextCheckIn, type PrayerItem } from "../../lib/journal";
import { setNudgeReminder } from "../../lib/nudge-lock-screen";
import { snoozeAt } from "../../lib/nudge-reminders";
import { homeNudgeCard, type WalkStepItem } from "../../lib/nudges";
import { deviceTimeZone } from "../../lib/reminder-facts";
import { buildReviewQueue, closestToForgetting, deckSummary } from "../../lib/memory";
import { finishedADayOn, getPlan, nextDay, readingsLabel, type StudyPlan } from "../../lib/plans";
import { getVerseOfTheDay } from "../../lib/verse-of-the-day";
import { useAppStore } from "../../store/useAppStore";
import { WhyNote } from "../../components/ui/why-note";
import { NUDGE_FILL, NudgeButton } from "../../components/nudge-button";

const BLUE = "#4A6FA5";
const EARTH = "#C19A6B";

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

type Tile = "reading" | "study" | "memory" | "journal";

/**
 * Home: one main card for the goal they picked ("What brings you here?"), today's verse, three
 * small doors to their other habits, and Ask AI pinned at the bottom.
 */
export default function HomeScreen() {
  const router = useRouter();
  const currentReadStreak = useAppStore((s) => s.currentReadStreak);
  const currentMemoryStreak = useAppStore((s) => s.currentMemoryStreak);
  const tokenBalance = useAppStore((s) => s.tokenBalance);
  const lastReadDate = useAppStore((s) => s.lastReadDate);
  const lastMemoryDate = useAppStore((s) => s.lastMemoryCompletionDate);
  const translation = useAppStore((s) => s.translation);
  const lastRead = useAppStore((s) => s.lastRead);
  const memoryDeck = useAppStore((s) => s.memoryDeck);
  const prayerRequests = useAppStore((s) => s.prayerRequests);
  const journalEntries = useAppStore((s) => s.journalEntries);
  const activePlanId = useAppStore((s) => s.activePlanId);
  const planProgress = useAppStore((s) => s.planProgress);
  const homeGoal = useAppStore((s) => s.homeGoal);
  const goal: HomeGoal | null = isHomeGoal(homeGoal) ? homeGoal : null;

  // The first time someone reaches Home, ask what brings them here. Waits for the account's
  // copy, so a goal picked on another device isn't asked for again.
  const settled = useSettled();
  useEffect(() => {
    if (settled && homeGoal === null) router.push("/goal");
  }, [settled, homeGoal, router]);

  // Re-check the date when the app comes back to the foreground, so the verse
  // turns over at midnight even if the app was left open.
  const [dateKey, setDateKey] = useState(localDateString());
  // Tapping the stats pill shows what its three numbers are.
  const [statsKey, setStatsKey] = useState(false);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (status) => {
      if (status === "active") setDateKey(localDateString());
    });
    return () => sub.remove();
  }, []);
  const daily = getVerseOfTheDay(new Date(`${dateKey}T12:00:00`));
  const today = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  const activePlan = getPlan(activePlanId);
  const queue = buildReviewQueue(memoryDeck);
  // A streak whose last day was before yesterday has ended, so the pill shows 0 (Restore may offer it back).
  const readStreak = liveStreak(currentReadStreak, lastReadDate, dateKey);
  const memoryStreak = liveStreak(currentMemoryStreak, lastMemoryDate, dateKey);
  // Nothing to review today, but a memory streak is still running: one verse keeps it going,
  // and the verse you're closest to forgetting is the one worth the few minutes.
  const weakest = queue.length === 0 && memoryStreak > 0 && lastMemoryDate !== dateKey ? closestToForgetting(memoryDeck) : null;
  const practiceWeakest = () =>
    weakest && router.push({ pathname: "/memory/review", params: { mode: "practice", ids: weakest.id } });
  const praying = listPrayers(prayerRequests).open.length;

  const openChapter = (book: string, chapter: number) => {
    // Back to the verse you stopped on when it's the chapter you were reading.
    const verse = lastRead?.book === book && lastRead.chapter === chapter ? lastRead.verse : undefined;
    router.push({
      pathname: "/read/[book]/[chapter]",
      params: { book, chapter: String(chapter), ...(verse && verse > 1 ? { at: String(verse) } : {}) },
    });
  };
  const openPlan = (plan: StudyPlan, day?: number | null) =>
    router.push({ pathname: "/study/plans/[id]", params: { id: plan.id, ...(day ? { day: String(day) } : {}) } });

  // The main card: the goal decides it. Read and memorize keep to their goal; the study goals
  // follow a guided study. Without a goal, a study you're following, else your reading.
  const heading = goal ? goalHeading(goal) : "Your next step";
  const planCard = goal === "read" || goal === "memorize" ? null : goalPlanCard(goal, activePlanId, planProgress);
  const hero: "read" | "memory" | "plan" =
    goal === "memorize" ? "memory" : planCard ? "plan" : "read";
  const tiles: Tile[] =
    hero === "read" ? ["study", "memory", "journal"] : hero === "memory" ? ["reading", "study", "journal"] : ["reading", "memory", "journal"];

  let card: ReactNode;
  if (planCard?.kind === "finished") {
    card = (
      <FinishedCard
        heading={heading}
        plan={planCard.plan}
        next={planCard.next}
        onOpen={(p) => openPlan(p)}
        onBrowse={() => router.push(growHref("studies"))}
      />
    );
  } else if (planCard) {
    const plan = planCard.plan;
    const progress = planProgress[plan.id];
    const done = progress ? Object.keys(progress.done).length : 0;
    const next = nextDay(plan, progress) ?? plan.days.length;
    const doneToday = finishedADayOn(progress, dateKey);
    const bar = done / plan.days.length;
    if (doneToday) {
      // Today's day is done: the next step is writing about it, until tomorrow's day opens.
      const doneDayNumber = Math.max(
        ...Object.entries(progress!.done).filter(([, d]) => d === dateKey).map(([n]) => Number(n)),
      );
      const doneDay = plan.days[doneDayNumber - 1];
      const r = doneDay.readings[0];
      const passage = { book: r.book, chapter: r.chapter, start: r.start ?? 1, end: r.end ?? 999 };
      const journaled = Object.values(journalEntries).some(
        (e) =>
          !e.deleted &&
          e.verse?.book === passage.book &&
          e.verse.chapter === passage.chapter &&
          localDateString(new Date(e.createdAt)) === dateKey,
      );
      const prompt = doneDay.questions[0];
      card = (
        <MainCard
          heading={heading}
          onChange={() => router.push("/goal")}
          goalSet={!!goal}
          title="Done for today"
          what={
            journaled
              ? `You wrote about ${readingsLabel(doneDay.readings)}. Day ${next} opens tomorrow.`
              : `Day ${next} opens tomorrow. If you have a minute, write a few lines about ${readingsLabel(doneDay.readings)}.`
          }
          progress={`Day ${doneDayNumber} of ${plan.days.length} · ${plan.title}`}
          bar={bar}
          cta={journaled ? "Open your journal" : "Write about it"}
          onCta={() =>
            journaled
              ? router.push(growHref("journal"))
              : router.push({
                  pathname: "/journal/write",
                  params: { ...writeParams(passage), ...(prompt ? { prompt } : {}) },
                })
          }
          why="Putting what you read into your own words is what helps it stay with you."
        />
      );
    } else {
      const day = plan.days[next - 1];
      const ref = readingsLabel(day.readings);
      const questions = plural(day.questions.length, "question");
      const what =
        goal === "grow"
          ? `Read ${ref} slowly, then pray it back to God with ${questions} to reflect on.`
          : goal === "new"
            ? `A short reading, ${ref}, with ${questions} to think about.`
            : `Read ${ref}, then ${questions} on what it shows.`;
      card = (
        <MainCard
          heading={heading}
          onChange={() => router.push("/goal")}
          goalSet={!!goal}
          title={`${ref}: ${day.title}`}
          what={what}
          progress={`Day ${next} of ${plan.days.length} · ${plan.title}`}
          bar={done ? bar : 0.04}
          cta={done ? "Start today's study" : "Start Day 1"}
          onCta={() => openPlan(plan, next)}
          why={PLAN_WHY[plan.id] ?? plan.summary}
        />
      );
    }
  } else if (hero === "memory") {
    const summary = deckSummary(memoryDeck);
    const learned = summary.secure;
    const progress = memoryDeck.length ? `${learned} of ${memoryDeck.length} learned` : "6 verses · The gospel";
    card = memoryDeck.length === 0 ? (
      <MainCard
        heading={heading}
        onChange={() => router.push("/goal")}
        goalSet
        title="Start with the gospel"
        what="Six verses on God's love, our need, and grace through faith. Learn one at a time, a few minutes a day."
        progress={progress}
        bar={0.04}
        cta="See the verses"
        onCta={() => router.push({ pathname: "/memory/collection/[id]", params: { id: "pack-gospel" } })}
        why="Short reviews bring each verse back just before you'd forget it, which is what makes it stick."
      />
    ) : weakest ? (
      <MainCard
        heading={heading}
        onChange={() => router.push("/goal")}
        goalSet
        title={`Keep your ${memoryStreak}-day streak going`}
        what={`Nothing's due today, so practice one verse. ${weakest.verseReference} is the one you're closest to forgetting.`}
        progress={progress}
        bar={learned / memoryDeck.length}
        cta={`Practice ${weakest.verseReference}`}
        onCta={practiceWeakest}
        why={STREAK_WHY}
      />
    ) : queue.length ? (
      <MainCard
        heading={heading}
        onChange={() => router.push("/goal")}
        goalSet
        title={`${plural(queue.length, "verse")} to practice`}
        what="A few minutes, and then you're done for today."
        progress={progress}
        bar={learned / memoryDeck.length}
        cta="Practice now"
        onCta={() => router.push("/memory/review")}
        why="Each verse comes back just before you'd forget it, which is what makes it stick."
      />
    ) : (
      <MainCard
        heading={heading}
        onChange={() => router.push("/goal")}
        goalSet
        title="All caught up today"
        what="Nothing to practice until tomorrow. If you'd like, add another verse to learn."
        progress={progress}
        bar={learned / memoryDeck.length}
        cta="Add a verse"
        onCta={() => router.push(growHref("memory"))}
        why="Short daily practice is what moves a verse from learning to known by heart."
      />
    );
  } else {
    const book = getBook(lastRead?.book ?? FIRST_BOOK)!;
    const chapter = lastRead?.chapter ?? 1;
    const title = chapterTitle(book.name, chapter);
    card = (
      <MainCard
        heading={heading}
        onChange={() => router.push("/goal")}
        goalSet={!!goal}
        title={title}
        what={
          lastRead
            ? "Pick up where you stopped. Tap any verse if you want more on it."
            : "One chapter today, about five minutes. Tap any verse if you want more on it."
        }
        progress={`Chapter ${chapter} of ${book.chapters} · ${book.name}`}
        bar={chapter / book.chapters}
        cta={lastRead ? `Continue ${title}` : `Read ${title}`}
        onCta={() => openChapter(book.id, chapter)}
        why={
          lastRead
            ? "It's where you stopped reading, so you can pick right back up."
            : "Mark is the shortest Gospel, so it's a good first whole book to finish."
        }
      />
    );
  }

  // The other habits, each saying what's waiting there.
  const lastReadBook = lastRead ? getBook(lastRead.book) : undefined;
  const activeNext = activePlan ? nextDay(activePlan, planProgress[activePlan.id]) : null;
  const tileProps: Record<Tile, TileProps> = {
    reading: {
      icon: "book",
      color: "blue",
      title: "Keep reading",
      sub: lastRead && lastReadBook ? `Back to ${chapterTitle(lastReadBook.name, lastRead.chapter)}` : "Start Mark",
      onPress: () => (lastRead ? openChapter(lastRead.book, lastRead.chapter) : openChapter(FIRST_BOOK, 1)),
    },
    study: {
      icon: "map",
      color: "blue",
      title: "Guided study",
      sub: activePlan && activeNext ? `Day ${activeNext} of ${activePlan.days.length}` : "Pick a study",
      onPress: () => (activePlan ? openPlan(activePlan, activeNext) : router.push(growHref("studies"))),
    },
    memory: {
      icon: "albums",
      color: "earth",
      title: "Memory verses",
      sub: queue.length
        ? `${queue.length} to practice`
        : weakest
          ? "Practice one to keep your streak"
          : memoryDeck.length
            ? "All caught up"
            : "Learn a first verse",
      onPress: () =>
        queue.length ? router.push("/memory/review") : weakest ? practiceWeakest() : router.push(growHref("memory")),
    },
    journal: {
      icon: "heart",
      color: "rose",
      title: "Prayer",
      sub: praying ? `${praying} praying for` : "Listen and pray",
      onPress: () => router.push(growHref("pray")),
    },
  };

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 24 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <BackButton onlyAfterLink className="self-start -ml-1 mb-3" />
          <View className="flex-row items-start justify-between mb-6" style={{ zIndex: 10 }}>
            <View className="flex-1">
              <Text className="text-sm font-medium text-gray-500 dark:text-gray-400">{today}</Text>
              <Text style={serifTitle} className="text-[30px] leading-10 text-gray-900 dark:text-white mt-0.5">
                {getGreeting()}
              </Text>
            </View>
            <View className="items-end" style={{ zIndex: 10 }}>
              <View className="flex-row items-center mt-0.5" style={{ gap: 8 }}>
                <NudgeButton />
                <Pressable
                  onPress={() => setStatsKey((v) => !v)}
                  className="flex-row items-center rounded-full bg-[#F4F5F7] dark:bg-[#1C2433] px-3 py-2 active:opacity-70"
                  style={{ gap: 10 }}
                  accessibilityRole="button"
                  accessibilityLabel={`Reading streak ${readStreak} days, memory streak ${memoryStreak} days, ${tokenBalance} tokens`}
                  accessibilityHint={statsKey ? "Hides what each number means" : "Shows what each number means"}
                  accessibilityState={{ expanded: statsKey }}
                >
                  <Stat icon="book" color={BLUE} value={readStreak} />
                  <Stat icon="flame" color={EARTH} value={memoryStreak} />
                  <Stat icon="sparkles" color={BLUE} value={tokenBalance} />
                </Pressable>
              </View>
              {statsKey ? (
                <StatsDetails
                  readStreak={readStreak}
                  memoryStreak={memoryStreak}
                  tokens={tokenBalance}
                  onClose={() => setStatsKey(false)}
                />
              ) : null}
            </View>
          </View>

          <StorageNotice />
          <RestoreStreakCard today={dateKey} />

          {card}

          {weakest && hero !== "memory" ? (
            <KeepStreakCard streak={memoryStreak} reference={weakest.verseReference} onPractice={practiceWeakest} />
          ) : null}

          {/* Today's verse: the one passage of Scripture on Home. */}
          <Pressable
            onPress={() =>
              router.push({
                pathname: "/read/[book]/[chapter]",
                params: {
                  book: daily.book,
                  chapter: String(daily.chapter),
                  v: String(daily.start),
                  ...(daily.end !== daily.start ? { e: String(daily.end) } : {}),
                  study: "1",
                },
              })
            }
            accessibilityRole="button"
            accessibilityLabel={`Today's verse, ${daily.reference}. Read and study it`}
            className={`${CARD} px-4 pt-4 pb-3.5 mt-4 active:opacity-70`}
          >
            <Text className={KICKER} numberOfLines={1}>
              Today&apos;s verse · {daily.reference}
            </Text>
            <Text style={{ fontFamily: serifFont }} className="text-[17px] leading-7 text-gray-900 dark:text-gray-100 mt-1.5">
              {daily.text[translation]}
            </Text>
            <Text className="text-[13px] font-semibold text-brand-blue dark:text-blue-300 mt-2.5">Read and study ›</Text>
          </Pressable>

          <HomeNudgesCard />
          <PrayerCheckIn />

          <View className="mt-7">
            <GrowList label="Your other habits">
              {tiles.map((t) => (
                <GrowRow key={t} {...tileProps[t]} />
              ))}
            </GrowList>
          </View>
        </ScrollView>

        <AskBar onAsk={(q) => router.push({ pathname: "/ai", params: { question: q } })} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Stat({ icon, color, value }: { icon: keyof typeof Ionicons.glyphMap; color: string; value: number }) {
  return (
    <View className="flex-row items-center" style={{ gap: 3 }}>
      <Ionicons name={icon} size={13} color={color} />
      <Text maxFontSizeMultiplier={1.3} className="text-sm font-bold text-gray-800 dark:text-gray-100">{value}</Text>
    </View>
  );
}

const STREAK_WHY =
  "Any verse you practice counts for the day. Going over the one you're closest to forgetting is what keeps it from slipping.";

/**
 * On a day with nothing to review, while a memory streak is running: one verse keeps it going.
 * It opens practice on the verse you're closest to forgetting, and goes once you've practiced.
 */
function KeepStreakCard({ streak, reference, onPractice }: { streak: number; reference: string; onPractice: () => void }) {
  return (
    <View className={`${CARD} px-5 pt-4 pb-4 mt-4`}>
      <View className="flex-row items-center" style={{ gap: 12 }}>
        <View className="w-10 h-10 rounded-full items-center justify-center" style={{ backgroundColor: `${EARTH}2E` }}>
          <Ionicons name="flame" size={19} color={EARTH} />
        </View>
        <View className="flex-1">
          <Text className={KICKER}>Memory streak · {streak} {streak === 1 ? "day" : "days"}</Text>
          <Text style={serifTitle} className="text-[19px] leading-6 text-gray-900 dark:text-white mt-0.5">
            Keep your streak going
          </Text>
        </View>
      </View>
      <Text className="text-sm leading-5 text-gray-600 dark:text-gray-300 mt-2.5">
        Nothing&apos;s due today, so practice one verse. {reference} is the one you&apos;re closest to forgetting.
      </Text>
      <Pressable
        onPress={onPractice}
        accessibilityRole="button"
        accessibilityLabel={`Practice ${reference} to keep your ${streak}-day memory streak`}
        className="mt-3.5 h-11 rounded-xl items-center justify-center active:opacity-80"
        style={{ backgroundColor: BLUE }}
      >
        <Text className="text-[15px] font-semibold text-white">Practice {reference}</Text>
      </Pressable>
      <WhyNote divider>{STREAK_WHY}</WhyNote>
    </View>
  );
}

/** What each number in the stats pill means, opened in place under the pill. */
function StatsDetails({
  readStreak,
  memoryStreak,
  tokens,
  onClose,
}: {
  readStreak: number;
  memoryStreak: number;
  tokens: number;
  onClose: () => void;
}) {
  const rows: { icon: keyof typeof Ionicons.glyphMap; color: string; title: string; sub: string }[] = [
    { icon: "book", color: BLUE, title: `${readStreak}-day reading streak`, sub: "Days in a row you've read a chapter" },
    { icon: "flame", color: EARTH, title: `${memoryStreak}-day memory streak`, sub: "Days in a row you've practiced your verses" },
    { icon: "sparkles", color: BLUE, title: plural(tokens, "token"), sub: "Reading and practicing earn tokens. Spend them in the shop." },
  ];
  return (
    <Pressable
      onPress={onClose}
      accessibilityRole="button"
      accessibilityLabel="Close what these numbers mean"
      className="absolute right-0 top-11 w-[272px] rounded-2xl bg-white dark:bg-[#1C2433] px-4 py-2"
      style={{ shadowColor: "#0F172A", shadowOpacity: 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 8 }}
    >
      {rows.map((r, i) => (
        <View key={r.icon} className={`flex-row items-start py-2.5 ${i > 0 ? "border-t border-[#E9EBEF] dark:border-[#263043]" : ""}`}>
          <View className="w-5 items-center mt-0.5 mr-2.5">
            <Ionicons name={r.icon} size={14} color={r.color} />
          </View>
          <View className="flex-1">
            <Text maxFontSizeMultiplier={1.3} className="text-[14px] font-semibold text-gray-900 dark:text-white">
              {r.title}
            </Text>
            <Text maxFontSizeMultiplier={1.3} className="text-[12.5px] leading-[18px] text-gray-500 dark:text-gray-400 mt-0.5">
              {r.sub}
            </Text>
          </View>
        </View>
      ))}
    </Pressable>
  );
}

function CardShell({ children }: { children: ReactNode }) {
  return (
    <View className={`${CARD} px-5 pt-5 pb-4`}>
      {children}
    </View>
  );
}

function CardHeading({ heading, goalSet, onChange }: { heading: string; goalSet: boolean; onChange: () => void }) {
  return (
    <View className="flex-row items-center justify-between">
      <Text className={`flex-1 ${KICKER}`} numberOfLines={1}>
        {heading}
      </Text>
      <Pressable onPress={onChange} hitSlop={10} accessibilityRole="button" className="ml-3 active:opacity-60">
        <Text className="text-[13px] font-semibold text-brand-blue dark:text-blue-300">
          {goalSet ? "Change" : "Set a goal"}
        </Text>
      </Pressable>
    </View>
  );
}

/** The one main card: what to do today for their goal, how far along they are, and why (folded away). */
function MainCard(props: {
  heading: string;
  goalSet: boolean;
  onChange: () => void;
  title: string;
  what: string;
  progress: string;
  bar: number;
  cta: string;
  onCta: () => void;
  why: string;
}) {
  const pct = `${Math.round(Math.min(1, Math.max(0.04, props.bar)) * 100)}%` as const;
  return (
    <CardShell>
      <CardHeading heading={props.heading} goalSet={props.goalSet} onChange={props.onChange} />
      <Text style={serifTitle} className="text-[21px] leading-7 text-gray-900 dark:text-white mt-1.5">
        {props.title}
      </Text>
      <Text className="text-sm leading-5 text-gray-600 dark:text-gray-300 mt-1.5">{props.what}</Text>
      <View className="flex-row items-center mt-3.5" style={{ gap: 10 }}>
        <View className="flex-1 h-1.5 rounded-full bg-[#E3E6EB] dark:bg-[#2C3850] overflow-hidden">
          <View className="h-1.5 rounded-full" style={{ width: pct, backgroundColor: EARTH }} />
        </View>
        <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400" numberOfLines={1}>
          {props.progress}
        </Text>
      </View>
      <Pressable
        onPress={props.onCta}
        accessibilityRole="button"
        className="mt-3.5 h-12 rounded-xl items-center justify-center active:opacity-80"
        style={{ backgroundColor: BLUE }}
      >
        <Text className="text-[15px] font-semibold text-white">{props.cta}</Text>
      </Pressable>
      <WhyNote divider>{props.why}</WhyNote>
    </CardShell>
  );
}

/** A guided study for their goal is finished: what fits the same goal next. */
function FinishedCard({
  heading,
  plan,
  next,
  onOpen,
  onBrowse,
}: {
  heading: string;
  plan: StudyPlan;
  next: StudyPlan[];
  onOpen: (plan: StudyPlan) => void;
  onBrowse: () => void;
}) {
  return (
    <CardShell>
      <Text className={KICKER} numberOfLines={1}>
        {heading}
      </Text>
      <Text style={serifTitle} className="text-[21px] leading-7 text-gray-900 dark:text-white mt-1.5">
        You finished {plan.title}
      </Text>
      <Text className="text-sm leading-5 text-gray-600 dark:text-gray-300 mt-1.5">
        {next.length
          ? `${plural(plan.days.length, "day")} done. Here's what fits your goal next.`
          : `${plural(plan.days.length, "day")} done. You've finished every guided study for this goal.`}
      </Text>
      {next.map((p, i) => (
        <Pressable
          key={p.id}
          onPress={() => onOpen(p)}
          accessibilityRole="button"
          accessibilityLabel={`${p.title}, ${plural(p.days.length, "day")}`}
          className={`flex-row items-center rounded-2xl px-3.5 py-3 active:opacity-80 ${
            i === 0 ? "mt-3.5 bg-white dark:bg-[#263043]" : "mt-2 bg-white/60 dark:bg-[#263043]/60"
          }`}
          style={i === 0 ? { borderWidth: 1, borderColor: BLUE } : undefined}
        >
          <View className="flex-1">
            <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">{p.title}</Text>
            <Text className="text-xs text-gray-500 dark:text-gray-400 mt-0.5" numberOfLines={1}>
              {plural(p.days.length, "day")} · {p.tag}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />
        </Pressable>
      ))}
      <Pressable onPress={onBrowse} accessibilityRole="button" className="mt-2.5 h-10 items-center justify-center active:opacity-60">
        <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300">See all guided studies</Text>
      </Pressable>
    </CardShell>
  );
}

interface TileProps {
  icon: keyof typeof Ionicons.glyphMap;
  color: IconColor;
  title: string;
  sub: string;
  onPress: () => void;
}

/**
 * A prayer coming back a week, a month and three months after it was added, one a day at most:
 * how has it gone? Answered opens it to write how; Still praying sends it on to its next check-in.
 */
/**
 * Nudges on Home, under today's verse. A due nudge asks how it went. Otherwise a few of their
 * own words, or a short invitation to save one. Prayer check-in is its own card.
 */
function HomeNudgesCard() {
  const router = useRouter();
  const steps = useAppStore((s) => s.walkSteps);
  const liveItSteps = useAppStore((s) => s.liveItSteps);
  const setStepStatus = useAppStore((s) => s.setStepStatus);
  const [letGo, setLetGo] = useState<WalkStepItem | null>(null);
  // The list is nudges only. A Live It step saved earlier still comes back here when its time comes.
  const nudgeCard = homeNudgeCard(steps);
  const savedStepCard = homeNudgeCard(liveItSteps);
  const card = nudgeCard.kind !== "check-in" && savedStepCard.kind === "check-in" ? savedStepCard : nudgeCard;
  const step = letGo ?? (card.kind === "check-in" ? card.step : null);
  if (step) {
  const open = (outcome?: "did" | "later") => router.push({ pathname: "/nudge", params: { id: step.id, ...(outcome ? { outcome } : {}) } });

  return (
    <View className={`${CARD} px-4 py-4 mt-4`}>
      <Text className={`${KICKER} mb-1.5`}>{step.origin === "live_it" ? "A step you saved" : "A nudge you saved"}</Text>
      <Pressable onPress={() => open()} className="active:opacity-70">
        <Text style={{ fontFamily: serifFont }} className="text-[16px] leading-6 text-gray-900 dark:text-gray-100" numberOfLines={3}>
          {step.text}
        </Text>
        {step.verse ? (
          <Text className="text-[12px] leading-5 text-gray-500 dark:text-gray-400 mt-1" numberOfLines={1}>
            {step.origin === "live_it" ? "Step from" : "With"} {step.verse.reference}
          </Text>
        ) : null}
      </Pressable>
      {letGo ? (
        <View className="flex-row items-center mt-2.5">
          <Text className="text-[13px] leading-5 text-gray-600 dark:text-gray-300 flex-1">You let this one go.</Text>
          <Pressable
            onPress={() => {
              setStepStatus(letGo.id, letGo.status);
              void setNudgeReminder(letGo.id, letGo.remindAt ?? null);
              setLetGo(null);
            }}
            hitSlop={8}
            className="active:opacity-60"
          >
            <Text className="text-[13px] font-semibold text-brand-blue dark:text-blue-300">Undo</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <Text className="text-[13px] font-semibold text-gray-700 dark:text-gray-200 mt-3 mb-2">How did it go?</Text>
          <View className="flex-row" style={{ gap: 6 }}>
            {[
              { label: "Did it", onPress: () => open("did") },
              { label: "Not yet", onPress: () => open("later") },
              {
                label: "Let it go",
                onPress: () => {
                  setStepStatus(step.id, "let_go");
                  setLetGo(step);
                },
              },
            ].map((b) => (
              <Pressable key={b.label} onPress={b.onPress} className="flex-1 items-center rounded-full py-2 bg-white dark:bg-[#263043] active:opacity-70">
                <Text className="text-[13px] font-semibold text-[#8A6A44] dark:text-[#D6B68E]">{b.label}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            onPress={() => void setNudgeReminder(step.id, snoozeAt(Date.now(), deviceTimeZone()))}
            accessibilityRole="button"
            className="self-start mt-2.5 active:opacity-60"
          >
            <Text className="text-[13px] font-semibold text-brand-blue dark:text-blue-300">Remind me later</Text>
          </Pressable>
        </>
      )}
    </View>
  );
  }

  if (card.kind === "list") {
    return (
      <View className={`${CARD} px-4 py-4 mt-4`}>
        <View className="flex-row items-center mb-1" style={{ gap: 6 }}>
          <Ionicons name="footsteps" size={14} color={NUDGE_FILL} />
          <Text className={`${KICKER} flex-1`}>Nudges</Text>
          <Pressable
            onPress={() => router.push("/nudge")}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Save a nudge"
            className="w-7 h-7 items-center justify-center active:opacity-70"
          >
            <Ionicons name="add" size={20} color={NUDGE_FILL} />
          </Pressable>
        </View>
        {card.items.map((item) => (
          <Pressable
            key={item.id}
            onPress={() => router.push({ pathname: "/nudge", params: { id: item.id } })}
            accessibilityRole="button"
            accessibilityLabel={item.text}
            className="min-h-[44px] justify-center py-1.5 active:opacity-70"
          >
            <Text style={{ fontFamily: serifFont }} numberOfLines={2} className="text-[16px] leading-6 text-gray-900 dark:text-gray-100">
              {item.text}
            </Text>
          </Pressable>
        ))}
        <Pressable
          onPress={() => router.push("/nudge")}
          accessibilityRole="button"
          accessibilityLabel="Save a nudge"
          className="self-start mt-2 active:opacity-60"
        >
          <Text className="text-[13px] font-semibold text-brand-blue dark:text-blue-300">+ Save a nudge</Text>
        </Pressable>
        <Pressable
          onPress={() => router.push(growHref("pray"))}
          accessibilityRole="link"
          className="self-start mt-1.5 active:opacity-60"
        >
          <Text className="text-[13px] font-semibold text-brand-blue dark:text-blue-300">View all nudges</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View className={`${CARD} px-4 py-4 mt-4`}>
      <Text className="text-[15px] leading-6 text-gray-800 dark:text-gray-100">Felt a nudge? Save it.</Text>
      <Pressable
        onPress={() => router.push("/nudge")}
        accessibilityRole="button"
        accessibilityLabel="Save a nudge"
        className="self-start mt-3 rounded-full px-4 py-2 active:opacity-80"
        style={{ backgroundColor: NUDGE_FILL }}
      >
        <Text className="text-[14px] font-semibold text-white">Save a nudge</Text>
      </Pressable>
    </View>
  );
}

function PrayerCheckIn() {
  const router = useRouter();
  const prayers = useAppStore((s) => s.prayerRequests);
  const checkInPrayer = useAppStore((s) => s.checkInPrayer);
  const [kept, setKept] = useState<PrayerItem | null>(null);
  const due = nextCheckIn(prayers);
  const prayer = kept ?? due;
  if (!prayer) return null;
  const answer = (how: "yes" | "differently") => router.push({ pathname: "/journal/prayer", params: { id: prayer.id, answer: how } });

  return (
    <View className={`${CARD} px-4 py-4 mt-4`}>
      <Text className={`${KICKER} mb-1.5`}>
        {kept ? "Still praying" : `${due!.label} you prayed`}
      </Text>
      <Pressable onPress={() => router.push({ pathname: "/journal/prayer", params: { id: prayer.id } })} className="active:opacity-70">
        <Text style={{ fontFamily: serifFont }} className="text-[16px] leading-6 text-gray-900 dark:text-gray-100" numberOfLines={3}>
          {prayer.text}
        </Text>
        {prayer.verse ? (
          <Text className="text-[12px] leading-5 text-gray-500 dark:text-gray-400 mt-1" numberOfLines={2}>
            Praying from {prayer.verse.reference}
            {prayer.heard ? ` · “${prayer.heard}”` : ""}
          </Text>
        ) : null}
      </Pressable>
      {kept ? (
        <Text className="text-[13px] leading-5 text-gray-600 dark:text-gray-300 mt-2.5">Keep going. It&apos;ll come back for another check-in later.</Text>
      ) : (
        <>
          <Text className="text-[13px] font-semibold text-gray-700 dark:text-gray-200 mt-3 mb-2">How has it gone?</Text>
          <View className="flex-row" style={{ gap: 6 }}>
            {[
              { label: "Answered", onPress: () => answer("yes") },
              { label: "Differently", onPress: () => answer("differently") },
              {
                label: "Still praying",
                onPress: () => {
                  checkInPrayer(prayer.id);
                  setKept(prayer);
                },
              },
            ].map((b) => (
              <Pressable
                key={b.label}
                onPress={b.onPress}
                className="flex-1 items-center rounded-full py-2 bg-white dark:bg-[#263043] active:opacity-70"
                accessibilityLabel={b.label === "Differently" ? "Answered differently" : b.label}
              >
                <Text className="text-[13px] font-semibold text-[#8A6A44] dark:text-[#D6B68E]">
                  {b.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

/** Ask the study companion anything, pinned above the tab bar so it's always in reach. */
function AskBar({ onAsk }: { onAsk: (question: string) => void }) {
  const [text, setText] = useState("");
  const submit = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setText("");
    onAsk(trimmed);
  };
  return (
    <View className="px-5 pt-2 pb-3 bg-white dark:bg-gray-900">
      <View className="flex-row items-center rounded-2xl bg-[#F4F5F7] dark:bg-[#1C2433] pl-4 pr-1.5">
        <Ionicons name="sparkles" size={17} color={AI_PURPLE} />
        <TextInput
          value={text}
          onChangeText={setText}
          onSubmitEditing={submit}
          placeholder="Ask anything about the Bible…"
          placeholderTextColor="#9CA3AF"
          returnKeyType="send"
          accessibilityLabel="Ask a question about the Bible"
          className="flex-1 py-3 ml-2.5 text-base text-gray-900 dark:text-gray-100"
        />
        <Pressable
          onPress={submit}
          disabled={!text.trim()}
          accessibilityLabel="Ask"
          className="w-9 h-9 rounded-xl items-center justify-center active:opacity-80"
          style={{ backgroundColor: text.trim() ? AI_PURPLE : "#9CA3AF33" }}
        >
          <Ionicons name="arrow-up" size={18} color={text.trim() ? "#FFFFFF" : "#9CA3AF"} />
        </Pressable>
      </View>
    </View>
  );
}
