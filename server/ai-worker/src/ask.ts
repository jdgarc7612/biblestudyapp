/**
 * Ask AI: checks a question request. No SDK imports, so the app's tests can run it with plain Node.
 */
import { BadRequest } from "./reflect";

export const MAX_QUESTION_CHARS = 1500;
const MAX_VERSE_CHARS = 4000;
const MAX_HISTORY_MESSAGES = 8;
/** Earlier questions stay short; earlier answers can be long, so follow-ups keep their context. */
export const MAX_USER_HISTORY_CHARS = 2500;
export const MAX_ASSISTANT_HISTORY_CHARS = 6000;
const TRANSLATIONS = new Set(["WEB", "BSB", "KJV"]);

export interface AskBody {
  question?: unknown;
  verse?: { reference?: unknown; text?: unknown } | null;
  translation?: unknown;
  history?: unknown;
}

export interface ValidAsk {
  question: string;
  verse?: { reference: string; text: string };
  translation?: string;
  history: { role: "user" | "assistant"; content: string }[];
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function validateAsk(body: AskBody): ValidAsk {
  const question = str(body.question);
  if (!question) throw new BadRequest("Please include a question.");
  if (question.length > MAX_QUESTION_CHARS) {
    throw new BadRequest(`Questions can be up to ${MAX_QUESTION_CHARS} characters.`);
  }

  let verse: ValidAsk["verse"];
  if (body.verse && typeof body.verse === "object") {
    const reference = str(body.verse.reference).slice(0, 80);
    const text = str(body.verse.text).slice(0, MAX_VERSE_CHARS);
    if (reference && text) verse = { reference, text };
  }

  const translation = TRANSLATIONS.has(str(body.translation)) ? str(body.translation) : undefined;

  const history: ValidAsk["history"] = [];
  if (Array.isArray(body.history)) {
    for (const m of body.history.slice(-MAX_HISTORY_MESSAGES)) {
      if (!m || typeof m !== "object") continue;
      const role = (m as { role?: unknown }).role;
      if (role !== "user" && role !== "assistant") continue;
      const max = role === "assistant" ? MAX_ASSISTANT_HISTORY_CHARS : MAX_USER_HISTORY_CHARS;
      const content = str((m as { content?: unknown }).content).slice(0, max);
      if (content) history.push({ role, content });
    }
  }
  // The conversation must start with the reader, and roles must alternate.
  while (history.length && history[0].role !== "user") history.shift();
  const alternating: ValidAsk["history"] = [];
  for (const m of history) {
    const last = alternating[alternating.length - 1];
    if (last && last.role === m.role) last.content += `\n\n${m.content}`;
    else alternating.push({ ...m });
  }
  // Joined turns keep the same limit as a single one.
  for (const m of alternating) {
    m.content = m.content.slice(0, m.role === "assistant" ? MAX_ASSISTANT_HISTORY_CHARS : MAX_USER_HISTORY_CHARS);
  }
  if (alternating.length && alternating[alternating.length - 1].role === "user") alternating.pop();

  return { question, verse, translation, history: alternating };
}
