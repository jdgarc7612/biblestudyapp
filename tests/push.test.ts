// Push reminders: Web Push encryption and sign-in, which reminder goes out when, and the facts
// the app sends the server. Run with `npm test`.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import { b64uEncode, encryptPayload, generateVapidKeys, vapidAuth } from "../supabase/functions/push/webpush";
import { combine, dueTypes, localClock, messageFor, type ReminderPrefs } from "../supabase/functions/push/pick";
import { ENCOURAGEMENT } from "../supabase/functions/push/encouragement";
import { reminderFacts } from "../lib/reminder-facts";
import { addCard, previewOutcomes, type MemoryCard } from "../lib/memory";

// Decrypts as a browser would (RFC 8291 / RFC 8188), using Node's own HKDF and AES, so the
// server's WebCrypto code is checked against an independent implementation.
function browserDecrypt(buf: Buffer, ua: crypto.ECDH, auth: Buffer) {
  const salt = buf.subarray(0, 16);
  const idlen = buf[20];
  const as = buf.subarray(21, 21 + idlen);
  const ct = buf.subarray(21 + idlen);
  const secret = ua.computeSecret(as);
  const info = Buffer.concat([Buffer.from("WebPush: info\0"), ua.getPublicKey(), as]);
  const ikm = Buffer.from(crypto.hkdfSync("sha256", secret, auth, info, 32));
  const cek = Buffer.from(crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  const d = crypto.createDecipheriv("aes-128-gcm", cek, nonce);
  d.setAuthTag(ct.subarray(ct.length - 16));
  const plain = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  return { recordSize: buf.readUInt32BE(16), text: plain.subarray(0, plain.lastIndexOf(2)).toString() };
}

test("web push messages decrypt in the browser's way", async () => {
  const ua = crypto.createECDH("prime256v1");
  ua.generateKeys();
  const auth = crypto.randomBytes(16);
  const msg = JSON.stringify({ title: "Memory verses ready", body: "“Your word is a lamp to my feet.”" });
  const out = await encryptPayload(new TextEncoder().encode(msg), b64uEncode(ua.getPublicKey()), b64uEncode(auth));
  const { recordSize, text } = browserDecrypt(Buffer.from(out), ua, auth);
  assert.equal(recordSize, 4096);
  assert.equal(text, msg);
});

test("the VAPID sign-in is a valid ES256 token for the push service", async () => {
  const keys = await generateVapidKeys();
  const header = await vapidAuth("https://web.push.apple.com/QGx123", keys, "mailto:hello@omeora.com");
  const token = /t=([^,]+)/.exec(header)![1];
  const [h, c, sig] = token.split(".");
  const pub = crypto.createPublicKey({ key: { kty: "EC", crv: "P-256", x: keys.privateJwk.x, y: keys.privateJwk.y }, format: "jwk" });
  assert.ok(crypto.verify("sha256", Buffer.from(`${h}.${c}`), { key: pub, dsaEncoding: "ieee-p1363" }, Buffer.from(sig, "base64url")));
  const claims = JSON.parse(Buffer.from(c, "base64url").toString());
  assert.equal(claims.aud, "https://web.push.apple.com");
  assert.ok(header.endsWith(`k=${keys.publicKey}`));
});

const BASE: ReminderPrefs = {
  enabled: true,
  time_zone: "America/Chicago",
  memory: true,
  memory_at: "12:00:00",
  study: true,
  study_at: "19:00",
  reading: true,
  reading_at: "08:00",
  encouragement: false,
  encouragement_at: "08:00",
  memory_sent_on: null,
  study_sent_on: null,
  reading_sent_on: null,
  encouragement_sent_on: null,
  memory_due_on: null,
  memory_done_on: null,
  last_read_on: null,
  read_streak: 0,
  study_plan_id: null,
  study_title: null,
  study_next_day: null,
  study_done_on: null,
  translation: "BSB",
  memory_cards: 3,
  memory_new: 0,
  last_study_on: null,
  memory_nudged_on: null,
  study_nudged_on: null,
};
const TODAY = "2026-12-04";

test("each type goes out at its own local time, once a day, within two hours", () => {
  const at = (iso: string) => new Date(iso);
  assert.deepEqual(localClock("America/Chicago", at("2026-12-04T14:10:00Z")), { date: TODAY, minutes: 8 * 60 + 10 });
  assert.deepEqual(dueTypes(BASE, at("2026-12-04T13:50:00Z")), [], "7:50 AM is too early");
  assert.deepEqual(dueTypes(BASE, at("2026-12-04T14:00:00Z")), ["reading"]);
  assert.deepEqual(dueTypes({ ...BASE, reading_sent_on: TODAY }, at("2026-12-04T14:15:00Z")), [], "already went today");
  assert.deepEqual(dueTypes(BASE, at("2026-12-04T16:30:00Z")), [], "10:30 AM is past the window");
  assert.deepEqual(dueTypes({ ...BASE, encouragement: true }, at("2026-12-04T14:05:00Z")), ["reading", "encouragement"]);
  assert.deepEqual(dueTypes({ ...BASE, enabled: false }, at("2026-12-04T14:05:00Z")), []);
  assert.deepEqual(dueTypes({ ...BASE, reading: false }, at("2026-12-04T14:05:00Z")), []);
  assert.deepEqual(dueTypes({ ...BASE, time_zone: "America/New_York" }, at("2026-12-04T13:05:00Z")), ["reading"]);
});

test("reminders only come when there's something to do", () => {
  assert.equal(messageFor("reading", { ...BASE, last_read_on: TODAY }, TODAY), null);
  assert.equal(messageFor("reading", BASE, TODAY)?.url, "/read");
  const streak = messageFor("reading", { ...BASE, last_read_on: "2026-12-03", read_streak: 6 }, TODAY);
  assert.equal(streak?.title, "Keep your 6-day streak going");

  const due = { ...BASE, memory_due_on: "2026-12-02" };
  assert.equal(messageFor("memory", due, TODAY)?.kind, "memory");
  assert.equal(messageFor("memory", { ...due, memory_done_on: TODAY, memory_nudged_on: "2026-12-01" }, TODAY), null);
  assert.equal(messageFor("memory", { ...BASE, memory_due_on: "2026-12-06", memory_nudged_on: "2026-11-01" }, TODAY), null, "verses due soon");

  const study = { ...BASE, study_plan_id: "big-questions", study_title: "30 Big Questions", study_next_day: 4 };
  assert.equal(messageFor("study", study, TODAY)?.title, "30 Big Questions: day 4");
  assert.equal(messageFor("study", study, TODAY)?.url, "/study/plans/big-questions?day=4");
  assert.equal(messageFor("study", { ...study, study_done_on: TODAY }, TODAY), null, "a day already done today");
});

test("weekly nudges to add a verse or start a study", () => {
  const none = { ...BASE, memory_cards: 0 };
  assert.equal(messageFor("memory", none, TODAY)?.title, "Pick a verse to carry this week");
  assert.equal(messageFor("memory", { ...none, memory_nudged_on: "2026-11-30" }, TODAY), null, "less than a week since");
  assert.ok(messageFor("memory", { ...none, memory_nudged_on: "2026-11-27" }, TODAY));
  assert.equal(messageFor("memory", { ...BASE, memory_due_on: "2027-01-10" }, TODAY)?.kind, "memory-nudge", "nothing due for weeks");
  assert.equal(messageFor("memory", { ...BASE, memory_new: 2 }, TODAY)?.title, "Verses waiting to learn");

  assert.equal(messageFor("study", BASE, TODAY)?.kind, "study-nudge");
  assert.equal(messageFor("study", { ...BASE, last_study_on: "2026-12-03" }, TODAY), null, "studied yesterday");
  assert.equal(messageFor("study", { ...BASE, last_study_on: "2026-12-01" }, TODAY)?.url, "/study");
  assert.equal(messageFor("study", { ...BASE, study_nudged_on: "2026-12-01" }, TODAY), null);
});

test("encouragement quotes the app's text in the reader's translation", () => {
  assert.equal(ENCOURAGEMENT.length, 30);
  for (const v of ENCOURAGEMENT) for (const t of ["BSB", "WEB", "KJV"] as const) assert.ok(v.text[t].length > 10, v.reference);
  const kjv = messageFor("encouragement", { ...BASE, translation: "KJV" }, TODAY)!;
  const verse = ENCOURAGEMENT.find((v) => kjv.body.endsWith(v.reference))!;
  assert.equal(kjv.body, `“${verse.text.KJV}” ${verse.reference}`);
  assert.match(kjv.url, /^\/read\/[a-z0-9]+\/\d+\?v=\d+/);
  assert.notEqual(messageFor("encouragement", BASE, "2026-12-05")!.body, messageFor("encouragement", BASE, TODAY)!.body);
});

test("reminders due at the same time arrive as one", () => {
  const a = messageFor("memory", { ...BASE, memory_due_on: TODAY }, TODAY)!;
  const b = messageFor("reading", BASE, TODAY)!;
  const one = combine([a, b])!;
  assert.equal(one.title, a.title);
  assert.equal(one.url, a.url);
  assert.equal(one.body, "Memory verses are ready for review. Today's reading is waiting.");
  assert.equal(combine([b]), b);
  assert.equal(combine([]), null);
});

test("the app sends counts and dates only", () => {
  const at = new Date("2026-12-04T10:00:00-06:00");
  let deck: MemoryCard[] = [];
  deck = addCard(deck, { id: "john-3-16-16", verseReference: "John 3:16", verseText: "For God so loved", translation: "BSB" }, at).deck;
  deck = addCard(deck, { id: "psalms-23-1-1", verseReference: "Psalm 23:1", verseText: "The LORD is my shepherd", translation: "BSB" }, at).deck;
  deck = [previewOutcomes(deck[0], "review", "learn", at, 1).good.card, deck[1]];
  const facts = reminderFacts(
    {
      memoryDeck: deck,
      memoryReviewDoneDate: null,
      lastReadDate: "2026-12-03",
      currentReadStreak: 4,
      activePlanId: null,
      planProgress: { old: { startedOn: "2026-11-01", done: { 1: "2026-11-01", 2: "2026-11-02" }, updatedAt: 0 } },
      translation: "BSB",
    },
    "America/Chicago"
  );
  assert.equal(facts.memory_cards, 2);
  assert.equal(facts.memory_new, 1);
  assert.match(facts.memory_due_on!, /^2026-12-0\d$/);
  assert.equal(facts.last_study_on, "2026-11-02");
  assert.equal(facts.study_plan_id, null);
  assert.ok(!JSON.stringify(facts).includes("shepherd"));
});
