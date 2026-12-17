/**
 * Circles: the calls to supabase/migrations/20261217192000_circles.sql and a small store the
 * screens share (Home's card, Profile, the Circles tab and each circle).
 */
import { create } from "zustand";

import type { CircleDetail, CircleSummary, Mood } from "./circle-helpers";
import { call, onSocialUser } from "./friends";

export const useCircles = create<{ circles: CircleSummary[] | null; details: Record<string, CircleDetail> }>(() => ({
  circles: null,
  details: {},
}));

export async function refreshCircles(): Promise<string | null> {
  const r = await call<CircleSummary[]>("my_circles");
  if (r.error) return r.error;
  useCircles.setState({ circles: r.data ?? [] });
  return null;
}

export async function loadCircle(id: string): Promise<{ circle: CircleDetail | null; error: string | null }> {
  const r = await call<CircleDetail | null>("circle_detail", { p_circle: id });
  if (r.error) return { circle: null, error: r.error };
  if (r.data) useCircles.setState((s) => ({ details: { ...s.details, [id]: r.data! } }));
  return { circle: r.data, error: null };
}

export async function startCircle(name: string, kind: "peer" | "led", day: number) {
  const r = await call<string>("start_circle", { p_name: name, p_kind: kind, p_day: day });
  if (!r.error) await refreshCircles();
  return r;
}

export const inviteToCircle = (id: string, userIds: string[]) =>
  call<number>("invite_to_circle", { p_circle: id, p_users: userIds });

export async function answerCircleInvite(id: string, accept: boolean) {
  const r = await call<"joined" | "needs_parent" | "declined" | "other_age">("answer_circle_invite", {
    p_circle: id,
    p_accept: accept,
  });
  await refreshCircles();
  return r;
}

export async function requestParentOk(id: string, email: string) {
  const r = await call<null>("request_parent_ok", { p_circle: id, p_email: email });
  if (!r.error) await refreshCircles();
  return r.error;
}

export async function leaveCircle(id: string) {
  const r = await call<null>("leave_circle", { p_circle: id });
  if (!r.error) {
    useCircles.setState((s) => {
      const details = { ...s.details };
      delete details[id];
      return { details };
    });
    await refreshCircles();
  }
  return r.error;
}

export const setCircleDay = (id: string, day: number) => call<null>("set_circle_day", { p_circle: id, p_day: day });

export async function saveCheckin(
  id: string,
  c: { mood: Mood | null; seen: string; struggle: string; pray: string; nudge: string; addPrayer: boolean }
) {
  const r = await call<null>("save_checkin", {
    p_circle: id,
    p_mood: c.mood,
    p_seen: c.seen,
    p_struggle: c.struggle,
    p_pray: c.pray,
    p_nudge: c.nudge,
    p_add_prayer: c.addPrayer,
  });
  if (!r.error) await Promise.all([loadCircle(id), refreshCircles()]);
  return r.error;
}

export const markCheckin = (id: string, author: string, kind: "praying" | "thanks", on: boolean) =>
  call<null>("mark_checkin", { p_circle: id, p_author: author, p_kind: kind, p_on: on });
export const addCirclePrayer = (id: string, text: string) => call<string>("add_circle_prayer", { p_circle: id, p_text: text });
export const updateCirclePrayer = (prayerId: string, action: "answered" | "open" | "delete") =>
  call<null>("update_circle_prayer", { p_id: prayerId, p_action: action });
export const prayForCirclePrayer = (prayerId: string, prayed: boolean) =>
  call<null>("pray_for_circle_prayer", { p_id: prayerId, p_prayed: prayed });

/** For the parent's page, which needs no sign-in: only the private link's token. */
export interface ParentConsentInfo {
  status: "pending" | "approved" | "declined" | "expired";
  child: string;
  circle: string;
  kind: "peer" | "led";
  church: string | null;
  leader: string | null;
  people: string[] | null;
  checkin_day: number;
}
export const parentConsentInfo = (token: string) => call<ParentConsentInfo | null>("parent_consent_info", { p_token: token });
export const answerParentConsent = (token: string, ok: boolean) =>
  call<"approved" | "declined" | "closed">("answer_parent_consent", { p_token: token, p_ok: ok });

onSocialUser((userId) => {
  useCircles.setState({ circles: null, details: {} });
  if (userId) void refreshCircles();
});
