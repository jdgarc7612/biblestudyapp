import { useRouter } from "expo-router";
import { Pressable, Text } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import type { Passage } from "../../lib/study-journal";
import { EARTH } from "./journal-ui";

/** Params for /journal/write that tie a new entry to a passage. */
export function writeParams(p?: Passage | null): Record<string, string> {
  if (!p) return {};
  return { book: p.book, chapter: String(p.chapter), start: String(p.start), end: String(p.end) };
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
