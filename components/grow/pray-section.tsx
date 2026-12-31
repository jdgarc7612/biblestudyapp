import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { PrayerCategoryFilter } from "../journal/journal-ui";
import { serifFont, serifTitle, nativeLineHeight } from "../../constants/fonts";
import { formatReference, getBook, useChapter } from "../../lib/bible";
import { listenReference, todaysListenPassage } from "../../lib/listen";
import {
  answeredByMonth,
  listPrayers,
  nextCheckIn,
  prayedForShort,
  prayerCategoryLabel,
  type PrayerCategory,
  type PrayerItem,
} from "../../lib/journal";
import { dueStep, listSteps, whenLabel, type WalkStepItem } from "../../lib/nudges";
import { useAppStore } from "../../store/useAppStore";
import { PrivateNote } from "./private-note";
import { GrowList, GrowRow, RowPill, SEPARATOR, SquareIcon, UpNextCard } from "./ui";

const SHOWN = 3;
/** The category chips only help once there are a few prayers to sort. */
const FILTER_FROM = 5;

const day = (at: number) => new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric" });

/**
 * Pray, in the Grow tab: Nudges up front, then Listen and pray, prayer requests and answered prayers.
 */
export function PraySection() {
  const router = useRouter();
  const prayers = useAppStore((s) => s.prayerRequests);
  const setPrayerAnswered = useAppStore((s) => s.setPrayerAnswered);
  const [category, setCategory] = useState<PrayerCategory | "all">("all");
  const [allAnswered, setAllAnswered] = useState(false);
  const all = useMemo(() => listPrayers(prayers), [prayers]);
  const shown = useMemo(() => listPrayers(prayers, category), [prayers, category]);
  const checkIn = nextCheckIn(prayers);
  const today = todaysListenPassage();

  const total = all.open.length + all.answered.length;
  const filtering = category !== "all";
  const label = filtering ? prayerCategoryLabel(category) : undefined;
  const add = () => router.push(filtering ? { pathname: "/journal/prayer", params: { category } } : "/journal/prayer");
  const openPrayer = (id: string) => router.push({ pathname: "/journal/prayer", params: { id } });

  // Newest answered first, as the look-back groups them.
  const answered = answeredByMonth(shown.answered).flatMap((m) => m.prayers);

  return (
    <View>
      <FollowThroughCard />
      <FollowThroughCard fromReading />

      <UpNextCard
        context="Today's passage"
        title={`Listen and pray: ${listenReference(today)}`}
        line="Be still, read slowly, then pray the passage back."
        action="Begin"
        onAction={() => router.push("/listen")}
      />

      {(total >= FILTER_FROM || filtering) && <PrayerCategoryFilter value={category} onChange={setCategory} />}

      <GrowList label={shown.open.length > 0 ? `Praying for · ${shown.open.length}` : "Praying for"} action="+ Add" onAction={add}>
        {shown.open.length === 0 ? (
          <GrowRow
            icon="add"
            color="rose"
            title={label ? `Add a prayer for ${label.toLowerCase()}` : "Add what's on your heart"}
            sub={total === 0 ? "Mark each one answered when it is" : "Nothing here yet"}
            onPress={add}
          />
        ) : (
          shown.open.map((p) => {
            const due = checkIn?.id === p.id;
            const since = `Since ${day(p.createdAt)}${p.verse ? ` · ${p.verse.reference}` : ""}`;
            const cat = !filtering ? prayerCategoryLabel(p.category) : undefined;
            return (
              <GrowRow
                key={p.id}
                icon="heart-outline"
                color="rose"
                serif
                title={p.text}
                sub={due ? `Check in today · ${checkIn.label}` : `${since}${cat ? ` · ${cat}` : ""}`}
                onPress={() => openPrayer(p.id)}
                right={<RowPill label="Answered" onPress={() => setPrayerAnswered(p.id, {})} accessibilityLabel={`Mark answered: ${p.text}`} />}
              />
            );
          })
        )}
      </GrowList>

      {answered.length > 0 && (
        <GrowList
          label={`Answered · ${answered.length}`}
          action={answered.length > SHOWN ? (allAnswered ? "Show fewer" : "See all") : undefined}
          onAction={() => setAllAnswered((v) => !v)}
          note={<Ebenezer />}
        >
          {(allAnswered ? answered : answered.slice(0, SHOWN)).map((p) => (
            <AnsweredRow key={p.id} prayer={p} showCategory={!filtering} onPress={() => openPrayer(p.id)} />
          ))}
        </GrowList>
      )}

      <PrivateNote />
    </View>
  );
}

