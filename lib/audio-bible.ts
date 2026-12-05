/**
 * The audio Bible in Read: the Berean Standard Bible read aloud, one MP3 per chapter (Cloudflare R2,
 * constants/audio.ts) with each verse's start and end time (data/audio/bsb/<book>.json). The player
 * state lives here so it outlasts the chapter screen: when a chapter ends, the next one starts and
 * the screen follows it.
 */
import { create } from "zustand";

import { AUDIO_RATES, chapterAudioUrl } from "../constants/audio";
import { audioTimingLoaders } from "../data/audio/bsb";
import { useAppStore } from "../store/useAppStore";
import type { BookAudioTimings, ChapterAudioTimings } from "./audio-bible-types";
import { rangeBounds, verseAt, verseStart } from "./audio-timings";
import * as engine from "./audio-engine";
import { BOOKS, chapterTitle, getBook } from "./bible";

export interface AudioBibleState {
  /** The player bar is showing. */
  open: boolean;
  book: string | null;
  chapter: number | null;
  playing: boolean;
  loading: boolean;
  failed: boolean;
  /** Seconds into the chapter. */
  time: number;
  /** The verse being read, or null during the chapter's heading. */
  verse: number | null;
  timings: ChapterAudioTimings | null;
  /** Bumped when one chapter runs into the next, so the screen showing the old one can follow. */
  advanced: { from: { book: string; chapter: number }; seq: number } | null;
}

export const useAudioBible = create<AudioBibleState>()(() => ({
  open: false,
  book: null,
  chapter: null,
  playing: false,
  loading: false,
  failed: false,
  time: 0,
  verse: null,
  timings: null,
  advanced: null,
}));

const set = useAudioBible.setState;
const get = useAudioBible.getState;

/** The chapter the engine holds ("book:chapter"), or null after a stop. */
let loadedKey: string | null = null;

/** A few verses playing for Memory's Listen: stops (or loops) at the last one, never runs on. */
interface RangePlay {
  from: number;
  to: number;
  loop: boolean;
  onLoop: () => void;
  onEnd: () => void;
  onFail: () => void;
  /** Reached the last verse and stopped; a late time update mustn't end it twice. */
  ended?: boolean;
}
let range: RangePlay | null = null;

function endOfRange(r: RangePlay) {
  if (r.loop) {
    engine.seek(r.from);
    engine.play();
    r.onLoop();
    return;
  }
  r.ended = true;
  engine.pause();
  set({ playing: false });
  r.onEnd();
}

const bookTimings = new Map<string, BookAudioTimings>();
const loadingTimings = new Map<string, Promise<BookAudioTimings | null>>();

/** Loads a book's verse timings (cached). Call early, so Play can seek at once. */
export function prefetchTimings(bookId: string): Promise<BookAudioTimings | null> {
  const have = bookTimings.get(bookId);
  if (have) return Promise.resolve(have);
  const pending = loadingTimings.get(bookId);
  if (pending) return pending;
  const loader = audioTimingLoaders[bookId];
  if (!loader) return Promise.resolve(null);
  const promise = loader()
    .then((mod) => {
      bookTimings.set(bookId, mod.default);
      return mod.default;
    })
    .catch(() => null)
    .finally(() => loadingTimings.delete(bookId));
  loadingTimings.set(bookId, promise);
  return promise;
}

function chapterTimings(bookId: string, chapter: number): ChapterAudioTimings | null {
  return bookTimings.get(bookId)?.c[chapter - 1] ?? null;
}

/** Whether this chapter has audio (every chapter of the BSB does). */
export function hasAudio(bookId: string): boolean {
  return bookId in audioTimingLoaders;
}

function trackTitle(bookId: string, chapter: number): string {
  const book = getBook(bookId);
  return book ? chapterTitle(book.name, chapter) : `${bookId} ${chapter}`;
}

function nextChapter(bookId: string, chapter: number) {
  const index = BOOKS.findIndex((b) => b.id === bookId);
  const book = BOOKS[index];
  if (!book) return null;
  if (chapter < book.chapters) return { book: book.id, chapter: chapter + 1 };
  const other = BOOKS[index + 1];
  return other ? { book: other.id, chapter: 1 } : null;
}

