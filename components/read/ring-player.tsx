import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useRef } from "react";
import { ActivityIndicator, Animated, Platform, Pressable, View } from "react-native";

import { togglePlay, useAudioBible } from "../../lib/audio-bible";

const NATIVE = Platform.OS !== "web";
const SIZE = 56;
const RING = 3;

/**
 * The audio Bible's one control on the page: a round play button with a ring around it that fills
 * as the chapter is read. Before audio starts it starts the chapter; after, it plays and pauses.
 * Speed, verse skips and stop live in the audio sheet (components/read/audio-sheet.tsx).
 */
export function RingPlayer({
  playing: here,
  label,
  onStart,
  color,
  background,
  track,
  lift,
}: {
  /** Audio is open for this chapter. */
  playing: boolean;
  label: string;
  onStart: () => void;
  color: string;
  background: string;
  track: string;
  /** How far above the bottom of the reader it sits. */
  lift: Animated.Value;
}) {
  const playing = useAudioBible((s) => s.playing);
  const loading = useAudioBible((s) => s.loading && !s.failed);
  const time = useAudioBible((s) => s.time);
  const duration = useAudioBible((s) => s.timings?.[0] ?? 0);
  const progress = here && duration > 0 ? Math.min(1, Math.max(0, time / duration)) : 0;
  const active = here && playing;

  return (
    <Animated.View
      pointerEvents="box-none"
      style={{ position: "absolute", left: 0, right: 0, bottom: 14, alignItems: "center", transform: [{ translateY: Animated.multiply(lift, -1) }] }}
    >
      <Pressable
        onPress={here ? togglePlay : onStart}
        accessibilityRole="button"
        accessibilityLabel={here ? (active ? "Pause the audio" : "Play the audio") : label}
        className="items-center justify-center active:opacity-80"
        style={{
          width: SIZE,
          height: SIZE,
          borderRadius: SIZE / 2,
          backgroundColor: background,
          shadowColor: "#000",
          shadowOpacity: 0.22,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 4 },
          elevation: 6,
        }}
      >
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderRadius: SIZE / 2, borderWidth: RING, borderColor: track }} />
        {here ? <Ring progress={progress} color={color} /> : null}
        {loading && here ? (
          <ActivityIndicator color={color} />
        ) : (
          <Ionicons name={active ? "pause" : "play"} size={22} color={color} style={active ? undefined : { marginLeft: 3 }} />
        )}
      </Pressable>
    </Animated.View>
  );
}

/** A ring that fills clockwise from the top, drawn with two clipped halves (no SVG needed). */
function Ring({ progress, color }: { progress: number; color: string }) {
  const half = SIZE / 2;
  const right = Math.min(progress, 0.5) * 360;
  const left = Math.max(0, progress - 0.5) * 360;
  const ring = { width: SIZE, height: SIZE, borderRadius: half, borderWidth: RING, borderColor: color };
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width: SIZE, height: SIZE }}>
      {/* Right half: the ring's left half, turned into view. */}
      <View style={{ position: "absolute", left: half, top: 0, width: half, height: SIZE, overflow: "hidden" }}>
        <View style={{ position: "absolute", left: -half, top: 0, width: SIZE, height: SIZE, transform: [{ rotate: `${right}deg` }] }}>
          <View style={{ position: "absolute", left: 0, top: 0, width: half, height: SIZE, overflow: "hidden" }}>
            <View style={ring} />
          </View>
        </View>
      </View>
      {/* Left half: the ring's right half, turned into view past the halfway mark. */}
      <View style={{ position: "absolute", left: 0, top: 0, width: half, height: SIZE, overflow: "hidden" }}>
        <View style={{ position: "absolute", left: 0, top: 0, width: SIZE, height: SIZE, transform: [{ rotate: `${left}deg` }] }}>
          <View style={{ position: "absolute", left: half, top: 0, width: half, height: SIZE, overflow: "hidden" }}>
            <View style={[ring, { marginLeft: -half }]} />
          </View>
        </View>
      </View>
    </View>
  );
}

/** Moves the floating reader controls up above the pill, and down when the pill slides away. */
export function useLift(target: number): Animated.Value {
  const value = useRef(new Animated.Value(target)).current;
  useEffect(() => {
    Animated.timing(value, { toValue: target, duration: 220, useNativeDriver: NATIVE }).start();
  }, [target, value]);
  return value;
}
