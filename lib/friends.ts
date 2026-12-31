/**
 * Friends and studying together: the calls to supabase/study-together.sql, a small store the
 * screens share, and the watcher that keeps your group progress and (if you turned it on) your
 * friends' activity up to date as you use the app.
 */
import { create } from "zustand";

import { useAppStore } from "../store/useAppStore";
import { localDateString } from "./date";
import { journeyCounts, sharedJourney, type SharedJourney } from "./journey";
import { getPlan, isWeeklyPlan } from "./plans";
import { getSupabase } from "./supabase";
import { blockedWordError } from "./word-filter";
import {
  highlightChanges,
  memoryChanges,
  planChanges,
  progressDays,
  type ActivityChange,
  type ActivityKind,
  type NudgeKind,
  type Person,
  type ReportReason,
} from "./together";

export interface MyProfile {
  username: string;
  display_name: string | null;
  share_activity: boolean;
  avatar?: string | null;
}

export interface GroupInvite {
  group_id: string;
  plan_id: string;
  sent_at: string;
  from: Person | null;
}

export interface Nudge {
  id: number;
  group_id: string;
  plan_id: string;
  kind: NudgeKind;
  created_at: string;
  from: Person | null;
}

export interface Social {
  profile: MyProfile | null;
  friends: (Person & { since: string })[];
  incoming: (Person & { sent_at: string })[];
  outgoing: (Person & { sent_at: string })[];
  blocked: { user_id: string; username: string }[];
  group_invites: GroupInvite[];
  nudges: Nudge[];
}

export interface GroupRef {
  id: string;
  plan_id: string;
  invite_code: string;
}

export interface GroupMember extends Person {
  status: "invited" | "joined";
  done_days: number[];
  total_days: number | null;
  progress_at: string | null;
  is_me: boolean;
  is_friend: boolean;
}

export interface GroupAnswer {
  user_id: string;
  day: number;
  question: number;
  text: string;
  updated_at: string;
}

export interface GroupPrayer {
  id: string;
  user_id: string;
  text: string;
  created_at: string;
  answered_at: string | null;
  prayed: number;
  i_prayed: boolean;
}

export interface GroupDetail extends GroupRef {
  members: GroupMember[];
  answers: GroupAnswer[];
  prayers: GroupPrayer[];
  nudges_sent_today: string[];
}

/** One person's profile as you may see it (supabase/profile-view.sql). */
export interface PersonProfile extends Person {
  relation: "self" | "friend" | "sent" | "received" | "none";
  /** Friends and you only: whether they share their activity. */
  sharing?: boolean;
  /** Only when they share: a few counts (never prayers) and their recent shared activity. */
  journey?: SharedJourney | null;
  activity?: Pick<FeedItem, "kind" | "ref" | "color" | "created_at">[];
}

export interface FeedItem {
  id: number;
  user_id: string;
  username: string;
  display_name: string | null;
  avatar?: string | null;
  kind: ActivityKind;
  ref: string;
  color: string | null;
  created_at: string;
}

export type FindResult = { user_id: string; username: string; relation: "none" | "sent" | "received" | "friend" };

interface SocialState {
  /** Null until loaded (or when signed out). */
  social: Social | null;
  /** Your groups, by study id. */
  groups: Record<string, GroupRef>;
  /** Group details by group id, as last loaded. */
  details: Record<string, GroupDetail>;
  loadedFor: string | null;
}

export const useSocial = create<SocialState>(() => ({ social: null, groups: {}, details: {}, loadedFor: null }));

/** What to show when a call fails: the server's own words for rules it checks, else a general line. */
export function friendlyError(error: { code?: string; message?: string } | null | undefined): string {
  if (!error) return "";
  if (error.code === "22023" && error.message) return error.message;
  if (error.code === "28000") return "Sign in to use friends.";
  if (error.code === "42501") return error.message || "You can't do that.";
  return "That didn't go through. Check your connection and try again.";
}

export type Result<T> = { data: T; error: null } | { data: null; error: string };

export async function call<T>(fn: string, args?: Record<string, unknown>): Promise<Result<T>> {
  const blocked = blockedWordError(fn, args);
  if (blocked) return { data: null, error: blocked };
  const supabase = getSupabase();
  if (!supabase) return { data: null, error: "Sign in to use friends." };
  const { data, error } = await supabase.rpc(fn, args);
  if (error) return { data: null, error: friendlyError(error) };
  return { data: data as T, error: null };
}

let currentUser: string | null = null;
const userListeners: ((userId: string | null) => void)[] = [];

/** Lets the church, circle and account stores clear and reload when someone signs in or out. */
export function onSocialUser(fn: (userId: string | null) => void) {
  userListeners.push(fn);
}

