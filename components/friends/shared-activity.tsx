import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { serifFont } from "../../constants/fonts";
import { formatReference, getBook, loadBook, parseVerseRangeId } from "../../lib/bible";
import type { FeedItem } from "../../lib/friends";
import { getPlan, planUnitTitle } from "../../lib/plans";
import { timeAgo } from "../../lib/together";
import { highlightSwatch } from "../../lib/verse-marks";
import { useAppStore } from "../../store/useAppStore";
import { BLUE } from "./ui";

type Item = Pick<FeedItem, "kind" | "ref" | "color" | "created_at">;

/** "John 3:16" from a verse range id, or null. */
function referenceOf(ref: string) {
  const r = parseVerseRangeId(ref);
  const book = r ? getBook(r.book) : undefined;
  return r && book ? { ...r, label: formatReference(book.name, r.chapter, r.start, r.end) } : null;
}

/** What someone did, after their name: "highlighted John 3:16". */
export function describe(item: Item): string {
  if (item.kind === "highlight") return `highlighted ${referenceOf(item.ref)?.label ?? "a verse"}`;
  if (item.kind === "memory_verse") return `is memorizing ${referenceOf(item.ref)?.label ?? "a verse"}`;
  const [planId, day] = item.ref.split("/");
  const plan = getPlan(planId);
  const title = plan?.title ?? "a guided study";
  return item.kind === "plan_done" ? `finished ${title}` : `finished ${planUnitTitle(plan)} ${day} of ${title}`;
}

/** The same on its own line: "Highlighted John 3:16". */
function line(item: Item): string {
  const d = describe(item).replace(/^is memorizing/, "memorizing");
  return d.charAt(0).toUpperCase() + d.slice(1);
}

/** The verse itself, in your translation, for highlights and memory verses (kept short). */
export function VerseText({ id }: { id: string }) {
  const translation = useAppStore((s) => s.translation);
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    const r = parseVerseRangeId(id);
    if (!r) return;
    let live = true;
    loadBook(translation, r.book)
      .then((book) => {
        const verses = book.c[r.chapter - 1]?.slice(r.start - 1, Math.min(r.end, r.start + 2)) ?? [];
        if (live) setText(verses.join(" ") + (r.end > r.start + 2 ? " …" : ""));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [id, translation]);
  if (!text) return null;
  return (
    <Text style={{ fontFamily: serifFont }} className="text-[15px] leading-6 text-gray-700 dark:text-gray-300 mt-1.5" numberOfLines={4}>
      {text}
    </Text>
  );
}

/** Opens what an item is about: the verse in Read, or the guided study. */
export function useOpenActivity() {
  const router = useRouter();
  return (item: Item) => {
    if (item.kind === "highlight" || item.kind === "memory_verse") {
      const r = parseVerseRangeId(item.ref);
      if (r) router.push({ pathname: "/read/[book]/[chapter]", params: { book: r.book, chapter: String(r.chapter), v: String(r.start) } });
    } else {
      const [planId] = item.ref.split("/");
      if (getPlan(planId)) router.push({ pathname: "/study/plans/[id]", params: { id: planId } });
    }
  };
}

const ICON: Record<Item["kind"], keyof typeof Ionicons.glyphMap> = {
  highlight: "color-wand-outline",
  memory_verse: "albums-outline",
  plan_day: "book-outline",
  plan_done: "ribbon-outline",
};

/** One shared item as a row in a Grow-style list (Profile and a friend's profile). */
export function ActivityRow({ item }: { item: Item }) {
  const open = useOpenActivity();
  const swatch = item.kind === "highlight" ? highlightSwatch(item.color as never) : undefined;
  const verse = item.kind === "highlight" || item.kind === "memory_verse";
  return (
    <Pressable onPress={() => open(item)} accessibilityRole="button" className="flex-row pl-4 pr-4 py-3 active:opacity-70">
      <View className="w-9 h-9 rounded-full bg-brand-blue/10 dark:bg-brand-blue/25 items-center justify-center mr-3">
        <Ionicons name={ICON[item.kind]} size={17} color={BLUE} />
      </View>
      <View className="flex-1">
        <Text className="text-[15px] font-semibold text-gray-900 dark:text-white" numberOfLines={2}>
          {line(item)}
        </Text>
        <Text className="text-[12.5px] text-gray-500 dark:text-gray-400 mt-0.5">{timeAgo(item.created_at)}</Text>
        {verse && (
          <View className="flex-row">
            {swatch && <View className="rounded-full mr-2.5 mt-2" style={{ width: 3, backgroundColor: swatch.swatch }} />}
            <View className="flex-1">
              <VerseText id={item.ref} />
            </View>
          </View>
        )}
      </View>
    </Pressable>
  );
}
