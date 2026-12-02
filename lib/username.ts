/**
 * Usernames and the name friends see. Plain helpers (no React, no Supabase) so they can be
 * tested. supabase/study-together.sql runs the same checks on the server with the same word
 * lists (tests/username.test.ts keeps the two in step), so the app can't be talked past them.
 */

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const FRIEND_NAME_MAX = 40;

/** Found anywhere in a username or name, after number-for-letter swaps (f4ith → faith). */
export const BLOCKED_ANYWHERE = [
  "fuck", "shit", "cunt", "nigger", "nigga", "faggot", "bitch", "whore", "slut", "porn",
  "pussy", "penis", "vagina", "dildo", "bastard", "asshole", "motherf", "jizz", "wank",
  "piss", "retard", "kike", "hitler", "kkk", "sexy", "boobs", "twat", "blowjob",
];

/** Only as a whole word: these hide inside ordinary words (classic, peacock, spicy, grapes). */
export const BLOCKED_WORDS = [
  "ass", "arse", "cum", "sex", "tit", "tits", "dick", "cock", "hoe", "hoes", "fag", "spic",
  "chink", "nazi", "rape", "rapist", "damn", "nude", "nudes", "xxx", "anal",
];

/** Usernames nobody can take, so no one can pass as Omeora or as God. */
export const RESERVED_USERNAMES = [
  "omeora", "omeoraapp", "admin", "administrator", "support", "help", "helpdesk", "staff",
  "official", "moderator", "mod", "mods", "team", "system", "root", "null", "undefined",
  "me", "you", "jesus", "christ", "jesuschrist", "god", "lord", "holyspirit",
];

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "9": "g" };

/** "@Grace_Notes " → "grace_notes". Only trims, lowercases and drops a leading @. */
export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, "").toLowerCase();
}

/** True when nothing rude is hidden in the text. Works on usernames and on names. */
export function isClean(text: string): boolean {
  const lower = text.toLowerCase();
  const swapped = lower.replace(/[01345789]/g, (c) => LEET[c] ?? c).replace(/[^a-z]/g, "");
  if (BLOCKED_ANYWHERE.some((w) => swapped.includes(w))) return false;
  const words = lower.split(/[^a-z]+/).filter(Boolean);
  return !words.some((w) => BLOCKED_WORDS.includes(w));
}

/** Why a username can't be used, or null when it's fine. Expects normalizeUsername's output. */
export function usernameProblem(name: string): string | null {
  if (name.length < USERNAME_MIN) return `Use at least ${USERNAME_MIN} characters.`;
  if (name.length > USERNAME_MAX) return `Use ${USERNAME_MAX} characters or fewer.`;
  if (!/^[a-z0-9_]+$/.test(name)) return "Use only letters, numbers and underscores.";
  if (!/[a-z]/.test(name)) return "Include at least one letter.";
  if (RESERVED_USERNAMES.includes(name.replace(/_/g, ""))) return "That username is reserved. Try another.";
  if (!isClean(name)) return "Please choose a different username.";
  return null;
}

/** Why a name can't be shown to friends, or null when it's fine. Empty is fine (no name). */
export function friendNameProblem(raw: string): string | null {
  const name = raw.trim();
  if (!name) return null;
  if (name.length > FRIEND_NAME_MAX) return `Use ${FRIEND_NAME_MAX} characters or fewer.`;
  if (!/^[\p{L}\p{M}' .-]+$/u.test(name)) return "Use letters, spaces, hyphens and apostrophes.";
  if (!isClean(name)) return "Please choose a different name.";
  return null;
}

/** A suggestion from a first name: "Grace Ann" → "graceann". Empty when nothing usable. */
export function suggestUsername(displayName: string): string {
  const base = displayName
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, USERNAME_MAX);
  return base === "you" || base.length < USERNAME_MIN || usernameProblem(base) ? "" : base;
}

/**
 * Free-name ideas to offer when the wanted username is taken: "josh" with the name
 * "Josh Garcia" → josh_garcia, joshgarcia, josh_g, josh_reads, josh plus a short number.
 * Only names that pass `usernameProblem` come back, without duplicates, at most `max`.
 * `random` is there so tests get the same numbers every time.
 */
export function usernameIdeas(wanted: string, displayName: string, max = 8, random: () => number = Math.random): string[] {
  const words = displayName
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const base = wanted.replace(/_+$/, "").slice(0, USERNAME_MAX - 3) || words[0] || "";
  if (!base) return [];
  const rest = words.filter((w) => w !== base);
  const last = rest[rest.length - 1];
  const n = (lo: number, hi: number) => String(lo + Math.floor(random() * (hi - lo)));
  const raw = [
    last && `${base}_${last}`,
    last && `${base}${last}`,
    last && `${base}_${last[0]}`,
    `${base}_reads`,
    `${base}${n(10, 100)}`,
    `${base}_${n(10, 100)}`,
    `${base}${n(100, 1000)}`,
    `the_${base}`,
  ];
  const seen = new Set<string>([wanted]);
  const ideas: string[] = [];
  for (const r of raw) {
    if (!r) continue;
    const name = r.slice(0, USERNAME_MAX).replace(/_+$/, "");
    if (seen.has(name) || usernameProblem(name)) continue;
    seen.add(name);
    ideas.push(name);
    if (ideas.length === max) break;
  }
  return ideas;
}
