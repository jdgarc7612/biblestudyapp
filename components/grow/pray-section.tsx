import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { BLUE, DEEP_EARTH, EARTH, PrayerCategoryFilter, shortDate } from "../journal/journal-ui";
import { serifFont } from "../../constants/fonts";
import { formatReference, getBook, useChapter } from "../../lib/bible";
import { listenReference, todaysListenPassage } from "../../lib/listen";
import {
  answeredByMonth,
  listPrayers,
  prayedForShort,
  prayerCategoryLabel,
  type PrayerCategory,
  type PrayerItem,
} from "../../lib/journal";
import { useAppStore } from "../../store/useAppStore";
import { PrivateNote } from "./private-note";

/**
 * Pray, in the Grow tab: Listen and pray first (prayer that starts with listening), then what
 * you're praying for, then a look back at how God has answered. Private to you.
 */
export function PraySection() {
  const router = useRouter();
  const prayers = useAppStore((s) => s.prayerRequests);
  const [category, setCategory] = useState<PrayerCategory | "all">("all");
  const all = useMemo(() => listPrayers(prayers), [prayers]);
  const shown = useMemo(() => listPrayers(prayers, category), [prayers, category]);
  const any = all.open.length + all.answered.length > 0;

  return (
    <View>
      <ListenCard />
      <Pressable
        onPress={() =>
          router.push(category !== "all" ? { pathname: "/journal/prayer", params: { category } } : "/journal/prayer")
        }
        className="flex-row items-center justify-center rounded-2xl py-3 mb-5 active:opacity-80"
        style={{ backgroundColor: `${EARTH}26` }}
      >
        <Ionicons name="heart-outline" size={17} color={DEEP_EARTH} />
        <Text className="text-[15px] font-semibold ml-2" style={{ color: DEEP_EARTH }}>
          Add a prayer
        </Text>
      </Pressable>
      {any ? (
        <>
          <PrayerCategoryFilter value={category} onChange={setCategory} />
          <PrayerList open={shown.open} answered={shown.answered} category={category} />
        </>
      ) : (
        <View className="rounded-3xl bg-brand-blue/5 dark:bg-brand-blue/15 px-5 py-6">
          <Text style={{ fontFamily: serifFont }} className="text-[20px] leading-7 text-gray-900 dark:text-white mb-2">
            Keep track of what you&apos;re praying for
          </Text>
          <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300">
            Add the people and things on your heart, pray from a passage, and mark each one answered when it is.
            Answered prayers gather below, so you can look back on how God has answered.
          </Text>
        </View>
      )}
      <PrivateNote />
    </View>
  );
}

/** Listen and pray, at the top of Pray: prayer that starts with listening. */
function ListenCard() {
  const router = useRouter();
  const today = todaysListenPassage();
  return (
    <Pressable
      onPress={() => router.push("/listen")}
      className="flex-row items-center rounded-3xl px-4 py-3.5 mb-3 bg-brand-blue/5 dark:bg-brand-blue/15 active:opacity-80"
      accessibilityRole="button"
      accessibilityLabel={`Listen and pray. Today: ${listenReference(today)}`}
    >
      <View className="w-10 h-10 rounded-full items-center justify-center mr-3" style={{ backgroundColor: `${BLUE}1F` }}>
        <Ionicons name="ear-outline" size={19} color={BLUE} />
      </View>
      <View className="flex-1">
        <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">Listen and pray</Text>
        <Text className="text-[13px] text-gray-500 dark:text-gray-400 mt-0.5">
          Be still, read slowly, pray it back · {listenReference(today)}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={17} color="#9CA3AF" />
    </Pressable>
  );
}

/**
 * Answered prayers by the month they were answered, under 1 Samuel 7:12: a look back at how God
 * has answered, for the weeks when it's hard to remember.
 */
