import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";

import { serifTitle } from "../../constants/fonts";
import { useDuo } from "../../hooks/use-duo";
import { useLocalDay } from "../../hooks/use-local-day";
import { doneDays, nextDay, planAnswerId, readingsLabel, weeklyConnectionSuggestion, type WeeklyStudyPlan, type WeeklyStudyWeek } from "../../lib/plans";
import { useAppStore } from "../../store/useAppStore";
import { useAccount } from "../../lib/auth/account";
import { COUPLE_STUDY_ENABLED, markTogether, refreshCouple, useCoupleStudy } from "../../lib/couple-study";
import { pairProgress, pairWeek, type PairState } from "../../lib/couple-weekly";
import { localDateString } from "../../lib/date";
import { studyLayout } from "../../lib/study-layout";
import { CommitmentCheckIn, CoupleCard, WeeklyCommitment } from "./couple-study";
import { BackButton } from "../back-button";
import { GroupAnswers, TogetherCard } from "../friends/together";
import { SafeAreaView } from "../safe-area-view";
import { AnswerBox } from "./answer-box";
import { PlanHero } from "./plan-cover";
import { PlanProgressBar } from "./progress-bar";
import { ReadingText } from "./reading-text";
import { StudyText } from "./study-text";
import { StudyReadingSettings } from "./study-reading-settings";

const BLUE = "#4A6FA5";
const EARTH = "#C19A6B";
const PAD = { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 48, width: "100%" as const, maxWidth: 720, alignSelf: "center" as const };
const CARD = "rounded-3xl border border-gray-200 dark:border-gray-700 px-4 py-4";

function indexParam(value: string | undefined, max: number): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= max ? n : null;
}

