import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Pressable, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { AUDIO_CREDIT, audioVersionFor } from "../../constants/audio";
import { serifFont } from "../../constants/fonts";
import { analyticsEvent } from "../../lib/analytics";
import {
  hasAudio,
  pauseRange,
  playRange,
  prefetchTimings,
  resumeRange,
  setRangeLoop,
  setRangeRate,
  stopRange,
  useAudioBible,
} from "../../lib/audio-bible";
import { speechChunks } from "../../lib/memory-reference";
import { useSpeechSupport } from "../../hooks/use-speech-support";
import { playChunks, type Playback, type SpeechFailure } from "../../lib/speech";

const BLUE = "#4A6FA5";

type Status = "idle" | "playing" | "paused" | "done";

/** The verses of a card, for playing the Audio Bible's recording of just those verses. */
export interface CardAudio {
  book: string;
  chapter: number;
  start: number;
  end: number;
  translation: string;
}

/** The Audio Bible reads the BSB and the WEB, so only those cards use it; others use the device's voice. */
export const canUseRecording = (audio?: CardAudio) =>
  !!audio && (audio.translation === "BSB" || audio.translation === "WEB") && hasAudio(audio.book, recordingOf(audio));

/** The recording a card plays. */
export const recordingOf = (audio: CardAudio) => audioVersionFor(audio.translation);

/**
 * Hear the passage read aloud (never on its own: the person presses Play), as often as they
 * like, saying it along. A BSB or WEB verse plays the Audio Bible's recording of just its verses; other
 * translations use the device's voice. Then check the words, or say it back from memory.
 */
