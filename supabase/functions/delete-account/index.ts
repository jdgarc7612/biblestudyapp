// Deletes Omeora accounts on the server (supabase/migrations/20261231010000_account_deletion.sql has the tables and the schedule).
//
//   {"action":"self"}  From the app, with the person's sign-in. Deletes the caller's own account:
//                      profile photos first (Storage API, checked empty), then its Sign in with Apple
//                      tokens are revoked (Apple requires it), then the sign-in, which
//                      removes every row tied to it and the account's beta invite. If photos can't
//                      be removed, nothing is deleted and the app asks them to try again.
//   {"action":"run"}   Every 10 minutes from pg_cron, with the x-cron-secret header. Carries out
//                      verified manual deletion requests (public.account_deletion_requests) and
//                      empties photo folders whose account no longer exists.
//
// Deploy with verify JWT off: this function checks the cron secret or the caller's sign-in itself.
// On the staging project only (its address is checked), a test can ask for a failure with testFault.

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { deleteAccountFully, sweepOrphanMedia, type BucketApi, type DeletionDeps } from "../../../lib/account-deletion.ts";
import { appleConfigFromEnv, revokeAppleToken } from "../../../lib/apple-sign-in-tokens.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const MAX_ATTEMPTS = 20;
const FAULTS = new Set(["media-list", "media-remove", "apple", "account"]);
const STAGING_REF = "bjdxmduhvnmdvnewwhxt";

function deps(db: SupabaseClient, fault: string | null): DeletionDeps {
  return {
    bucket(name: string): BucketApi {
      const real = db.storage.from(name);
      return {
        list: (prefix, options) =>
          fault === "media-list"
            ? Promise.resolve({ data: null, error: new Error("test fault: list") })
            : real.list(prefix, { ...options, sortBy: { column: "name", order: "asc" } }),
        remove: (paths) =>
          fault === "media-remove" ? Promise.resolve({ error: new Error("test fault: remove") }) : real.remove(paths),
      };
    },
    async clearProfilePhoto(userId) {
      const { error } = await db.from("profiles").update({ avatar_path: null }).eq("user_id", userId);
      if (error) throw error;
    },
    async revokeAppleSignIn(userId) {
      if (fault === "apple") throw new Error("test fault: apple");
      const { data, error } = await db.from("apple_sign_in_tokens").select("refresh_token").eq("user_id", userId).maybeSingle();
      if (error) throw error;
      if (!data?.refresh_token) return; // never signed in with Apple in this app, or before tokens were kept
      const cfg = appleConfigFromEnv((n) => Deno.env.get(n));
      if (!cfg) {
        // The key can't have been removed without breaking sign-in too; log it rather than keep the account.
        console.error("delete-account: Apple token kept but the Apple key secrets are missing; not revoked");
        return;
      }
      await revokeAppleToken(cfg, data.refresh_token, (url, init) => fetch(url, init));
      await db.from("apple_sign_in_tokens").delete().eq("user_id", userId);
    },
    async deleteUser(userId) {
      if (fault === "account") throw new Error("test fault: account");
      const { error } = await db.auth.admin.deleteUser(userId);
      if (error && !/not.?found/i.test(error.message)) throw error;
    },
  };
}

async function userExists(db: SupabaseClient, userId: string): Promise<boolean | null> {
  const { data, error } = await db.auth.admin.getUserById(userId);
  if (data?.user) return true;
  if (error && ((error as { status?: number }).status === 404 || /not.?found/i.test(error.message))) return false;
  return null;
}

async function run(db: SupabaseClient) {
  const { data: requests, error } = await db
    .from("account_deletion_requests")
    .select("user_id, attempts")
    .lt("attempts", MAX_ATTEMPTS)
    .order("requested_at")
    .limit(20);
  if (error) return json({ error: "requests" }, 500);
  let deleted = 0;
  let failed = 0;
  for (const r of requests ?? []) {
    const result = await deleteAccountFully(deps(db, null), r.user_id);
    if (result.ok) {
      deleted += 1; // the request row goes with the account (on delete cascade)
    } else {
      failed += 1;
      await db
        .from("account_deletion_requests")
        .update({ attempts: r.attempts + 1, last_error: `${result.stage}: ${result.message}`.slice(0, 300), last_attempt_at: new Date().toISOString() })
        .eq("user_id", r.user_id);
    }
  }
  const sweep = await sweepOrphanMedia({ bucket: deps(db, null).bucket, userExists: (id) => userExists(db, id) });
  return json({ ok: true, requests: { deleted, failed }, sweep });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const body = await req.json().catch(() => ({}));
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (body?.action === "run") {
    const { data: ok } = await db.rpc("account_cleanup_cron_ok", { p_secret: req.headers.get("x-cron-secret") ?? "" });
    if (ok !== true) return json({ error: "forbidden" }, 403);
    try {
      return await run(db);
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : "run" }, 500);
    }
  }

  if (body?.action === "self") {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: who } = await db.auth.getUser(token);
    const userId = who?.user?.id;
    if (!userId) return json({ error: "sign in" }, 401);
    const onStaging = new URL(Deno.env.get("SUPABASE_URL") ?? "http://x").hostname === `${STAGING_REF}.supabase.co`;
    const fault = onStaging && FAULTS.has(body?.testFault) ? String(body.testFault) : null;
    const result = await deleteAccountFully(deps(db, fault), userId);
    if (!result.ok) {
      console.error("delete-account failed", result.stage, result.message);
      return json({ ok: false, stage: result.stage }, 503);
    }
    if (result.afterSweepFailed) console.error("delete-account: after-sweep failed; the scheduled sweep will retry");
    return json({ ok: true });
  }

  return json({ error: "action" }, 400);
});
