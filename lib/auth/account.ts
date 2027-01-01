import { create } from "zustand";

import { useAppStore } from "../../store/useAppStore";
import { flushActivity, setActivityUser } from "../activity";
import { analyticsEvent } from "../analytics";
import { setSocialUser, startTogetherWatch } from "../friends";
import { friendlySignInError } from "../beta";
import { clearNudgeReminderQueue, flushNudgeReminders, forgetNudgeShowText } from "../nudge-push";
import { forgetThisDevice } from "../push";
import { deletionProblemMessage } from "../account-deletion";
import { getSupabase } from "../supabase";
import { flushSync, setSyncUser, startSync } from "../sync";
import { scopeLiveItAccount } from "../nudges";
import { scopeWeeklyCommitments } from "../couple-weekly";

export interface AccountUser {
  id: string;
  email: string | null;
  provider: string | null;
  /** When the account was made (ISO). */
  createdAt?: string | null;
}

interface AccountState {
  /** False until the saved sign-in (if any) has been checked. */
  ready: boolean;
  user: AccountUser | null;
  /** True right after a brand-new account's first sign-in (sign-in then offers a username). */
  justSignedUp: boolean;
}

export const useAccount = create<AccountState>(() => ({ ready: false, user: null, justSignedUp: false }));

let initialized = false;
let pendingGivenName: string | undefined;

/** A first name to use if the profile still has no name (Apple only shares it once). */
export function rememberGivenName(name?: string) {
  if (name?.trim()) pendingGivenName = name.trim();
}

function fillInName(meta: Record<string, unknown> | undefined) {
  const fromProvider =
    pendingGivenName ??
    (typeof meta?.given_name === "string" ? meta.given_name : undefined) ??
    (typeof meta?.full_name === "string" ? meta.full_name.split(" ")[0] : undefined) ??
    (typeof meta?.name === "string" ? meta.name.split(" ")[0] : undefined);
  pendingGivenName = undefined;
  const store = useAppStore.getState();
  if (fromProvider && store.displayName === "You") store.setDisplayName(fromProvider);
}

const reportedSignIns = new Set<string>();

/**
 * Tells Google Analytics (web only) about a fresh sign-in: sign_up for a new account, login
 * otherwise. Only the sign-in method is sent, never the email or account id. Supabase repeats
 * SIGNED_IN when a tab comes back into focus, so only a sign-in from the last few minutes counts.
 */
function reportSignIn(u: {
  id: string;
  created_at?: string;
  email_confirmed_at?: string;
  last_sign_in_at?: string;
  app_metadata?: { provider?: string };
}) {
  if (reportedSignIns.has(u.id) || !u.last_sign_in_at) return;
  const signedInAt = Date.parse(u.last_sign_in_at);
  if (!Number.isFinite(signedInAt) || Date.now() - signedInAt > 5 * 60_000) return;
  reportedSignIns.add(u.id);
  const firstAt = Date.parse(u.email_confirmed_at ?? u.created_at ?? "");
  const isNew = Number.isFinite(firstAt) && Math.abs(signedInAt - firstAt) < 2 * 60_000;
  analyticsEvent(isNew ? "sign_up" : "login", { method: u.app_metadata?.provider ?? "email" });
  if (isNew) useAccount.setState({ justSignedUp: true });
}

/** Restores any saved sign-in and keeps sync pointed at the signed-in account. Call once. */
export function initAccount() {
  if (initialized) return;
  initialized = true;
  const supabase = getSupabase();
  if (!supabase) {
    useAccount.setState({ ready: true });
    return;
  }
  startSync();
  startTogetherWatch();
  let authRevision = 0;
  supabase.auth.onAuthStateChange((event, session) => {
    const u = session?.user;
    const revision = ++authRevision;
    const scopeProgress = () => {
      if (revision !== authRevision) return;
      useAppStore.getState().scopeStreakCelebrations(u?.id ?? null);
      const state = useAppStore.getState();
      const reScope = scopeLiveItAccount(state, u?.id ?? null);
      if (reScope) useAppStore.setState({ ...reScope, planAnswers: scopeWeeklyCommitments(state.planAnswers, state.liveItOwnerId, u?.id ?? null) });
    };
    if (useAppStore.persist.hasHydrated()) scopeProgress();
    else {
      const unsubscribe = useAppStore.persist.onFinishHydration(() => {
        unsubscribe();
        scopeProgress();
      });
    }
    if (event === "SIGNED_IN" && u) reportSignIn(u);
    useAccount.setState({
      ready: true,
      user: u ? { id: u.id, email: u.email ?? null, provider: u.app_metadata?.provider ?? null, createdAt: u.created_at ?? null } : null,
    });
    // Supabase asks that no other Supabase call runs inside this callback, so defer the sync.
    setTimeout(() => {
      if (revision !== authRevision) return;
      setActivityUser(u?.id ?? null);
      setSocialUser(u?.id ?? null);
      void setSyncUser(u?.id ?? null).then(() => {
        if (u) fillInName(u.user_metadata);
      });
    }, 0);
  });
}

