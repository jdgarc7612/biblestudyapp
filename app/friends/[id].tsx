import Ionicons from "@expo/vector-icons/Ionicons";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "../../components/safe-area-view";

import { BackButton } from "../../components/back-button";
import { JourneyCard } from "../../components/friends/journey-card";
import { ActivityRow } from "../../components/friends/shared-activity";
import { Avatar, BLUE, Notice, PersonSheet } from "../../components/friends/ui";
import { GrowList } from "../../components/grow/ui";
import { answerFriendRequest, loadPerson, removeFriend, sendFriendRequest, type PersonProfile } from "../../lib/friends";
import { personShort } from "../../lib/together";

/**
 * Someone's profile. Before you're friends it's only who they are and a way to add them. Friends
 * who share their activity also show a few journey counts and what they've shared lately.
 */
export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [person, setPerson] = useState<PersonProfile | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    const r = await loadPerson(id);
    if (r.error !== null) setError(r.error);
    else {
      setError(null);
      setPerson(r.data);
    }
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);

  const run = async (key: string, work: () => Promise<string | null>) => {
    setBusy(key);
    const problem = await work();
    setBusy(null);
    setError(problem);
    if (!problem) await load();
  };

  const name = person ? personShort(person) : "";

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <View className="flex-row items-center justify-between px-5 py-3">
        <BackButton fallback="/friends" className="p-1" />
        {person && person.relation !== "self" ? (
          <Pressable onPress={() => setMenu(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="More: block or report" className="p-1 active:opacity-60">
            <Ionicons name="ellipsis-horizontal" size={20} color="#9CA3AF" />
          </Pressable>
        ) : null}
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 48, maxWidth: 720, width: "100%", alignSelf: "center" }}>
        <Notice text={error} />
        {person === undefined && !error ? (
          <ActivityIndicator color={BLUE} style={{ marginTop: 40 }} />
        ) : person === null ? (
          <Text className="text-[15px] text-gray-500 dark:text-gray-400 text-center mt-10">This profile isn&apos;t available.</Text>
        ) : person ? (
          <>
            <View className="flex-row items-center mb-5">
              <Avatar person={person} size={64} />
              <View className="flex-1 ml-4">
                <Text className="text-2xl font-bold text-gray-900 dark:text-white" numberOfLines={1}>
                  {person.display_name || `@${person.username}`}
                </Text>
                {person.display_name ? (
                  <Text className="text-sm text-gray-500 dark:text-gray-400" numberOfLines={1}>@{person.username}</Text>
                ) : null}
              </View>
            </View>

            {person.relation === "none" && (
              <Action label="Add friend" busy={busy === "add"} onPress={() => run("add", () => sendFriendRequest(person.user_id))} />
            )}
            {person.relation === "received" && (
              <View className="flex-row items-center mb-6" style={{ gap: 16 }}>
                <View className="flex-1">
                  <Action label="Accept friend request" busy={busy === "accept"} onPress={() => run("accept", () => answerFriendRequest(person.user_id, true))} flush />
                </View>
                <Pressable onPress={() => run("decline", () => answerFriendRequest(person.user_id, false))} hitSlop={10} accessibilityRole="button">
                  <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300">Decline</Text>
                </Pressable>
              </View>
            )}
            {person.relation === "sent" && (
              <Pressable
                onPress={() => run("cancel", () => removeFriend(person.user_id))}
                accessibilityRole="button"
                accessibilityLabel="Request sent. Tap to cancel it."
                className="items-center justify-center rounded-2xl py-3 mb-6 border border-gray-200 dark:border-gray-700 active:opacity-70"
              >
                {busy === "cancel" ? <ActivityIndicator color={BLUE} /> : <Text className="text-[15px] font-semibold text-gray-600 dark:text-gray-300">Request sent · Cancel</Text>}
              </Pressable>
            )}

            {person.relation === "friend" || person.relation === "self" ? (
              person.sharing ? (
                <>
                  {person.journey ? (
                    <>
                      <Label text={`${person.relation === "self" ? "Your" : `${name}'s`} journey`} />
                      <JourneyCard
                        counts={[
                          { value: person.journey.verses, label: "memory verses" },
                          { value: person.journey.studies, label: "studies finished" },
                          { value: person.journey.readStreak, label: "days reading in a row" },
                        ]}
                      />
                    </>
                  ) : null}
                  <GrowList label="Recent">
                    {(person.activity ?? []).length === 0 ? (
                      <Text className="text-[14px] text-gray-500 dark:text-gray-400 px-4 py-4">Nothing shared in the last month.</Text>
                    ) : (
                      (person.activity ?? []).map((a) => <ActivityRow key={`${a.kind}-${a.ref}`} item={a} />)
                    )}
                  </GrowList>
                </>
              ) : (
                <Text className="text-[15px] leading-6 text-gray-500 dark:text-gray-400">
                  {name} hasn&apos;t turned on sharing, so there&apos;s nothing more to see yet.
                </Text>
              )
            ) : (
              <Text className="text-sm leading-5 text-gray-500 dark:text-gray-400 text-center mt-2">
                Once you&apos;re friends, you&apos;ll see what {name} shares.
              </Text>
            )}
          </>
        ) : null}
      </ScrollView>
      <PersonSheet
        person={menu && person ? person : null}
        isFriend={person?.relation === "friend"}
        onClose={() => {
          setMenu(false);
          void load();
        }}
      />
    </SafeAreaView>
  );
}

function Label({ text }: { text: string }) {
  return <Text className="text-[11px] font-bold uppercase tracking-wider text-brand-earth mb-2 px-0.5">{text}</Text>;
}

function Action({ label, busy, onPress, flush }: { label: string; busy: boolean; onPress: () => void; flush?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      className={`items-center justify-center rounded-2xl py-3 active:opacity-80 ${flush ? "" : "mb-6"}`}
      style={{ backgroundColor: BLUE }}
    >
      {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-[15px] font-semibold text-white">{label}</Text>}
    </Pressable>
  );
}
