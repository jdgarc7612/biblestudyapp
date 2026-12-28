import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Fragment, useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { ScreenTitle, SettingRow, SettingsGroup } from "../../components/account/rows";
import { BackButton } from "../../components/back-button";
import { CommitmentList } from "../../components/circles/circle-card";
import { Avatar, Notice, PersonSheet, Sheet } from "../../components/friends/ui";
import { BLUE, CARD, KICKER, SEPARATOR, TextAction } from "../../components/grow/ui";
import { SafeAreaView } from "../../components/safe-area-view";
import { serifTitle } from "../../constants/fonts";
import {
  DAYS,
  LED_LIMIT,
  MOODS,
  PEER_LIMIT,
  weekProgress,
  type CircleCheckin,
  type CircleDetail,
  type CircleMember,
  type CircleSummary,
} from "../../lib/circle-helpers";
import {
  addCirclePrayer,
  answerCircleInvite,
  inviteToCircle,
  leaveCircle,
  loadCircle,
  markCheckin,
  prayForCirclePrayer,
  refreshCircles,
  requestParentOk,
  setCircleDay,
  updateCirclePrayer,
  useCircles,
} from "../../lib/circles";
import { loadChurchPage, useMyChurch, type ChurchPerson } from "../../lib/churches";
import { useSocial } from "../../lib/friends";
import { personShort, type Person } from "../../lib/together";

/** One empty list, so the friends selector returns the same value while friends load. */
const NO_FRIENDS: never[] = [];

const FIELD = "rounded-xl bg-white dark:bg-[#263043] px-3.5 py-3 text-[15px] text-gray-900 dark:text-white";

function firstName(p: Pick<Person, "display_name" | "username">): string {
  return p.display_name?.split(" ")[0] || `@${p.username}`;
}

function weekdayOf(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { weekday: "long" });
}