/** One place to save a nudge, follow through, or look back. */
function FollowThroughCard({ fromReading = false }: { fromReading?: boolean }) {
  const router = useRouter();
  const steps = useAppStore((s) => fromReading ? s.liveItSteps : s.walkSteps);
  const now = Date.now();
  const { open, done } = listSteps(steps, now);
  const [showAll, setShowAll] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const due = dueStep(steps, now);
  const openStep = (id: string, outcome?: "did") => router.push({ pathname: "/nudge", params: { id, ...(outcome ? { outcome } : {}) } });

  const sub = (s: WalkStepItem) => {
    const when =
      due?.id === s.id ? "Time to come back to it" : s.remindAt && s.remindAt > now ? `Back ${whenLabel(s.remindAt, now).replace(/^(Today|Tomorrow)/, (m) => m.toLowerCase())}` : `Saved ${day(s.createdAt)}`;
    const timing = `${when}${s.status === "not_yet" ? " · not yet" : ""}`;
    if (fromReading && s.verse) return `Step from ${s.verse.reference} · ${timing}`;
    return `${timing}${s.verse ? ` · ${s.verse.reference}` : ""}`;
  };

  // The same reminder Home surfaces should also be the first item here.
  const ordered = due ? [due, ...open.filter((s) => s.id !== due.id)] : open;
  const visible = showAll ? ordered : ordered.slice(0, 1);
  if (fromReading && !open.length && !done.length) return null;

  return (
    <View className="mb-5 rounded-2xl border border-[#E8D8C4] bg-[#FAF5ED] dark:border-[#4E4034] dark:bg-[#27221F]">
      <View className="px-4 pt-4 pb-3">
        <View className="flex-row items-center" style={{ gap: 10 }}>
          <SquareIcon icon={fromReading ? "book-outline" : "footsteps"} color="earth" size={34} />
          <Text accessibilityRole="header" style={serifTitle} className="flex-1 text-[21px] leading-7 text-gray-900 dark:text-white">
            {fromReading ? "From your reading" : "Nudges"}
          </Text>
        </View>
        <Text className="mt-2 text-[14px] leading-5 text-gray-700 dark:text-gray-300">
          {fromReading ? "Private steps you saved while reading Scripture." : "Save what you feel prompted to do (or not do), and come back to it when you’re ready."}
        </Text>
        {fromReading ? null : <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add a nudge"
          onPress={() => router.push("/nudge")}
          className="self-start mt-3 min-h-[44px] justify-center rounded-xl bg-[#88572F] dark:bg-[#E0B27D] px-4 py-2 active:opacity-75"
        >
          <Text className="text-[14px] font-semibold text-white dark:text-[#281C12]">+ Add a nudge</Text>
        </Pressable>}
      </View>
      {visible.map((s) => (
        <View key={s.id}>
          <View className={SEPARATOR} />
          <GrowRow
            icon={fromReading ? "book-outline" : "footsteps-outline"}
            color="earth"
            serif
            title={s.text}
            sub={sub(s)}
            onPress={() => openStep(s.id)}
            right={<RowPill label="Did it" onPress={() => openStep(s.id, "did")} accessibilityLabel={`Did it: ${s.text}`} />}
          />
        </View>
      ))}
      {(open.length > 1 || done.length > 0) && (
        <>
          <View className={SEPARATOR} />
          <View className="flex-row flex-wrap items-center gap-x-5 px-4">
            {open.length > 1 && (
              <Pressable accessibilityRole="button" aria-expanded={showAll} onPress={() => setShowAll((v) => !v)} className="min-h-[44px] justify-center active:opacity-70">
                <Text className="text-[13px] font-semibold text-brand-blue dark:text-blue-300">
                  {showAll ? "Show fewer" : fromReading ? "See all saved steps" : `See all ${open.length} open nudges`}
                </Text>
              </Pressable>
            )}
            {done.length > 0 && (
              <Pressable accessibilityRole="button" aria-expanded={showHistory} onPress={() => setShowHistory((v) => !v)} className="min-h-[44px] justify-center active:opacity-70">
                <Text className="text-[13px] font-semibold text-brand-blue dark:text-blue-300">
                  {fromReading ? (showHistory ? "Hide past steps" : "Past steps") : (showHistory ? "Hide nudge history" : `Nudge history · ${done.length}`)}
                </Text>
              </Pressable>
            )}
          </View>
        </>
      )}
      {showHistory && done.map((s) => (
        <View key={s.id}>
          <View className={SEPARATOR} />
          <GrowRow
            icon={s.status === "acted" ? "checkmark" : "leaf-outline"}
            color={s.status === "acted" ? "green" : "earth"}
            serif
            title={s.text}
            sub={(fromReading && s.verse ? `Step from ${s.verse.reference} · ` : "") + (s.status === "acted" ? `Did it ${day(s.doneAt ?? s.updatedAt)}${s.outcomeNote ? ` · ${s.outcomeNote}` : ""}` : `Let go ${day(s.doneAt ?? s.updatedAt)}`)}
            onPress={() => openStep(s.id)}
          />
        </View>
      ))}
    </View>
  );
}

function AnsweredRow({ prayer: p, showCategory, onPress }: { prayer: PrayerItem; showCategory: boolean; onPress: () => void }) {
  const cat = showCategory ? prayerCategoryLabel(p.category) : undefined;
  return (
    <GrowRow
      icon={p.answeredDifferently ? "return-down-forward" : "checkmark"}
      color="green"
      serif
      title={p.text}
      sub={`${p.answeredDifferently ? "Answered differently" : "Answered"} ${day(p.answeredAt ?? p.updatedAt)} · prayed ${prayedForShort(p)}${cat ? ` · ${cat}` : ""}`}
      onPress={onPress}
    />
  );
}

/** Samuel's stone of help (1 Samuel 7:12), over the answered prayers: a look back at how God has answered. */
function Ebenezer() {
  const translation = useAppStore((s) => s.translation);
  const ebenezer = useChapter(translation, "1samuel", 7).verses.find((v) => v.verse === 12)?.text;
  // Just Samuel's words: "Thus far the LORD has helped us."
  const line = ebenezer?.split(/saying,\s*/i).pop()?.replace(/^[\s"“‘']+|[\s"”’'.,]+$/g, "");
  if (!line) return null;
  return (
    <Text style={{ fontFamily: serifFont }} className="text-[16px] leading-6 text-gray-700 dark:text-gray-200 mb-3 px-0.5">
      “{line}.”{" "}
      <Text className="text-xs text-gray-500 dark:text-gray-400" style={nativeLineHeight(24)}>{formatReference(getBook("1samuel")?.name ?? "", 7, 12)}</Text>
    </Text>
  );
}
