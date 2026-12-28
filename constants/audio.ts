/**
 * Where the audio Bible MP3s are served from (Cloudflare R2 bucket omeora-audio, files at
 * <bsb|web|kjv>/<book>/<book>-<chapter, 3 digits>.mp3). This is R2's development address, which Cloudflare
 * rate-limits: move it to audio.omeora.com before the store release.
 */
export const AUDIO_BASE = "https://pub-3949372ba9834f148e30c24d3d6079ab.r2.dev";

/** The recordings: the BSB, the WEB and the KJV. Any other translation plays the BSB. */
export type AudioVersion = "bsb" | "web" | "kjv";

export function audioVersionFor(translation: string): AudioVersion {
  return translation === "WEB" ? "web" : translation === "KJV" ? "kjv" : "bsb";
}

/** Credit for Omeora’s pre-generated recording, not device text-to-speech. */
export const AUDIO_CREDIT: Record<AudioVersion, string> = {
  bsb: "AI narration by Omeora, based on the Berean Standard Bible",
  web: "AI narration by Omeora, based on the World English Bible",
  kjv: "AI narration by Omeora, based on the King James Version",
};

export const AUDIO_TRANSLATION_NAME: Record<AudioVersion, string> = {
  bsb: "Berean Standard Bible",
  web: "World English Bible",
  kjv: "King James Version",
};

/** Playback speeds offered in the player, slowest first. */
export const AUDIO_RATES = [1, 1.25, 1.5, 1.75, 2] as const;

/**
 * A re-recorded verse is spliced into its chapter MP3 under the same name, which browsers keep for a
 * year. The chapter's length changes with the splice, so it goes on the address: a fixed chapter
 * gets a new address and is fetched fresh.
 */
export function chapterAudioUrl(version: AudioVersion, bookId: string, chapter: number, duration?: number): string {
  const file = `${AUDIO_BASE}/${version}/${bookId}/${bookId}-${String(chapter).padStart(3, "0")}.mp3`;
  return duration ? `${file}?d=${duration}` : `${file}?r=2`;
}
