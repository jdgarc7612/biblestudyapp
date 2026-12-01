// Called by a database trigger on each new row in public.early_access.
// Sends the person a branded "You're on the list" email and pings the admin.
//
// Secrets (set in Supabase, never in code):
//   RESEND_API_KEY   sending key for omeora.com
//   ADMIN_EMAIL      where sign-up pings go
//   HOOK_SECRET      shared with the trigger, sent as x-hook-secret
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.

import { createClient } from "npm:@supabase/supabase-js@2";
import { signupPing, waitlistEmail } from "../_shared/email.ts";

const FROM = "Omeora <hello@omeora.com>";
const REPLY_TO = "hello@omeora.com";
const HOURLY_CAP = 40; // stop confirmations if the form is being abused

async function send(to: string, m: { subject: string; html: string; text: string }) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM, to: [to], reply_to: REPLY_TO, ...m }),
  });
  if (!r.ok) console.error("resend", r.status, await r.text());
  return r.ok;
}

Deno.serve(async (req) => {
  const secret = Deno.env.get("HOOK_SECRET");
  if (!secret || req.headers.get("x-hook-secret") !== secret) return new Response("forbidden", { status: 403 });

  const { record } = await req.json().catch(() => ({ record: null }));
  const email = String(record?.email ?? "").trim().toLowerCase();
  if (!email) return new Response("no record", { status: 400 });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { count: same } = await db.from("early_access").select("id", { count: "exact", head: true }).eq("email", record.email);
  const { count: total } = await db.from("early_access").select("id", { count: "exact", head: true });
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count: lastHour } = await db.from("early_access").select("id", { count: "exact", head: true }).gte("created_at", since);

  const repeat = (same ?? 0) > 1;
  const flood = (lastHour ?? 0) > HOURLY_CAP;

  if (!repeat && !flood) await send(email, waitlistEmail());

  const admin = Deno.env.get("ADMIN_EMAIL");
  if (admin && !repeat && (lastHour ?? 0) <= HOURLY_CAP + 1) {
    const when = new Date(record?.created_at ?? Date.now()).toLocaleString("en-US", {
      timeZone: "America/Chicago", dateStyle: "medium", timeStyle: "short",
    });
    await send(admin, signupPing(email, when, total ?? 0));
  }
  return new Response(JSON.stringify({ ok: true, repeat, flood }), { headers: { "Content-Type": "application/json" } });
});
