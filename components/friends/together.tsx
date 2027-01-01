/**
 * Studying a guided study with friends: the "Do this with a friend" button and invite sheet,
 * the "Studying with" card (progress, encouragement, prayer requests), and friends' shared
 * answers under each question.
 */
import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";

import { serifFont } from "../../constants/fonts";
import { useAccount } from "../../lib/auth/account";
import {
  addPrayer,
  inviteToGroup,
  leaveGroup,
  loadGroup,
  prayFor,
  refreshSocial,
  sendNudge,
  shareAnswer,
  startGroup,
  updatePrayer,
  useSocial,
  type GroupDetail,
  type GroupMember,
} from "../../lib/friends";
import { daysDue, planUnit, isWeeklyPlan, type StudyPlan } from "../../lib/plans";
import { localDateString } from "../../lib/date";
import { shareText, webAppUrl } from "../../lib/share";
import { isAccountsConfigured } from "../../lib/supabase";
import { groupInviteMessage, groupJoinPath, memberProgressLabel, paceLabel, NUDGE_KINDS, NUDGES, personShort, timeAgo, type NudgeKind, type Person } from "../../lib/together";
import { useAppStore } from "../../store/useAppStore";
import { Avatar, BLUE, EARTH, Notice, PersonSheet, PillButton, Sheet } from "./ui";

const MAX_GROUP = 12;

function useGroup(planId: string) {
  const ref = useSocial((s) => s.groups[planId]);
  const detail = useSocial((s) => (ref ? s.details[ref.id] : undefined));
  return { ref, detail };
}

/** On a study's page: start studying it with friends, or see the group you're in. */
export function TogetherCard({ plan }: { plan: StudyPlan }) {
  const user = useAccount((s) => s.user);
  const { ref, detail } = useGroup(plan.id);
  const [inviting, setInviting] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (ref) void loadGroup(ref.id);
    }, [ref])
  );

  if (!isAccountsConfigured) return null;

  const others = detail?.members.filter((m) => !m.is_me && m.status === "joined") ?? [];
  if (!ref || (detail && others.length === 0 && detail.members.every((m) => m.is_me || m.status !== "invited"))) {
    // No group yet, or a group nobody else has joined or been invited to.
    return (
      <>
        <Pressable
          onPress={() => setInviting(true)}
          accessibilityRole="button"
          className="flex-row items-center justify-center rounded-2xl py-3 mt-2.5 border border-brand-blue/25 active:opacity-70"
        >
          <Ionicons name="people-outline" size={16} color={BLUE} />
          <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300 ml-1.5">{isWeeklyPlan(plan) ? "Invite someone (optional)" : "Do this with a friend"}</Text>
        </Pressable>
        <InviteSheet plan={plan} visible={inviting} onClose={() => setInviting(false)} signedIn={!!user} />
      </>
    );
  }

  return (
    <View className="rounded-3xl border border-gray-100 dark:border-gray-800 px-4 pt-4 pb-3 mt-5">
      <View className="flex-row items-center mb-1">
        <Ionicons name="people" size={16} color={EARTH} />
        <Text className="text-[15px] font-bold text-gray-900 dark:text-white ml-2 flex-1">
          {plan.kind === "reading" ? "Reading together" : "Studying together"}
        </Text>
        <Pressable onPress={() => setInviting(true)} hitSlop={8} accessibilityRole="button" className="active:opacity-60">
          <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300">Invite</Text>
        </Pressable>
      </View>
      {!detail ? (
        <ActivityIndicator color={BLUE} style={{ paddingVertical: 16 }} />
      ) : (
        <>
          <Members detail={detail} total={plan.days.length} unit={planUnit(plan)} due={daysDue(plan, localDateString())} />
          <Prayers detail={detail} />
          <LeaveGroup groupId={detail.id} />
        </>
      )}
      <InviteSheet plan={plan} visible={inviting} onClose={() => setInviting(false)} signedIn={!!user} />
    </View>
  );
}

