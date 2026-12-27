import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "../../components/safe-area-view";

import { BackButton } from "../../components/back-button";
import { FriendFeed } from "../../components/friends/feed";
import { Avatar, BLUE, EARTH, Notice, PersonName, PersonSheet, PillButton, SectionLabel } from "../../components/friends/ui";
import { useAccount } from "../../lib/auth/account";
import {
  answerFriendRequest,
  answerGroupInvite,
  findPeople,
  markNudgesSeen,
  refreshSocial,
  removeFriend,
  sendFriendRequest,
  useSocial,
  type FindResult,
} from "../../lib/friends";
import { getPlan } from "../../lib/plans";
import { NUDGES, personShort, type Person } from "../../lib/together";

type Tab = "friends" | "activity";

/** Profile -> Friends: find friends by username, answer requests and study invites, and see friends' activity. */
export default function FriendsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const user = useAccount((s) => s.user);
  const social = useSocial((s) => s.social);
  const [tab, setTab] = useState<Tab>(params.tab === "activity" ? "activity" : "friends");
  const [loadError, setLoadError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (user) void refreshSocial().then(setLoadError);
    }, [user])
  );

  // Nudges show once here, then count as seen.
  const seen = useRef(new Set<number>());
  useEffect(() => {
    const fresh = (social?.nudges ?? []).map((n) => n.id).filter((id) => !seen.current.has(id));
    fresh.forEach((id) => seen.current.add(id));
    void markNudgesSeen(fresh);
  }, [social?.nudges]);

  const header = (
    <View className="flex-row items-center px-5 py-3 border-b border-gray-100 dark:border-gray-800">
      <BackButton fallback="/profile" className="p-1 mr-2" />
      <Text className="text-lg font-bold text-gray-900 dark:text-white flex-1">Friends</Text>
    </View>
  );

  const shell = (body: React.ReactNode) => (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      {header}
      <ScrollView automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 48, maxWidth: 720, width: "100%", alignSelf: "center" }}
      >
        {body}
      </ScrollView>
    </SafeAreaView>
  );

  if (!user) {
    return shell(
      <Intro
        title="Study with friends"
        body="Sign in to find friends by username, do guided studies together and see what they're highlighting."
        action="Sign in"
        onPress={() => router.push("/sign-in")}
      />
    );
  }

  if (!social) {
    return shell(loadError ? <Notice text={loadError} /> : <ActivityIndicator color={BLUE} style={{ paddingVertical: 40 }} />);
  }

  if (!social.profile) {
    return shell(
      <Intro
        title="Choose a username"
        body="Friends find you by your username, never your email. Then you can do guided studies together and encourage each other."
        action="Choose a username"
        onPress={() => router.push("/friends/username")}
      />
    );
  }

  return shell(
    <>
      <Pressable
        onPress={() => router.push("/friends/username")}
        accessibilityRole="button"
        accessibilityLabel="Change your username"
        className="flex-row items-center active:opacity-70"
      >
        <Avatar person={social.profile} size={44} />
        <PersonName person={social.profile} sub={social.profile.display_name ? undefined : "Add a name friends see"} />
        <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300">Edit</Text>
      </Pressable>

      <View className="flex-row rounded-full bg-gray-100 dark:bg-gray-800 p-1 mt-5" accessibilityRole="tablist">
        {(["friends", "activity"] as Tab[]).map((t) => (
          <Pressable
            key={t}
            onPress={() => setTab(t)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t }}
            className={`flex-1 items-center rounded-full py-2 ${tab === t ? "bg-white dark:bg-gray-700" : ""}`}
          >
            <Text className={`text-sm font-semibold ${tab === t ? "text-gray-900 dark:text-white" : "text-gray-500 dark:text-gray-400"}`}>
              {t === "friends" ? `Friends${social.friends.length ? ` · ${social.friends.length}` : ""}` : "Activity"}
            </Text>
          </Pressable>
        ))}
      </View>

      {tab === "activity" ? <FriendFeed /> : <FriendsTab />}
    </>
  );
}

