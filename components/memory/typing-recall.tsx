import { useState } from "react";
import { Keyboard, Pressable, Text, TextInput, View } from "react-native";

import { serifFont } from "../../constants/fonts";
import { errorHaptic } from "../../lib/haptics";
import { diffVerse } from "../../lib/verse-diff";
import { ResultLine } from "./word-bank-recall";

/** Type the whole passage, then see a word-by-word check. Peeking is deliberate, never timed. */
export function TypingRecall({
  text,
  onComplete,
  onPeek,
  onInputFocus,
}: {
  text: string;
  onComplete: (accuracy: number, negationChanged: boolean) => void;
  /** Present only where Peek & restart should be offered. */
  onPeek?: () => void;
  onInputFocus?: () => void;
}) {
  const [typed, setTyped] = useState("");
  const [showAnswer, setShowAnswer] = useState(false);
  const [result, setResult] = useState<ReturnType<typeof diffVerse> | null>(null);

  const check = () => {
    Keyboard.dismiss();
    const r = diffVerse(text, typed);
    setResult(r);
    if (r.tokens.some((t) => t.type !== "match")) errorHaptic();
    onComplete(r.accuracy, r.negationChanged);
  };

  if (showAnswer) {
    return (
      <View>
        <View className="rounded-2xl border border-brand-earth/30 bg-brand-earth/10 px-5 py-4">
          <Text className="text-xs font-semibold uppercase tracking-wide text-brand-earth">A look at the verse</Text>
          <Text accessibilityLiveRegion="polite" style={{ fontFamily: serifFont }} className="mt-2 text-lg leading-8 text-gray-900 dark:text-gray-100">
            {text}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => setShowAnswer(false)}
          className="mt-5 min-h-12 items-center justify-center rounded-2xl bg-brand-blue px-4 py-3 active:opacity-80"
        >
          <Text className="text-base font-semibold text-white">Hide verse and restart</Text>
        </Pressable>
        <Text className="mt-2 text-center text-sm leading-5 text-gray-600 dark:text-gray-300">
          This try is practice. It won’t move your next review.
        </Text>
      </View>
    );
  }

  if (!result) {
    const empty = typed.trim().length === 0;
    return (
      <View>
        <TextInput
          value={typed}
          onChangeText={setTyped}
          onFocus={onInputFocus}
          multiline
          autoCorrect={false}
          spellCheck={false}
          maxLength={Math.max(256, text.length * 2 + 64)}
          autoCapitalize="sentences"
          autoComplete="off"
          placeholder="Type it from memory…"
          placeholderTextColor="#9CA3AF"
          accessibilityLabel="Type the passage from memory"
          accessibilityHint="Type as much as you remember, then tap Check. Punctuation and capitalization do not count."
          style={{ fontFamily: serifFont, minHeight: 150, textAlignVertical: "top" }}
          className="text-lg leading-8 text-gray-900 dark:text-gray-100 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl px-4 py-3"
        />
        <Pressable
          onPress={check}
          disabled={empty}
          accessibilityRole="button"
          accessibilityLabel="Check what I typed"
          accessibilityState={{ disabled: empty }}
          className="mt-5 rounded-2xl bg-brand-blue py-4 items-center active:opacity-80"
          style={{ opacity: empty ? 0.4 : 1 }}
        >
          <Text className="text-base font-semibold text-white">Check</Text>
        </Pressable>
        {onPeek && (
          <Pressable
            onPress={() => {
              Keyboard.dismiss();
              onPeek();
              setTyped("");
              setShowAnswer(true);
            }}
            accessibilityRole="button"
            accessibilityHint="Shows the answer and clears what you typed. This attempt will only count as practice."
            className="mt-2 min-h-12 items-center justify-center self-center px-4 active:opacity-60"
          >
            <Text className="text-sm font-semibold text-brand-blue">Peek &amp; restart</Text>
          </Pressable>
        )}
      </View>
    );
  }

  const missed = result.tokens.filter((t) => t.type === "missing").length;
  const extra = result.tokens.filter((t) => t.type === "extra").length;
  return (
    <View>
      <Text style={{ fontFamily: serifFont }} className="text-lg leading-8 text-gray-900 dark:text-gray-100">
        {result.tokens.map((token, i) => {
          if (token.type === "match") return <Text key={i}>{token.expected} </Text>;
          if (token.type === "missing") {
            return (
              <Text key={i} style={{ color: "#DC2626", fontWeight: "600", textDecorationLine: "underline" }}>
                [{token.expected}]{" "}
              </Text>
            );
          }
          return (
            <Text key={i} style={{ color: "#B45309", textDecorationLine: "line-through" }}>
              {token.typed}{" "}
            </Text>
          );
        })}
      </Text>
      <ResultLine
        ok={result.accuracy === 1}
        text={[`${result.accuracy === 1 ? 100 : Math.min(99, Math.round(result.accuracy * 100))}% accurate`,
          missed ? "[Bracketed] words were missed" : "", extra ? "Struck words were extra" : "",
          result.negationChanged ? "A negative word was added or missed" : ""].filter(Boolean).join(" · ")}
      />
    </View>
  );
}
