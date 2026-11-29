import { useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { listEntries, listPrayers } from "../../lib/journal";
import type { Passage } from "../../lib/study-journal";
import { serifFont } from "../../constants/fonts";
import { useAppStore } from "../../store/useAppStore";
import { BLUE, EARTH, shortDate } from "./journal-ui";

/** Params for /journal/write that tie a new entry to a passage. */
export function writeParams(p?: Passage | null): Record<string, string> {
  if (!p) return {};
  return { book: p.book, chapter: String(p.chapter), start: String(p.start), end: String(p.end) };
}

/** The Journal on the Profile tab: open it, or start writing or praying in one tap. */
export function JournalProfileCard() {
  const router = useRouter();
  const entries = useAppStore((s) => s.journalEntries);
  const prayers = useAppStore((s) => s.prayerRequests);
  const written = listEntries(entries);
  const { open, answered } = listPrayers(prayers);

  const parts: string[] = [];
  if (written.length) parts.push(`${written.length} ${written.length === 1 ? "entry" : "entries"}`);
  if (open.length) parts.push(`${open.length} praying for`);
  if (answered.length) parts.push(`${answered.length} answered`);
  const sub = parts.length ? parts.join(" · ") : "Reflect, pray and look back · private to you";

  return (
    <View className="rounded-2xl border border-gray-100 dark:border-gray-800 mb-8 overflow-hidden">
      <Pressable onPress={() => router.push("/journal")} className="flex-row items-center px-5 py-4 active:opacity-70" accessibilityRole="button">
        <View className="w-9 h-9 rounded-full items-center justify-center mr-3" style={{ backgroundColor: `${EARTH}26` }}>
          <Ionicons name="journal-outline" size={16} color="#8A6A44" />
        </View>
        <View className="flex-1">
          <Text className="text-base font-semibold text-gray-900 dark:text-white">Journal</Text>
          <Text className="text-xs text-gray-400 dark:text-gray-500" numberOfLines={1}>
            {sub}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
      </Pressable>
      <View className="flex-row border-t border-gray-100 dark:border-gray-800">
        <Pressable
          onPress={() => router.push("/journal/write")}
          className="flex-1 flex-row items-center justify-center py-3 active:opacity-60"
          accessibilityLabel="Write a journal entry"
        >
          <Ionicons name="create-outline" size={15} color={BLUE} />
          <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300 ml-1.5">Write</Text>
        </Pressable>
        <View className="w-px bg-gray-100 dark:bg-gray-800" />
        <Pressable
          onPress={() => router.push("/journal/prayer")}
          className="flex-1 flex-row items-center justify-center py-3 active:opacity-60"
          accessibilityLabel="Add a prayer"
        >
          <Ionicons name="heart-outline" size={15} color="#8A6A44" />
          <Text className="text-sm font-semibold ml-1.5" style={{ color: "#8A6A44" }}>
            Add a prayer
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * A quiet "Add a journal entry" link for the moments people have something to write: after a
 * study, at the end of a chapter, on Home. With a passage, the new entry starts tied to it.
 */
export function JournalNudge({ passage, label = "Add a journal entry", className = "" }: { passage?: Passage | null; label?: string; className?: string }) {
  const router = useRouter();
  return (
    <Pressable
      onPress={() => router.push({ pathname: "/journal/write", params: writeParams(passage) })}
      accessibilityRole="button"
      hitSlop={6}
      className={`flex-row items-center self-center rounded-full px-4 py-2 active:opacity-60 ${className}`}
      style={{ backgroundColor: `${EARTH}1A` }}
    >
      <Ionicons name="journal-outline" size={14} color="#8A6A44" />
      <Text className="text-[13px] font-semibold ml-1.5" style={{ color: "#8A6A44" }}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Home's line into the Journal: the newest entry or open prayers, and a tap to write. Under it,
 * your newest verse note, so everything you've written sits in one place on Home.
 */
export function JournalHomeRow({
  note,
  noteCount = 0,
  onAllNotes,
}: {
  note?: { reference: string; text: string; onPress: () => void } | null;
  noteCount?: number;
  onAllNotes?: () => void;
} = {}) {
  const router = useRouter();
  const entries = useAppStore((s) => s.journalEntries);
  const prayers = useAppStore((s) => s.prayerRequests);
  const last = listEntries(entries)[0];
  const { open } = listPrayers(prayers);
  const sub = open.length
    ? `${open.length} ${open.length === 1 ? "prayer" : "prayers"} you're praying for`
    : last
      ? `Last entry ${shortDate(last.createdAt)}`
      : "What is God showing you today?";
  return (
    <View className="rounded-2xl border border-gray-100 dark:border-gray-800 mt-3">
    <View className="flex-row items-center">
      <Pressable onPress={() => router.push("/journal")} className="flex-1 flex-row items-center pl-4 py-3.5 active:opacity-70" accessibilityRole="button">
        <View className="w-9 h-9 rounded-full items-center justify-center mr-3" style={{ backgroundColor: `${EARTH}26` }}>
          <Ionicons name="journal-outline" size={16} color="#8A6A44" />
        </View>
        <View className="flex-1">
          <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">Journal</Text>
          <Text className="text-xs text-gray-500 dark:text-gray-400 mt-0.5" numberOfLines={1}>
            {sub}
          </Text>
        </View>
      </Pressable>
      <Pressable
        onPress={() => router.push("/journal/write")}
        accessibilityLabel="Add a journal entry"
        className="flex-row items-center rounded-full px-3.5 py-2 mx-3 active:opacity-70"
        style={{ backgroundColor: `${BLUE}1A` }}
      >
        <Ionicons name="add" size={15} color={BLUE} />
        <Text className="text-[13px] font-semibold text-brand-blue dark:text-blue-300 ml-0.5">Entry</Text>
      </Pressable>
    </View>
    {note && (
      <>
        <View className="h-px bg-gray-100 dark:bg-gray-800 ml-16" />
        <View className="flex-row items-center">
          <Pressable
            onPress={note.onPress}
            accessibilityRole="button"
            accessibilityLabel={`Your note on ${note.reference}`}
            className="flex-1 flex-row items-center pl-4 py-3 active:opacity-70"
          >
            <View className="w-9 h-9 rounded-full items-center justify-center mr-3" style={{ backgroundColor: `${BLUE}1A` }}>
              <Ionicons name="create-outline" size={16} color={BLUE} />
            </View>
            <View className="flex-1">
              <Text className="text-xs font-semibold text-brand-blue dark:text-blue-300">Note on {note.reference}</Text>
              <Text style={{ fontFamily: serifFont }} className="text-[15px] leading-6 text-gray-800 dark:text-gray-200" numberOfLines={1}>
                {note.text}
              </Text>
            </View>
          </Pressable>
          {onAllNotes && (
            <Pressable onPress={onAllNotes} hitSlop={8} accessibilityRole="link" className="px-4 py-3 active:opacity-60">
              <Text className="text-[13px] font-semibold text-brand-blue dark:text-blue-300">
                {noteCount > 1 ? `All ${noteCount}` : "Notes"}
              </Text>
            </Pressable>
          )}
        </View>
      </>
    )}
    </View>
  );
}
