/** One chapter's timings: [duration, heading [start, end] or null, verses [[verse, start, end], ...]] (seconds). */
export type ChapterAudioTimings = [number, [number, number] | null, [number, number, number][]];

/** A book's timings, chapter 1 first. */
export type BookAudioTimings = { c: ChapterAudioTimings[] };