function start(bookId: string, chapter: number, fromVerse?: number) {
  range = null;
  const timings = chapterTimings(bookId, chapter);
  const at = fromVerse && fromVerse > 1 ? (verseStart(timings, fromVerse) ?? 0) : 0;
  set({
    open: true,
    book: bookId,
    chapter,
    failed: false,
    loading: true,
    time: at,
    verse: fromVerse ?? null,
    timings,
  });
  engine.setRate(useAppStore.getState().audioRate);
  loadedKey = `${bookId}:${chapter}`;
  engine.load(chapterAudioUrl(bookId, chapter), at, {
    title: trackTitle(bookId, chapter),
    artist: "Berean Standard Bible",
  });
  if (!timings) {
    // Timings arrive after the tap; jump to the verse once they do.
    void prefetchTimings(bookId).then(() => {
      const state = get();
      if (state.book !== bookId || state.chapter !== chapter) return;
      const loaded = chapterTimings(bookId, chapter);
      set({ timings: loaded, verse: verseAt(loaded, engine.currentTime()) });
      if (fromVerse && fromVerse > 1) {
        const seekTo = verseStart(loaded, fromVerse);
        if (seekTo !== null && engine.currentTime() < seekTo) engine.seek(seekTo);
      }
    });
  }
}

engine.setHandlers({
  onTime: (seconds) => {
    if (range && !range.ended && seconds >= range.to) return endOfRange(range);
    const state = get();
    const verse = verseAt(state.timings, seconds);
    if (verse !== state.verse || Math.abs(seconds - state.time) >= 0.5) set({ time: seconds, verse });
  },
  onPlaying: (playing) => {
    if (get().playing !== playing) set({ playing });
  },
  onLoading: (loading) => {
    if (get().loading !== loading) set({ loading });
  },
  onError: () => {
    set({ failed: true, loading: false, playing: false });
    range?.onFail();
  },
  onEnded: () => {
    if (range) {
      if (!range.ended) endOfRange(range);
      return;
    }
    const { book, chapter, advanced } = get();
    if (!book || !chapter) return;
    const next = nextChapter(book, chapter);
    if (!next) {
      set({ playing: false, time: 0, verse: null });
      return;
    }
    void prefetchTimings(next.book);
    set({ advanced: { from: { book, chapter }, seq: (advanced?.seq ?? 0) + 1 } });
    start(next.book, next.chapter);
  },
  onRemote: (action) => (action === "next" ? stepVerse(1) : stepVerse(-1)),
});

/** Plays a chapter, from a verse if given. Call from the tap that asked for it. */
export function playChapter(bookId: string, chapter: number, fromVerse?: number) {
  const state = get();
  if (range) {
    stopRange();
    return start(bookId, chapter, fromVerse);
  }
  if (loadedKey === `${bookId}:${chapter}` && !state.failed) {
    if (fromVerse) seekVerse(fromVerse);
    engine.play();
    set({ open: true });
    return;
  }
  start(bookId, chapter, fromVerse);
}

/** Shows the player on a chapter without playing it (after paging to another chapter while paused). */
export function cueChapter(bookId: string, chapter: number) {
  engine.stop();
  loadedKey = null;
  set({
    book: bookId,
    chapter,
    playing: false,
    loading: false,
    failed: false,
    time: 0,
    verse: null,
    timings: chapterTimings(bookId, chapter),
  });
  void prefetchTimings(bookId).then(() => {
    const state = get();
    if (state.book === bookId && state.chapter === chapter) set({ timings: chapterTimings(bookId, chapter) });
  });
}

export function togglePlay() {
  const { book, chapter, playing, failed, time } = get();
  if (!book || !chapter) return;
  if (playing) {
    engine.pause();
    return;
  }
  // Nothing loaded yet (cued, or failed): start the chapter where it was.
  if (failed || loadedKey !== `${book}:${chapter}`) {
    start(book, chapter, time > 0 ? (verseAt(get().timings, time) ?? undefined) : undefined);
    return;
  }
  engine.play();
}

export function seekVerse(verse: number) {
  const at = verseStart(get().timings, verse);
  if (at === null) return;
  engine.seek(at);
  set({ verse, time: at });
}

