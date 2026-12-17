// Called by a database trigger on each new row in public.user_reports (supabase/report-alert.sql).
// Emails the admin (public.beta_settings.admin_email) so every report is seen within a day,
// which Apple and Google expect of apps where people can share with each other.
//
// Secret (set in Supabase, never in code): RESEND_API_KEY. SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY come from Supabase.
//
// The function takes only a row id and reads the row itself. Each row is claimed once via
// notified_at, so a repeat call sends nothing. The reporter's account is never included.

import { createClient } from "npm:@supabase/supabase-js@2";
import { esc } from "../_shared/email.ts";

const FROM = "Omeora <hello@omeora.com>";
const HOURLY_CAP = 30; // if reports flood in, one email per report would bury the inbox

const REASONS: Record<string, string> = {
  username: "Offensive username or name",
  harassment: "Harassment or bullying",
  spam: "Spam",
  inappropriate: "Inappropriate content",
  other: "Something else",
};
const CONTEXTS: Record<string, string> = { profile: "their profile", answer: "a shared answer", prayer: "a prayer request", checkin: "a circle check-in" };

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const body = await req.json().catch(() => ({}));
  const id = Number(body?.id);
  if (!Number.isSafeInteger(id) || id <= 0) return json({ error: "id" }, 400);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const fresh = new Date(Date.now() - 10 * 60_000).toISOString();
  const { data: row } = await db
    .from("user_reports")
    .update({ notified_at: new Date().toISOString() })
    .eq("id", id)
    .is("notified_at", null)
    .gte("created_at", fresh)
    .select("id, created_at, reported_username, reason, context, content, note")
    .maybeSingle();
  if (!row) return json({ ok: true, skipped: "claimed-or-stale" });

  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count: lastHour } = await db
    .from("user_reports")
    .select("id", { count: "exact", head: true })
    .gte("created_at", since);
  if ((lastHour ?? 0) > HOURLY_CAP) return json({ ok: true, skipped: "flood" });

  const { data: settings } = await db.from("beta_settings").select("admin_email").eq("id", 1).maybeSingle();
  if (!settings?.admin_email) return json({ ok: true, skipped: "no-admin" });

  const { count: open } = await db
    .from("user_reports")
    .select("id", { count: "exact", head: true })
    .eq("status", "open");

  const when = new Date(row.created_at).toLocaleString("en-US", {
    timeZone: "America/Chicago",
    dateStyle: "medium",
    timeStyle: "short",
  });
  const who = row.reported_username ? `@${row.reported_username}` : "a user";
  const lines: [string, string][] = [
    ["Reported", who],
    ["Reason", REASONS[row.reason] ?? row.reason],
    ["About", CONTEXTS[row.context] ?? row.context],
    ["When", when],
  ];
  if (row.content) lines.push(["What they shared", row.content]);
  if (row.note) lines.push(["Reporter's note", row.note]);

  const text =
    lines.map(([k, v]) => `${k}: ${v}`).join("\n") +
    `\n\nOpen reports: ${open ?? 1}. Review it in Supabase: Table Editor > user_reports (report #${row.id}), ` +
    `then set status to reviewed. Apple asks that reports get a look within 24 hours.`;
  const html =
    `<div style="font:15px/1.6 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1B2335;">` +
    lines.map(([k, v]) => `<p style="margin:0 0 10px;"><strong>${esc(k)}:</strong> ${esc(v)}</p>`).join("") +
    `<p style="margin:16px 0 0;color:#4F5566;">Open reports: ${open ?? 1}. Review it in Supabase: Table Editor &gt; ` +
    `user_reports (report #${row.id}), then set status to reviewed. Apple asks that reports get a look within 24 hours.</p></div>`;

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: FROM,
      to: [settings.admin_email],
      subject: `Omeora: ${who} was reported (${REASONS[row.reason] ?? row.reason})`,
      html,
      text,
    }),
  });
  if (!r.ok) console.error("resend", r.status, await r.text());
  return json({ ok: true, sent: r.ok });
});
