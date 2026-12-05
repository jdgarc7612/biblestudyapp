import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { chapterTitle, getBook } from "../../lib/bible";
import { localDateString } from "../../lib/date";
import { groupByMonth, itemPreview, journalTimeline, searchTimeline, type TimelineItem } from "../../lib/journal";
import { methodInfo } from "../../lib/study-journal";
import { listSaved } from "../../lib/verse-marks";
import { useAppStore } from "../../store/useAppStore";
import { PrivateNote } from "./private-note";
import { GrowChips, GrowList, GrowRow, TextAction, UpNextCard } from "./ui";

type Show = "all" | "entries" | "studies";

const FILTERS: { id: Show; label: string }[] = [
  { id: "all", label: "All" },
  { id: "entries", label: "Entries" },
  { id: "studies", label: "Studies" },
];

/** Search shows once there's enough to search. */
const SEARCH_FROM = 4;

const day = (at: number) => new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric" });

/**
 * Journal, in the Grow tab: a question to write from, your notes and saved verses, then what
 * you've written and the studies you've finished, by month. Prayers have their own section,
 * Pray. `show` opens it on one kind.
 */
export function JournalSection({ show }: { show?: string }) {
  const router = useRouter();
  const [filter, setFilter] = useState<Show>(show === "entries" || show === "studies" ? show : "all");
  useEffect(() => {
    if (show === "entries" || show === "studies") setFilter(show);
  }, [show]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");

  const entries = useAppStore((s) => s.journalEntries);
  const studies = useAppStore((s) => s.studyEntries);
  const lastRead = useAppStore((s) => s.lastRead);
  const lastReadDate = useAppStore((s) => s.lastReadDate);
  const noteCount = useAppStore((s) => Object.values(s.verseNotes).filter((n) => n.text).length);
  const savedCount = useAppStore((s) => listSaved(s.savedVerses).length);

  const everything = useMemo(() => journalTimeline(entries, undefined, studies), [entries, studies]);
  const items = useMemo(
    () => searchTimeline(journalTimeline(entries, undefined, studies, filter), query),
    [entries, studies, filter, query]
  );
  const months = groupByMonth(items);
  const searching = query.trim().length > 0;
  const panel = searchOpen || filter !== "all" || searching;
  const closePanel = () => {
    setSearchOpen(false);
    setQuery("");
    setFilter("all");
  };

  // A question to write from: the chapter you last read, or an open one.
  const book = lastRead ? getBook(lastRead.book) : undefined;
  const chapter = book && lastRead ? chapterTitle(book.name, lastRead.chapter) : undefined;
  const prompt = chapter ? `What stood out to you in ${chapter}?` : "What's on your heart today?";

  const notesSub = [
    noteCount ? `${noteCount} ${noteCount === 1 ? "note" : "notes"}` : "",
    savedCount ? `${savedCount} ${savedCount === 1 ? "bookmark" : "bookmarks"}` : "",
  ].filter(Boolean);

  return (
    <View>
      <UpNextCard
        context={chapter ? (lastReadDate === localDateString() ? "From today's reading" : "From your last reading") : undefined}
        title={prompt}
        line={chapter ? "A few lines about it while it's fresh." : "Write what you're learning, or what you're carrying."}
        action="Write an entry"
        onAction={() => router.push({ pathname: "/journal/write", params: { prompt } })}
      />

      <GrowList label="Notes and bookmarks">
        <GrowRow
          icon="bookmark-outline"
          color="earth"
          title="Notes and bookmarks"
          sub={notesSub.length ? notesSub.join(" · ") : "What you note and bookmark while reading"}
          onPress={() => router.push("/notes")}
        />
      </GrowList>

      {everything.length === 0 ? (
        <GrowList label="Your journal">
          <GrowRow
            icon="create-outline"
            title="Nothing here yet"
            sub="Entries and the studies you finish gather here"
            onPress={() => router.push("/journal/write")}
          />
        </GrowList>
      ) : (
        <>
          {panel && (
            <View className="mb-2">
              {everything.length >= SEARCH_FROM && (
                <View className="flex-row items-center rounded-xl bg-[#F4F5F7] dark:bg-[#1C2433] px-3.5 mb-3">
                  <Ionicons name="search" size={15} color="#9CA3AF" />
                  <TextInput
                    value={query}
                    onChangeText={setQuery}
                    autoFocus={searchOpen && !searching}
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
              <View className="flex-row items-start justify-between">
                <GrowChips items={FILTERS} value={filter} onChange={setFilter} />
                <View className="pt-1.5">
                  <TextAction label="Done" onPress={closePanel} />
                </View>
              </View>
            </View>
          )}

          {months.length === 0 ? (
            <GrowList label={searching ? "No matches" : filter === "entries" ? "Entries" : "Studies"}>
              <GrowRow
                icon={searching ? "search" : filter === "entries" ? "create-outline" : "book-outline"}
                title={searching ? "Nothing in your journal matches that" : filter === "entries" ? "No entries yet" : "No finished studies yet"}
                sub={searching ? "Try other words" : filter === "entries" ? "Write one from the card above" : "Start one under Studies"}
              />
            </GrowList>
          ) : (
            months.map((m, i) => (
              <GrowList
                key={m.label}
                label={m.label}
                action={i === 0 && !panel ? "Search" : undefined}
                onAction={() => setSearchOpen(true)}
              >
                {m.items.map((item) => (
                  <JournalRow key={`${item.kind}-${item.id}`} item={item} />
                ))}
              </GrowList>
            ))
          )}
        </>
      )}
      <PrivateNote />
    </View>
  );
}

/** One thing in the journal: an entry in your own words, or a study you finished. */
function JournalRow({ item }: { item: TimelineItem }) {
  const router = useRouter();
  if (item.kind === "entry") {
    const preview = itemPreview(item);
    const ref = item.entry.verse?.reference;
    return (
      <GrowRow
        icon="create-outline"
        serif
        title={preview || ref || "Entry"}
        sub={`Entry · ${day(item.at)}${ref ? ` · ${ref}` : ""}`}
        onPress={() => router.push({ pathname: "/journal/write", params: { id: item.id } })}
      />
    );
  }
  if (item.kind === "study") {
    const method = item.study.method === "prayerful" ? "Listen and pray" : `${methodInfo(item.study.method).name} study`;
    return (
      <GrowRow
        icon={item.study.method === "prayerful" ? "ear-outline" : "book-outline"}
        serif
        title={item.study.reference}
        sub={`${method} · ${day(item.at)}`}
        onPress={() => router.push({ pathname: "/journal/entry", params: { id: item.id } })}
      />
    );
  }
  return null;
}