/** A long-form, opt-in weekly study. Calendar suggestions never restrict access. */
export function WeeklyPlanScreen({ plan, weekParam, connectionParam }: { plan: WeeklyStudyPlan; weekParam?: string; connectionParam?: string }) {
  const router = useRouter();
  const duo = useDuo();
  const { width, fontScale } = useWindowDimensions();
  const usableWidth = Math.max(0, width - (duo?.railWidth ?? 0));
  const layout = studyLayout(usableWidth, fontScale);
  const split = duo?.split === "row" && layout.splitReadable;
  const compactContent = studyLayout(split ? usableWidth / 2 : usableWidth, fontScale).compact;
  const localDay = useLocalDay();
  const personalProgress = useAppStore((s) => s.planProgress[plan.id]);
  const userId = useAccount((s) => s.user?.id ?? null);
  const couple = useCoupleStudy();
  const [offlineChoice, setOfflineChoice] = useState<string | null>(null);
  const offlineKey = userId && couple.unavailableSince ? `${userId}/${couple.unavailableSince}` : null;
  const privateOffline = !!offlineKey && offlineKey === offlineChoice;
  const pair = plan.coupleMode && couple.pair?.status === "linked" ? couple.pair : null;
  const checkingPair = !!plan.coupleMode && COUPLE_STUDY_ENABLED && !!userId && couple.phase !== "ready" && !privateOffline;
  const progress = pairProgress(pair, localDay ?? localDateString(), localDateString) ?? (checkingPair && couple.hadLinked ? undefined : personalProgress);
  const activeId = useAppStore((s) => s.activePlanId);
  const saved = useAppStore((s) => !!s.savedPlans[plan.id]?.saved);
  const toggleSaved = useAppStore((s) => s.toggleSavedPlan);
  const startPlan = useAppStore((s) => s.startPlan);
  const restartPlan = useAppStore((s) => s.restartPlan);
  const setDone = useAppStore((s) => s.setPlanDayDone);
  const leavePlan = useAppStore((s) => s.leavePlan);
  const total = plan.days.length;
  const done = doneDays(progress).filter((n) => n >= 1 && n <= total).length;
  const next = nextDay(plan, progress);
  const suggestion = weeklyConnectionSuggestion(plan, progress, localDay ?? progress?.startedOn ?? "1970-01-01")!;
  const following = activeId === plan.id || !!pair;
  const [week, setWeek] = useState<number | null>(() => indexParam(weekParam, total));
  const [connection, setConnection] = useState<number | null>(() => indexParam(connectionParam, 6));
  const [seasonIndex, setSeasonIndex] = useState(() => Math.max(0, plan.seasons.findIndex((s) => (next ?? total) >= s.firstWeek && (next ?? total) <= s.lastWeek)));
  const visible = plan.seasons[seasonIndex];
  const session = week === null ? null : plan.days[week - 1];

  const open = (n: number, day: number | null = null) => {
    setSeasonIndex(Math.max(0, plan.seasons.findIndex((s) => n >= s.firstWeek && n <= s.lastWeek)));
    setWeek(n);
    setConnection(day);
  };
  const mark = (n: number, complete: boolean) => {
    if (checkingPair || couple.busy) return;
    if (pair) { void markTogether(pair.id, n, complete, pairWeek(pair, n).done_revision); return; }
    if (complete && !following && next !== null) startPlan(plan.id, total);
    setDone(plan.id, n, complete, total);
  };
  const openConnection = () => open(suggestion.week, suggestion.day);
  const goOverview = () => { setWeek(null); setConnection(null); };
  const fresh = !progress && !following;

  const overview = (
    <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={PAD} keyboardShouldPersistTaps="handled">
      <PlanHero studyScreen plan={plan} eyebrow={`${total}-WEEK STUDY${plan.edition ? ` · ${plan.edition.toUpperCase()}` : ""}`} />
      <Text className="text-[13px] font-semibold text-brand-earth mt-4">{plan.tag} · At your own pace</Text>
      {plan.headline && <Text style={serifTitle} className="text-[20px] leading-7 text-gray-900 dark:text-gray-100 mt-2">{plan.headline}</Text>}
      <StudyText className="text-gray-600 dark:text-gray-300 mt-2">{plan.summary}</StudyText>

      {pair && <Text className="mt-3 text-sm font-semibold text-brand-earth">Linked study · completion shared with your spouse</Text>}
      {checkingPair && <View className="mt-3 rounded-xl border border-brand-earth/30 p-3" style={{ gap: 8 }}>
        <Body>Shared progress cannot be checked right now. You can read freely; reconnect before marking a shared week complete.</Body>
        <Secondary label="Check shared progress" icon="refresh-outline" onPress={() => void refreshCouple(true)} />
        {offlineKey && <Secondary label="Use separate private progress for now" icon="lock-closed-outline" onPress={() => setOfflineChoice(offlineKey)} />}
      </View>}
      {privateOffline && !pair && couple.phase !== "ready" && <Body>Private mode for now. Nothing you mark or write here will change your spouse&apos;s shared study.</Body>}
      {progress && (
        <View className="mt-5">
          <Text className="text-[13px] font-semibold text-gray-600 dark:text-gray-300">
            {next === null ? `All ${total} weeks complete` : `${done} of ${total} weeks complete`}
          </Text>
          <PlanProgressBar value={done} max={total} className="mt-2" />
        </View>
      )}

      <View className="mt-5" style={{ gap: 10 }}>
        {next !== null ? (
          <Primary label={fresh ? "Start this study" : `Continue Week ${next}`} icon="book-outline" onPress={() => {
            if (!following && !pair && !checkingPair) startPlan(plan.id, total);
            open(next);
          }} />
        ) : (
          <View className="rounded-2xl bg-brand-earth/10 px-4 py-3">
            <Text className="font-semibold text-gray-900 dark:text-gray-100">You finished this study.</Text>
            <Text className="text-sm leading-5 text-gray-600 dark:text-gray-300 mt-1">Return to any week, or begin again whenever you want.</Text>
          </View>
        )}
        <Pressable onPress={openConnection} accessibilityRole="button" accessibilityLabel={`Daily connection, Week ${suggestion.week}, Day ${suggestion.day}, optional, 5 to 10 minutes`} className="rounded-2xl border border-brand-earth/30 bg-brand-earth/10 px-4 py-3.5 active:opacity-70 flex-row items-center">
          <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name="chatbubbles-outline" size={21} color={EARTH} />
          <View className="flex-1 ml-3 min-w-0">
            <Text className="font-semibold text-gray-900 dark:text-gray-100">Daily connection</Text>
            <Text className="text-sm leading-5 text-gray-600 dark:text-gray-300">Week {suggestion.week} · Day {suggestion.day} · Optional, 5–10 min</Text>
          </View>
          <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name="chevron-forward" size={18} color={EARTH} />
        </Pressable>
        <View style={{ flexDirection: layout.compact ? "column" : "row", flexWrap: "wrap", gap: 8 }}>
          <Secondary label={saved ? "Saved" : "Save for later"} icon={saved ? "bookmark" : "bookmark-outline"} onPress={() => toggleSaved(plan.id)} />
          <Secondary label={next === null ? "Review Week 1" : "Preview Week 1"} icon="eye-outline" onPress={() => open(1)} />
        </View>
        {next === null && !pair && !checkingPair && <Secondary label="Start again" icon="refresh-outline" onPress={() => { restartPlan(plan.id); open(1); }} />}
      </View>

      <View className="mt-7" style={{ gap: 12 }}>
        <Heading>Two rhythms, one journey</Heading>
        <View className={CARD} style={{ gap: 10 }}>
          <Label>Weekly study · 20–30 min</Label>
          <Body>Read Scripture, consider a devotional, talk, pray and choose a way to live it out. Choose from three optional date ideas to enjoy time together.</Body>
          <Label>Daily connection · Optional</Label>
          <Body>Six short conversations to get to know each other between weekly studies. Take five to ten minutes when it works for you. No answers to submit, no scores, and no missed-day penalties.</Body>
        </View>
        <Body>Use one device and simply talk together. You can skip any question, go at a different pace, and return to any week. If a conversation feels unsafe, pause and seek appropriate confidential support; this study is not a substitute for counseling.</Body>
        {plan.coupleMode ? <CoupleCard key={`${userId ?? "guest"}/${couple.pair?.id ?? "none"}/${couple.pair?.status ?? "none"}`} pair={couple.pair} phase={couple.phase} busy={couple.busy} message={couple.message} /> : <TogetherCard plan={plan} />}
      </View>
      <View className="mt-8" style={{ gap: 10 }}>
        <Heading>Your year together</Heading>
        <Text className="text-sm leading-5 text-gray-600 dark:text-gray-300">Four seasons. Open any week whenever you&apos;re ready.</Text>
        {plan.seasons.map((season, i) => {
          const count = doneDays(progress).filter((n) => n >= season.firstWeek && n <= season.lastWeek).length;
          const expanded = seasonIndex === i;
          return (
            <View key={season.title} className="rounded-3xl border border-gray-200 dark:border-gray-700 overflow-hidden">
              <Pressable accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel={`Season ${i + 1}, Weeks ${season.firstWeek} to ${season.lastWeek}, ${season.title}${count > 0 ? `, ${count} of ${season.lastWeek - season.firstWeek + 1} complete` : ""}`} onPress={() => setSeasonIndex(expanded ? -1 : i)} className="flex-row items-center px-4 py-4 active:opacity-70">
                <View className="flex-1 min-w-0">
                  <Label>Season {i + 1} · Weeks {season.firstWeek}–{season.lastWeek}</Label>
                  <Text style={serifTitle} className="text-[18px] leading-6 text-gray-900 dark:text-white mt-1">{season.title}</Text>
                  {count > 0 && <Text className="text-xs text-gray-500 dark:text-gray-400 mt-1">{count} of {season.lastWeek - season.firstWeek + 1} complete</Text>}
                </View>
                <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name={expanded ? "chevron-up" : "chevron-down"} size={19} color={BLUE} />
              </Pressable>
              {expanded && visible && plan.days.slice(visible.firstWeek - 1, visible.lastWeek).map((w, idx) => {
                const n = visible.firstWeek + idx;
                return (
                  <Pressable key={n} onPress={() => open(n)} accessibilityRole="button" className="flex-row items-center px-4 py-3 border-t border-gray-100 dark:border-gray-800 active:opacity-70" accessibilityLabel={`Week ${n}, ${w.title}${progress?.done[n] ? ", complete" : ""}`}>
                    <View className={`min-w-[36px] min-h-[36px] px-2 py-1 rounded-full items-center justify-center mr-3 ${progress?.done[n] ? "bg-brand-blue" : "bg-brand-blue/10"}`}>
                      {progress?.done[n] ? <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name="checkmark" size={18} color="white" /> : <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300">{n}</Text>}
                    </View>
                    <View className="flex-1 min-w-0">
                      <Text className="text-[15px] leading-5 font-semibold text-gray-900 dark:text-gray-100">{w.title}</Text>
                      <Text className="text-xs text-gray-500 dark:text-gray-400 mt-1">{readingsLabel(w.readings)}{next === n ? " · Up next" : ""}</Text>
                    </View>
                    <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name="chevron-forward" size={15} color="#9CA3AF" />
                  </Pressable>
                );
              })}
            </View>
          );
        })}
      </View>
      {following && next !== null && !pair && (
        <Pressable onPress={leavePlan} accessibilityRole="button" className="min-h-[44px] items-center justify-center mt-6 active:opacity-60">
          <Text className="text-sm text-gray-500 dark:text-gray-400">Stop following this plan on Home</Text>
        </Pressable>
      )}
    </ScrollView>
  );

  const sessionHeader = week !== null && session && (
    <View className="mb-6">
      <Label>Week {week} · {plan.seasons.find((s) => week >= s.firstWeek && week <= s.lastWeek)?.title}</Label>
      <Text style={serifTitle} accessibilityRole="header" className="text-[27px] leading-9 text-gray-900 dark:text-white mt-2 mb-3">{session.title}</Text>
      <View className="rounded-2xl bg-gray-100 dark:bg-gray-800 p-1" style={{ flexDirection: compactContent ? "column" : "row", gap: 4 }}>
        <SwitchButton stacked={compactContent} label="Weekly study" active={connection === null} onPress={() => setConnection(null)} />
        <SwitchButton stacked={compactContent} label="Daily connection" active={connection !== null} onPress={() => setConnection(suggestion.week === week ? suggestion.day : 1)} />
      </View>
    </View>
  );

  const current = week !== null && session && (
    connection !== null ? (
      <ScrollView key={`daily-${week}`} automaticallyAdjustKeyboardInsets contentContainerStyle={PAD}>
        {sessionHeader}
        <DailyConnection week={week} session={session} selected={connection} choose={setConnection} />
      </ScrollView>
    ) : split ? (
      <View className="flex-1 flex-row">
        <ScrollView key={`read-${week}`} className="flex-1" automaticallyAdjustKeyboardInsets contentContainerStyle={PAD}>
          {sessionHeader}
          <ReadAndConsider session={session} planId={plan.id} week={week} pair={pair} checkingPair={checkingPair} />
        </ScrollView>
        <ScrollView key={`reflect-${week}`} className="flex-1 border-l border-gray-100 dark:border-gray-800" automaticallyAdjustKeyboardInsets contentContainerStyle={PAD} keyboardShouldPersistTaps="handled">
          <ReflectAndLive key={week} plan={plan} week={week} session={session} doneOn={progress?.done[week]} mark={mark} pair={pair} checkingPair={checkingPair} busy={couple.busy} sharedMessage={couple.message} onNudge={() => router.push("/nudge")} onConnect={() => setConnection(suggestion.week === week ? suggestion.day : 1)} />
        </ScrollView>
      </View>
    ) : (
      <ScrollView key={`study-${week}`} automaticallyAdjustKeyboardInsets contentContainerStyle={PAD} keyboardShouldPersistTaps="handled">
        {sessionHeader}
        <ReadAndConsider session={session} planId={plan.id} week={week} pair={pair} checkingPair={checkingPair} />
        <ReflectAndLive key={week} plan={plan} week={week} session={session} doneOn={progress?.done[week]} mark={mark} pair={pair} checkingPair={checkingPair} busy={couple.busy} sharedMessage={couple.message} onNudge={() => router.push("/nudge")} onConnect={() => setConnection(suggestion.week === week ? suggestion.day : 1)} />
      </ScrollView>
    )
  );
  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <View className="flex-row items-center px-5 py-3 border-b border-gray-100 dark:border-gray-800">
        {week === null ? <BackButton fallback="/study" pills={layout.compact} className="p-1 mr-2" /> : (
          <Pressable onPress={goOverview} accessibilityRole="button" accessibilityLabel="Back to all weeks" className="min-h-[44px] min-w-[44px] flex-row items-center justify-center mr-2 active:opacity-60">
            <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name="chevron-back" size={23} color={BLUE} />
            {!layout.compact && <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300">All weeks</Text>}
          </Pressable>
        )}
        <Text accessibilityRole="header" className="text-lg font-bold text-gray-900 dark:text-white flex-1 min-w-0 mr-2">{plan.title}</Text>
        <StudyReadingSettings />
      </View>
      {week === null || !session ? overview : current}
    </SafeAreaView>
  );
}

function ReadAndConsider({ session, planId, week, pair, checkingPair }: { session: WeeklyStudyWeek; planId: string; week: number; pair: PairState | null; checkingPair: boolean }) {
  return (
    <View style={{ gap: 24 }} className="mb-6">
      <Section title="Begin" icon="sunny-outline"><Body serif>{session.intro}</Body></Section>
      <CommitmentCheckIn planId={planId} week={week} pair={pair} unavailable={checkingPair} />
      <Section title="Read together" icon="book-outline">
        <View className="rounded-3xl bg-gray-50 dark:bg-gray-800/60 px-1 py-1" style={{ gap: 8 }}>
          {session.readings.map((reading, i) => <ReadingText key={i} reading={reading} />)}
        </View>
      </Section>
      <Section title="Consider" icon="leaf-outline">
        {session.devotional.map((p, i) => <Body key={i} serif>{p}</Body>)}
      </Section>
    </View>
  );
}

function ReflectAndLive({ plan, week, session, doneOn, mark, pair, checkingPair, busy, sharedMessage, onNudge, onConnect }: {
  plan: WeeklyStudyPlan; week: number; session: WeeklyStudyWeek; doneOn?: string;
  pair: PairState | null; checkingPair: boolean; busy: boolean; sharedMessage: string | null;
  mark: (n: number, done: boolean) => void; onNudge: () => void; onConnect: () => void;
}) {
  const hasSaved = useAppStore((s) => session.questions.some((_, i) => !!s.planAnswers[planAnswerId(plan.id, week, i + 1)]?.text));
  const [noteOpen, setNoteOpen] = useState(hasSaved);
  const [confirmUndo, setConfirmUndo] = useState(false);
  return (
    <View style={{ gap: 24 }}>
      <Section title="Talk together" icon="chatbubbles-outline">
        <Text className="text-sm leading-5 text-gray-600 dark:text-gray-300">Take turns. Listen without rushing to answer. Either of you can pass.</Text>
        {session.questions.map((q, i) => (
          <View key={i} className="rounded-2xl bg-gray-50 dark:bg-gray-800/60 px-4 py-4">
            <Label>Question {i + 1}</Label>
            <StudyText className="text-gray-900 dark:text-gray-100">{q}</StudyText>
            {noteOpen && <AnswerBox id={planAnswerId(plan.id, week, i + 1)} />}
            {!plan.coupleMode && <GroupAnswers planId={plan.id} day={week} question={i + 1} answerId={planAnswerId(plan.id, week, i + 1)} snapshotOnly />}
          </View>
        ))}
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: noteOpen }} accessibilityLabel={noteOpen ? "Hide private notes" : "Write privately (optional)"} onPress={() => setNoteOpen(!noteOpen)} className="flex-row items-center min-h-[44px] self-start active:opacity-60">
          <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name="lock-closed-outline" size={16} color={BLUE} />
          <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300 ml-2 shrink">{noteOpen ? "Hide private notes" : "Write privately (optional)"}</Text>
        </Pressable>
        {noteOpen && <Text className="text-xs leading-5 text-gray-600 dark:text-gray-300">Saved answers appear in My notes, visible to anyone using this account. {plan.coupleMode ? "They are never shared with your spouse." : "Sharing in Study Together is optional. Edits or clearing a private note do not change a shared copy; choose Update shared answer or Stop sharing."}</Text>}
      </Section>
      <Section title="Pray together" icon="heart-outline">
        <Text className="text-sm leading-5 text-gray-600 dark:text-gray-300">Pray these words together, or use your own.</Text>
        <View className="rounded-3xl border border-brand-earth/25 bg-brand-earth/10 px-4 py-4">
          <Body serif>{session.prayer}</Body>
        </View>
      </Section>
      <Section title="Live it this week" icon="footsteps-outline">
        <Body serif>{session.practice}</Body>
        <Text className="text-[13px] leading-5 text-gray-600 dark:text-gray-300">If you sense a personal prompting, you can save it as your own Nudge. You don&apos;t need to save anything to finish.</Text>
        {!checkingPair && <WeeklyCommitment planId={plan.id} week={week} pair={pair} busy={busy} />}
        <Secondary label="Save a personal Nudge" icon="footsteps-outline" onPress={onNudge} />
      </Section>
      <Section title="Make time · Date ideas" icon="cafe-outline">
        <Text className="text-sm leading-5 text-gray-600 dark:text-gray-300">Choose any date idea you both want to try. The goal is enjoying time together, not completing another study assignment.</Text>
        {session.activities.map((activity, i) => (
          <View key={i} className={CARD} style={{ gap: 8 }}>
            <Text style={serifTitle} className="text-[19px] leading-7 text-gray-900 dark:text-gray-100">{activity.title}</Text>
            <Body serif>{activity.description}</Body>
            <Label>Another way to try it</Label>
            <Body serif>{activity.alternative}</Body>
          </View>
        ))}
      </Section>
      {!!sharedMessage && <Text accessibilityLiveRegion="polite" className="text-sm text-gray-600 dark:text-gray-300">{sharedMessage}</Text>}
      {checkingPair ? <View className={CARD} style={{ gap: 8 }}>
        <Body>Reconnect before changing shared progress, or go to All weeks to use separate private progress.</Body>
        <Secondary label="Check shared progress" icon="refresh-outline" onPress={() => void refreshCouple(true)} />
      </View> : doneOn ? (
        <View className="rounded-2xl bg-brand-blue/10 px-4 py-3">
          <Text className="text-[15px] font-semibold text-gray-900 dark:text-gray-100">Week {week} complete{pair ? " together" : ""}</Text>
          {pair && confirmUndo && <Text className="text-sm leading-5 text-gray-600 dark:text-gray-300">This will reopen the week for both of you.</Text>}
          <Pressable disabled={busy} onPress={() => { if (pair && !confirmUndo) { setConfirmUndo(true); return; } setConfirmUndo(false); mark(week, false); }} accessibilityRole="button" className="min-h-[44px] self-start justify-center active:opacity-60">
            <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300">{pair && confirmUndo ? "Confirm reopen for both" : "Mark not done"}</Text>
          </Pressable>
          {confirmUndo && <Secondary label="Cancel" icon="close-outline" onPress={() => setConfirmUndo(false)} />}
        </View>
      ) : <Primary label={`Mark Week ${week} complete${pair ? " together" : ""}`} disabled={busy} icon="checkmark-circle-outline" onPress={() => mark(week, true)} />}
      <Pressable onPress={onConnect} accessibilityRole="button" accessibilityLabel="Open this week's daily connections" className="min-h-[44px] flex-row items-center justify-center rounded-2xl border border-brand-earth/30 px-4 py-3 active:opacity-70">
        <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name="chatbubbles-outline" size={18} color={EARTH} />
        <Text className="text-sm font-semibold text-gray-900 dark:text-gray-100 ml-2 shrink text-center">Open this week&apos;s daily connections</Text>
      </Pressable>
    </View>
  );
}

