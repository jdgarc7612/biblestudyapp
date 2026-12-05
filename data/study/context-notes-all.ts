/**
 * Every Setting note in one list, in search order. For tests and scripts only: the app loads
 * notes a book at a time through context-notes.ts, so importing this would bring them all back
 * into the first download.
 */

import type { ContextNote } from "./context-notes";
import { CONTEXT_NOTES_FAVORITES } from "./context-notes-favorites";
import { CONTEXT_NOTES_GOSPELS_ACTS } from "./context-notes-gospels-acts";
import { CONTEXT_NOTES_PAUL } from "./context-notes-paul";
import { CONTEXT_NOTES_LETTERS_REVELATION } from "./context-notes-letters-revelation";
import { CONTEXT_NOTES_GENESIS_PSALMS_PROVERBS } from "./context-notes-genesis-psalms-proverbs";
import { CONTEXT_NOTES_LAW_HISTORY_PROPHETS } from "./context-notes-law-history-prophets";
import { CONTEXT_NOTES_SAMUEL_WISDOM_JEREMIAH } from "./context-notes-samuel-wisdom-jeremiah";
import { CONTEXT_NOTES_LAW_KINGS_CHRONICLES } from "./context-notes-law-kings-chronicles";
import { CONTEXT_NOTES_RETURN_PROPHETS } from "./context-notes-return-prophets";

export const CONTEXT_NOTES: ContextNote[] = [
  ...CONTEXT_NOTES_FAVORITES,
  // ── New Testament, every chapter (Nov 22) ─────────────────────
  ...CONTEXT_NOTES_GOSPELS_ACTS,
  ...CONTEXT_NOTES_PAUL,
  ...CONTEXT_NOTES_LETTERS_REVELATION,
  // ── Old Testament, every chapter (Nov 23) ─────────────────────
  ...CONTEXT_NOTES_GENESIS_PSALMS_PROVERBS,
  ...CONTEXT_NOTES_LAW_HISTORY_PROPHETS,
  ...CONTEXT_NOTES_SAMUEL_WISDOM_JEREMIAH,
  ...CONTEXT_NOTES_LAW_KINGS_CHRONICLES,
  ...CONTEXT_NOTES_RETURN_PROPHETS,
];