const friendly = friendlySignInError;

export async function sendEmailCode(email: string): Promise<string | null> {
  const supabase = getSupabase();
  if (!supabase) return "Sign-in isn't switched on yet.";
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  return error ? friendly(error.message) : null;
}

/**
 * Apple's App Review team signs in with a password, because they can't receive the emailed
 * code. Only this one account has a password (set by Josh in the Supabase dashboard; it's never
 * in the code), and it's on the invite list. Everyone else keeps signing in with a code.
 */
export const REVIEW_EMAIL = "appreview@omeora.com";

export async function signInWithReviewPassword(email: string, password: string): Promise<string | null> {
  const supabase = getSupabase();
  if (!supabase) return "Sign-in isn't switched on yet.";
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return error ? "That password didn't work." : null;
}

export async function verifyEmailCode(email: string, code: string): Promise<string | null> {
  const supabase = getSupabase();
  if (!supabase) return "Sign-in isn't switched on yet.";
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
  if (!error) return null;
  const message = friendly(error.message);
  return message !== error.message ? message : "That code didn't work. Check it, or send a new one.";
}

/**
 * Signs out and leaves this device as a fresh guest. Progress stays in the account.
 * Returns "unsaved" (and changes nothing) when this device's latest changes couldn't be sent
 * first, unless `force` is set, so signing out never quietly throws away work.
 */
export async function signOut(options?: { force?: boolean }): Promise<"signed-out" | "unsaved"> {
  const supabase = getSupabase();
  if (!supabase) return "signed-out";
  const saved = await flushSync();
  if (!saved && !options?.force) return "unsaved";
  await flushActivity();
  await forgetThisDevice(); // reminders for this account stop coming to this device
  await flushNudgeReminders();
  await clearNudgeReminderQueue();
  forgetNudgeShowText();
  await setSyncUser(null);
  await supabase.auth.signOut();
  useAppStore.getState().resetLocalData();
  return "signed-out";
}

/** True when the server no longer knows this sign-in: a deletion went through but its answer was lost. */
async function accountIsGone(supabase: NonNullable<ReturnType<typeof getSupabase>>): Promise<boolean> {
  const { data, error } = await supabase.auth.getUser();
  if (data?.user) return false;
  const code = (error as { code?: string } | null)?.code;
  return code === "user_not_found" || /sub claim in JWT does not exist/i.test(error?.message ?? "");
}

/**
 * Deletes the account and everything synced to it, then clears this device. The server function
 * removes profile photos first and stops, deleting nothing, if they can't all be removed.
 */
export async function deleteAccount(): Promise<string | null> {
  const supabase = getSupabase();
  if (!supabase) return "Sign-in isn't switched on yet.";
  const { data, error } = await supabase.functions.invoke("delete-account", { body: { action: "self" } });
  if ((error || data?.ok !== true) && !(await accountIsGone(supabase))) {
    let stage: string | undefined = data?.stage;
    const response = (error as { context?: unknown } | null)?.context;
    if (!stage && response instanceof Response) stage = (await response.json().catch(() => null))?.stage;
    return deletionProblemMessage(stage);
  }
  await clearNudgeReminderQueue();
  forgetNudgeShowText();
  await setSyncUser(null);
  await supabase.auth.signOut({ scope: "local" });
  useAppStore.getState().resetLocalData();
  return null;
}