function DailyConnection({ week, session, selected, choose }: { week: number; session: WeeklyStudyWeek; selected: number; choose: (n: number) => void }) {
  const { width, fontScale } = useWindowDimensions();
  const { compact } = studyLayout(width, fontScale);
  const item = session.daily[selected - 1];
  if (!item) return null;
  return (
    <View style={{ gap: 16 }}>
      <Text className="text-sm leading-6 text-gray-600 dark:text-gray-300">Six optional conversations to know your spouse better. Choose any in any order; no need to make up a missed day.</Text>
      <View className="flex-row flex-wrap" style={{ gap: 4, justifyContent: compact ? "flex-start" : "space-between" }}>
        {session.daily.map((d, i) => (
          <Pressable key={i} onPress={() => choose(i + 1)} accessibilityRole="button" accessibilityState={{ selected: i + 1 === selected }} accessibilityLabel={`Day ${i + 1}: ${d.title}`} className={`min-h-[44px] min-w-[44px] px-2 items-center justify-center rounded-full ${i + 1 === selected ? "bg-brand-blue" : "bg-gray-100 dark:bg-gray-800"} active:opacity-70`} style={compact ? { flexBasis: "30%", flexGrow: 1 } : { flex: 1, maxWidth: 56 }}>
            <Text className={`text-sm font-semibold ${i + 1 === selected ? "text-white" : "text-gray-700 dark:text-gray-200"}`}>{i + 1}</Text>
          </Pressable>
        ))}
      </View>
      <View className="rounded-3xl border border-brand-earth/25 bg-brand-earth/10 px-5 py-5" style={{ gap: 13 }}>
        <Label>Week {week} · Day {selected} · 5–10 min</Label>
        <Text style={serifTitle} className="text-[23px] leading-8 text-gray-900 dark:text-gray-100">{item.title}</Text>
        {item.questions.map((q, i) => (
          <View key={i} className="rounded-2xl bg-white/80 dark:bg-gray-900/50 px-4 py-4">
            <StudyText className="text-gray-900 dark:text-gray-100">{q}</StudyText>
          </View>
        ))}
        <Text className="text-sm leading-5 text-gray-600 dark:text-gray-300">Listen with curiosity. No typing, scoring or sharing is required.</Text>
      </View>
      <View style={{ flexDirection: compact ? "column" : "row", gap: 10 }}>
        <Secondary label="Previous day" icon="chevron-back" onPress={() => choose(selected - 1)} disabled={selected === 1} />
        <Secondary label="Next day" icon="chevron-forward" onPress={() => choose(selected + 1)} disabled={selected === session.daily.length} />
      </View>
    </View>
  );
}