function Members({ detail, total, unit, due }: { detail: GroupDetail; total: number; unit: "day" | "week"; due: number | null }) {
  const [nudgeFor, setNudgeFor] = useState<GroupMember | null>(null);
  const [menuFor, setMenuFor] = useState<GroupMember | null>(null);
  const ordered = [...detail.members].sort((a, b) => Number(b.is_me) - Number(a.is_me) || b.done_days.length - a.done_days.length);

  return (
    <View className="mt-2">
      {ordered.map((m) => {
        const done = m.done_days.length;
        return (
          <View key={m.user_id} className="flex-row items-center py-2" style={{ gap: 10 }}>
            <Avatar person={m} size={34} />
            <View className="flex-1">
              <Text className="text-[15px] font-semibold text-gray-900 dark:text-white" numberOfLines={1}>
                {m.is_me ? "You" : personShort(m)}
              </Text>
              <Text className="text-xs text-gray-500 dark:text-gray-400">
                {m.status === "invited"
                  ? "Invited"
                  : [memberProgressLabel(m.done_days, m.total_days ?? total, unit), due !== null ? paceLabel(m.done_days, due) : null]
                      .filter(Boolean)
                      .join(" · ")}
              </Text>
              {m.status === "joined" && (
                <View className="h-1 rounded-full bg-gray-100 dark:bg-gray-800 mt-1.5 overflow-hidden">
                  <View className="h-1 rounded-full" style={{ width: `${Math.min(100, (done / total) * 100)}%`, backgroundColor: m.is_me ? BLUE : EARTH }} />
                </View>
              )}
            </View>
            {!m.is_me && m.status === "joined" && (
              <PillButton
                label={detail.nudges_sent_today.includes(m.user_id) ? "Sent" : "Encourage"}
                disabled={detail.nudges_sent_today.includes(m.user_id)}
                onPress={() => setNudgeFor(m)}
                accessibilityLabel={`Encourage ${personShort(m)}`}
              />
            )}
            {!m.is_me && (
              <Pressable onPress={() => setMenuFor(m)} hitSlop={10} accessibilityRole="button" accessibilityLabel="More: block or report" className="p-1 active:opacity-60">
                <Ionicons name="ellipsis-horizontal" size={17} color="#9CA3AF" />
              </Pressable>
            )}
          </View>
        );
      })}
      <NudgeSheet groupId={detail.id} member={nudgeFor} onClose={() => setNudgeFor(null)} />
      <PersonSheet person={menuFor} isFriend={!!menuFor?.is_friend} onClose={() => setMenuFor(null)} />
    </View>
  );
}

function NudgeSheet({ groupId, member, onClose }: { groupId: string; member: GroupMember | null; onClose: () => void }) {
  const [busy, setBusy] = useState<NudgeKind | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!member) return null;
  const send = async (kind: NudgeKind) => {
    setBusy(kind);
    const r = await sendNudge(groupId, member.user_id, kind);
    setBusy(null);
    if (r.error) setError(r.error);
    else {
      useAppStore.getState().noteNudgeSent();
      onClose();
    }
  };
  return (
    <Sheet visible onClose={onClose}>
      <Text className="text-lg font-bold text-gray-900 dark:text-white">Encourage {personShort(member)}</Text>
      <Text className="text-sm text-gray-500 dark:text-gray-400 mt-1 mb-3">They&apos;ll see it next time they open Omeora. One a day.</Text>
      {NUDGE_KINDS.map((k) => (
        <Pressable
          key={k}
          onPress={() => send(k)}
          disabled={!!busy}
          accessibilityRole="button"
          className="flex-row items-center rounded-2xl bg-gray-50 dark:bg-gray-800 px-4 py-3.5 mb-2 active:opacity-70"
        >
          <Ionicons name={NUDGES[k].icon as never} size={18} color={EARTH} />
          <Text className="flex-1 text-base text-gray-900 dark:text-white ml-3">{NUDGES[k].button}</Text>
          {busy === k && <ActivityIndicator color={BLUE} />}
        </Pressable>
      ))}
      <Notice text={error} />
    </Sheet>
  );
}

