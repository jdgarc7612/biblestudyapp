import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";

import { PrayerCategoryFilter } from "../journal/journal-ui";
import { serifFont } from "../../constants/fonts";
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
import { GrowList, GrowRow, RowPill, UpNextCard } from "./ui";

const SHOWN = 3;
/** The category chips only help once there are a few prayers to sort. */
const FILTER_FROM = 5;

const day = (at: number) => new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric" });

/**
 * Pray, in the Grow tab: Listen and pray up next (prayer that starts with listening), then what
 * you're praying for and the nudges you saved, then a look back at how God has answered and, below
 * that, the nudges you followed or let go. Private to you.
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

      <OpenNudges />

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

      <NudgeLookBack />

      <PrivateNote />
    </View>
  );
}

/** Nudges saved and not looked back on yet. */
function OpenNudges() {
  const router = useRouter();
  const steps = useAppStore((s) => s.walkSteps);
  const now = Date.now();
  const { open } = listSteps(steps, now);
  const due = dueStep(steps, now);
  const openStep = (id: string, outcome?: "did") => router.push({ pathname: "/nudge", params: { id, ...(outcome ? { outcome } : {}) } });

  const sub = (s: WalkStepItem) => {
    const when =
      due?.id === s.id ? "Time to come back to it" : s.remindAt && s.remindAt > now ? `Back ${whenLabel(s.remindAt, now).replace(/^(Today|Tomorrow)/, (m) => m.toLowerCase())}` : `Saved ${day(s.createdAt)}`;
    return `${when}${s.status === "not_yet" ? " · not yet" : ""}${s.verse ? ` · ${s.verse.reference}` : ""}`;
  };

  return (
    <GrowList
      label={open.length > 0 ? `Nudges · ${open.length}` : "Nudges"}
      action="+ Add"
      onAction={() => router.push("/nudge")}
    >
      {open.length === 0 ? (
        <GrowRow icon="add" color="earth" title="Save a nudge you felt" sub="Something you felt nudged to do, or not do" onPress={() => router.push("/nudge")} />
      ) : (
        open.map((s) => (
          <GrowRow
            key={s.id}
            icon="footsteps-outline"
            color="earth"
            serif
            title={s.text}
            sub={sub(s)}
            onPress={() => openStep(s.id)}
            right={<RowPill label="Did it" onPress={() => openStep(s.id, "did")} accessibilityLabel={`Did it: ${s.text}`} />}
          />
        ))
      )}
    </GrowList>
  );
}

/** Nudges followed or let go, under the answered prayers so the prayer lists stay together. */
function NudgeLookBack() {
  const router = useRouter();
  const steps = useAppStore((s) => s.walkSteps);
  const [allDone, setAllDone] = useState(false);
  const { done } = listSteps(steps);
  if (done.length === 0) return null;
  const openStep = (id: string) => router.push({ pathname: "/nudge", params: { id } });

  return (
    <GrowList
      label={`Looking back · ${done.length}`}
      action={done.length > SHOWN ? (allDone ? "Show fewer" : "See all") : undefined}
      onAction={() => setAllDone((v) => !v)}
    >
      {(allDone ? done : done.slice(0, SHOWN)).map((s) => (
        <GrowRow
          key={s.id}
          icon={s.status === "acted" ? "checkmark" : "leaf-outline"}
          color={s.status === "acted" ? "green" : "earth"}
          serif
          title={s.text}
          sub={s.status === "acted" ? `Did it ${day(s.doneAt ?? s.updatedAt)}${s.outcomeNote ? ` · ${s.outcomeNote}` : ""}` : `Let go ${day(s.doneAt ?? s.updatedAt)}`}
          onPress={() => openStep(s.id)}
        />
      ))}
    </GrowList>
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
      <Text className="text-xs text-gray-500 dark:text-gray-400">{formatReference(getBook("1samuel")?.name ?? "", 7, 12)}</Text>
    </Text>
  );
}
