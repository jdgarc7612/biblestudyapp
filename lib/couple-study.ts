/** Auth-scoped, in-memory view of the couple ledger. Never persisted to personal sync.
 * A shared action is only submitted explicitly, online, against a known revision.
 * No background auto-post, retry queue, or copying of private answers. */
import { useCallback, useMemo } from "react";
import { AppState } from "react-native";
import { create } from "zustand";
import { useFocusEffect } from "expo-router";
import { useAccount } from "./auth/account";
import { getSupabase } from "./supabase";
import { useSocial } from "./friends";
import { localDateString } from "./date";
import { useAppStore } from "../store/useAppStore";
import { COUPLE_PLAN_ID, pairProgress, type PairState, type PairMutation } from "./couple-weekly";

/** Turn on only after the migration and two-account staging checks have passed. */
export const COUPLE_STUDY_ENABLED = process.env.EXPO_PUBLIC_ROOTED_COUPLE_ENABLED === "true";
type Phase = "idle" | "loading" | "ready" | "unavailable";
interface CoupleStore {
  owner: string | null;
  phase: Phase;
  pair: PairState | null;
  busy: boolean;
  message: string | null;
  unavailableSince: number | null;
  hadLinked: boolean;
}
const empty = (owner: string | null = null): CoupleStore => ({ owner, phase: "idle", pair: null, busy: false, message: null, unavailableSince: null, hadLinked: false });
export const useCoupleStore = create<CoupleStore>(() => empty());
let revision = 0;
let lastRead = 0;
let reading = false;

function accountId() { return useAccount.getState().user?.id ?? null; }
function scoped(owner: string, epoch: number) { return accountId() === owner && useCoupleStore.getState().owner === owner && revision === epoch; }
function scope() {
  const owner = accountId();
  if (owner !== useCoupleStore.getState().owner) {
    revision++; lastRead = 0; reading = false;
    useCoupleStore.setState(empty(owner));
  }
  return owner;
}
useAccount.subscribe(scope);
scope();
// Own block/unfriend is reflected as soon as the social store refreshes. Server checks
// independently protect every operation, including changes from the other account.
useSocial.subscribe((state) => {
  const current = useCoupleStore.getState();
  if (!current.pair || !state.social || state.loadedFor !== current.owner) return;
  if (state.social.friends.some((friend) => friend.user_id === current.pair?.partner.user_id)) return;
  revision++; reading = false; lastRead = 0;
  useCoupleStore.setState({ pair: null, phase: "idle", busy: false, message: null, hadLinked: false, unavailableSince: null });
  void refreshCouple(true);
});

function unavailable(message: string) {
  useCoupleStore.setState((s) => ({ pair: null, phase: "unavailable", message, unavailableSince: s.unavailableSince ?? Date.now() }));
}

export async function refreshCouple(force = false) {
  const owner = scope();
  if (!COUPLE_STUDY_ENABLED || !owner || reading || useCoupleStore.getState().busy || (!force && Date.now() - lastRead < 5_000)) return;
  const supabase = getSupabase();
  if (!supabase) return;
  reading = true;
  const epoch = revision;
  if (useCoupleStore.getState().phase !== "ready") useCoupleStore.setState({ phase: "loading" });
  try {
    const { data, error } = await supabase.rpc("rooted_pair_state");
    if (!scoped(owner, epoch)) return;
    lastRead = Date.now();
    if (error) unavailable("Couldn't check shared study. Connect again to view or change shared progress.");
    else { const pair = data as PairState | null; useCoupleStore.setState({ pair, phase: "ready", message: null, unavailableSince: null, hadLinked: pair?.status === "linked" }); }
  } catch {
    if (scoped(owner, epoch)) unavailable("Couldn't check shared study. Connect again to view or change shared progress.");
  } finally {
    if (scoped(owner, epoch)) reading = false;
  }
}

/** Mutation serialization plus request epoch fencing prevents an old refresh or another
 * account's in-flight response from writing to this account's UI. */