function Prayers({ detail }: { detail: GroupDetail }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [reportFor, setReportFor] = useState<{ person: Person; content: string } | null>(null);
  const member = (id: string) => detail.members.find((m) => m.user_id === id);

  const run = async (key: string, work: () => Promise<{ error: string | null }>) => {
    setBusy(key);
    setError(null);
    const r = await work();
    setBusy(null);
    if (r.error) setError(r.error);
    return !r.error;
  };

  return (
    <View className="border-t border-gray-100 dark:border-gray-800 mt-2 pt-3">
      <View className="flex-row items-center mb-1">
        <Text className="text-xs font-semibold uppercase tracking-wide text-brand-earth flex-1">Prayer requests</Text>
        {!adding && (
          <Pressable onPress={() => setAdding(true)} hitSlop={8} accessibilityRole="button" className="active:opacity-60">
            <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300">Add</Text>
          </Pressable>
        )}
      </View>

      {adding && (
        <View className="mt-2 mb-1">
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="What can your group pray about?"
            placeholderTextColor="#9CA3AF"
            multiline
            maxLength={500}
            autoFocus
            style={{ minHeight: 64 }}
            className="rounded-xl border border-gray-200 dark:border-gray-700 px-3 py-2.5 text-[15px] leading-6 text-gray-900 dark:text-gray-100"
            accessibilityLabel="Prayer request"
          />
          <Text className="text-xs text-gray-400 dark:text-gray-400 mt-1">Only people in this study see it.</Text>
          <View className="flex-row justify-end mt-2" style={{ gap: 8 }}>
            <PillButton label="Cancel" onPress={() => { setAdding(false); setText(""); }} />
            <PillButton
              label="Share"
              primary
              busy={busy === "add"}
              disabled={!text.trim()}
              onPress={async () => {
                if (await run("add", () => addPrayer(detail.id, text.trim()))) {
                  setText("");
                  setAdding(false);
                }
              }}
            />
          </View>
        </View>
      )}

      {detail.prayers.length === 0 && !adding ? (
        <Text className="text-sm text-gray-500 dark:text-gray-400 py-1.5">Share something your group can pray about this week.</Text>
      ) : (
        detail.prayers.map((p) => {
          const who = member(p.user_id);
          const mine = !!who?.is_me;
          return (
            <View key={p.id} className="py-2.5">
              <Text className="text-xs text-gray-500 dark:text-gray-400">
                {mine ? "You" : who ? personShort(who) : "Someone"} · {timeAgo(p.created_at)}
                {p.answered_at ? "  ·  Answered" : ""}
              </Text>
              <Text style={{ fontFamily: serifFont }} className={`text-[15px] leading-6 mt-0.5 ${p.answered_at ? "text-gray-500 dark:text-gray-400" : "text-gray-900 dark:text-gray-100"}`}>
                {p.text}
              </Text>
              <View className="flex-row items-center mt-1.5" style={{ gap: 14 }}>
                {!mine && (
                  <Pressable
                    onPress={() => run(p.id, () => prayFor(detail.id, p.id, !p.i_prayed))}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityState={{ selected: p.i_prayed }}
                    className="flex-row items-center active:opacity-60"
                  >
                    <Ionicons name={p.i_prayed ? "heart" : "heart-outline"} size={14} color={EARTH} />
                    <Text className="text-xs font-semibold text-brand-earth ml-1">{p.i_prayed ? "Prayed" : "I prayed"}</Text>
                  </Pressable>
                )}
                {p.prayed > 0 && (
                  <Text className="text-xs text-gray-400 dark:text-gray-400">{p.prayed === 1 ? "1 praying" : `${p.prayed} praying`}</Text>
                )}
                {mine ? (
                  <>
                    <Pressable onPress={() => run(p.id, () => updatePrayer(detail.id, p.id, p.answered_at ? "unanswered" : "answered"))} hitSlop={6} className="active:opacity-60">
                      <Text className="text-xs font-semibold text-brand-blue dark:text-blue-300">{p.answered_at ? "Not answered yet" : "Mark answered"}</Text>
                    </Pressable>
                    <Pressable onPress={() => run(p.id, () => updatePrayer(detail.id, p.id, "delete"))} hitSlop={6} className="active:opacity-60">
                      <Text className="text-xs text-gray-400 dark:text-gray-400">Delete</Text>
                    </Pressable>
                  </>
                ) : (
                  who && (
                    <Pressable onPress={() => setReportFor({ person: who, content: p.text })} hitSlop={6} className="active:opacity-60">
                      <Text className="text-xs text-gray-400 dark:text-gray-400">Report</Text>
                    </Pressable>
                  )
                )}
                {busy === p.id && <ActivityIndicator size="small" color={BLUE} />}
              </View>
            </View>
          );
        })
      )}
      <Notice text={error} />
      <PersonSheet
        person={reportFor?.person ?? null}
        report={reportFor ? { context: "prayer", content: reportFor.content } : undefined}
        onClose={() => setReportFor(null)}
      />
    </View>
  );
}

