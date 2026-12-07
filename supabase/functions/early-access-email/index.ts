// Called by a database trigger on each new row in public.early_access.
// Sends the person a branded "You're on the list" email and pings the admin
// (public.beta_settings.admin_email). The admin ping has no email address in it.
//
// Secret (set in Supabase, never in code): RESEND_API_KEY, a Resend sending
// key for omeora.com. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY come from
// Supabase.
//
// The function takes only a row id and reads the row itself, so calling it
// directly can't send to an arbitrary address. Each row is claimed once via
// notified_at, so a repeat call sends nothing.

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

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const body = await req.json().catch(() => ({}));
  const id = Number(body?.id);
  if (!Number.isSafeInteger(id) || id <= 0) return json({ error: "id" }, 400);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // Claim the row once, and only while it's fresh.
  const fresh = new Date(Date.now() - 10 * 60_000).toISOString();
  const { data: row } = await db
    .from("early_access")
    .update({ notified_at: new Date().toISOString() })
    .eq("id", id)
    .is("notified_at", null)
    .gte("created_at", fresh)
    .select("id, email, created_at")
    .maybeSingle();
  if (!row) return json({ ok: true, skipped: "claimed-or-stale" });

  const email = String(row.email).trim();
  const { count: earlier } = await db.from("early_access").select("id", { count: "exact", head: true })
    .ilike("email", email.replace(/[\\%_]/g, (c) => "\\" + c)).lt("id", row.id);
  if ((earlier ?? 0) > 0) return json({ ok: true, skipped: "repeat" });

  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count: lastHour } = await db.from("early_access").select("id", { count: "exact", head: true }).gte("created_at", since);
  if ((lastHour ?? 0) > HOURLY_CAP) return json({ ok: true, skipped: "flood" });

  const sent = await send(email, waitlistEmail());

  const { data: settings } = await db.from("beta_settings").select("admin_email").eq("id", 1).maybeSingle();
  const { count: total } = await db.from("early_access").select("id", { count: "exact", head: true });
  if (settings?.admin_email) {
    const when = new Date(row.created_at).toLocaleString("en-US", {
      timeZone: "America/Chicago", dateStyle: "medium", timeStyle: "short",
    });
    await send(settings.admin_email, signupPing(when, total ?? 0));
  }
  return json({ ok: true, sent });
});
