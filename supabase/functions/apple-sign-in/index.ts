// Keeps what's needed to revoke someone's Sign in with Apple when they delete their account.
//
//   POST {"code": "<authorization code>"} from the iPhone app, with the person's sign-in, right after
//   they sign in with Apple. Swaps the one-time code for a refresh token and stores it in
//   public.apple_sign_in_tokens (server only). delete-account revokes it. See lib/apple-sign-in-tokens.ts.
//
// Deploy with verify JWT off: this function checks the caller's sign-in itself.

import { createClient } from "npm:@supabase/supabase-js@2";
import { appleConfigFromEnv, exchangeAppleCode } from "../../../lib/apple-sign-in-tokens.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const body = await req.json().catch(() => ({}));
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  if (!code || code.length > 2000) return json({ error: "code" }, 400);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: who } = await db.auth.getUser(token);
  const user = who?.user;
  if (!user) return json({ error: "sign in" }, 401);
  if (!(user.identities ?? []).some((i) => i.provider === "apple")) return json({ error: "not an Apple sign-in" }, 400);

  const cfg = appleConfigFromEnv((n) => Deno.env.get(n));
  if (!cfg) {
    console.error("apple-sign-in: Apple key secrets are missing");
    return json({ ok: false, error: "not set up" }, 503);
  }
  try {
    const refreshToken = await exchangeAppleCode(cfg, code, (url, init) => fetch(url, init));
    const { error } = await db
      .from("apple_sign_in_tokens")
      .upsert({ user_id: user.id, refresh_token: refreshToken, updated_at: new Date().toISOString() });
    if (error) throw error;
    return json({ ok: true });
  } catch (e) {
    console.error("apple-sign-in failed", e instanceof Error ? e.message : e);
    return json({ ok: false, error: "exchange" }, 502);
  }
});
