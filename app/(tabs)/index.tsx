import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "../../components/safe-area-view";

import { BackButton } from "../../components/back-button";
import { writeParams } from "../../components/journal/journal-card";
import { growHref } from "../../constants/nav";
import { AI_PURPLE } from "../../constants/ai";
import { serifTitle } from "../../constants/fonts";
import { HomeCircleCard } from "../../components/circles/circle-card";
import { CARD, GrowList, GrowRow, KICKER, type IconColor } from "../../components/grow/ui";
import { useSettled } from "../../hooks/use-nudge-tip";
import { chapterTitle, getBook } from "../../lib/bible";
import { localDateString } from "../../lib/date";
import { useHomeCheckInCues } from "../../hooks/use-home-check-in-cues";
import { useDuo } from "../../hooks/use-duo";
import { useLocalDay } from "../../hooks/use-local-day";
import { useMemoryReviewClock } from "../../hooks/use-memory-review-clock";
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
import { listPrayers } from "../../lib/journal";
import { PrayerCheckIn } from "../../components/home/prayer-check-in";
import { buildReviewQueue, closestToForgetting, deckSummary } from "../../lib/memory";
import { finishedADayOn, getPlan, isDayOpen, isWeeklyPlan, nextDay, planLengthLabel, planUnitTitle, readingsLabel, weeklyConnectionSuggestion, type StudyPlan } from "../../lib/plans";
import { getVerseOfTheDay } from "../../lib/verse-of-the-day";
import { useAppStore } from "../../store/useAppStore";
import { WhyNote } from "../../components/ui/why-note";
import { NudgeButton } from "../../components/nudge-button";
import { HomeStatsPill } from "../../components/home/stats-pill";
import { HomeNudges } from "../../components/home/home-nudges";
import { HomeStudyArt } from "../../components/home/study-art";
import { TodayVerseRow } from "../../components/home/today-verse";
import { useAccount } from "../../lib/auth/account";
import { useEffectiveStudyProgress, useCoupleStudy } from "../../lib/couple-study";
import { COUPLE_PLAN_ID } from "../../lib/couple-weekly";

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
 * Home: the next step for their goal, saved follow-ups, three doors to other habits,
 * and an optional daily verse. Ask Ora stays pinned at the bottom.
 */
export default function HomeScreen() {
  const dateKey = useLocalDay();
  if (!dateKey) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-white dark:bg-gray-900">
        <ActivityIndicator accessibilityLabel="Opening Home" color={BLUE} />
      </SafeAreaView>
    );
  }
  return <HomeContent dateKey={dateKey} />;
}

