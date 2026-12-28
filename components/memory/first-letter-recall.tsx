import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Platform, Pressable, Text, TextInput, View } from "react-native";
import type { TextInputInstance } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { serifFont } from "../../constants/fonts";
import { useColorScheme } from "../../hooks/use-color-scheme";
import { useReduceMotion } from "../../hooks/use-reduce-motion";
import { maskWord } from "../../lib/blank-words";
import {
  HINT_FRACTIONS,
  giveUp,
  letterWords,
  pickHints,
  scoreDrill,
  scoreLine,
  startDrill,
  typeLetter,
  type LetterDrill,
} from "../../lib/first-letter";
import { errorHaptic } from "../../lib/haptics";
import { ResultLine } from "./word-bank-recall";

export type LetterTier = 0 | 1 | 2;

/** Every word is typed at every level; the level sets how many are shown as dim hints. */
export const TIERS: { label: string; fraction: number; hint: string }[] = [
  { label: "Warm-up", fraction: HINT_FRACTIONS[0], hint: "Many words shown" },
  { label: "Recall", fraction: HINT_FRACTIONS[1], hint: "A few words shown" },
  { label: "Mastery", fraction: HINT_FRACTIONS[2], hint: "No words shown" },
];

const BLUE = "#4A6FA5";
const COLORS = {
  light: { text: "#111827", hint: "#9CA3AF", blank: "#C4C9D1", miss: "#DC2626", recovered: "#B45309" },
  dark: { text: "#F3F4F6", hint: "#6B7280", blank: "#4B5563", miss: "#F87171", recovered: "#F59E0B" },
};

/**
 * Type the first letter of every word, in order. Hint words show dimmed and brighten when typed;
 * the rest are blanks that fill in. A wrong letter flashes and buzzes; the third shows the word.
 * Calls onComplete(first-try accuracy) at the end. Which words are hints is drawn fresh each time
 * the exercise opens.
 */
