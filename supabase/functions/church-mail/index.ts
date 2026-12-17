// Called by database triggers (supabase/migrations/20261217191000_churches.sql and
// 20261217192000_circles.sql). Sends three kinds of email from hello@omeora.com:
//
// - kind "claim", status "sent": the 6-digit code to the church email someone gave to claim a
//   church page. The plain code is kept on the row only until it's sent, then cleared.
// - kind "claim", status "review": an alert to the admin (beta_settings.admin_email) that a
//   church wants a hand review (no website, or an email that doesn't match it).
// - kind "parent": a parent or guardian's private link to say OK to a circle for someone under 18.
//   The plain token is cleared once sent.
//
// Secret (set in Supabase, never in code): RESEND_API_KEY. SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY come from Supabase. Each row is claimed once via notified_at, so a
// repeat call sends nothing.

import { createClient } from "npm:@supabase/supabase-js@2";
import { esc, layout, p } from "../_shared/email.ts";

const FROM = "Omeora <hello@omeora.com>";
const APP = "https://app.omeora.com";
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

async function send(to: string, subject: string, html: string, text: string) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM, to: [to], subject, html, text }),
  });
  if (!r.ok) console.error("resend", r.status, await r.text());
  return r.ok;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const body = await req.json().catch(() => ({}));
  const id = Number(body?.id);
  const kind = body?.kind;
  if (!Number.isSafeInteger(id) || id <= 0 || (kind !== "claim" && kind !== "parent")) {
    return json({ error: "bad request" }, 400);
  }

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const now = new Date().toISOString();
  const fresh = new Date(Date.now() - 10 * 60_000).toISOString();

  if (kind === "claim") {
    const { data: row } = await db
      .from("church_claims")
      .update({ notified_at: now })
      .eq("id", id)
      .is("notified_at", null)
      .gte("created_at", fresh)
      .select("id, church_id, user_id, email, note, status, code")
      .maybeSingle();
    if (!row) return json({ ok: true, skipped: "claimed-or-stale" });

    const { data: church } = await db
      .from("churches")
      .select("name, address, website")
      .eq("id", row.church_id)
      .maybeSingle();
    const name = church?.name ?? "your church";

    if (row.status === "sent" && row.code) {
      await db.from("church_claims").update({ code: null }).eq("id", row.id);
      const html = layout({
        preheader: `Your code to verify ${name} on Omeora`,
        heading: "Verify your church",
        bodyHtml:
          p(`Someone on Omeora asked to manage the page for <strong>${esc(name)}</strong> and verify it with this email address.`) +
          `<p style="margin:8px 0 24px;font:600 32px/1 -apple-system,Segoe UI,Roboto,Arial,sans-serif;letter-spacing:.3em;color:#1B2335;">${esc(row.code)}</p>` +
          p("Enter it in the app within 30 minutes. If this wasn't you, you can ignore this email and nothing changes."),
        footer: "You got this email because someone entered this address to verify a church on Omeora.",
      });
      const text =
        `Someone on Omeora asked to manage the page for ${name} and verify it with this email address.\n\n` +
        `Your code: ${row.code}\n\nEnter it in the app within 30 minutes. If this wasn't you, ignore this email.`;
      const sent = await send(row.email, `${row.code} is your code to verify ${name}`, html, text);
      return json({ ok: true, sent });
    }

    if (row.status === "review") {
      const { data: settings } = await db.from("beta_settings").select("admin_email").eq("id", 1).maybeSingle();
      if (!settings?.admin_email) return json({ ok: true, skipped: "no-admin" });
      const { data: who } = await db.from("profiles").select("username").eq("user_id", row.user_id).maybeSingle();
      const lines: [string, string][] = [
        ["Church", name],
        ["Address", church?.address ?? "None given"],
        ["Website", church?.website ?? "None given"],
        ["Their email", row.email],
        ["Asked by", who?.username ? `@${who.username}` : "a user"],
      ];
      if (row.note) lines.push(["Their note", row.note]);
      const after =
        `Check that the email belongs to the church's staff (call the church or check its site). ` +
        `To approve, open Supabase: Table Editor > church_claims (claim #${row.id}) and set status to approved. ` +
        `Set it to rejected to say no.`;
      const html =
        `<div style="font:15px/1.6 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1B2335;">` +
        lines.map(([k, v]) => `<p style="margin:0 0 10px;"><strong>${esc(k)}:</strong> ${esc(v)}</p>`).join("") +
        `<p style="margin:16px 0 0;color:#4F5566;">${esc(after)}</p></div>`;
      const text = lines.map(([k, v]) => `${k}: ${v}`).join("\n") + `\n\n${after}`;
      const sent = await send(settings.admin_email, `Omeora: ${name} asked to be verified`, html, text);
      return json({ ok: true, sent });
    }
    return json({ ok: true, skipped: "nothing-to-send" });
  }

  // kind === "parent"
  const { data: row } = await db
    .from("parent_consents")
    .update({ notified_at: now })
    .eq("id", id)
    .is("notified_at", null)
    .gte("created_at", fresh)
    .select("id, circle_id, child, parent_email, token")
    .maybeSingle();
  if (!row?.token) return json({ ok: true, skipped: "claimed-or-stale" });
  await db.from("parent_consents").update({ token: null }).eq("id", row.id);

  const [{ data: kid }, { data: circle }] = await Promise.all([
    db.from("profiles").select("display_name, username").eq("user_id", row.child).maybeSingle(),
    db.from("circles").select("name, kind, checkin_day, church_id").eq("id", row.circle_id).maybeSingle(),
  ]);
  const { data: church } = circle?.church_id
    ? await db.from("churches").select("name").eq("id", circle.church_id).maybeSingle()
    : { data: null };
  const child = kid?.display_name || kid?.username || "Your child";
  const circleName = circle?.name ?? "a circle";
  const led = circle?.kind === "led";
  const day = DAYS[circle?.checkin_day ?? 0];
  const url = `${APP}/parent-ok?t=${encodeURIComponent(row.token)}`;

  const what = led
    ? `${church?.name ? `a youth group at ${church.name}` : "a youth group"}, led by a leader the church's staff verified`
    : "a few friends their own age";
  const html = layout({
    preheader: `${child} asked to join a circle on Omeora`,
    heading: `${child} wants to join a circle`,
    bodyHtml:
      p(`${esc(child)} asked to join <strong>${esc(circleName)}</strong> on Omeora, a Bible app. A circle is ${esc(what)} who check in once a week, share how they're doing with God, and pray for each other.`) +
      p(`Check-ins open each ${esc(day)}. Only the people in the circle see them, and anyone can report something that isn't right. People under 18 join only with a parent or guardian's OK.`) +
      p("Tap below to see who's in it and say yes or no. The link works for 14 days."),
    button: { label: "Review and decide", url },
    footer: "You got this email because someone entered this address as their parent or guardian on Omeora. If that's not you, you can ignore it.",
  });
  const text =
    `${child} asked to join "${circleName}" on Omeora, a Bible app. A circle is ${what} who check in once a week, ` +
    `share how they're doing with God, and pray for each other. Only the people in the circle see the check-ins.\n\n` +
    `See who's in it and say yes or no (link works for 14 days):\n${url}\n\n` +
    `If you're not ${child}'s parent or guardian, you can ignore this email.`;
  const sent = await send(row.parent_email, `${child} asked to join a circle on Omeora`, html, text);
  return json({ ok: true, sent });
});
