/**
 * Plays the audio Bible's chapter MP3s on the web, with one <audio> element kept for the whole
 * visit. Safari on iPhone only lets a page start sound from inside the tap that asked for it, so
 * load() starts playing synchronously, and later chapters reuse the same element (which Safari
 * then allows to play on its own, as when one chapter runs into the next). The iPhone and Android
 * build uses audio-engine.native.ts (expo-audio).
 */

import { AUDIO_BASE, AUDIO_FALLBACK_BASE } from "../constants/audio";

export interface EngineHandlers {
  /** Current position in seconds, a few times a second while playing. */
  onTime: (seconds: number) => void;
  onPlaying: (playing: boolean) => void;
  onLoading: (loading: boolean) => void;
  onEnded: () => void;
  onError: () => void;
  /** Lock screen / headphone controls. */
  onRemote: (action: "next" | "previous") => void;
}

export interface TrackInfo {
  title: string;
  artist: string;
}

let handlers: EngineHandlers | null = null;
let audio: HTMLAudioElement | null = null;
let pendingSeek: number | null = null;
let rate = 1;
/** The chapter asked for, so a failed load can be tried once more from the fallback address. */
let current: { url: string; startAt: number; triedFallback: boolean } | null = null;
/** Set for the rest of the visit once audio.omeora.com fails, so later chapters go straight there. */
let useFallback = false;

function resolve(url: string): string {
  return useFallback && url.startsWith(AUDIO_BASE) ? AUDIO_FALLBACK_BASE + url.slice(AUDIO_BASE.length) : url;
}

/** A load failed: try the fallback address once, then tell the player. */
function failed(a: HTMLAudioElement) {
  const c = current;
  if (c && !c.triedFallback && c.url.startsWith(AUDIO_BASE)) {
    c.triedFallback = true;
    useFallback = true;
    const at = a.currentTime > 0 ? a.currentTime : c.startAt;
    pendingSeek = at > 0 ? at : null;
    a.src = resolve(c.url);
    a.playbackRate = rate;
    play();
    return;
  }
  handlers?.onLoading(false);
  handlers?.onPlaying(false);
  handlers?.onError();
}

function element(): HTMLAudioElement | null {
  if (audio) return audio;
  if (typeof document === "undefined") return null;
  const a = document.createElement("audio");
  a.preload = "auto";
  a.setAttribute("playsinline", "");
  a.addEventListener("timeupdate", () => handlers?.onTime(a.currentTime));
  a.addEventListener("seeked", () => handlers?.onTime(a.currentTime));
  a.addEventListener("playing", () => {
    handlers?.onLoading(false);
    handlers?.onPlaying(true);
  });
  a.addEventListener("pause", () => handlers?.onPlaying(false));
  a.addEventListener("waiting", () => handlers?.onLoading(true));
  a.addEventListener("canplay", () => handlers?.onLoading(false));
  a.addEventListener("loadedmetadata", () => {
    a.playbackRate = rate;
    if (pendingSeek !== null) {
      a.currentTime = pendingSeek;
      pendingSeek = null;
    }
  });
  a.addEventListener("ended", () => handlers?.onEnded());
  a.addEventListener("error", () => failed(a));
  audio = a;
  setUpMediaSession();
  return a;
}

function setUpMediaSession() {
  const session = typeof navigator !== "undefined" ? navigator.mediaSession : undefined;
  if (!session) return;
  const on = (action: MediaSessionAction, fn: () => void) => {
    try {
      session.setActionHandler(action, fn);
    } catch {
      // Not every browser knows every action.
    }
  };
  on("play", () => play());
  on("pause", () => pause());
  on("nexttrack", () => handlers?.onRemote("next"));
  on("previoustrack", () => handlers?.onRemote("previous"));
}

export function setHandlers(next: EngineHandlers) {
  handlers = next;
}

/** Starts a chapter at `startAt` seconds. Call from the tap that asked for it. */
export function load(url: string, startAt: number, info: TrackInfo) {
  const a = element();
  if (!a) return;
  handlers?.onLoading(true);
  pendingSeek = startAt > 0 ? startAt : null;
  current = { url, startAt, triedFallback: useFallback };
  a.src = resolve(url);
  a.defaultPlaybackRate = rate;
  a.playbackRate = rate;
  const session = typeof navigator !== "undefined" ? navigator.mediaSession : undefined;
  if (session && typeof MediaMetadata !== "undefined") {
    session.metadata = new MediaMetadata({
      title: info.title,
      artist: info.artist,
      album: "Omeora",
      artwork: [{ src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    });
  }
  play();
}

export function play() {
  const a = element();
  if (!a || !a.src) return;
  a.play().catch((err: { name?: string }) => {
    // A pause or a new chapter cuts a pending play short; that isn't a failure.
    if (err?.name === "AbortError") return;
    if (err?.name === "NotAllowedError") {
      handlers?.onLoading(false);
      handlers?.onPlaying(false);
      return;
    }
    // A load error also fires the element's "error" event; handle it once, there, if it has one.
    if (!a.error) failed(a);
  });
}

export function pause() {
  audio?.pause();
}

export function seek(seconds: number) {
  const a = audio;
  if (!a) return;
  if (a.readyState < 1) {
    pendingSeek = seconds;
    return;
  }
  a.currentTime = Math.max(0, seconds);
  handlers?.onTime(a.currentTime);
}

export function setRate(next: number) {
  rate = next;
  if (!audio) return;
  audio.defaultPlaybackRate = next;
  audio.playbackRate = next;
}

export function currentTime(): number {
  return audio?.currentTime ?? 0;
}

export function stop() {
  const a = audio;
  if (!a) return;
  a.pause();
  pendingSeek = null;
  current = null;
  a.removeAttribute("src");
  a.load();
  const session = typeof navigator !== "undefined" ? navigator.mediaSession : undefined;
  if (session) session.metadata = null;
}