function Intro({ title, body, action, onPress }: { title: string; body: string; action: string; onPress: () => void }) {
  return (
    <View className="items-center px-4 pt-10">
      <View className="w-14 h-14 rounded-full bg-brand-blue/10 items-center justify-center mb-4">
        <Ionicons name="people" size={24} color={BLUE} />
      </View>
      <Text className="text-2xl font-bold text-gray-900 dark:text-white text-center">{title}</Text>
      <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 text-center mt-2">{body}</Text>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        className="items-center justify-center rounded-2xl mt-6 px-8 active:opacity-80"
        style={{ height: 50, backgroundColor: BLUE }}
      >
        <Text className="text-base font-semibold text-white">{action}</Text>
      </Pressable>
    </View>
  );
}

function FriendsTab() {
  const router = useRouter();
  const social = useSocial((s) => s.social)!;
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<FindResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<Person | null>(null);

  // Search a moment after typing stops.
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults(null);
      return;
    }
    setSearching(true);
    const timer = setTimeout(async () => {
      const r = await findPeople(q);
      setSearching(false);
      setResults(r.data ?? []);
      if (r.error) setError(r.error);
    }, 350);
    return () => clearTimeout(timer);
  }, [query]);

  const run = async (key: string, work: () => Promise<string | null>) => {
    setBusy(key);
    setError(null);
    const problem = await work();
    setBusy(null);
    if (problem) setError(problem);
    if (query.trim()) {
      const r = await findPeople(query.trim());
      setResults(r.data ?? []);
    }
  };

  const isFriend = (id: string) => social.friends.some((f) => f.user_id === id);

  return (
    <>
      <View className="flex-row items-center rounded-2xl bg-gray-50 dark:bg-gray-800 px-4 mt-5">
        <Ionicons name="search" size={17} color="#9CA3AF" />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Find friends by username"
          placeholderTextColor="#9CA3AF"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          className="flex-1 text-base text-gray-900 dark:text-gray-100 py-3 ml-2"
          accessibilityLabel="Find friends by username"
        />
        {searching && <ActivityIndicator size="small" color={BLUE} />}
        {!!query && !searching && (
          <Pressable onPress={() => setQuery("")} hitSlop={10} accessibilityLabel="Clear search">
            <Ionicons name="close-circle" size={18} color="#9CA3AF" />
          </Pressable>
        )}
      </View>

      <Notice text={error} />

      {results && (
        <View className="mt-3">
          {results.length === 0 && !searching ? (
            <Text className="text-sm text-gray-500 dark:text-gray-400 px-1 py-2">
              No one with that username. Usernames are exact, like @grace_notes.
            </Text>
          ) : (
            results.map((r) => (
              <Row key={r.user_id} person={{ ...r, display_name: null }}>
                {r.relation === "friend" ? (
                  <Text className="text-sm text-gray-400 dark:text-gray-400">Friends</Text>
                ) : r.relation === "sent" ? (
                  <PillButton label="Requested" busy={busy === r.user_id} onPress={() => run(r.user_id, () => removeFriend(r.user_id))} accessibilityLabel={`Cancel request to @${r.username}`} />
                ) : (
                  <PillButton
                    label={r.relation === "received" ? "Accept" : "Add"}
                    primary
                    busy={busy === r.user_id}
                    onPress={() => run(r.user_id, () => sendFriendRequest(r.user_id))}
                    accessibilityLabel={`${r.relation === "received" ? "Accept" : "Add"} @${r.username}`}
                  />
                )}
                <MoreButton onPress={() => setMenuFor({ ...r, display_name: null })} />
              </Row>
            ))
          )}
        </View>
      )}

      {social.nudges.length > 0 && (
        <>
          <SectionLabel>Encouragement</SectionLabel>
          <View style={{ gap: 8 }}>
            {social.nudges.map((n) => (
              <Pressable
                key={n.id}
                onPress={() => getPlan(n.plan_id) && router.push({ pathname: "/study/plans/[id]", params: { id: n.plan_id } })}
                className="flex-row items-center rounded-2xl bg-brand-earth/10 px-4 py-3 active:opacity-70"
              >
                <Ionicons name={NUDGES[n.kind].icon as never} size={18} color={EARTH} />
                <Text className="flex-1 text-[15px] text-gray-900 dark:text-white ml-3">
                  <Text className="font-semibold">{n.from ? personShort(n.from) : "A friend"}</Text> {NUDGES[n.kind].received}
                  <Text className="text-gray-500 dark:text-gray-400"> · {getPlan(n.plan_id)?.title ?? "your study"}</Text>
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      )}

      {social.group_invites.length > 0 && (
        <>
          <SectionLabel>Study invites</SectionLabel>
          {social.group_invites.map((inv) => {
            const plan = getPlan(inv.plan_id);
            return (
              <View key={inv.group_id} className="rounded-2xl border border-gray-100 dark:border-gray-800 px-4 py-3.5 mb-2">
                <Text className="text-[15px] leading-5 text-gray-900 dark:text-white">
                  <Text className="font-semibold">{inv.from ? personShort(inv.from) : "A friend"}</Text> invited you to do{" "}
                  <Text className="font-semibold">{plan?.title ?? "a guided study"}</Text> together
                </Text>
                <View className="flex-row mt-3" style={{ gap: 8 }}>
                  <PillButton
                    label="Join"
                    primary
                    busy={busy === inv.group_id}
                    onPress={async () => {
                      setBusy(inv.group_id);
                      const problem = await answerGroupInvite(inv.group_id, true);
                      setBusy(null);
                      if (problem) setError(problem);
                      else if (plan) router.push({ pathname: "/study/plans/[id]", params: { id: plan.id } });
                    }}
                  />
                  <PillButton label="Not now" onPress={() => run(inv.group_id, () => answerGroupInvite(inv.group_id, false))} />
                </View>
              </View>
            );
          })}
        </>
      )}

      {social.incoming.length > 0 && (
        <>
          <SectionLabel>Friend requests</SectionLabel>
          {social.incoming.map((p) => (
            <Row key={p.user_id} person={p}>
              <PillButton label="Accept" primary busy={busy === p.user_id} onPress={() => run(p.user_id, () => answerFriendRequest(p.user_id, true))} />
              <PillButton label="Decline" onPress={() => run(`x${p.user_id}`, () => answerFriendRequest(p.user_id, false))} busy={busy === `x${p.user_id}`} />
              <MoreButton onPress={() => setMenuFor(p)} />
            </Row>
          ))}
        </>
      )}

      <SectionLabel>{`Your friends${social.friends.length ? ` (${social.friends.length})` : ""}`}</SectionLabel>
      {social.friends.length === 0 ? (
        <View className="rounded-2xl bg-gray-50 dark:bg-gray-800 px-5 py-5">
          <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300">
            Search for a friend&apos;s username above. When they accept, you can invite them into a guided study and
            encourage each other along the way.
          </Text>
          <Text className="text-sm text-gray-500 dark:text-gray-400 mt-2">Your username is @{social.profile!.username}.</Text>
        </View>
      ) : (
        social.friends.map((p) => (
          <Row key={p.user_id} person={p}>
            <MoreButton onPress={() => setMenuFor(p)} />
          </Row>
        ))
      )}

      {social.outgoing.length > 0 && (
        <>
          <SectionLabel>Requests you sent</SectionLabel>
          {social.outgoing.map((p) => (
            <Row key={p.user_id} person={p}>
              <PillButton label="Cancel" busy={busy === p.user_id} onPress={() => run(p.user_id, () => removeFriend(p.user_id))} />
            </Row>
          ))}
        </>
      )}

      <Pressable
        onPress={() => router.push("/friends/blocked")}
        accessibilityRole="button"
        className="flex-row items-center justify-center mt-8 py-2 active:opacity-60"
      >
        <Ionicons name="hand-left-outline" size={14} color="#9CA3AF" />
        <Text className="text-sm text-gray-500 dark:text-gray-400 ml-1.5">
          Blocked people{social.blocked.length ? ` (${social.blocked.length})` : ""}
        </Text>
      </Pressable>

      <PersonSheet person={menuFor} isFriend={!!menuFor && isFriend(menuFor.user_id)} onClose={() => setMenuFor(null)} />
    </>
  );
}

function Row({ person, children }: { person: Person; children: React.ReactNode }) {
  const router = useRouter();
  return (
    <View className="flex-row items-center py-2.5" style={{ gap: 8 }}>
      <Pressable
        onPress={() => router.push({ pathname: "/friends/[id]", params: { id: person.user_id } })}
        accessibilityRole="button"
        accessibilityLabel={`${person.display_name || `@${person.username}`}'s profile`}
        className="flex-1 flex-row items-center active:opacity-70"
      >
        <Avatar person={person} />
        <PersonName person={person} />
      </Pressable>
      {children}
    </View>
  );
}

function MoreButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel="More: block or report" className="p-1 active:opacity-60">
      <Ionicons name="ellipsis-horizontal" size={18} color="#9CA3AF" />
    </Pressable>
  );
}