function LeaveGroup({ groupId }: { groupId: string }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <Pressable onPress={() => setConfirm(true)} className="items-center pt-3 pb-1 active:opacity-60">
        <Text className="text-xs text-gray-400 dark:text-gray-400">Leave this group</Text>
      </Pressable>
      <Sheet visible={confirm} onClose={() => setConfirm(false)}>
        <Text className="text-lg font-bold text-gray-900 dark:text-white">Leave this group?</Text>
        <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mt-2">
          Your progress on the study stays yours. The answers and prayer requests you shared with the group are removed.
        </Text>
        <Notice text={error} />
        <View className="flex-row mt-5" style={{ gap: 10 }}>
          <Pressable onPress={() => setConfirm(false)} className="flex-1 items-center rounded-2xl py-3 bg-gray-100 dark:bg-gray-800 active:opacity-70">
            <Text className="text-[15px] font-semibold text-gray-800 dark:text-gray-100">Stay</Text>
          </Pressable>
          <Pressable
            onPress={async () => {
              setBusy(true);
              const problem = await leaveGroup(groupId);
              setBusy(false);
              if (problem) setError(problem);
              else setConfirm(false);
            }}
            className="flex-1 items-center rounded-2xl py-3 bg-red-600 active:opacity-80"
          >
            {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-[15px] font-semibold text-white">Leave</Text>}
          </Pressable>
        </View>
      </Sheet>
    </>
  );
}