function HomeContent({ dateKey }: { dateKey: string }) {
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const [headerWidth, setHeaderWidth] = useState<number | null>(null);
  // Leave the full row to the greeting when the controls would squeeze its text.
  const stackGreeting = (headerWidth ?? width - 40) < 440 * Math.max(1, fontScale);
  const duo = useDuo();
  const account = useAccount((state) => state.user?.id ?? "guest");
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
  const { activePlanId, progress: planProgress } = useEffectiveStudyProgress();
  const coupleState = useCoupleStudy();
  const coupled = coupleState.pair;
  const homeGoal = useAppStore((s) => s.homeGoal);
  const goal: HomeGoal | null = isHomeGoal(homeGoal) ? homeGoal : null;

  // The first time someone reaches Home, ask what brings them here. Waits for the account's
  // copy, so a goal picked on another device isn't asked for again.
  const settled = useSettled();
  const { report, scrolled, viewportLayout, cardLayout, playing } = useHomeCheckInCues(account, settled);
  useEffect(() => {
    if (settled && homeGoal === null) router.push("/goal");
  }, [settled, homeGoal, router]);

  // Tapping the stats pill shows what its three numbers are.
  const [statsKey, setStatsKey] = useState(false);
  const [statsVisible, setStatsVisible] = useState(false);
  const homeScroll = useRef(0);
  const headerTop = useRef<number | null>(null);
  const statsWereVisible = useRef(false);
  const syncStatsVisibility = () => {
    // A returning tab can remember its scroll position. Wait until the pill itself is in view.
    const visible = headerTop.current !== null && homeScroll.current <= headerTop.current + 2;
    if (visible === statsWereVisible.current) return;
    statsWereVisible.current = visible;
    setStatsVisible(visible);
  };
  const greeting = (
    <Text accessibilityRole="header" style={serifTitle} className="text-[30px] leading-10 text-gray-900 dark:text-white mt-0.5">
      {getGreeting()}
    </Text>
  );
  const daily = getVerseOfTheDay(new Date(`${dateKey}T12:00:00`));
  const now = new Date();
  const today = now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  // The Duo's narrow front screen, upright: the date and nudge button share the top row, the
  // greeting sits right under the date, and the stats pill gets its own row below (Josh, Dec 31).
  // The same stacking when the phone's text size is turned up, so the date doesn't squeeze
  // beside the stats pill and break mid-word (Android emulator, largest text, Dec 30).
  const duoStackStats = (duo?.screen === "cover" && !duo.landscape && stackGreeting) || (stackGreeting && fontScale >= 1.3);

  const activePlan = getPlan(activePlanId);
  const memoryNow = useMemoryReviewClock(memoryDeck);
  const queue = buildReviewQueue(memoryDeck, memoryNow);
  // A streak whose last day was before yesterday has ended, so the pill shows 0 (Restore may offer it back).
  const readStreak = liveStreak(currentReadStreak, lastReadDate, dateKey);
  const memoryStreak = liveStreak(currentMemoryStreak, lastMemoryDate, dateKey);
  // Nothing to review today, but a memory streak is still running: one verse keeps it going,
  // favoring a verse that could use a refresher and wasn't practiced yesterday.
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
  const openPlan = (plan: StudyPlan, day?: number | null, connection?: number) =>
    router.push({ pathname: "/study/plans/[id]", params: { id: plan.id, ...(day ? { day: String(day) } : {}), ...(connection ? { connection: String(connection) } : {}) } });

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
    // A dated plan (a Bible in a year) can still have a missed day open after one is done today.
    const doneToday = finishedADayOn(progress, dateKey) && !isDayOpen(plan, progress, next, dateKey);
    const bar = done / plan.days.length;
    if (isWeeklyPlan(plan)) {
      const week = plan.days[next - 1];
      const connection = weeklyConnectionSuggestion(plan, progress, dateKey)!;
      const betweenStudies = connection.week !== next && !!progress?.done[connection.week];
      const openConnection = () => openPlan(plan, connection.week, connection.day);
      card = (
        <MainCard
          heading={heading}
          studyId={plan.id}
          onChange={() => router.push("/goal")}
          goalSet={!!goal}
          title={betweenStudies ? plan.days[connection.week - 1].daily[connection.day - 1].title : week.title}
          what={betweenStudies
            ? `You've completed Week ${connection.week}. If you have five minutes together, try an optional daily conversation.`
            : `Read ${readingsLabel(week.readings)}, reflect together, and make time for one another.`}
          progress={betweenStudies ? `Week ${connection.week} · Day ${connection.day} · ${plan.title}` : `Week ${next} of ${plan.days.length} · ${plan.title}`}
          bar={bar}
          cta={betweenStudies ? "Daily connection · optional" : `Open Week ${next}`}
          onCta={betweenStudies ? openConnection : () => openPlan(plan, next)}
          secondary={betweenStudies
            ? { label: `Open Week ${next} whenever ready`, onPress: () => openPlan(plan, next), icon: "book-outline" }
            : { label: "Daily connection · optional", onPress: openConnection }}
          why="Grow closer through a weekly Scripture study and a brief, optional daily conversation."
        />
      );
    } else if (doneToday) {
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
          studyId={plan.id}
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
        plan.kind === "reading"
          ? `${day.title}'s readings in ${plan.title}. Tap one to read it, then mark the day done.`
          : goal === "grow"
          ? `Read ${ref} slowly, then pray it back to God with ${questions} to reflect on.`
          : goal === "new"
            ? `A short reading, ${ref}, with ${questions} to think about.`
            : `Read ${ref}, then ${questions} on what it shows.`;
      card = (
        <MainCard
          heading={heading}
          onChange={() => router.push("/goal")}
          goalSet={!!goal}
          studyId={plan.id}
          title={plan.kind === "reading" ? ref : `${ref}: ${day.title}`}
          what={what}
          progress={`Day ${next} of ${plan.days.length} · ${plan.title}`}
          bar={done ? bar : 0.04}
          cta={plan.kind === "reading" ? "Open the readings" : done ? "Start today's study" : "Start Day 1"}
          onCta={() => openPlan(plan, next)}
          why={PLAN_WHY[plan.id] ?? plan.summary}
        />
      );
    }
  } else if (hero === "memory") {
    const summary = deckSummary(memoryDeck, memoryNow);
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
        what={`Nothing’s due today. Keep your streak going with a quick practice of ${weakest.verseReference}.`}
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
      sub: activePlan && activeNext ? `${planUnitTitle(activePlan)} ${activeNext} of ${activePlan.days.length}` : "Pick a study",
      onPress: () => (activePlan ? openPlan(activePlan, isWeeklyPlan(activePlan) ? null : activeNext) : router.push(growHref("studies"))),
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

  const statsPill = (
    <HomeStatsPill key={account} day={dateKey} read={readStreak} memory={memoryStreak}
      tokens={tokenBalance} inView={statsVisible} expanded={statsKey} onPress={() => setStatsKey((v) => !v)} />
  );
  const statsDetails = statsKey ? (
    <StatsDetails readStreak={readStreak} memoryStreak={memoryStreak} tokens={tokenBalance} onClose={() => setStatsKey(false)} alignLeft={duoStackStats} />
  ) : null;
  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 24 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={32}
          onLayout={viewportLayout}
          onScroll={(event) => {
            homeScroll.current = event.nativeEvent.contentOffset.y;
            scrolled(homeScroll.current);
            syncStatsVisibility();
          }}
        >
          <BackButton onlyAfterLink className="self-start -ml-1 mb-3" />
          <View
            className="mb-6"
            style={{ zIndex: 10 }}
            onLayout={(event) => {
              headerTop.current = event.nativeEvent.layout.y;
              setHeaderWidth(event.nativeEvent.layout.width);
              syncStatsVisibility();
            }}
          >
            {duoStackStats ? (
              <>
                <View className="flex-row items-center justify-between" style={{ gap: 12 }}>
                  <Text className="flex-1 text-sm font-medium text-gray-500 dark:text-gray-400" numberOfLines={1}>{today}</Text>
                  <NudgeButton />
                </View>
                {greeting}
                <View className="items-start mt-3" style={{ zIndex: 10 }}>
                  {statsPill}
                  {statsDetails}
                </View>
              </>
            ) : (
              <>
                <View className="flex-row items-start justify-between" style={{ gap: 12, zIndex: 10 }}>
                  <View className="flex-1">
                    <Text className="text-sm font-medium text-gray-500 dark:text-gray-400">{today}</Text>
                    {!stackGreeting ? greeting : null}
                  </View>
                  <View className="items-end" style={{ zIndex: 10 }}>
                    <View className="flex-row items-center mt-0.5" style={{ gap: 8 }}>
                      <NudgeButton />
                      {statsPill}
                    </View>
                    {statsDetails}
                  </View>
                </View>
                {stackGreeting ? greeting : null}
              </>
            )}
          </View>

          <StorageNotice />
          <RestoreStreakCard today={dateKey} />

          {card}
          {coupleState.hadLinked && !coupled && getPlan(COUPLE_PLAN_ID) && (
            <Pressable accessibilityRole="button" onPress={() => openPlan(getPlan(COUPLE_PLAN_ID)!)} className="mt-4 rounded-3xl border border-brand-earth/30 bg-brand-earth/10 px-4 py-4 active:opacity-70 flex-row items-center">
              <Ionicons name="heart-outline" size={20} color="#C19A6B" />
              <View className="flex-1 ml-3">
                <Text className="text-[15px] font-semibold text-gray-900 dark:text-gray-100">Rooted Together</Text>
                <Text className="text-sm leading-5 text-gray-600 dark:text-gray-300">Reconnect to view your shared study progress.</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#C19A6B" />
            </Pressable>
          )}
          {coupled?.status === "pending" && !coupled.is_inviter && getPlan(COUPLE_PLAN_ID) && (
            <Pressable accessibilityRole="button" onPress={() => openPlan(getPlan(COUPLE_PLAN_ID)!)} className="mt-4 rounded-3xl border border-brand-earth/30 bg-brand-earth/10 px-4 py-4 active:opacity-70 flex-row items-center">
              <Ionicons name="heart-outline" size={20} color="#C19A6B" />
              <View className="flex-1 ml-3">
                <Text className="text-[15px] font-semibold text-gray-900 dark:text-gray-100">Rooted Together invitation</Text>
                <Text className="text-sm leading-5 text-gray-600 dark:text-gray-300">Open the study to review and respond privately.</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#C19A6B" />
            </Pressable>
          )}

          <HomeCircleCard />

          {weakest && hero !== "memory" ? (
            <KeepStreakCard streak={memoryStreak} reference={weakest.verseReference} onPractice={practiceWeakest} />
          ) : null}

          <View collapsable={false} onLayout={(event) => cardLayout("nudge", event)}>
            <HomeNudges reportCue={report} playingKey={playing?.kind === "nudge" ? playing.key : undefined} />
          </View>

          <View collapsable={false} onLayout={(event) => cardLayout("prayer", event)}>
            <PrayerCheckIn key={account} dateKey={dateKey} reportCue={report}
              playingKey={playing?.kind === "prayer" ? playing.key : undefined} />
          </View>

          <View className="mt-7">
            <GrowList label="Your other habits">
              {tiles.map((t) => (
                <GrowRow key={t} {...tileProps[t]} />
              ))}
            </GrowList>
          </View>

          <TodayVerseRow
            key={`${account}:${dateKey}`}
            verse={daily}
            translation={translation}
            onRead={() => router.push({
              pathname: "/read/[book]/[chapter]",
              params: {
                book: daily.book,
                chapter: String(daily.chapter),
                v: String(daily.start),
                ...(daily.end !== daily.start ? { e: String(daily.end) } : {}),
              },
            })}
          />
        </ScrollView>

        <AskBar onAsk={(q) => router.push({ pathname: "/ai", params: { question: q } })} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const STREAK_WHY =
  "Any verse you practice counts for the day. This refresher won’t push your next review further out.";

/**
 * On a day with nothing to review, while a memory streak is running: one verse keeps it going.
 * It opens one suggested verse, and goes away once you've practiced.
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
        Nothing&apos;s due today. Keep {reference} fresh with a quick practice.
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
  alignLeft = false,
}: {
  readStreak: number;
  memoryStreak: number;
  tokens: number;
  onClose: () => void;
  /** Under a left-aligned pill (the Duo's front screen), open from the left edge. */
  alignLeft?: boolean;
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
      className={`absolute ${alignLeft ? "left-0" : "right-0"} top-11 w-[272px] rounded-2xl bg-white dark:bg-[#1C2433] px-4 py-2`}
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

function CardShell({ children, studyId }: { children: ReactNode; studyId?: string }) {
  return (
    <View testID="home-goal-card" className={`${CARD} relative px-5 pt-5 pb-4`}>
      {studyId ? <HomeStudyArt studyId={studyId} /> : null}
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
  studyId?: string;
  goalSet: boolean;
  onChange: () => void;
  title: string;
  what: string;
  progress: string;
  bar: number;
  cta: string;
  onCta: () => void;
  why: string;
  secondary?: { label: string; onPress: () => void; icon?: keyof typeof Ionicons.glyphMap };
}) {
  const pct = `${Math.round(Math.min(1, Math.max(0.04, props.bar)) * 100)}%` as const;
  return (
    <CardShell studyId={props.studyId}>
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
        className={`mt-3.5 ${props.secondary ? "min-h-[48px] py-3 px-2" : "h-12"} rounded-xl items-center justify-center active:opacity-80`}
        style={{ backgroundColor: BLUE }}
      >
        <Text className="text-[15px] font-semibold text-white">{props.cta}</Text>
      </Pressable>
      {props.secondary && (
        <Pressable onPress={props.secondary.onPress} accessibilityRole="button" className="min-h-[44px] mt-2 flex-row items-center justify-center rounded-xl border border-brand-earth/30 active:opacity-70">
          <Ionicons name={props.secondary.icon ?? "chatbubbles-outline"} size={16} color={EARTH} />
          <Text className="text-[14px] font-semibold text-gray-800 dark:text-gray-200 ml-2">{props.secondary.label}</Text>
        </Pressable>
      )}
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
    <CardShell studyId={plan.id}>
      <Text className={KICKER} numberOfLines={1}>
        {heading}
      </Text>
      <Text style={serifTitle} className="text-[21px] leading-7 text-gray-900 dark:text-white mt-1.5">
        You finished {plan.title}
      </Text>
      <Text className="text-sm leading-5 text-gray-600 dark:text-gray-300 mt-1.5">
        {next.length
          ? `${planLengthLabel(plan)} done. Here's what fits your goal next.`
          : `${planLengthLabel(plan)} done. You've finished every guided study for this goal.`}
      </Text>
      {next.map((p, i) => (
        <Pressable
          key={p.id}
          onPress={() => onOpen(p)}
          accessibilityRole="button"
          accessibilityLabel={`${p.title}, ${planLengthLabel(p)}`}
          className={`flex-row items-center rounded-2xl px-3.5 py-3 active:opacity-80 ${
            i === 0 ? "mt-3.5 bg-white dark:bg-[#263043]" : "mt-2 bg-white/60 dark:bg-[#263043]/60"
          }`}
          style={i === 0 ? { borderWidth: 1, borderColor: BLUE } : undefined}
        >
          <View className="flex-1">
            <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">{p.title}</Text>
            <Text className="text-xs text-gray-500 dark:text-gray-400 mt-0.5" numberOfLines={1}>
              {planLengthLabel(p)} · {p.tag}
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
          className="flex-1 py-3 ml-2.5 text-gray-900 dark:text-gray-100"
          // Size set here, not with text-base: in the iPhone app the placeholder came out with wide
          // gaps between letters. A plain size with no line height and zero letter spacing reads normally.
          style={{ fontSize: 16, letterSpacing: 0 }}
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