export function ListenRecall({
  reference,
  text,
  audio,
  onComplete,
  onRecite,
}: {
  reference: string;
  text: string;
  audio?: CardAudio;
  onComplete: () => void;
  onRecite: () => void;
}) {
  const chunks = useMemo(() => speechChunks(text), [text]);
  const [status, setStatus] = useState<Status>("idle");
  const [part, setPart] = useState(0);
  const [plays, setPlays] = useState(0);
  const [loop, setLoop] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<SpeechFailure | "recording" | null>(null);
  const [revealed, setRevealed] = useState(false);
  const playback = useRef<Playback | null>(null);
  const loopRef = useRef(loop);
  loopRef.current = loop;
  const support = useSpeechSupport();
  const [tryAnyway, setTryAnyway] = useState(false);
  const [recordingFailed, setRecordingFailed] = useState(false);
  const recording = canUseRecording(audio) && !recordingFailed;
  const recordingVerse = useAudioBible((s) => (recording ? s.verse : null));
  const recordingLoading = useAudioBible((s) => recording && s.loading);
  const usingRecording = useRef(false);
  const available = recording || support === "ready" || support === "checking" || tryAnyway;
  const multiVerse = !!audio && audio.end > audio.start;

  useEffect(() => {
    if (audio && canUseRecording(audio)) void prefetchTimings(audio.book, recordingOf(audio));
  }, [audio?.book]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () => () => {
      playback.current?.stop();
      stopRange();
    },
    []
  );

  // Leaving the screen (Open in Read, Ask) stops the sound.
  useFocusEffect(
    useCallback(
      () => () => {
        playback.current?.stop();
        playback.current = null;
        stopRange();
        usingRecording.current = false;
        setStatus((s) => (s === "playing" || s === "paused" ? "idle" : s));
      },
      []
    )
  );

  // Starts the sound inside this press: the browser only allows sound that a press asked for.
  const start = (from: number, rate = slow ? 0.8 : 1) => {
    if (recording && audio) {
      const started = playRange(audio.book, audio.chapter, audio.start, audio.end, {
        rate,
        loop: loopRef.current,
        onLoop: () => setPlays((n) => n + 1),
        onEnd: () => {
          setPlays((n) => n + 1);
          setStatus("done");
        },
        onFail: () => {
          usingRecording.current = false;
          setRecordingFailed(true);
          setStatus("idle");
          setError("recording");
        },
      }, recordingOf(audio));
      if (started) {
        usingRecording.current = true;
        setError(null);
        setStatus("playing");
        return;
      }
    }
    usingRecording.current = false;
    setError(null);
    setStatus("playing");
    playback.current = playChunks(chunks, from, {
      rate,
      onChunk: setPart,
      onDone: () => {
        setPlays((n) => n + 1);
        if (loopRef.current) start(0, rate);
        else {
          setStatus("done");
          setPart(0);
        }
      },
      onError: (reason) => {
        setStatus("idle");
        setError(reason);
      },
    });
  };
  const pause = () => {
    if (usingRecording.current) pauseRange();
    else playback.current?.pause();
    setStatus("paused");
  };
  const resume = () => {
    setError(null);
    setStatus("playing");
    if (usingRecording.current) resumeRange();
    else if (playback.current) playback.current.resume();
    else start(part);
  };
  const halt = () => {
    playback.current?.stop();
    stopRange();
    usingRecording.current = false;
    if (status === "playing") setStatus("paused");
  };

  const playing = status === "playing";
  const statusText = error
    ? error === "recording"
      ? "Couldn't play the recording. Press play to hear your device read it."
      : error === "no-voice"
      ? "This browser has no voice to read aloud with."
      : error === "blocked"
        ? "Your browser didn't start reading. Press play again, and check the sound is on."
        : "Your device couldn't read this aloud just now."
    : playing && usingRecording.current
      ? recordingLoading
        ? "Loading the recording…"
        : `Playing${multiVerse && recordingVerse ? `, verse ${recordingVerse}` : ""}${loop ? ", on repeat" : ""}`
      : playing
      ? `Playing${chunks.length > 1 ? `, part ${part + 1} of ${chunks.length}` : ""}${loop ? ", on repeat" : ""}`
      : status === "paused"
        ? `Paused${!usingRecording.current && chunks.length > 1 ? ` at part ${part + 1} of ${chunks.length}` : ""}`
        : plays > 0
          ? `Played ${plays === 1 ? "once" : `${plays} times`}`
          : "Press play to hear it read aloud";

  return (
    <View>
      <View className="rounded-3xl bg-brand-blue/5 dark:bg-brand-blue/15 border border-brand-blue/20 px-6 pt-6 pb-5 items-center">
        {available ? (
          <>
            <Pressable
              onPress={() => {
                if (playing) return pause();
                if (status === "paused") return resume();
                analyticsEvent("listen_play");
                start(0);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${playing ? "Pause" : status === "paused" ? "Resume" : "Play"} ${reference}`}
              className="w-[72px] h-[72px] rounded-full items-center justify-center active:opacity-80"
              style={{ backgroundColor: BLUE }}
            >
              <Ionicons name={playing ? "pause" : "play"} size={30} color="#FFFFFF" style={playing ? undefined : { marginLeft: 4 }} />
            </Pressable>
            <View className="flex-row items-center mt-4 px-2" style={{ gap: 6 }}>
              {playing && <Ionicons name="volume-high" size={14} color={BLUE} />}
              {error && <Ionicons name="alert-circle-outline" size={15} color="#C19A6B" />}
              <Text
                className="text-sm font-semibold text-gray-700 dark:text-gray-200 text-center flex-shrink"
                accessibilityLiveRegion="polite"
              >
                {statusText}
              </Text>
            </View>
            {error && error !== "recording" && (
              <Text className="text-[13px] text-gray-500 dark:text-gray-400 text-center mt-1.5 leading-5">
                Recite works the same way without sound.
              </Text>
            )}
            {recording && multiVerse && audio && (
              <View className="flex-row w-full mt-3" style={{ gap: 4 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                {Array.from({ length: audio.end - audio.start + 1 }, (_, i) => {
                  const filled = status !== "idle" && status !== "done" && recordingVerse !== null && audio.start + i <= recordingVerse;
                  return <View key={i} className="flex-1 h-1 rounded-full" style={{ backgroundColor: filled ? BLUE : `${BLUE}26` }} />;
                })}
              </View>
            )}
            {!recording && chunks.length > 1 && (
              <View className="flex-row w-full mt-3" style={{ gap: 4 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                {chunks.map((_, i) => {
                  const filled = status !== "idle" && status !== "done" && i <= part;
                  return (
                    <View key={i} className="flex-1 h-1 rounded-full" style={{ backgroundColor: filled ? BLUE : `${BLUE}26` }} />
                  );
                })}
              </View>
            )}
            <View className="flex-row mt-4" style={{ gap: 8 }}>
              <Toggle
                icon="repeat"
                label="Loop"
                on={loop}
                onPress={() => {
                  setRangeLoop(!loop);
                  setLoop((v) => !v);
                }}
                spoken="Loop playback"
              />
              <Toggle
                icon="speedometer-outline"
                label="Slower"
                on={slow}
                onPress={() => {
                  const next = !slow;
                  setSlow(next);
                  if (usingRecording.current) setRangeRate(next ? 0.8 : 1);
                  else if (playing) start(part, next ? 0.8 : 1);
                  else if (status === "paused") {
                    // Resume then starts this piece again at the new speed.
                    playback.current?.stop();
                    playback.current = null;
                  }
                }}
                spoken="Read more slowly"
              />
            </View>
            <Text className="text-xs text-gray-500 dark:text-gray-400 text-center mt-3">
              {recording && audio ? AUDIO_CREDIT[recordingOf(audio)] : "Read by your device's voice"}
            </Text>
          </>
        ) : (
          <View className="items-center py-2">
            <Ionicons name="volume-mute-outline" size={26} color="#9CA3AF" />
            <Text className="text-[15px] text-gray-600 dark:text-gray-300 text-center mt-3 leading-6">
              This browser can&apos;t read aloud. Recite works the same way without sound.
            </Text>
            {support === "no-voices" && (
              <Pressable
                onPress={() => {
                  setTryAnyway(true);
                  analyticsEvent("listen_play");
                  start(0);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Try reading ${reference} aloud anyway`}
                hitSlop={10}
                className="mt-3 active:opacity-60"
              >
                <Text className="text-sm font-semibold text-brand-blue">Try playing anyway</Text>
              </Pressable>
            )}
          </View>
        )}
      </View>

      {!revealed ? (
        <>
          <Text className="text-sm text-gray-500 dark:text-gray-400 text-center mt-4 leading-5">
            Listen as often as you like, saying it along with the voice. Then check the words.
          </Text>
          <Pressable
            onPress={() => {
              halt();
              setRevealed(true);
              onComplete();
            }}
            accessibilityRole="button"
            accessibilityLabel={`Show the words of ${reference} and check myself`}
            className="mt-5 rounded-2xl bg-brand-blue py-4 items-center active:opacity-80"
          >
            <Text className="text-base font-semibold text-white">Show the words</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              halt();
              onRecite();
            }}
            accessibilityRole="button"
            accessibilityLabel="Now say it back from memory"
            className="mt-3 rounded-2xl border border-brand-blue/40 py-3.5 items-center active:opacity-70"
          >
            <Text className="text-base font-semibold text-brand-blue">Now say it back</Text>
          </Pressable>
        </>
      ) : (
        <Text
          style={{ fontFamily: serifFont }}
          className="text-xl leading-9 text-gray-900 dark:text-gray-100 mt-6"
          accessibilityLiveRegion="polite"
        >
          {text}
        </Text>
      )}
    </View>
  );
}

function Toggle({
  icon,
  label,
  on,
  onPress,
  spoken,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  on: boolean;
  onPress: () => void;
  spoken: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityLabel={spoken}
      accessibilityState={{ checked: on }}
      className="flex-row items-center rounded-full px-3.5 py-2 active:opacity-70"
      style={on ? { backgroundColor: BLUE } : { borderWidth: 1, borderColor: "#9CA3AF55" }}
    >
      <Ionicons name={on ? "checkmark" : icon} size={14} color={on ? "#FFFFFF" : "#6B7280"} />
      <Text className="text-[13px] font-semibold ml-1.5" style={{ color: on ? "#FFFFFF" : "#6B7280" }}>
        {label}
        {on ? " on" : ""}
      </Text>
    </Pressable>
  );
}
