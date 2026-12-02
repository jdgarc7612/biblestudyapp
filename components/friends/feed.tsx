import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Switch, Text, View } from "react-native";

import { serifFont } from "../../constants/fonts";
import { formatReference, getBook, loadBook, parseVerseRangeId } from "../../lib/bible";
import { loadFeed, setShareActivity, useSocial, type FeedItem } from "../../lib/friends";
import { getPlan } from "../../lib/plans";
import { personShort, timeAgo } from "../../lib/together";
import { highlightSwatch } from "../../lib/verse-marks";
import { useAppStore } from "../../store/useAppStore";
import { Avatar, BLUE, EARTH, Notice } from "./ui";

/** "John 3:16" from a verse range id, or null. */
function referenceOf(ref: string) {
  const r = parseVerseRangeId(ref);
  const book = r ? getBook(r.book) : undefined;
  return r && book ? { ...r, label: formatReference(book.name, r.chapter, r.start, r.end) } : null;
}

function describe(item: FeedItem): string {
  if (item.kind === "highlight") return `highlighted ${referenceOf(item.ref)?.label ?? "a verse"}`;
  if (item.kind === "memory_verse") return `is memorizing ${referenceOf(item.ref)?.label ?? "a verse"}`;
  const [planId, day] = item.ref.split("/");
  const title = getPlan(planId)?.title ?? "a guided study";
  return item.kind === "plan_done" ? `finished ${title}` : `finished Day ${day} of ${title}`;
}

/** The verse itself, in your translation, for highlights and memory verses (kept short). */
function VerseText({ id }: { id: string }) {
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

/** Friends' activity, with your own sharing switch at the top. */
export function FriendFeed() {
  const router = useRouter();
  const profile = useSocial((s) => s.social?.profile);
  const friendCount = useSocial((s) => s.social?.friends.length ?? 0);
  const [items, setItems] = useState<FeedItem[] | null>(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (before?: string) => {
    setBusy(true);
    const r = await loadFeed(before);
    setBusy(false);
    if (r.error !== null) {
      setError(r.error);
      return;
    }
    setError(null);
    setItems((prev) => (before && prev ? [...prev, ...r.data] : r.data));
    setMore(r.data.length === 40);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = async (on: boolean) => {
    setSwitching(true);
    const problem = await setShareActivity(on);
    setSwitching(false);
    setError(problem);
  };

  const open = (item: FeedItem) => {
    if (item.kind === "highlight" || item.kind === "memory_verse") {
      const r = parseVerseRangeId(item.ref);
      if (r) router.push({ pathname: "/read/[book]/[chapter]", params: { book: r.book, chapter: String(r.chapter), v: String(r.start) } });
    } else {
      const [planId] = item.ref.split("/");
      if (getPlan(planId)) router.push({ pathname: "/study/plans/[id]", params: { id: planId } });
    }
  };

  return (
    <View>
      <View className="rounded-2xl bg-gray-50 dark:bg-gray-800 px-4 py-4 mt-5">
        <View className="flex-row items-center">
          <View className="flex-1 pr-3">
            <Text className="text-base font-semibold text-gray-900 dark:text-white">Share my activity with friends</Text>
            <Text className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-4">
              Your highlights, finished study days and memory verses. Never your notes, answers, journal or prayers.
            </Text>
          </View>
          {switching ? (
            <ActivityIndicator color={BLUE} />
          ) : (
            <Switch
              value={!!profile?.share_activity}
              onValueChange={toggle}
              trackColor={{ true: BLUE }}
              accessibilityLabel="Share my activity with friends"
            />
          )}
        </View>
        {profile && !profile.share_activity && (
          <Text className="text-xs text-gray-400 dark:text-gray-500 mt-2 leading-4">
            Off. Turning it off later also removes what you shared.
          </Text>
        )}
      </View>

      <Notice text={error} />

      {items === null ? (
        <ActivityIndicator color={BLUE} style={{ paddingVertical: 32 }} />
      ) : items.length === 0 ? (
        <View className="items-center px-6 py-10">
          <Ionicons name="sunny-outline" size={26} color={EARTH} />
          <Text className="text-[15px] text-gray-600 dark:text-gray-300 text-center mt-3 leading-6">
            {friendCount === 0
              ? "Add friends to see what they're reading and highlighting."
              : "Nothing from your friends this month yet. Their highlights and study days show here when they share them."}
          </Text>
        </View>
      ) : (
        <View className="mt-5" style={{ gap: 10 }}>
          {items.map((item) => {
            const swatch = item.kind === "highlight" ? highlightSwatch(item.color as never) : undefined;
            const verse = item.kind === "highlight" || item.kind === "memory_verse";
            return (
              <Pressable
                key={item.id}
                onPress={() => open(item)}
                accessibilityRole="button"
                className="flex-row rounded-2xl border border-gray-100 dark:border-gray-800 px-4 py-3.5 active:opacity-70"
              >
                <Avatar person={item} size={36} />
                <View className="flex-1 ml-3">
                  <Text className="text-[15px] leading-5 text-gray-900 dark:text-white">
                    <Text className="font-semibold">{personShort(item)}</Text> {describe(item)}
                    <Text className="text-xs text-gray-400 dark:text-gray-500">  {timeAgo(item.created_at)}</Text>
                  </Text>
                  {verse && (
                    <View className="flex-row mt-1">
                      {swatch && <View className="rounded-full mr-2.5 mt-2" style={{ width: 3, backgroundColor: swatch.swatch }} />}
                      <View className="flex-1">
                        <VerseText id={item.ref} />
                      </View>
                    </View>
                  )}
                </View>
              </Pressable>
            );
          })}
          {more && (
            <Pressable
              onPress={() => load(items[items.length - 1]?.created_at)}
              disabled={busy}
              className="items-center py-3 active:opacity-60"
            >
              {busy ? <ActivityIndicator color={BLUE} /> : <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300">Show more</Text>}
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}