function Primary({ label, icon, onPress, disabled = false }: { label: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void; disabled?: boolean }) {
  return <Pressable disabled={disabled} accessibilityState={{ disabled }} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} className="min-h-[48px] flex-row items-center justify-center rounded-2xl px-4 py-3 active:opacity-80" style={{ backgroundColor: BLUE, maxWidth: "100%" }}>
    <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name={icon} size={18} color="white" /><Text className="text-[15px] font-semibold text-white ml-2 shrink text-center">{label}</Text>
  </Pressable>;
}
function Secondary({ label, icon, onPress, disabled = false }: { label: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void; disabled?: boolean }) {
  return <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} className={`min-h-[44px] flex-grow flex-row items-center justify-center rounded-2xl bg-gray-100 dark:bg-gray-800 px-3 py-2 ${disabled ? "opacity-40" : "active:opacity-70"}`} style={{ minWidth: 0, maxWidth: "100%", flexShrink: 1 }}>
    <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name={icon} size={16} color={BLUE} /><Text className="text-sm font-semibold text-brand-blue dark:text-blue-300 ml-1.5 shrink text-center">{label}</Text>
  </Pressable>;
}
function SwitchButton({ label, active, onPress, stacked }: { label: string; active: boolean; onPress: () => void; stacked: boolean }) {
  return <Pressable onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: active }} aria-selected={active} className={`min-h-[44px] items-center justify-center px-2 py-2 rounded-xl ${active ? "bg-white dark:bg-gray-700" : ""}`} style={{ flex: stacked ? undefined : 1, minWidth: 0 }}>
    <Text className={`text-sm text-center font-semibold ${active ? "text-brand-blue dark:text-blue-300" : "text-gray-600 dark:text-gray-300"}`}>{label}</Text>
  </Pressable>;
}
function Section({ title, icon, children }: { title: string; icon: keyof typeof Ionicons.glyphMap; children: ReactNode }) {
  return <View style={{ gap: 10 }}>
    <View className="flex-row items-center" style={{ gap: 10 }}><Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name={icon} size={20} color={EARTH} /><View className="flex-1 min-w-0"><Heading>{title}</Heading></View></View>
    {children}
  </View>;
}
function Heading({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="header" style={serifTitle} className="text-[21px] leading-7 text-gray-900 dark:text-white">{children}</Text>;
}
function Label({ children }: { children: ReactNode }) {
  return <Text className="text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-400">{children}</Text>;
}
function Body({ children, serif = false }: { children: ReactNode; serif?: boolean }) {
  return serif
    ? <StudyText className="text-gray-700 dark:text-gray-200">{children}</StudyText>
    : <Text className="text-[16px] leading-7 text-gray-700 dark:text-gray-200">{children}</Text>;
}
