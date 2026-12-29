import { SUPABASE_URL } from "./supabase";

/**
 * Staging test builds only. Rooted Together's two-account tests use synthetic staging accounts
 * that can't receive emailed codes, so a staging build lets any email sign in with a normal
 * Supabase password. Both checks must pass: the build was made with the staging variant AND it
 * points at the exact staging project. Store and web builds set neither, so their sign-in is
 * unchanged. Nothing secret is bundled; people type their own password.
 */
export const STAGING_PROJECT_REF = "bjdxmduhvnmdvnewwhxt";
const STAGING_URL = `https://${STAGING_PROJECT_REF}.supabase.co`;

export const isStagingBuild =
  process.env.EXPO_PUBLIC_APP_VARIANT === "staging" && SUPABASE_URL === STAGING_URL;
