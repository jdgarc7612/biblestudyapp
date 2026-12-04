import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { BLUE, TimelineRow } from "../journal/journal-ui";
import { serifFont } from "../../constants/fonts";
import { groupByMonth, journalTimeline, searchTimeline } from "../../lib/journal";
import { listSaved } from "../../lib/verse-marks";
import { useAppStore } from "../../store/useAppStore";
import { PrivateNote } from "./private-note";

type Show = "all" | "entries" | "studies";

const FILTERS: { id: Show; label: string }[] = [
  { id: "all", label: "All" },
  { id: "entries", label: "Entries" },
  { id: "studies", label: "Studies" },
];

/**
 * Journal, in the Grow tab: what you've written and the studies you've finished, newest first,
 * with your verse notes and saved verses a tap away. Prayers have their own section, Pray.
 * `show` opens it on one kind.
 */
export function JournalSection({ show }: { show?: string }) {
  const router = useRouter();
  const [filter, setFilter] = useState<Show>(show === "entries" || show === "studies" ? show : "all");
  useEffect(() => {
    if (show === "entries" || show === "studies") setFilter(show);
  }, [show]);
  const [query, setQuery] = useState("");

  const entries = useAppStore((s) => s.journalEntries);
  const studies = useAppStore((s) => s.studyEntries);
  const noteCount = useAppStore((s) => Object.values(s.verseNotes).filter((n) => n.text).length);
  const savedCount = useAppStore((s) => listSaved(s.savedVerses).length);

  const everything = useMemo(() => journalTimeline(entries, undefined, studies), [entries, studies]);
  const items = useMemo(
    () => searchTimeline(journalTimeline(entries, undefined, studies, filter), query),
    [entries, studies, filter, query]
  );
  const months = groupByMonth(items);
  const searching = query.trim().length > 0;

  const notesSub = [
    noteCount ? `${noteCount} ${noteCount === 1 ? "note" : "notes"}` : "",
    savedCount ? `${savedCount} saved ${savedCount === 1 ? "verse" : "verses"}` : "",
  ].filter(Boolean);

  return (
    <View>
      <Pressable
        onPress={() => router.push("/journal/write")}
        className="flex-row items-center justify-center rounded-2xl py-3 mb-3 active:opacity-80"
        style={{ backgroundColor: BLUE }}
      >
        <Ionicons name="create-outline" size={17} color="#FFFFFF" />
        <Text className="text-[15px] font-semibold text-white ml-2">Write an entry</Text>
      </Pressable>
      <Pressable
        onPress={() => router.push("/notes")}
        accessibilityRole="button"
        className="flex-row items-center rounded-2xl border border-gray-100 dark:border-gray-800 px-4 py-3.5 mb-5 active:opacity-70"
      >
        <View className="w-9 h-9 rounded-full bg-brand-blue/10 items-center justify-center mr-3">
          <Ionicons name="bookmark-outline" size={16} color={BLUE} />
        </View>
        <View className="flex-1">
          <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">Notes and saved verses</Text>
          <Text className="text-xs text-gray-500 dark:text-gray-400 mt-0.5" numberOfLines={1}>
            {notesSub.length ? notesSub.join(" · ") : "What you note and save while reading"}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />
      </Pressable>

      {everything.length === 0 ? (
        <View className="rounded-3xl bg-brand-blue/5 dark:bg-brand-blue/15 px-5 py-6">
          <Text style={{ fontFamily: serifFont }} className="text-[20px] leading-7 text-gray-900 dark:text-white mb-2">
            A quiet place for what God is doing
          </Text>
          <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300">
            Write what you&apos;re learning and what&apos;s on your heart. Studies you finish show up here too, so you
            can look back on all of it in one place.
          </Text>
        </View>
      ) : (
        <>
          {everything.length >= 4 && (
            <View className="flex-row items-center rounded-2xl bg-gray-100 dark:bg-gray-800 px-3.5 mb-3">
              <Ionicons name="search" size={15} color="#9CA3AF" />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search your journal"
                placeholderTextColor="#9CA3AF"
                className="flex-1 py-2.5 ml-2 text-[15px] text-gray-900 dark:text-white"
                accessibilityLabel="Search your journal"
                returnKeyType="search"
              />
              {searching && (
                <Pressable onPress={() => setQuery("")} hitSlop={8} accessibilityLabel="Clear search">
                  <Ionicons name="close-circle" size={16} color="#9CA3AF" />
                </Pressable>
              )}
            </View>
          )}

          <View className="flex-row mb-5" style={{ gap: 6 }} accessibilityRole="tablist">
            {FILTERS.map((f) => {
              const on = f.id === filter;
              return (
                <Pressable
                  key={f.id}
                  onPress={() => setFilter(f.id)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  className={`rounded-full px-3.5 py-1.5 ${on ? "" : "border border-gray-200 dark:border-gray-700"}`}
                  style={on ? { backgroundColor: BLUE } : undefined}
                >
                  <Text className={`text-[13px] font-semibold ${on ? "text-white" : "text-gray-600 dark:text-gray-300"}`}>{f.label}</Text>
                </Pressable>
              );
            })}
          </View>

          {months.length === 0 ? (
            <Text className="text-[15px] text-gray-500 dark:text-gray-400 text-center mt-6">
              {searching
                ? "Nothing in your journal matches that."
                : filter === "entries"
                  ? "No entries yet. Tap Write an entry to start one."
                  : "Finished studies show up here. Start one under Studies."}
            </Text>
          ) : (
            months.map((m) => (
              <View key={m.label} className="mb-5">
                <Text className="text-xs font-semibold uppercase tracking-wide text-brand-earth mb-2">{m.label}</Text>
                <View className="rounded-3xl border border-gray-100 dark:border-gray-800 overflow-hidden">
                  {m.items.map((item, i) => (
                    <TimelineRow key={`${item.kind}-${item.id}`} item={item} first={i === 0} />
                  ))}
                </View>
              </View>
            ))
          )}
        </>
      )}
      <PrivateNote />
    </View>
  );
}