export function FirstLetterRecall({
  text,
  tier,
  onComplete,
}: {
  text: string;
  tier: LetterTier;
  onComplete: (accuracy: number) => void;
}) {
  const words = useMemo(() => letterWords(text), [text]);
  const order = useMemo(() => words.map((w, i) => (w.expected ? i : -1)).filter((i) => i >= 0), [words]);
  const expected = useMemo(() => order.map((i) => words[i].expected as string), [order, words]);
  const place = useMemo(() => new Map(order.map((wordIndex, k) => [wordIndex, k])), [order]);
  // Drawn once per attempt: a re-render keeps it, a retry or level change remounts and redraws.
  const [hints] = useState(() => new Set(pickHints(words, TIERS[tier].fraction)));

  const [drill, setDrill] = useState<LetterDrill>(startDrill);
  const drillRef = useRef(drill);
  const [flashAt, setFlashAt] = useState<number | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<TextInputInstance>(null);
  const shake = useRef(new Animated.Value(0)).current;
  const reduceMotion = useReduceMotion();
  const colors = COLORS[useColorScheme()];

  const done = drill.outcomes.length >= order.length;
  const current = order[drill.outcomes.length];
  const score = scoreDrill(drill.outcomes, order.length);

  useEffect(() => () => {
    if (flashTimer.current) clearTimeout(flashTimer.current);
  }, []);

  useEffect(() => {
    if (done) onComplete(score.accuracy);
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps

  const missed = (wordIndex: number) => {
    errorHaptic();
    setFlashAt(wordIndex);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlashAt(null), 450);
    if (reduceMotion) return;
    shake.setValue(0);
    Animated.sequence(
      [6, -6, 4, -2, 0].map((x) => Animated.timing(shake, { toValue: x, duration: 45, useNativeDriver: Platform.OS !== "web" }))
    ).start();
  };

  const apply = (next: LetterDrill) => {
    drillRef.current = next;
    setDrill(next);
  };

  const onKeys = (typed: string) => {
    let next = drillRef.current;
    for (const key of Array.from(typed)) {
      const wordIndex = order[next.outcomes.length];
      const step = typeLetter(next, expected, key);
      if (step.result === "wrong" && wordIndex !== undefined) missed(wordIndex);
      next = step.drill;
    }
    apply(next);
  };

  const dontKnow = () => {
    if (current === undefined) return;
    errorHaptic();
    apply(giveUp(drillRef.current, expected));
    inputRef.current?.focus();
  };

  const position = drill.outcomes.length + 1;
  const statusLabel = done
    ? `${scoreLine(score).replace(/ · /g, ", ")}.`
    : `Word ${position} of ${order.length}, ${hints.has(current) ? "shown as a hint" : "hidden"}. Type its first letter.`;

  return (
    <View>
      <Pressable
        onPress={() => inputRef.current?.focus()}
        disabled={done}
        accessibilityLabel={statusLabel}
        accessibilityHint={done ? undefined : "Opens the keyboard"}
      >
        <Animated.View style={{ transform: [{ translateX: shake }] }}>
          <Text style={{ fontFamily: serifFont, color: colors.text }} className="text-xl leading-9">
            {words.map((word, i) => {
              const k = place.get(i);
              if (k === undefined) return <Text key={i}>{word.text + word.after}</Text>;
              const outcome = drill.outcomes[k];
              if (outcome === "first") return <Text key={i}>{word.text + word.after}</Text>;
              if (outcome === "recovered") {
                return (
                  <Text key={i}>
                    <Text style={{ color: colors.recovered, textDecorationLine: "underline", textDecorationStyle: "dotted" }}>{word.text}</Text>
                    {word.after}
                  </Text>
                );
              }
              if (outcome === "missed") {
                return (
                  <Text key={i}>
                    <Text style={{ color: colors.miss, fontWeight: "600", textDecorationLine: "underline" }}>{word.text}</Text>
                    <Text style={{ color: colors.miss }}>{" ✗"}</Text>
                    {word.after}
                  </Text>
                );
              }
              const isHint = hints.has(i);
              const isCurrent = i === current;
              const flashing = flashAt === i;
              return (
                <Text key={i}>
                  <Text
                    style={{
                      color: flashing ? colors.miss : isHint ? colors.hint : colors.blank,
                      backgroundColor: isCurrent ? (flashing ? `${colors.miss}26` : `${BLUE}26`) : undefined,
                      textDecorationLine: isCurrent ? "underline" : "none",
                      textDecorationColor: flashing ? colors.miss : BLUE,
                    }}
                  >
                    {isHint ? word.text : maskWord(word.text)}
                  </Text>
                  {word.after}
                </Text>
              );
            })}
          </Text>
        </Animated.View>
      </Pressable>

      {!done ? (
        <View className="mt-6 items-center">
          {/* Kept in the tree, invisible, so the keyboard stays up for the whole verse. */}
          <TextInput
            ref={inputRef}
            value=""
            onChangeText={onKeys}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            autoComplete="off"
            importantForAutofill="no"
            blurOnSubmit={false}
            caretHidden
            contextMenuHidden
            keyboardType={Platform.OS === "ios" ? "ascii-capable" : Platform.OS === "android" ? "visible-password" : "default"}
            accessibilityLabel={`First letter of word ${position} of ${order.length}`}
            style={{ position: "absolute", top: 0, left: 0, width: 1, height: 1, opacity: 0, fontSize: 16 }}
          />
          {focused ? (
            <Text className="text-xs text-gray-500 dark:text-gray-400">
              Word {position} of {order.length} · type its first letter
            </Text>
          ) : (
            <Pressable
              onPress={() => inputRef.current?.focus()}
              accessibilityRole="button"
              accessibilityLabel="Tap to type"
              hitSlop={8}
              className="flex-row items-center rounded-full border border-brand-blue/40 px-4 py-2 active:opacity-70"
            >
              <Ionicons name="keypad-outline" size={15} color={BLUE} />
              <Text className="text-sm font-semibold text-brand-blue ml-1.5">Tap here to type</Text>
            </Pressable>
          )}
          <Pressable
            onPress={dontKnow}
            accessibilityRole="button"
            accessibilityLabel="I don't know this word. Show it."
            hitSlop={10}
            className="mt-4 active:opacity-60"
          >
            <Text className="text-sm font-semibold text-gray-500 dark:text-gray-400">{"I don't know"}</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <ResultLine ok={score.firstTry === score.total} text={scoreLine(score)} />
          {(score.recovered > 0 || score.missed > 0) && (
            <Text className="text-xs text-gray-500 dark:text-gray-400 mt-2 ml-7 leading-5">
              {[score.recovered > 0 && "Dotted amber words took a second try.", score.missed > 0 && "Words marked ✗ were shown for you."]
                .filter(Boolean)
                .join(" ")}
            </Text>
          )}
        </>
      )}
    </View>
  );
}
