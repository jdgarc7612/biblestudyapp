/**
 * Where the BSB audio Bible MP3s are served from (Cloudflare R2 bucket omeora-audio, files at
 * bsb/<book>/<book>-<chapter, 3 digits>.mp3). This is R2's development address, which Cloudflare
 * rate-limits: move it to audio.omeora.com before the store release.
 */
export const AUDIO_BASE = "https://pub-3949372ba9834f148e30c24d3d6079ab.r2.dev";

/** Credit for Omeora’s pre-generated recording, not device text-to-speech. */
export const BSB_AUDIO_CREDIT = "AI narration by Omeora, based on the Berean Standard Bible";

/** Playback speeds offered in the player, slowest first. */
export const AUDIO_RATES = [1, 1.25, 1.5, 1.75, 2] as const;

export function chapterAudioUrl(bookId: string, chapter: number): string {
  return `${AUDIO_BASE}/bsb/${bookId}/${bookId}-${String(chapter).padStart(3, "0")}.mp3`;
}