function AnsweredLookBack({ answered, category, onOpen }: { answered: PrayerItem[]; category: PrayerCategory | "all"; onOpen: (id: string) => void }) {
  const translation = useAppStore((s) => s.translation);
  const ebenezer = useChapter(translation, "1samuel", 7).verses.find((v) => v.verse === 12)?.text;
  // Just Samuel's words: "Thus far the LORD has helped us."
  const line = ebenezer?.split(/saying,\s*/i).pop()?.replace(/^[\s"“‘']+|[\s"”’'.,]+$/g, "");
  return (
    <View>
      <Text className="text-xs font-semibold uppercase tracking-wide text-brand-earth mb-2">Answered · {answered.length}</Text>
      {line ? (
        <Text style={{ fontFamily: serifFont }} className="text-[17px] leading-7 text-gray-800 dark:text-gray-100 mb-3">
          “{line}.”{" "}
          <Text className="text-xs text-gray-500 dark:text-gray-400">{formatReference(getBook("1samuel")?.name ?? "", 7, 12)}</Text>
        </Text>
      ) : null}
      {answeredByMonth(answered).map((m) => (
        <View key={m.label} className="mb-4">
          <Text className="text-[11px] font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500 mb-1.5">{m.label}</Text>
          <View className="rounded-3xl border border-gray-100 dark:border-gray-800 overflow-hidden">
            {m.prayers.map((p, i) => (
              <Pressable
                key={p.id}
                onPress={() => onOpen(p.id)}
                accessibilityRole="button"
                className={`flex-row px-4 py-3.5 active:opacity-70 ${i === 0 ? "" : "border-t border-gray-100 dark:border-gray-800"}`}
              >
                <View
                  className="w-6 h-6 rounded-full items-center justify-center mr-3 mt-0.5"
                  style={p.answeredDifferently ? { borderWidth: 1.5, borderColor: EARTH } : { backgroundColor: EARTH }}
                >
                  <Ionicons name={p.answeredDifferently ? "return-down-forward" : "checkmark"} size={13} color={p.answeredDifferently ? DEEP_EARTH : "#FFFFFF"} />
                </View>
                <View className="flex-1">
                  <Text style={{ fontFamily: serifFont }} className="text-[15px] leading-6 text-gray-800 dark:text-gray-200" numberOfLines={2}>
                    {p.text}
                  </Text>
                  {p.answerNote ? (
                    <Text className="text-[13px] leading-5 text-gray-600 dark:text-gray-300 mt-0.5" numberOfLines={2}>
                      {p.answerNote}
                    </Text>
                  ) : null}
                  <Text className="text-[11px] font-semibold text-gray-400 dark:text-gray-500 mt-1">
                    {p.answeredDifferently ? "Answered differently" : "Answered"} {shortDate(p.answeredAt ?? p.updatedAt)} · prayed {prayedForShort(p)}
                    {category === "all" && prayerCategoryLabel(p.category) ? ` · ${prayerCategoryLabel(p.category)}` : ""}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

/** Prayers still being prayed, then the answered ones: the part of a journal most worth looking back on. */
function PrayerList({ open, answered, category }: { open: PrayerItem[]; answered: PrayerItem[]; category: PrayerCategory | "all" }) {
  const router = useRouter();
  const setPrayerAnswered = useAppStore((s) => s.setPrayerAnswered);
  if (open.length === 0 && answered.length === 0 && category !== "all") {
    return (
      <View className="items-center mt-6">
        <Text className="text-[15px] text-gray-500 dark:text-gray-400 text-center mb-3">
          Nothing under {prayerCategoryLabel(category)} yet.
        </Text>
        <Pressable
          onPress={() => router.push({ pathname: "/journal/prayer", params: { category } })}
          hitSlop={6}
          className="active:opacity-60"
        >
          <Text className="text-sm font-semibold" style={{ color: DEEP_EARTH }}>
            Add a prayer for {prayerCategoryLabel(category)?.toLowerCase()}
          </Text>
        </Pressable>
      </View>
    );
  }
  if (open.length === 0 && answered.length === 0) {
    return (
      <Text className="text-[15px] text-gray-500 dark:text-gray-400 text-center mt-6">
        No prayers yet. Add what you&apos;re praying for, and mark it answered when it is.
      </Text>
    );
  }
  const openPrayer = (id: string) => router.push({ pathname: "/journal/prayer", params: { id } });
  return (
    <>
      {open.length > 0 && (
        <View className="mb-6">
          <Text className="text-xs font-semibold uppercase tracking-wide text-brand-earth mb-2">Praying for · {open.length}</Text>
          <View className="rounded-3xl border border-gray-100 dark:border-gray-800 overflow-hidden">
            {open.map((p, i) => (
              <View key={p.id} className={`flex-row items-center px-4 py-3.5 ${i === 0 ? "" : "border-t border-gray-100 dark:border-gray-800"}`}>
                <Pressable onPress={() => openPrayer(p.id)} className="flex-1 active:opacity-70" accessibilityRole="button">
                  <Text style={{ fontFamily: serifFont }} className="text-[15px] leading-6 text-gray-800 dark:text-gray-200" numberOfLines={2}>
                    {p.text}
                  </Text>
                  <Text className="text-[11px] font-semibold text-gray-400 dark:text-gray-500 mt-0.5">
                    Added {shortDate(p.createdAt)}
                    {p.verse ? ` · ${p.verse.reference}` : ""}
                    {category === "all" && prayerCategoryLabel(p.category) ? ` · ${prayerCategoryLabel(p.category)}` : ""}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setPrayerAnswered(p.id, {})}
                  accessibilityLabel={`Mark answered: ${p.text}`}
                  hitSlop={6}
                  className="flex-row items-center rounded-full px-3 py-1.5 ml-3 border active:opacity-60"
                  style={{ borderColor: `${EARTH}66` }}
                >
                  <Ionicons name="checkmark" size={13} color="#8A6A44" />
                  <Text className="text-xs font-semibold ml-1" style={{ color: "#8A6A44" }}>
                    Answered
                  </Text>
                </Pressable>
              </View>
            ))}
          </View>
        </View>
      )}
      {answered.length > 0 && <AnsweredLookBack answered={answered} category={category} onOpen={openPrayer} />}
    </>
  );
}