function InviteSheet({ plan, visible, onClose, signedIn }: { plan: StudyPlan; visible: boolean; onClose: () => void; signedIn: boolean }) {
  const router = useRouter();
  const social = useSocial((s) => s.social);
  const { detail } = useGroup(plan.id);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState<"invite" | "link" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    if (visible && signedIn && !social) void refreshSocial();
    if (!visible) {
      setPicked([]);
      setError(null);
      setDone(null);
    }
  }, [visible, signedIn, social]);

  const inGroup = useMemo(() => new Set(detail?.members.map((m) => m.user_id) ?? []), [detail]);
  const room = MAX_GROUP - inGroup.size;
  const friends = (social?.friends ?? []).filter((f) => !inGroup.has(f.user_id));

  const go = (path: "/sign-in" | "/friends" | "/friends/username") => {
    onClose();
    router.push(path);
  };

  const sendInvites = async () => {
    setBusy("invite");
    setError(null);
    const g = await startGroup(plan.id);
    if (g.error !== null) {
      setBusy(null);
      setError(g.error);
      return;
    }
    const r = await inviteToGroup(g.data.id, picked);
    await loadGroup(g.data.id);
    setBusy(null);
    if (r.error) setError(r.error);
    else {
      setPicked([]);
      setDone(picked.length === 1 ? "Invite sent. They'll see it in Friends." : "Invites sent. They'll see them in Friends.");
    }
  };

  const shareLink = async () => {
    setBusy("link");
    setError(null);
    const g = await startGroup(plan.id);
    if (g.error !== null) {
      setBusy(null);
      setError(g.error);
      return;
    }
    const result = await shareText(groupInviteMessage(plan.title, webAppUrl(groupJoinPath(g.data.invite_code)), planUnit(plan)));
    setBusy(null);
    if (result === "copied") setDone("Link copied. Paste it in a text to anyone.");
    else if (result === "failed") setError("Couldn't share the link just now.");
  };

  let body: React.ReactNode;
  if (!signedIn) {
    body = (
      <>
        <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mt-2">
          Sign in to invite friends, see each other&apos;s progress and share what you&apos;re learning.
        </Text>
        <Primary label="Sign in" onPress={() => go("/sign-in")} />
      </>
    );
  } else if (!social) {
    body = <ActivityIndicator color={BLUE} style={{ paddingVertical: 20 }} />;
  } else if (!social.profile) {
    body = (
      <>
        <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mt-2">
          Choose a username first, so friends can find you and see who invited them.
        </Text>
        <Primary label="Choose a username" onPress={() => go("/friends/username")} />
      </>
    );
  } else {
    body = (
      <>
        <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mt-1 mb-3">
          Read the same passage each {planUnit(plan)}, see each other&apos;s progress, and share answers and prayer requests if you want to.
        </Text>
        {friends.length === 0 ? (
          <View className="rounded-2xl bg-gray-50 dark:bg-gray-800 px-4 py-4">
            <Text className="text-[15px] text-gray-700 dark:text-gray-200">
              {social.friends.length ? "All your friends are already in this study." : "Add friends by username to invite them here."}
            </Text>
            {!social.friends.length && (
              <Pressable onPress={() => go("/friends")} className="mt-2 active:opacity-60">
                <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300">Find friends</Text>
              </Pressable>
            )}
          </View>
        ) : (
          friends.map((f) => {
            const on = picked.includes(f.user_id);
            return (
              <Pressable
                key={f.user_id}
                onPress={() =>
                  setPicked((p) => (on ? p.filter((x) => x !== f.user_id) : p.length < room ? [...p, f.user_id] : p))
                }
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                className="flex-row items-center py-2 active:opacity-70"
                style={{ gap: 10 }}
              >
                <Avatar person={f} size={36} />
                <Text className="flex-1 text-base text-gray-900 dark:text-white" numberOfLines={1}>{personShort(f)}</Text>
                <Ionicons name={on ? "checkbox" : "square-outline"} size={22} color={on ? BLUE : "#9CA3AF"} />
              </Pressable>
            );
          })
        )}
        {friends.length > 0 && (
          <Primary
            label={picked.length > 1 ? `Invite ${picked.length} friends` : "Send invite"}
            disabled={!picked.length}
            busy={busy === "invite"}
            onPress={sendInvites}
          />
        )}
        <Pressable
          onPress={shareLink}
          disabled={!!busy}
          accessibilityRole="button"
          className="flex-row items-center justify-center py-3.5 mt-1 active:opacity-60"
        >
          {busy === "link" ? (
            <ActivityIndicator color={BLUE} />
          ) : (
            <>
              <Ionicons name="chatbubble-outline" size={15} color={BLUE} />
              <Text className="text-[15px] font-semibold text-brand-blue dark:text-blue-300 ml-1.5">Text a link instead</Text>
            </>
          )}
        </Pressable>
        <Notice text={done} tone="ok" />
        <Notice text={error} />
      </>
    );
  }

  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text className="text-lg font-bold text-gray-900 dark:text-white">Do {plan.title} together</Text>
      {body}
    </Sheet>
  );
}