/** Called by the account code on sign-in and sign-out. */
export function setSocialUser(userId: string | null) {
  if (userId === currentUser) return;
  currentUser = userId;
  for (const fn of userListeners) fn(userId);
  useSocial.setState({ social: null, groups: {}, details: {}, loadedFor: null });
  if (userId) void refreshSocial();
}

/** Reloads friends, requests, invites and nudges, and which studies you're doing with others. */
export async function refreshSocial(): Promise<string | null> {
  if (!currentUser) return "Sign in to use friends.";
  const user = currentUser;
  const [social, groups] = await Promise.all([call<Social>("my_social"), call<GroupRef[]>("my_groups")]);
  if (user !== currentUser) return null;
  if (social.error) return social.error;
  const byPlan: Record<string, GroupRef> = {};
  for (const g of groups.data ?? []) byPlan[g.plan_id] = g;
  useSocial.setState({ social: social.data, groups: byPlan, loadedFor: user });
  void publishJourney();
  return null;
}

/** People waiting on you: friend requests and study invites. */
export function pendingCount(social: Social | null): number {
  return social ? social.incoming.length + social.group_invites.length : 0;
}

// ---- 1. Friends -------------------------------------------------------------------------------

export async function saveUsername(username: string, displayName: string) {
  const r = await call<MyProfile>("set_username", { p_username: username, p_display_name: displayName });
  if (!r.error) await refreshSocial();
  return r.error;
}

/** Which of these usernames someone else already has (yours doesn't count). Up to 12 at once. */
export async function takenUsernames(names: string[]) {
  return call<string[]>("usernames_taken", { p_names: names.slice(0, 12) });
}

export async function findPeople(query: string) {
  return call<FindResult[]>("find_people", { p_query: query });
}

async function act(fn: string, args: Record<string, unknown>): Promise<string | null> {
  const r = await call<unknown>(fn, args);
  if (!r.error) await refreshSocial();
  return r.error;
}

export const sendFriendRequest = (userId: string) => act("send_friend_request", { p_user: userId });
export const answerFriendRequest = (userId: string, accept: boolean) =>
  act("answer_friend_request", { p_user: userId, p_accept: accept });
export const removeFriend = (userId: string) => act("remove_friend", { p_user: userId });
export const blockUser = (userId: string) => act("block_user", { p_user: userId });
export const unblockUser = (userId: string) => act("unblock_user", { p_user: userId });

export async function reportUser(
  userId: string,
  reason: ReportReason,
  note: string,
  context: "profile" | "answer" | "prayer" | "checkin" = "profile",
  content: string | null = null
) {
  const r = await call<unknown>("report_user", {
    p_user: userId,
    p_reason: reason,
    p_context: context,
    p_content: content,
    p_note: note,
  });
  return r.error;
}

// ---- 2. Study groups --------------------------------------------------------------------------

/** Your group for a study, made if needed, with your current progress in it. */
export async function startGroup(planId: string) {
  const total = getPlan(planId)?.days.length ?? 1;
  const r = await call<GroupRef>("start_study_group", { p_plan: planId, p_total: total });
  if (r.data) {
    useSocial.setState((s) => ({ groups: { ...s.groups, [planId]: r.data! } }));
    await pushProgress(planId);
  }
  return r;
}

export async function inviteToGroup(groupId: string, userIds: string[]) {
  return call<number>("invite_to_group", { p_group: groupId, p_users: userIds });
}

export async function answerGroupInvite(groupId: string, accept: boolean) {
  const r = await call<unknown>("answer_group_invite", { p_group: groupId, p_accept: accept });
  if (!r.error) await refreshSocial();
  return r.error;
}

export async function joinGroupByCode(code: string) {
  const r = await call<{ id: string; plan_id: string }>("join_group_by_code", { p_code: code });
  if (r.data) {
    await refreshSocial();
    await pushProgress(r.data.plan_id);
  }
  return r;
}

export async function leaveGroup(groupId: string) {
  const r = await call<unknown>("leave_group", { p_group: groupId });
  if (!r.error) {
    useSocial.setState((s) => {
      const details = { ...s.details };
      delete details[groupId];
      return { details };
    });
    await refreshSocial();
  }
  return r.error;
}

// ---- 3. Inside a group ------------------------------------------------------------------------

export async function loadGroup(groupId: string) {
  const r = await call<GroupDetail>("group_detail", { p_group: groupId });
  if (r.data) useSocial.setState((s) => ({ details: { ...s.details, [groupId]: r.data! } }));
  return r.error;
}

async function inGroup(groupId: string, fn: string, args: Record<string, unknown>) {
  const r = await call<unknown>(fn, args);
  if (!r.error) await loadGroup(groupId);
  return r;
}

/** Shares (or, with empty text, un-shares) one of your answers with the group. */
export const shareAnswer = (groupId: string, day: number, question: number, text: string) =>
  inGroup(groupId, "share_group_answer", { p_group: groupId, p_day: day, p_question: question, p_text: text });
