/**
 * Plays the audio Bible's chapter MP3s in the iPhone and Android build, with one expo-audio
 * player kept for the whole session. Plays with the ringer switch on silent and keeps going with
 * the screen locked (UIBackgroundModes audio in app.json), with the chapter on the lock screen.
 * The web uses audio-engine.ts.
 */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioStatus } from "expo-audio";

import type { EngineHandlers, TrackInfo } from "./audio-engine";

export type { EngineHandlers, TrackInfo } from "./audio-engine";

let handlers: EngineHandlers | null = null;
let player: AudioPlayer | null = null;
let rate = 1;
let pendingSeek: number | null = null;
let loaded = false;
let modeSet = false;

function onStatus(status: AudioStatus) {
  if (status.isLoaded && !loaded) {
    loaded = true;
    player?.setPlaybackRate(rate, "high");
    if (pendingSeek !== null) {
      const at = pendingSeek;
      pendingSeek = null;
      void player?.seekTo(at);
    }
  }
  handlers?.onLoading(!status.isLoaded || (status.isBuffering && status.playing));
  handlers?.onPlaying(status.playing);
  handlers?.onTime(status.currentTime);
  if (status.didJustFinish) handlers?.onEnded();
}

function ensurePlayer(): AudioPlayer {
  if (player) return player;
  player = createAudioPlayer(null, { updateInterval: 250 });
  player.addListener("playbackStatusUpdate", onStatus);
  return player;
}

export function setHandlers(next: EngineHandlers) {
  handlers = next;
}

export function load(url: string, startAt: number, info: TrackInfo) {
  if (!modeSet) {
    modeSet = true;
    void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: "doNotMix" });
  }
  const p = ensurePlayer();
  handlers?.onLoading(true);
  loaded = false;
  pendingSeek = startAt > 0 ? startAt : null;
  p.replace({ uri: url });
  try {
    p.setActiveForLockScreen(true, { title: info.title, artist: info.artist, albumTitle: "Omeora" });
  } catch {
    // Lock screen controls are a nicety; playback goes on without them.
  }
  p.play();
}

export function play() {
  player?.play();
}

export function pause() {
  player?.pause();
}

export function seek(seconds: number) {
  if (!player) return;
  if (!loaded) {
    pendingSeek = seconds;
    return;
  }
  void player.seekTo(Math.max(0, seconds));
  handlers?.onTime(seconds);
}

export function setRate(next: number) {
  rate = next;
  if (player && loaded) player.setPlaybackRate(next, "high");
}

export function currentTime(): number {
  return player?.currentTime ?? 0;
}

export function stop() {
  if (!player) return;
  player.pause();
  try {
    player.clearLockScreenControls();
  } catch {
    // Nothing to clear.
  }
}