async function mutate(fn: string, args: Record<string, unknown>, resultKind: "pair" | "mutation") {
  const owner = scope();
  const current = useCoupleStore.getState();
  const supabase = getSupabase();
  if (!COUPLE_STUDY_ENABLED || !owner || !supabase || current.busy || current.phase !== "ready") return false;
  const epoch = ++revision;
  reading = false;
  useCoupleStore.setState({ busy: true, message: null });
  try {
    const { data, error } = await supabase.rpc(fn, args);
    if (!scoped(owner, epoch)) return false;
    if (error) {
      unavailable("That didn't go through. Refresh before trying again; your private progress hasn't changed.");
      return false;
    }
    lastRead = Date.now();
    if (resultKind === "mutation") {
      const result = data as PairMutation;
      useCoupleStore.setState({ pair: result.state, hadLinked: result.state?.status === "linked", message: result.status === "conflict" ? "Your partner changed this since you opened it. Check the latest version before making another change." : null });
      return result.status === "ok";
    }
    const pair = data as PairState | null;
    useCoupleStore.setState({ pair, hadLinked: pair?.status === "linked" });
    return true;
  } catch {
    if (scoped(owner, epoch)) unavailable("Connection lost. Refresh to check whether your action was saved.");
    return false;
  } finally {
    if (scoped(owner, epoch)) useCoupleStore.setState({ busy: false });
  }
}

export const invitePartner = (userId: string) => mutate("rooted_pair_invite", { p_user: userId }, "pair");
export const respondPartner = (pairId: string, accept: boolean) => mutate("rooted_pair_respond", { p_pair: pairId, p_accept: accept }, "pair");
export const leavePartner = (pairId: string) => mutate("rooted_pair_leave", { p_pair: pairId }, "pair");
export const markTogether = (pairId: string, week: number, done: boolean, revision: number) => mutate("rooted_pair_set_done", { p_pair: pairId, p_week: week, p_done: done, p_expected_revision: revision }, "mutation");
export const saveTogetherCommitment = (pairId: string, week: number, text: string | null, revision: number) => mutate("rooted_pair_set_commitment", { p_pair: pairId, p_week: week, p_commitment: text, p_expected_revision: revision }, "mutation");

/** Read on focus/foreground. A short poll while visible brings the other spouse's changes
 * without asking for broad Realtime privileges, and drops cached data on a failed read. */
export function useCoupleStudy() {
  const user = useAccount((s) => s.user?.id ?? null);
  const state = useCoupleStore();
  useFocusEffect(useCallback(() => {
    if (!COUPLE_STUDY_ENABLED || !user) return;
    void refreshCouple();
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void refreshCouple();
    }, 15_000);
    const sub = AppState.addEventListener("change", (value) => {
      if (value === "active") void refreshCouple(true);
    });
    return () => { clearInterval(timer); sub.remove(); };
  }, [user]));
  // If an auth event occurs while rendering the previous account, expose no old pair.
  return state.owner === user ? state : empty(user);
}

export function useEffectiveStudyProgress() {
  const personal = useAppStore((s) => s.planProgress);
  const activePersonal = useAppStore((s) => s.activePlanId);
  const state = useCoupleStudy();
  const pair = state.pair;
  const awaitingShared = state.hadLinked && !pair;
  const shared = useMemo(() => pairProgress(pair, localDateString(), localDateString), [pair]);
  const progress = useMemo(() => {
    if (shared) return { ...personal, [COUPLE_PLAN_ID]: shared };
    if (!awaitingShared) return personal;
    const copy = { ...personal }; delete copy[COUPLE_PLAN_ID]; return copy;
  }, [personal, shared, awaitingShared]);
  const allDone = !!shared && Object.keys(shared.done).length >= 52;
  const activePlanId = (allDone || awaitingShared) && activePersonal === COUPLE_PLAN_ID ? null : activePersonal ?? (shared && !allDone ? COUPLE_PLAN_ID : null);
  return { progress, activePlanId };
}