export const sendNudge = (groupId: string, to: string, kind: NudgeKind) =>
  inGroup(groupId, "send_nudge", { p_group: groupId, p_to: to, p_kind: kind });
export const addPrayer = (groupId: string, text: string) =>
  inGroup(groupId, "add_group_prayer", { p_group: groupId, p_text: text });
export const updatePrayer = (groupId: string, id: string, action: "answered" | "unanswered" | "delete") =>
  inGroup(groupId, "update_group_prayer", { p_id: id, p_action: action });
export const prayFor = (groupId: string, id: string, prayed: boolean) =>
  inGroup(groupId, "pray_for", { p_id: id, p_prayed: prayed });

export async function markNudgesSeen(ids: number[]) {
  if (!ids.length) return;
  await call<unknown>("mark_nudges_seen", { p_ids: ids });
}

/** Sends your progress on a study to your group for it, if you have one. */
export async function pushProgress(planId: string) {
  const group = useSocial.getState().groups[planId];
  const plan = getPlan(planId);
  if (!group || !plan) return;
  const days = progressDays(useAppStore.getState().planProgress[planId]);
  await call<unknown>("set_group_progress", { p_group: group.id, p_days: days, p_total: plan.days.length });
}

// ---- 4. Friends' activity ---------------------------------------------------------------------

export async function setShareActivity(on: boolean) {
  const r = await call<unknown>("set_share_activity", { p_on: on });
  if (!r.error) {
    lastJourney = "";
    await refreshSocial();
    void publishJourney();
  }
  return r.error;
}

export async function loadFeed(before?: string) {
  return call<FeedItem[]>("friend_feed", { p_before: before ?? null });
}

/** A person's profile: just who they are, unless you're friends and they share. Null when hidden. */
export async function loadPerson(userId: string) {
  return call<PersonProfile | null>("person_profile", { p_user: userId });
}

let lastJourney = "";

/** Keeps your journey counts on your profile for friends, while you share your activity. */
export async function publishJourney() {
  if (!currentUser || !useSocial.getState().social?.profile?.share_activity) return;
  const j = sharedJourney(journeyCounts(useAppStore.getState(), localDateString()));
  const key = `${currentUser}:${j.verses}:${j.studies}:${j.readStreak}`;
  if (key === lastJourney) return;
  lastJourney = key;
  const r = await call<unknown>("set_journey", { p_verses: j.verses, p_studies: j.studies, p_streak: j.readStreak });
  if (r.error) lastJourney = "";
}

async function postChange(change: ActivityChange) {
  if (change.remove) await call<unknown>("delete_activity", { p_kind: change.kind, p_ref: change.ref });
  else await call<unknown>("post_activity", { p_kind: change.kind, p_ref: change.ref, p_color: change.color ?? null });
}

let watching = false;

/**
 * Watches the app's own saves: study progress goes to your groups, and (only when "Share my
 * activity" is on) new highlights, study days and memory verses go to friends' activity.
 * Never notes, answers or journal entries. Call once.
 */
export function startTogetherWatch() {
  if (watching) return;
  watching = true;
  useAppStore.subscribe((state, prev) => {
    if (!currentUser || useSocial.getState().loadedFor !== currentUser) return;
    const today = localDateString();
    const sharing = !!useSocial.getState().social?.profile?.share_activity;
    const changes: ActivityChange[] = [];

    if (state.planProgress !== prev.planProgress) {
      for (const planId of Object.keys(state.planProgress)) {
        if (state.planProgress[planId] !== prev.planProgress[planId]) void pushProgress(planId);
      }
      if (sharing) {
        // Marriage/family weekly participation is not automatically published to the wider
        // friends feed. Explicitly joined Study Together groups still receive progress.
        changes.push(...planChanges(prev.planProgress, state.planProgress, (id) => getPlan(id)?.days.length, today, (id) => !isWeeklyPlan(getPlan(id))));
      }
    }
    if (sharing && state.verseHighlights !== prev.verseHighlights) {
      changes.push(...highlightChanges(prev.verseHighlights, state.verseHighlights, Date.now()));
    }
    if (sharing && state.memoryDeck !== prev.memoryDeck && state.memoryDeck.length > prev.memoryDeck.length) {
      changes.push(...memoryChanges(new Set(prev.memoryDeck.map((c) => c.id)), state.memoryDeck, today));
    }
    if (
      sharing &&
      (state.memoryDeck !== prev.memoryDeck ||
        state.planProgress !== prev.planProgress ||
        state.studyEntries !== prev.studyEntries ||
        state.currentReadStreak !== prev.currentReadStreak)
    ) {
      void publishJourney();
    }
    // A big batch (a sync, a pack) isn't one moment worth showing friends.
    if (changes.length > 0 && changes.length <= 6) {
      for (const c of changes) void postChange(c);
    }
  });
}
