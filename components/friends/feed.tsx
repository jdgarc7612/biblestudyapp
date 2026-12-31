import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Switch, Text, View } from "react-native";

import { nativeLineHeight } from "../../constants/fonts";
import { loadFeed, setShareActivity, useSocial, type FeedItem } from "../../lib/friends";
import { personShort, timeAgo } from "../../lib/together";
import { highlightSwatch } from "../../lib/verse-marks";
import { describe, useOpenActivity, VerseText } from "./shared-activity";
import { Avatar, BLUE, EARTH, Notice } from "./ui";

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

  const open = useOpenActivity();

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
          <Text className="text-xs text-gray-400 dark:text-gray-400 mt-2 leading-4">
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
                <Pressable
                  onPress={() => router.push({ pathname: "/friends/[id]", params: { id: item.user_id } })}
                  accessibilityRole="button"
                  accessibilityLabel={`${personShort(item)}'s profile`}
                  hitSlop={6}
                >
                  <Avatar person={item} size={36} />
                </Pressable>
                <View className="flex-1 ml-3">
                  <Text className="text-[15px] leading-5 text-gray-900 dark:text-white">
                    <Text className="font-semibold">{personShort(item)}</Text> {describe(item)}
                    <Text className="text-xs text-gray-400 dark:text-gray-400" style={nativeLineHeight(20)}>  {timeAgo(item.created_at)}</Text>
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