/** One circle: an invite to answer, a parent's OK to ask for, or this week's check-ins and prayers. */
export default function CircleScreen() {
  const { id, skipped } = useLocalSearchParams<{ id: string; skipped?: string }>();
  const router = useRouter();
  const summary = useCircles((s) => (s.circles ?? []).find((c) => c.id === id) ?? null);
  const loaded = useCircles((s) => s.circles !== null);
  const detail = useCircles((s) => s.details[id] ?? null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void refreshCircles().then(() => {
        const c = useCircles.getState().circles?.find((x) => x.id === id);
        if (c?.status === "joined") void loadCircle(id).then((r) => setError(r.error));
      });
    }, [id])
  );

  const title = summary?.name ?? detail?.name ?? "Circle";
  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <ScreenTitle title={summary?.status === "joined" ? "Your circle" : "Circle"} back={<BackButton fallback="/circles" className="p-1 mr-1" />} />
      <ScrollView automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 48, maxWidth: 720, width: "100%", alignSelf: "center" }}
      >
        {!loaded ? (
          <ActivityIndicator color={BLUE} style={{ marginTop: 32 }} />
        ) : !summary ? (
          <View className="items-center pt-10">
            <Text className="text-[15px] text-gray-600 dark:text-gray-300 text-center mb-3">
              This circle isn&apos;t one of yours anymore.
            </Text>
            <TextAction label="See your circles" onPress={() => router.replace("/circles")} />
          </View>
        ) : summary.status === "invited" ? (
          <InviteView circle={summary} />
        ) : summary.status === "needs_parent" ? (
          <ParentView circle={summary} />
        ) : detail ? (
          <JoinedView circle={detail} summary={summary} skipped={Number(skipped) || 0} />
        ) : (
          <>
            <Text style={serifTitle} className="text-[26px] leading-9 text-gray-900 dark:text-white">{title}</Text>
            {error ? <Notice text={error} /> : <ActivityIndicator color={BLUE} style={{ marginTop: 24 }} />}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Header({ name, line, members }: { name: string; line: string; members: CircleMember[] }) {
  const joined = members.filter((m) => m.status === "joined");
  return (
    <View className="mb-6">
      <Text accessibilityRole="header" style={serifTitle} className="text-[28px] leading-9 text-gray-900 dark:text-white">
        {name}
      </Text>
      <Text className="text-[14px] text-gray-500 dark:text-gray-400 mt-1">{line}</Text>
      <View className="flex-row flex-wrap mt-4" style={{ gap: 14 }}>
        {joined.map((m) => (
          <View key={m.user_id} className="items-center" style={{ width: 52 }}>
            <Avatar person={m} size={44} />
            <Text className="text-[12px] text-gray-600 dark:text-gray-300 mt-1" numberOfLines={1}>
              {m.is_me ? "You" : firstName(m)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// ---- An invite ----------------------------------------------------------------------------------

function InviteView({ circle }: { circle: CircleSummary }) {
  const router = useRouter();
  const [busy, setBusy] = useState<null | "join" | "decline">(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const who = circle.invited_by ? personShort(circle.invited_by) : "A friend";
  const leader = circle.kind === "led" ? circle.members.find((m) => m.role === "leader") : null;

  const answer = async (accept: boolean) => {
    setBusy(accept ? "join" : "decline");
    setError(null);
    const r = await answerCircleInvite(circle.id, accept);
    setBusy(null);
    if (r.error) return setError(r.error);
    if (r.data === "declined") router.replace("/circles");
    else if (r.data === "other_age") setNote("This circle is for another age group, so the invite was removed.");
    else if (r.data === "joined") void loadCircle(circle.id);
  };

  return (
    <>
      <Header
        name={circle.name}
        line={
          leader
            ? `Led by ${personShort(leader)}${circle.church ? ` at ${circle.church}` : ""}`
            : `${who} invited you · check-ins open ${DAYS[circle.checkin_day]}s`
        }
        members={circle.members}
      />
      <Text className="text-[15px] leading-6 text-gray-700 dark:text-gray-200 mb-6">
        {who} invited you to a circle: a few people who check in honestly once a week and pray for each other by name. Joining
        means agreeing to these.
      </Text>
      <Text className={`${KICKER} mb-2 px-1`}>Our commitments</Text>
      <CommitmentList />
      <Notice text={error} />
      <Notice text={note} tone="ok" />
      {note ? null : (
        <>
          <Pressable
            onPress={() => answer(true)}
            disabled={!!busy}
            accessibilityRole="button"
            className="items-center justify-center rounded-xl py-3.5 mt-6 active:opacity-80"
            style={{ backgroundColor: BLUE }}
          >
            {busy === "join" ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-[15px] font-semibold text-white">I&apos;m in</Text>}
          </Pressable>
          <Pressable onPress={() => answer(false)} disabled={!!busy} accessibilityRole="button" className="items-center py-3.5 active:opacity-60">
            {busy === "decline" ? (
              <ActivityIndicator color={BLUE} />
            ) : (
              <Text className="text-[15px] font-semibold text-gray-500 dark:text-gray-400">Not now</Text>
            )}
          </Pressable>
        </>
      )}
    </>
  );
}

// ---- Under 18: a parent's OK --------------------------------------------------------------------

function ParentView({ circle }: { circle: CircleSummary }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [again, setAgain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const leader = circle.members.find((m) => m.role === "leader" && !m.is_me);
  const sent = circle.parent_pending && !again;

  const send = async () => {
    setBusy(true);
    setError(null);
    const problem = await requestParentOk(circle.id, email);
    setBusy(false);
    if (problem) setError(problem);
    else setAgain(false);
  };

  return (
    <>
      <Header name={circle.name} line={circle.church ? `${circle.church} · check-ins open ${DAYS[circle.checkin_day]}s` : `Check-ins open ${DAYS[circle.checkin_day]}s`} members={circle.members} />
      {sent ? (
        <View className={`${CARD} px-4 py-4`}>
          <Text className={`${KICKER} mb-1`}>Waiting on your parent</Text>
          <Text className="text-[15px] leading-6 text-gray-700 dark:text-gray-200">
            Sent {weekdayOf(circle.parent_pending!) || "recently"}. You&apos;ll join {circle.name} as soon as they say OK.
          </Text>
          <View className="mt-3 self-start">
            <TextAction label="Send it to someone else" onPress={() => setAgain(true)} />
          </View>
        </View>
      ) : (
        <>
          <Text accessibilityRole="header" style={serifTitle} className="text-[21px] leading-7 text-gray-900 dark:text-white mb-2">
            Ask a parent first
          </Text>
          <Text className="text-[15px] leading-6 text-gray-700 dark:text-gray-200 mb-5">
            {leader ? `${personShort(leader)}${circle.church ? `, a leader at ${circle.church},` : ""} invited you to ${circle.name}. ` : ""}
            Because you&apos;re under 18, a parent or guardian needs to say OK before you join a circle.
          </Text>
          <View className={`${CARD} px-4 py-3.5 mb-6`}>
            <Text className={`${KICKER} mb-1`}>Your parent will see</Text>
            <Text className="text-[14px] leading-5 text-gray-600 dark:text-gray-300">
              What a circle is, who leads it, the names of the people in it, and the commitments you&apos;d agree to. They
              won&apos;t see what anyone shares.
            </Text>
          </View>
          <Text className={`${KICKER} mb-2 px-1`}>Parent or guardian&apos;s email</Text>
          <View className={`${CARD} p-1.5`}>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="name@example.com"
              placeholderTextColor="#9CA3AF"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              className={FIELD}
              accessibilityLabel="Parent or guardian's email"
            />
          </View>
          <Notice text={error} />
          <Pressable
            onPress={send}
            disabled={busy || !email.includes("@")}
            accessibilityRole="button"
            className={`items-center justify-center rounded-xl py-3.5 mt-5 active:opacity-80 ${email.includes("@") ? "" : "opacity-50"}`}
            style={{ backgroundColor: BLUE }}
          >
            {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-[15px] font-semibold text-white">Send to my parent</Text>}
          </Pressable>
          <Pressable onPress={() => (again ? setAgain(false) : router.back())} accessibilityRole="button" className="items-center py-3.5 active:opacity-60">
            <Text className="text-[15px] font-semibold text-gray-500 dark:text-gray-400">Not now</Text>
          </Pressable>
        </>
      )}
      <LeaveRow circle={circle} />
    </>
  );
}

// ---- A circle you're in -------------------------------------------------------------------------

function JoinedView({ circle, summary, skipped }: { circle: CircleDetail; summary: CircleSummary; skipped: number }) {
  const router = useRouter();
  const [menuFor, setMenuFor] = useState<{ person: Person; checkin: CircleCheckin } | null>(null);
  const [sheet, setSheet] = useState<null | "commitments" | "day" | "invite">(null);
  const [prayer, setPrayer] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const members = circle.members;
  const joined = members.filter((m) => m.status === "joined");
  const byId = useMemo(() => new Map(members.map((m) => [m.user_id, m])), [members]);
  const progress = weekProgress(summary.members);
  const notYet = summary.members.filter((m) => m.status === "joined" && !m.checked_in && !m.is_me);
  const mine = circle.checkins.find((k) => byId.get(k.user_id)?.is_me);
  const others = circle.checkins.filter((k) => !byId.get(k.user_id)?.is_me);
  const meLeader = members.some((m) => m.is_me && m.role === "leader");
  const canInvite = circle.kind === "peer" || meLeader;
  const room = (circle.kind === "led" ? LED_LIMIT : PEER_LIMIT) - members.length;
  const closes = DAYS[(circle.checkin_day + 6) % 7];

  const run = async (key: string, work: () => Promise<string | null>) => {
    setBusy(key);
    setError(null);
    const problem = await work();
    if (!problem) await loadCircle(circle.id);
    setBusy(null);
    setError(problem);
  };

  const mark = (k: CircleCheckin, kind: "praying" | "thanks") =>
    run(`${k.user_id}-${kind}`, async () => (await markCheckin(circle.id, k.user_id, kind, !k.my_marks.includes(kind))).error);

  return (
    <>
      <Header
        name={circle.name}
        line={`${joined.length} ${joined.length === 1 ? "person" : "people"} · check-in opens every ${DAYS[circle.checkin_day]}`}
        members={members}
      />
      {skipped > 0 ? (
        <Notice
          tone="ok"
          text={`${skipped === 1 ? "One friend wasn't" : `${skipped} friends weren't`} invited because circles stay in one age group.`}
        />
      ) : null}

      <View className={`${CARD} px-4 pt-4 pb-4 mt-2 mb-7`}>
        <View className="flex-row items-center justify-between mb-1">
          <Text className={KICKER}>This week&apos;s check-in</Text>
          <View className="flex-row" style={{ gap: 4 }} accessibilityLabel={`${progress.done} of ${progress.joined} have shared`}>
            {Array.from({ length: progress.joined }, (_, i) => (
              <View key={i} className={`w-2 h-2 rounded-full ${i < progress.done ? "" : "bg-[#E3E6EB] dark:bg-[#2C3850]"}`} style={i < progress.done ? { backgroundColor: "#3F8F6A" } : undefined} />
            ))}
          </View>
        </View>
        <Text style={serifTitle} className="text-[20px] leading-7 text-gray-900 dark:text-white">
          {progress.done} of {progress.joined} have shared
        </Text>
        <Text className="text-[14px] leading-5 text-gray-500 dark:text-gray-400 mt-1">
          It stays open until {closes} night.
          {notYet.length === 1 ? ` ${firstName(notYet[0])} hasn't checked in yet.` : ""}
        </Text>
        <Pressable
          onPress={() => router.push({ pathname: "/circles/check-in", params: { id: circle.id } })}
          accessibilityRole="button"
          className="items-center justify-center rounded-xl py-3 mt-4 active:opacity-80"
          style={progress.meDone ? undefined : { backgroundColor: BLUE }}
        >
          <Text className={`text-[15px] font-semibold ${progress.meDone ? "text-brand-blue dark:text-blue-300" : "text-white"}`}>
            {progress.meDone ? "Edit my check-in" : "Check in"}
          </Text>
        </Pressable>
      </View>

      {circle.checkins.length > 0 && (
        <View className="mb-7">
          <Text className={`${KICKER} mb-2 px-1`}>Shared this week</Text>
          <View className={`${CARD} overflow-hidden`}>
            {[...others, ...(mine ? [mine] : [])].map((k, i) => {
              const who = byId.get(k.user_id);
              if (!who) return null;
              const mood = MOODS.find((m) => m.id === k.mood);
              const parts = [
                k.seen_god ? { label: "Saw God", text: k.seen_god } : null,
                k.struggle ? { label: "Struggling with", text: k.struggle } : null,
                k.pray_for ? { label: "Pray for", text: k.pray_for } : null,
                k.nudge ? { label: "Acted on a nudge", text: k.nudge } : null,
              ].filter(Boolean) as { label: string; text: string }[];
              return (
                <Fragment key={k.user_id}>
                  {i > 0 && <View className={`${SEPARATOR} ml-4`} />}
                  <View className="px-4 py-3.5">
                    <View className="flex-row items-center">
                      <Avatar person={who} size={28} />
                      <Text className="flex-1 ml-2.5 text-[14px] text-gray-500 dark:text-gray-400" numberOfLines={1}>
                        <Text className="font-semibold text-gray-900 dark:text-white">{who.is_me ? "You" : firstName(who)}</Text>
                        {` · ${weekdayOf(k.updated_at)}`}
                      </Text>
                      {mood ? (
                        <View className="rounded-full px-2.5 py-1 bg-white dark:bg-[#263043]">
                          <Text className="text-[12px] font-semibold text-gray-600 dark:text-gray-300">{mood.line}</Text>
                        </View>
                      ) : null}
                      {!who.is_me ? (
                        <Pressable
                          onPress={() => setMenuFor({ person: who, checkin: k })}
                          accessibilityRole="button"
                          accessibilityLabel={`More for ${firstName(who)}'s check-in`}
                          hitSlop={8}
                          className="ml-2 p-1 active:opacity-60"
                        >
                          <Ionicons name="ellipsis-horizontal" size={16} color="#9CA3AF" />
                        </Pressable>
                      ) : null}
                    </View>
                    {parts.map((p) => (
                      <Text key={p.label} className="text-[15px] leading-6 text-gray-800 dark:text-gray-100 mt-2">
                        <Text className="text-gray-500 dark:text-gray-400">{p.label}: </Text>
                        {p.text}
                      </Text>
                    ))}
                    {!who.is_me ? (
                      <View className="flex-row mt-3" style={{ gap: 8 }}>
                        {(["praying", "thanks"] as const).map((kind) => {
                          const on = k.my_marks.includes(kind);
                          return (
                            <Pressable
                              key={kind}
                              onPress={() => mark(k, kind)}
                              disabled={busy === `${k.user_id}-${kind}`}
                              accessibilityRole="button"
                              aria-pressed={on}
                              className={`flex-row items-center rounded-full px-3 py-1.5 ${on ? "bg-[#F3E6EB] dark:bg-[#3A2A33]" : "bg-white dark:bg-[#263043]"}`}
                            >
                              <Ionicons
                                name={kind === "praying" ? (on ? "heart" : "heart-outline") : on ? "checkmark-circle" : "chatbubble-outline"}
                                size={14}
                                color={on ? "#8A4A61" : "#6B7280"}
                              />
                              <Text className={`text-[13px] font-semibold ml-1.5 ${on ? "text-[#8A4A61] dark:text-[#E7B3C6]" : "text-gray-700 dark:text-gray-200"}`}>
                                {kind === "praying" ? "Praying" : "Thanks for sharing"}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    ) : (k.marks.praying ?? 0) + (k.marks.thanks ?? 0) > 0 ? (
                      <Text className="text-[12.5px] text-gray-500 dark:text-gray-400 mt-2">
                        {[
                          k.marks.praying ? `${k.marks.praying} praying` : null,
                          k.marks.thanks ? `${k.marks.thanks} thankful you shared` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </Text>
                    ) : null}
                  </View>
                </Fragment>
              );
            })}
          </View>
        </View>
      )}

      <View className="mb-7">
        <Text className={`${KICKER} mb-1 px-1`}>Praying for each other</Text>
        <Text className="text-[12.5px] text-gray-500 dark:text-gray-400 mb-2 px-1">Stays until marked answered</Text>
        <View className={`${CARD} overflow-hidden`}>
          {circle.prayers.map((p, i) => {
            const who = byId.get(p.user_id);
            const isMine = !!who?.is_me;
            const answered = !!p.answered_at;
            return (
              <Fragment key={p.id}>
                {i > 0 && <View className={`${SEPARATOR} ml-4`} />}
                <View className="flex-row items-center px-4 py-3">
                  <View className="flex-1 pr-3">
                    <Text className={`text-[15px] leading-5 ${answered ? "text-gray-500 dark:text-gray-400" : "text-gray-900 dark:text-white"}`}>{p.text}</Text>
                    <Text className="text-[12.5px] text-gray-500 dark:text-gray-400 mt-0.5">
                      {who ? (who.is_me ? "You" : firstName(who)) : "Someone who left"} · {p.prayed} praying
                      {answered ? " · Answered" : ""}
                    </Text>
                  </View>
                  {isMine ? (
                    <View className="flex-row items-center" style={{ gap: 12 }}>
                      <TextAction
                        label={answered ? "Reopen" : "Answered"}
                        onPress={() => run(`p-${p.id}`, async () => (await updateCirclePrayer(p.id, answered ? "open" : "answered")).error)}
                      />
                      <Pressable
                        onPress={() => run(`p-${p.id}`, async () => (await updateCirclePrayer(p.id, "delete")).error)}
                        accessibilityRole="button"
                        accessibilityLabel="Delete this prayer"
                        hitSlop={8}
                        className="active:opacity-60"
                      >
                        <Ionicons name="trash-outline" size={17} color="#9CA3AF" />
                      </Pressable>
                    </View>
                  ) : answered ? null : (
                    <Pressable
                      onPress={() => run(`p-${p.id}`, async () => (await prayForCirclePrayer(p.id, !p.i_prayed)).error)}
                      disabled={busy === `p-${p.id}`}
                      accessibilityRole="button"
                      aria-pressed={p.i_prayed}
                      className={`flex-row items-center rounded-full px-3 py-1.5 ${p.i_prayed ? "bg-[#F3E6EB] dark:bg-[#3A2A33]" : "bg-white dark:bg-[#263043]"}`}
                    >
                      <Ionicons name={p.i_prayed ? "heart" : "heart-outline"} size={14} color={p.i_prayed ? "#8A4A61" : "#6B7280"} />
                      <Text className={`text-[13px] font-semibold ml-1.5 ${p.i_prayed ? "text-[#8A4A61] dark:text-[#E7B3C6]" : "text-gray-700 dark:text-gray-200"}`}>
                        {p.i_prayed ? "Praying" : "Pray"}
                      </Text>
                    </Pressable>
                  )}
                </View>
              </Fragment>
            );
          })}
          {circle.prayers.length > 0 && <View className={`${SEPARATOR} ml-4`} />}
          <View className="flex-row items-center pl-1.5 pr-3 py-1.5">
            <TextInput
              value={prayer}
              onChangeText={setPrayer}
              placeholder="Add a prayer request"
              placeholderTextColor="#9CA3AF"
              maxLength={500}
              className="flex-1 px-2.5 py-2.5 text-[15px] text-gray-900 dark:text-white"
              accessibilityLabel="Add a prayer request"
              onSubmitEditing={() =>
                prayer.trim() &&
                run("add", async () => {
                  const r = await addCirclePrayer(circle.id, prayer);
                  if (!r.error) setPrayer("");
                  return r.error;
                })
              }
            />
            {prayer.trim() ? (
              <TextAction
                label="Add"
                onPress={() =>
                  run("add", async () => {
                    const r = await addCirclePrayer(circle.id, prayer);
                    if (!r.error) setPrayer("");
                    return r.error;
                  })
                }
              />
            ) : null}
          </View>
        </View>
        <Notice text={error} />
      </View>

      <SettingsGroup label="Together">
        {canInvite && room > 0 ? <SettingRow label="Invite people" value={`${room} more can join`} onPress={() => setSheet("invite")} /> : null}
        <SettingRow label="Our commitments" value="3" onPress={() => setSheet("commitments")} />
        <SettingRow label="Check-in day" value={DAYS[circle.checkin_day]} onPress={() => setSheet("day")} />
        {circle.church ? <SettingRow label="Church" value={circle.church} /> : null}
      </SettingsGroup>
      <LeaveRow circle={summary} endsIt={circle.kind === "led" && meLeader} />

      <Sheet visible={sheet === "commitments"} onClose={() => setSheet(null)}>
        <Text className="text-lg font-bold text-gray-900 dark:text-white mb-3">Our commitments</Text>
        <CommitmentList />
      </Sheet>
      <DaySheet circle={circle} visible={sheet === "day"} onClose={() => setSheet(null)} />
      {sheet === "invite" ? <InviteSheet circle={circle} room={room} onClose={() => setSheet(null)} /> : null}
      <PersonSheet
        person={menuFor?.person ?? null}
        isFriend={menuFor ? !!byId.get(menuFor.person.user_id)?.is_friend : false}
        onClose={() => setMenuFor(null)}
        report={
          menuFor
            ? {
                context: "checkin",
                content: [menuFor.checkin.seen_god, menuFor.checkin.struggle, menuFor.checkin.pray_for, menuFor.checkin.nudge]
                  .filter(Boolean)
                  .join("\n"),
              }
            : undefined
        }
      />
    </>
  );
}

function DaySheet({ circle, visible, onClose }: { circle: CircleDetail; visible: boolean; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pick = async (day: number) => {
    setBusy(true);
    setError(null);
    const r = await setCircleDay(circle.id, day);
    if (!r.error) await Promise.all([loadCircle(circle.id), refreshCircles()]);
    setBusy(false);
    if (r.error) setError(r.error);
    else onClose();
  };
  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text className="text-lg font-bold text-gray-900 dark:text-white mb-1">Check-in day</Text>
      <Text className="text-[14px] text-gray-500 dark:text-gray-400 mb-3">Changes it for everyone in {circle.name}.</Text>
      {DAYS.map((d, i) => (
        <Pressable key={d} onPress={() => pick(i)} disabled={busy} accessibilityRole="radio" aria-checked={circle.checkin_day === i} className="flex-row items-center py-3 active:opacity-60">
          <Text className="flex-1 text-base text-gray-900 dark:text-white">{d}</Text>
          {circle.checkin_day === i ? <Ionicons name="checkmark" size={18} color={BLUE} /> : null}
        </Pressable>
      ))}
      <Notice text={error} />
    </Sheet>
  );
}

function InviteSheet({ circle, room, onClose }: { circle: CircleDetail; room: number; onClose: () => void }) {
  const friends = useSocial((s) => s.social?.friends ?? NO_FRIENDS);
  const church = useMyChurch((s) => s.church);
  const [churchPeople, setChurchPeople] = useState<ChurchPerson[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  if (circle.kind === "led" && churchPeople === null && church?.id) {
    setChurchPeople([]);
    void loadChurchPage(church.id).then((r) => setChurchPeople(r.data?.people ?? []));
  }
  const inIt = new Set(circle.members.map((m) => m.user_id));
  const seen = new Set<string>();
  const people = [...(circle.kind === "led" ? churchPeople ?? [] : []), ...friends].filter(
    (p) => !inIt.has(p.user_id) && (seen.has(p.user_id) ? false : (seen.add(p.user_id), true))
  );

  const send = async () => {
    setBusy(true);
    setError(null);
    const r = await inviteToCircle(circle.id, picked);
    setBusy(false);
    if (r.error) return setError(r.error);
    await loadCircle(circle.id);
    const n = r.data ?? 0;
    const skipped = picked.length - n;
    setPicked([]);
    setDone(
      `${n === 1 ? "Invite sent." : `${n} invites sent.`}${skipped > 0 ? ` ${skipped} ${skipped === 1 ? "wasn't" : "weren't"} invited because circles stay in one age group.` : ""}`
    );
  };

  return (
    <Sheet visible onClose={onClose}>
      <Text className="text-lg font-bold text-gray-900 dark:text-white mb-1">Invite people</Text>
      <Text className="text-[14px] text-gray-500 dark:text-gray-400 mb-3">
        {room === 1 ? "One more person can join." : `Up to ${room} more people can join.`}
      </Text>
      <ScrollView automaticallyAdjustKeyboardInsets style={{ maxHeight: 360 }}>
        {people.length === 0 ? (
          <Text className="text-[14px] text-gray-500 dark:text-gray-400 py-3">
            {circle.kind === "led" ? "Everyone from your church page and your friends are already in or invited." : "All your friends are already in or invited."}
          </Text>
        ) : (
          people.map((p) => {
            const on = picked.includes(p.user_id);
            const full = !on && picked.length >= room;
            return (
              <Pressable
                key={p.user_id}
                onPress={() => setPicked((x) => (on ? x.filter((y) => y !== p.user_id) : full ? x : [...x, p.user_id]))}
                disabled={full}
                accessibilityRole="checkbox"
                aria-checked={on}
                className={`flex-row items-center py-2.5 active:opacity-70 ${full ? "opacity-50" : ""}`}
              >
                <Avatar person={p} size={32} />
                <Text className="flex-1 ml-3 text-[15px] text-gray-900 dark:text-white" numberOfLines={1}>
                  {p.display_name || `@${p.username}`}
                </Text>
                <Ionicons name={on ? "checkmark-circle" : "ellipse-outline"} size={22} color={on ? BLUE : "#C4C9D1"} />
              </Pressable>
            );
          })
        )}
      </ScrollView>
      <Notice text={error} />
      <Notice text={done} tone="ok" />
      <Pressable
        onPress={send}
        disabled={busy || picked.length === 0}
        accessibilityRole="button"
        className={`items-center justify-center rounded-xl py-3.5 mt-4 active:opacity-80 ${picked.length === 0 ? "opacity-50" : ""}`}
        style={{ backgroundColor: BLUE }}
      >
        {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-[15px] font-semibold text-white">Send invites</Text>}
      </Pressable>
    </Sheet>
  );
}

function LeaveRow({ circle, endsIt }: { circle: CircleSummary; endsIt?: boolean }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const leave = async () => {
    setBusy(true);
    const problem = await leaveCircle(circle.id);
    setBusy(false);
    if (problem) setError(problem);
    else {
      setConfirm(false);
      router.replace("/circles");
    }
  };
  return (
    <>
      <View className="mt-4">
        <SettingsGroup>
          <SettingRow label={endsIt ? "End this circle" : "Leave circle"} tone="danger" onPress={() => setConfirm(true)} />
        </SettingsGroup>
      </View>
      <Sheet visible={confirm} onClose={() => setConfirm(false)}>
        <Text className="text-lg font-bold text-gray-900 dark:text-white mb-2">{endsIt ? `End ${circle.name}?` : `Leave ${circle.name}?`}</Text>
        <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mb-4">
          {endsIt
            ? "You lead it, so leaving ends it for everyone, and everything shared in it is deleted."
            : "What you shared in it is removed when you leave. You can be invited again later."}
        </Text>
        <Notice text={error} />
        <Pressable
          onPress={leave}
          disabled={busy}
          accessibilityRole="button"
          className="items-center justify-center rounded-xl py-3.5 mt-2 bg-red-600 active:opacity-80"
        >
          {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-[15px] font-semibold text-white">{endsIt ? "End circle" : "Leave"}</Text>}
        </Pressable>
        <Pressable onPress={() => setConfirm(false)} accessibilityRole="button" className="items-center py-3.5 active:opacity-60">
          <Text className="text-[15px] font-semibold text-gray-500 dark:text-gray-400">Cancel</Text>
        </Pressable>
      </Sheet>
    </>
  );
}
