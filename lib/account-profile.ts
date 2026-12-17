/**
 * The Account page's own calls (supabase/migrations/20261217190000_account_profile.sql): a short
 * About line and a birthday. The birthday is saved once and never shown to anyone; the server
 * keeps only whether you're 18 or older, for Circles.
 */
import { create } from "zustand";

import { call, onSocialUser } from "./friends";

export interface MyAccount {
  bio: string | null;
  has_birthday: boolean;
  is_adult: boolean | null;
}

export const useMyAccount = create<{ account: MyAccount | null }>(() => ({ account: null }));

export async function refreshMyAccount(): Promise<MyAccount | null> {
  const r = await call<MyAccount>("my_account");
  if (!r.error) useMyAccount.setState({ account: r.data });
  return r.error ? null : r.data;
}

export async function saveBio(text: string): Promise<string | null> {
  const r = await call<string | null>("set_bio", { p_text: text });
  if (r.error) return r.error;
  await refreshMyAccount();
  return null;
}

/** "YYYY-MM-DD". Saved once. */
export async function saveBirthday(date: string): Promise<string | null> {
  const r = await call<boolean>("set_birthday", { p_date: date });
  if (r.error) return r.error;
  await refreshMyAccount();
  return null;
}

onSocialUser((userId) => {
  useMyAccount.setState({ account: null });
  if (userId) void refreshMyAccount();
});
