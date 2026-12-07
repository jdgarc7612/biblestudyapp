// Omeora branded email layout. Table-based with inline styles so it holds up in
// Gmail, Apple Mail and Outlook. Light cream design with navy text and gold
// accents. The logo sits on its own navy rounded badge baked into the image,
// because Gmail recolors the page in dark mode but never the image, so a
// one-color logo breaks in one of the two modes.

export const LOGO_URL = "https://app.omeora.com/email/omeora-logo.png";

const C = {
  bg: "#F3EEE4",
  card: "#FFFDF9",
  line: "#E6DFD2",
  text: "#1B2335",
  muted: "#4F5566",
  soft: "#8A8578",
  gold: "#A8834E",
  gold2: "#3A3F4D",
  button: "#C9A26E",
  onGold: "#18140D",
};
const SERIF = "Georgia,'Times New Roman',serif";
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

export type Layout = {
  preheader: string;
  heading: string;
  bodyHtml: string; // already-escaped paragraphs
  button?: { label: string; url: string };
  verse?: boolean;
  footer: string;
};

export function p(text: string): string {
  return `<p style="margin:0 0 16px;font:400 16px/1.6 ${SANS};color:${C.muted};">${text}</p>`;
}

export function layout(o: Layout): string {
  const button = o.button
    ? `<tr><td style="padding:8px 0 4px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td bgcolor="${C.button}" style="border-radius:999px;background:${C.button};">
<a href="${esc(o.button.url)}" style="display:inline-block;padding:14px 26px;font:600 15px/1 ${SANS};color:${C.onGold};text-decoration:none;border-radius:999px;">${esc(o.button.label)}</a>
</td></tr></table></td></tr>`
    : "";
  const verse = o.verse
    ? `<tr><td style="padding:24px 0 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="border-left:2px solid ${C.gold};padding:2px 0 2px 16px;">
<p style="margin:0 0 6px;font:italic 400 17px/1.5 ${SERIF};color:${C.gold2};">&ldquo;Your word is a lamp to my feet and a light to my path.&rdquo;</p>
<p style="margin:0;font:500 11px/1.4 ${SANS};letter-spacing:.2em;text-transform:uppercase;color:${C.gold};">Psalm 119:105</p>
</td></tr></table></td></tr>`
    : "";
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<title>${esc(o.heading)}</title>
<style>:root{color-scheme:light;supported-color-schemes:light}body{margin:0;padding:0}a{color:${C.gold}}</style>
</head>
<body bgcolor="${C.bg}" style="margin:0;padding:0;background:${C.bg};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(o.preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.bg}" style="background:${C.bg};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;">
<tr><td bgcolor="${C.card}" style="background:${C.card};border:1px solid ${C.line};border-radius:22px;padding:32px 28px 28px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td style="padding:0 0 28px;"><a href="https://omeora.com" style="text-decoration:none;"><img src="${LOGO_URL}" width="218" height="60" alt="omeora, Bible study companion" style="display:block;border:0;width:218px;height:60px;color:${C.text};font:600 22px ${SERIF};"></a></td></tr>
<tr><td style="padding:0 0 16px;"><h1 style="margin:0;font:600 28px/1.2 ${SERIF};color:${C.text};">${esc(o.heading)}</h1></td></tr>
<tr><td>${o.bodyHtml}</td></tr>
${button}
${verse}
</table>
</td></tr>
<tr><td style="padding:20px 12px 0;text-align:center;">
<p style="margin:0 0 6px;font:400 12px/1.6 ${SANS};color:${C.soft};">${o.footer}</p>
<p style="margin:0;font:400 12px/1.6 ${SANS};color:${C.soft};"><a href="https://omeora.com" style="color:${C.soft};">omeora.com</a></p>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

export function waitlistEmail(): { subject: string; html: string; text: string } {
  const subject = "You're on the list for Omeora";
  const html = layout({
    preheader: "We'll email you as soon as your spot opens.",
    heading: "You're on the list.",
    bodyHtml:
      p("Thanks for signing up for early access to Omeora, a Bible study companion for everyday believers.") +
      p("We're opening to a small group first. We'll email you as soon as your spot opens."),
    button: { label: "Visit omeora.com", url: "https://omeora.com" },
    verse: true,
    footer: "You got this because this address was entered at omeora.com. If that wasn't you, you can ignore it. Questions? Just reply.",
  });
  const text = [
    "You're on the list.",
    "",
    "Thanks for signing up for early access to Omeora, a Bible study companion for everyday believers.",
    "We're opening to a small group first. We'll email you as soon as your spot opens.",
    "",
    '"Your word is a lamp to my feet and a light to my path." Psalm 119:105',
    "",
    "omeora.com",
    "",
    "You got this because this address was entered at omeora.com. If that wasn't you, you can ignore it. Questions? Just reply.",
  ].join("\n");
  return { subject, html, text };
}

export const EARLY_ACCESS_TABLE_URL =
  "https://supabase.com/dashboard/project/vhdgzetrzcypkanpqzrz/editor";

// Admin ping. Deliberately contains no email address, so signups aren't copied into an inbox.
export function signupPing(whenLocal: string, total: number): { subject: string; html: string; text: string } {
  const subject = "New Omeora sign-up";
  const html = layout({
    preheader: "Someone joined the early-access list.",
    heading: "New early-access sign-up",
    bodyHtml:
      p("A new early-access sign-up arrived.") +
      p(`${esc(whenLocal)} &middot; ${total} on the list`),
    button: { label: "Open the early_access table", url: EARLY_ACCESS_TABLE_URL },
    footer: "Sent to you because someone signed up at omeora.com.",
  });
  const text = `New early-access sign-up\n\nA new early-access sign-up arrived.\n${whenLocal} · ${total} on the list\n\nOpen the early_access table: ${EARLY_ACCESS_TABLE_URL}`;
  return { subject, html, text };
}

// Supabase Auth template (Magic Link and Confirm signup). {{ .Token }} is filled in by Supabase.
export function signInCodeEmail(token = "{{ .Token }}"): { subject: string; html: string } {
  return {
    subject: "Your Omeora sign-in code",
    html: layout({
      preheader: "Your code to sign in to Omeora.",
      heading: "Your sign-in code",
      bodyHtml:
        p("Enter this code in Omeora to sign in.") +
        `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 20px;"><tr>
<td bgcolor="${C.bg}" style="background:${C.bg};border:1px solid ${C.line};border-radius:14px;padding:14px 22px;">
<span style="font:600 30px/1 ${SANS};letter-spacing:.3em;color:${C.text};">${token}</span>
</td></tr></table>` +
        p("The code works once and expires soon."),
      footer: "If you didn't try to sign in, you can ignore this email. Your account is safe.",
    }),
  };
}
