/**
 * Keeps offensive words out of what people share with others (usernames, About lines, circle
 * check-ins, prayer requests, shared study answers, church and circle names). Apple asks apps
 * with shared content to filter objectionable material before it's posted.
 *
 * Words the Bible itself uses in older translations (ass, hell, damn, bastard, whore, piss,
 * Shittim, cock) are deliberately not on the list, so quoting Scripture always goes through.
 */

const BLOCKED: RegExp[] = [
  /\b(mother)?f+u+c+k\w*/,
  /\bf+u+k+(ing|er|ed)?\b/,
  /\bsh+i+t(s|ty|ting|ted|head|heads|hole|holes|e|show)?\b/,
  /\bbullshit\w*/,
  /\bc+u+n+t\w*/,
  /\bb+i+t+c+h\w*/,
  /\bassholes?\b/,
  /\bjackass(es)?\b/,
  /\bdickheads?\b/,
  /\bpuss(y|ies)\b/,
  /\bsluts?\b|\bslutty\b/,
  /\bporn\w*/,
  /\bn+i+g+g+(a|ah|as|az|er|ers|uh)\b/,
  /\bfag(s|got|gots|gy)?\b/,
  /\bretard(s|ed)?\b/,
  /\bkikes?\b/,
  /\bspics?\b/,
  /\bwetbacks?\b/,
  /\btrann(y|ies)\b/,
];

const LOOKALIKES: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i" };

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[0134578@$!]/g, (c) => LOOKALIKES[c] ?? c)
    // "f.u.c.k" and "f u c k": drop separators between single letters
    .replace(/\b(\w)([\s._*-]+)(?=\w\b)/g, "$1");
}

/** True if the text has a word Omeora doesn't allow in shared content. */
export function hasBlockedWord(text: string): boolean {
  if (!text) return false;
  const t = normalize(text);
  return BLOCKED.some((re) => re.test(t));
}

export const BLOCKED_WORD_MESSAGE = "Please take out the offensive language and try again.";

/** Server calls that post words other people will see. Reports and feedback are left alone. */
const SHARED_TEXT_CALLS = new Set([
  "set_username",
  "set_bio",
  "start_circle",
  "save_checkin",
  "add_circle_prayer",
  "add_church",
  "set_church_leader",
  "share_group_answer",
  "add_group_prayer",
]);

/** The message to show if a call would post a blocked word, else null. */
export function blockedWordError(fn: string, args?: Record<string, unknown>): string | null {
  if (!args || !SHARED_TEXT_CALLS.has(fn)) return null;
  for (const v of Object.values(args)) {
    if (typeof v === "string" && hasBlockedWord(v)) return BLOCKED_WORD_MESSAGE;
  }
  return null;
}