/** The next (1) or previous (-1) verse. Previous goes to the start of this verse if it's well under way. */
export function stepVerse(step: 1 | -1) {
  const { timings, verse } = get();
  if (!timings) return;
  const verses = timings[2];
  const now = engine.currentTime();
  const index = verse === null ? -1 : verses.findIndex((v) => v[0] === verse);
  if (step === 1) {
    const target = verses[index + 1];
    if (target) seekVerse(target[0]);
    return;
  }
  const current = verses[index];
  if (current && now - current[1] > 2) seekVerse(current[0]);
  else if (index > 0) seekVerse(verses[index - 1][0]);
  else {
    engine.seek(0);
    set({ time: 0, verse: null });
  }
}

/** Moves to the next speed in AUDIO_RATES, back to 1x after the fastest. */
export function cycleRate() {
  const now = useAppStore.getState().audioRate;
  const index = AUDIO_RATES.findIndex((r) => Math.abs(r - now) < 0.01);
  const next = AUDIO_RATES[(index + 1) % AUDIO_RATES.length];
  useAppStore.getState().setAudioRate(next);
  engine.setRate(next);
}

export function pauseAudio() {
  if (get().playing) engine.pause();
}

export function closePlayer() {
  engine.stop();
  loadedKey = null;
  set({ open: false, playing: false, loading: false, failed: false, time: 0, verse: null });
}

// The audio belongs to the reader: leaving it for another screen pauses it. Paging from one
// chapter to the next swaps one chapter screen for another, so a blur only counts if no chapter
// screen has come into focus shortly after.
let focusedReaders = 0;
let blurTimer: ReturnType<typeof setTimeout> | null = null;
export function readerFocused() {
  focusedReaders += 1;
  if (blurTimer) clearTimeout(blurTimer);
  blurTimer = null;
}
export function readerBlurred() {
  focusedReaders = Math.max(0, focusedReaders - 1);
  if (blurTimer) clearTimeout(blurTimer);
  blurTimer = setTimeout(() => {
    blurTimer = null;
    if (focusedReaders === 0) pauseAudio();
  }, 600);
}

/**
 * Plays verses startVerse..endVerse of a chapter for Memory's Listen, then stops (or loops), with
 * the Read player bar left closed. Call from the press that asked for sound. False when the
 * chapter's timings haven't loaded (prefetchTimings first), so the caller can use device speech.
 */
export function playRange(
  bookId: string,
  chapter: number,
  startVerse: number,
  endVerse: number,
  opts: { rate: number; loop: boolean; onLoop: () => void; onEnd: () => void; onFail: () => void }
): boolean {
  const timings = chapterTimings(bookId, chapter);
  const bounds = rangeBounds(timings, startVerse, endVerse);
  if (!bounds) return false;
  const key = `${bookId}:${chapter}`;
  const reuse = loadedKey === key && !get().failed;
  range = { ...bounds, loop: opts.loop, onLoop: opts.onLoop, onEnd: opts.onEnd, onFail: opts.onFail };
  set({ open: false, book: bookId, chapter, failed: false, time: bounds.from, verse: startVerse, timings });
  engine.setRate(opts.rate);
  if (reuse) {
    engine.seek(bounds.from);
    engine.play();
  } else {
    loadedKey = key;
    set({ loading: true });
    engine.load(chapterAudioUrl(bookId, chapter), bounds.from, {
      title: trackTitle(bookId, chapter),
      artist: "Berean Standard Bible",
    });
  }
  return true;
}

export function setRangeLoop(loop: boolean) {
  if (range) range.loop = loop;
}

export function setRangeRate(rate: number) {
  if (range) engine.setRate(rate);
}

export function pauseRange() {
  if (range) engine.pause();
}

export function resumeRange() {
  if (!range) return;
  if (range.ended) {
    range.ended = false;
    engine.seek(range.from);
  }
  engine.play();
}

/** Ends a Memory playback (leaving the exercise, or moving on to say it back). */
export function stopRange() {
  if (!range) return;
  range = null;
  engine.stop();
  loadedKey = null;
  set({ playing: false, loading: false, time: 0, verse: null });
}