function Primary({ label, onPress, disabled, busy }: { label: string; onPress: () => void; disabled?: boolean; busy?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      className={`items-center justify-center rounded-2xl mt-4 active:opacity-80 ${disabled ? "opacity-50" : ""}`}
      style={{ height: 50, backgroundColor: BLUE }}
    >
      {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-base font-semibold text-white">{label}</Text>}
    </Pressable>
  );
}

/**
 * Under one question, when you're studying with others: a switch to share your answer with the
 * group, and what others shared. Answers stay private unless you share them.
 */
export function GroupAnswers({ planId, day, question, answerId, snapshotOnly = false }: { planId: string; day: number; question: number; answerId: string; snapshotOnly?: boolean }) {
  const { detail } = useGroup(planId);
  const saved = useAppStore((s) => s.planAnswers[answerId]?.text ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reportFor, setReportFor] = useState<{ person: Person; content: string } | null>(null);

  const me = detail?.members.find((m) => m.is_me);
  const here = detail?.answers.filter((a) => a.day === day && a.question === question) ?? [];
  const mine = here.find((a) => a.user_id === me?.user_id);
  const theirs = here.filter((a) => a.user_id !== me?.user_id);
  const othersJoined = !!detail?.members.some((m) => !m.is_me && m.status === "joined");

  // Daily-plan sharing follows edits as before. Sensitive weekly notes require an explicit
  // share/update or stop-sharing action; never publish edits or clear a shared copy on hydration.
  useEffect(() => {
    if (snapshotOnly || !detail || !mine || saved.trim() === mine.text) return;
    const timer = setTimeout(() => void shareAnswer(detail.id, day, question, saved.trim()), 1500);
    return () => clearTimeout(timer);
  }, [detail, mine, saved, day, question, snapshotOnly]);

  if (!detail || !me || (!othersJoined && !mine)) return null;

  const publish = async (text: string) => {
    setBusy(true);
    setError(null);
    const r = await shareAnswer(detail.id, day, question, text);
    setBusy(false);
    if (r.error) setError(r.error);
  };

  return (
    <View className="mt-2">
      {(!!saved.trim() || !!mine) && (
        <Pressable onPress={() => void publish(mine ? "" : saved.trim())} disabled={busy} accessibilityRole="switch" accessibilityState={{ checked: !!mine }} className="flex-row items-center self-start active:opacity-60">
          {busy ? (
            <ActivityIndicator size="small" color={BLUE} />
          ) : (
            <Ionicons name={mine ? "people" : "people-outline"} size={13} color={mine ? EARTH : "#9CA3AF"} />
          )}
          <Text className={`text-xs font-semibold ml-1 ${mine ? "text-brand-earth" : "text-gray-500 dark:text-gray-400"}`}>
            {mine ? "Shared with your group · Stop sharing" : "Share with your group"}
          </Text>
        </Pressable>
      )}
      {snapshotOnly && mine && !!saved.trim() && mine.text !== saved.trim() && (
        <Pressable onPress={() => void publish(saved.trim())} disabled={busy} accessibilityRole="button" className="min-h-[44px] self-start justify-center active:opacity-60">
          <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300">Update shared answer</Text>
        </Pressable>
      )}
      <Notice text={error} />
      {theirs.map((a) => {
        const who = detail.members.find((m) => m.user_id === a.user_id);
        if (!who) return null;
        return (
          <View key={a.user_id} className="rounded-lg bg-brand-earth/10 px-3 py-2.5 mt-2">
            <View className="flex-row items-center">
              <Text className="text-xs font-semibold text-gray-700 dark:text-gray-200 flex-1">{personShort(who)}</Text>
              <Pressable onPress={() => setReportFor({ person: who, content: a.text })} hitSlop={8} accessibilityLabel="Report this answer" className="active:opacity-60">
                <Ionicons name="ellipsis-horizontal" size={14} color="#9CA3AF" />
              </Pressable>
            </View>
            <Text style={{ fontFamily: serifFont }} className="text-[15px] leading-6 text-gray-800 dark:text-gray-100 mt-0.5">{a.text}</Text>
          </View>
        );
      })}
      <PersonSheet
        person={reportFor?.person ?? null}
        isFriend={!!detail.members.find((m) => m.user_id === reportFor?.person.user_id)?.is_friend}
        report={reportFor ? { context: "answer", content: reportFor.content } : undefined}
        onClose={() => setReportFor(null)}
      />
    </View>
  );
}

/** Whether you're studying this with anyone, for the line under "Reflect". */
export function useStudyingTogether(planId: string): boolean {
  const { detail } = useGroup(planId);
  return !!detail?.members.some((m) => !m.is_me && m.status === "joined");
}
