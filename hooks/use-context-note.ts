import { useEffect, useState } from "react";

import {
  cachedContextNotes,
  findChapterNote,
  findContextNote,
  loadContextNotes,
  type ContextNote,
} from "../data/study/context-notes";

/**
 * The Setting note for a chapter, or for a verse range when start is given. A book's notes load
 * on first use and stay cached; until then (or if they can't load) this returns null, so callers
 * simply show nothing extra.
 */
export function useContextNote(
  bookId: string,
  chapter: number,
  start?: number,
  end?: number
): ContextNote | null {
  const [notes, setNotes] = useState(() => cachedContextNotes(bookId));
  const [loadedFor, setLoadedFor] = useState(bookId);

  // A new book: show what's cached for it right away, never the last book's notes.
  if (loadedFor !== bookId) {
    setLoadedFor(bookId);
    setNotes(cachedContextNotes(bookId));
  }

  useEffect(() => {
    if (cachedContextNotes(bookId)) return;
    let live = true;
    loadContextNotes(bookId).then(
      (loaded) => {
        if (live) setNotes(loaded);
      },
      () => {}
    );
    return () => {
      live = false;
    };
  }, [bookId]);

  if (!notes || loadedFor !== bookId) return null;
  return start === undefined
    ? findChapterNote(notes, bookId, chapter)
    : findContextNote(notes, bookId, chapter, start, end);
}
