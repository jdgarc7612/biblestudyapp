/**
 * Listen and pray: prayer that starts by listening to Scripture. Be still over one verse, read a
 * short passage twice, notice the phrase that stands out, then pray it back in four short parts
 * (Luther's "simple way to pray": what it teaches, thanks, confession, a request).
 *
 * A session is saved as a Study journal study with the "prayerful" method (lib/study-journal.ts):
 * `read` keeps the phrase, `reflect` why it matters, `respond` the four parts as labelled lines.
 * Nothing here calls the AI. The app never says what God is telling someone; it keeps them in the text.
 * Plain helpers (no React) so they can be tested.
 */
import { passageReference, type Passage } from "./study-journal";

/** The four parts of praying a passage back, in order. */
export type Strand = "learn" | "thank" | "confess" | "ask";

export interface StrandInfo {
  id: Strand;
  /** Also the line label in the saved prayer ("Learn: …"). */
  label: string;
  prompt: string;
  placeholder: string;
}

export const STRANDS: StrandInfo[] = [
  { id: "learn", label: "Learn", prompt: "What does this passage show you about God?", placeholder: "You are…" },
  { id: "thank", label: "Thank", prompt: "What does it move you to thank him for?", placeholder: "Thank you for…" },
  { id: "confess", label: "Confess", prompt: "Is there anything it shows you to confess?", placeholder: "Forgive me for…" },
  { id: "ask", label: "Ask", prompt: "What will you ask him for, in light of it?", placeholder: "Help me…" },
];

export type Strands = Partial<Record<Strand, string>>;

/** The four parts as one prayer, a labelled line each, leaving out empty ones. */
export function composePrayer(strands: Strands): string {
  return STRANDS.map((s) => [s.label, (strands[s.id] ?? "").trim().replace(/\s*\n+\s*/g, " ")] as const)
    .filter(([, text]) => text)
    .map(([label, text]) => `${label}: ${text}`)
    .join("\n");
}

/** The four parts back out of a saved prayer. Writing without a label counts as Learn. */
export function parsePrayer(text: string | undefined): Strands {
  const out: Strands = {};
  for (const raw of (text ?? "").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const strand = STRANDS.find((s) => line.toLowerCase().startsWith(`${s.label.toLowerCase()}:`));
    if (strand) out[strand.id] = [out[strand.id], line.slice(strand.label.length + 1).trim()].filter(Boolean).join(" ");
    else out.learn = [out.learn, line].filter(Boolean).join(" ");
  }
  return out;
}

/** Minutes of quiet offered before reading; 0 skips it. */
export const QUIET_MINUTES = [1, 3, 5] as const;

/**
 * Short passages that reward slow reading, many of them about hearing God through his Word.
 * One is offered each day; any passage can be picked instead.
 */
export const LISTEN_PASSAGES: Passage[] = [
  { book: "psalms", chapter: 46, start: 1, end: 3 },
  { book: "1samuel", chapter: 3, start: 8, end: 10 },
  { book: "matthew", chapter: 11, start: 28, end: 30 },
  { book: "psalms", chapter: 23, start: 1, end: 4 },
  { book: "luke", chapter: 10, start: 38, end: 42 },
  { book: "isaiah", chapter: 40, start: 28, end: 31 },
  { book: "john", chapter: 10, start: 27, end: 30 },
  { book: "psalms", chapter: 62, start: 5, end: 8 },
  { book: "philippians", chapter: 4, start: 6, end: 7 },
  { book: "lamentations", chapter: 3, start: 22, end: 26 },
  { book: "john", chapter: 15, start: 4, end: 5 },
  { book: "isaiah", chapter: 55, start: 10, end: 11 },
  { book: "psalms", chapter: 139, start: 1, end: 6 },
  { book: "romans", chapter: 8, start: 38, end: 39 },
  { book: "psalms", chapter: 143, start: 8, end: 10 },
  { book: "james", chapter: 1, start: 22, end: 25 },
  { book: "psalms", chapter: 119, start: 105, end: 108 },
  { book: "isaiah", chapter: 30, start: 15, end: 15 },
  { book: "hebrews", chapter: 4, start: 12, end: 13 },
  { book: "psalms", chapter: 27, start: 4, end: 5 },
  { book: "mark", chapter: 1, start: 35, end: 38 },
];

/** The day's passage: the same all day, a different one each day. */
export function todaysListenPassage(date: Date = new Date()): Passage {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
  return LISTEN_PASSAGES[((day % LISTEN_PASSAGES.length) + LISTEN_PASSAGES.length) % LISTEN_PASSAGES.length];
}

export function listenReference(p: Passage): string {
  return passageReference(p);
}

/** A passage's words, one token per word, each knowing its verse. */
export interface WordToken {
  verse: number;
  text: string;
}

export function tokenize(verses: { verse: number; text: string }[]): WordToken[] {
  return verses.flatMap((v) => v.text.split(/\s+/).filter(Boolean).map((text) => ({ verse: v.verse, text })));
}

/** The words from `from` to `to` (either order) as a phrase, without outer punctuation or quotes. */
export function phraseOf(tokens: WordToken[], from: number, to: number): string {
  const a = Math.max(0, Math.min(from, to));
  const b = Math.min(tokens.length - 1, Math.max(from, to));
  if (b < a) return "";
  return tokens
    .slice(a, b + 1)
    .map((t) => t.text)
    .join(" ")
    .replace(/^[\s"“”‘’'(\[]+|[\s"“”‘’'.,;:!?)\]]+$/g, "");
}

/**
 * Tapping words to pick a phrase: the first tap picks a word, a tap further on stretches it into
 * a phrase (up to `max` words), and a tap inside it or before it starts again from that word.
 */
export function tapWord(
  sel: { from: number; to: number } | null,
  index: number,
  max = 12
): { from: number; to: number } {
  if (!sel || (index >= sel.from && index <= sel.to) || index < sel.from) return { from: index, to: index };
  if (sel.from === sel.to && index - sel.from < max) return { from: sel.from, to: index };
  return { from: index, to: index };
}

/** "What does “ever-present help” mean in Psalm 46:1-3?", for Ask AI. It asks about the text. */
export function askAboutPhrase(phrase: string, reference: string): string {
  return `What does “${phrase}” mean in ${reference}?`;
}
