import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Platform, Pressable, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { serifFont } from "../../constants/fonts";
import { track } from "../../lib/activity";
import { localDateString } from "../../lib/date";
import { loadQuickCheck, type QuickCheckChapter } from "../../data/study/quick-check";
import { buildQuickCheck } from "../../lib/quick-check";
import type { ThemeColors } from "../../lib/reading-prefs";
import { useAppStore } from "../../store/useAppStore";
import { ScriptureText } from "./scripture-text";

const BLUE = "#4A6FA5";
const GREEN = "#3F8F5A";
const RED = "#C0503F";
const NATIVE_DRIVER = Platform.OS !== "web";

type Stage = "intro" | "asking" | "done" | "hidden";

/**
 * The quick check at the end of a chapter: a few questions about what the chapter says, written
 * ahead of time (no AI), offered, never required. Chapters with none written show nothing. "Not now" hides it for this chapter; Reader settings turns it off.
 */
export function ChapterQuickCheck({
  bookId,
  bookName,
  chapter,
  dark,
  themeColors,
  onSeeVerse,
  onMeasure,
  onStepChange,
}: {
  bookId: string;
  bookName: string;
  chapter: number;
  dark: boolean;
  themeColors: ThemeColors | null;
  onSeeVerse: (verse: number) => void;
  /** The card's position inside the reader's scroll content. */
  onMeasure?: (top: number) => void;
  /** Start, Next, or the results. Answer feedback does not move the reader. */
  onStepChange?: () => void;
}) {
  const enabled = useAppStore((s) => s.chapterQuickCheck);
  const setEnabled = useAppStore((s) => s.setChapterQuickCheck);
  const [written, setWritten] = useState<QuickCheckChapter | null>(null);
  const [stage, setStage] = useState<Stage>("intro");
  const [index, setIndex] = useState(0);
  const [picks, setPicks] = useState<number[]>([]);
  const fade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    let active = true;
    loadQuickCheck(bookId, chapter)
      .then((data) => active && setWritten(data))
      .catch(() => active && setWritten(null));
    return () => {
      active = false;
    };
  }, [bookId, chapter]);

  const questions = useMemo(() => buildQuickCheck(written, localDateString()), [written]);

  if (!enabled || stage === "hidden" || questions.length < 2) return null;

  const text = themeColors ? { color: themeColors.text } : undefined;
  const textClass = themeColors ? "" : "text-gray-900 dark:text-gray-100";
  const subClass = themeColors ? "" : "text-gray-500 dark:text-gray-400";
  const sub = themeColors ? { color: themeColors.text, opacity: 0.65 } : undefined;
  const border = themeColors ? `${themeColors.accent}40` : dark ? "#1F2937" : "#EEF0F3";

  const fadeIn = () => {
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: NATIVE_DRIVER }).start();
  };

  const wrap = (children: ReactNode) => (
    <View
      onLayout={(event) => onMeasure?.(event.nativeEvent.layout.y)}
      className="mt-10 rounded-2xl px-4 py-4"
      style={{ borderWidth: 1, borderColor: border }}
    >
      {children}
    </View>
  );

  if (stage === "intro") {
    return wrap(
      <>
        <View className="flex-row items-center">
          <View className="w-9 h-9 rounded-full items-center justify-center mr-3" style={{ backgroundColor: `${BLUE}1F` }}>
            <Ionicons name="checkmark-done" size={18} color={themeColors?.accent ?? BLUE} />
          </View>
          <View className="flex-1">
            <Text className={`text-[15px] font-semibold ${textClass}`} style={text}>
              Quick check
            </Text>
            <Text className={`text-xs mt-0.5 ${subClass}`} style={sub}>
              {questions.length} questions on {bookName} {chapter} · under a minute
            </Text>
          </View>
          <Pressable
            onPress={() => {
              setStage("asking");
              onStepChange?.();
              fadeIn();
            }}
            accessibilityRole="button"
            accessibilityLabel={`Start the quick check on ${bookName} ${chapter}`}
            className="rounded-full px-4 py-2 active:opacity-70"
            style={{ backgroundColor: BLUE }}
          >
            <Text className="text-[13px] font-semibold text-white">Start</Text>
          </Pressable>
        </View>
        <Pressable
          onPress={() => setStage("hidden")}
          accessibilityRole="button"
          hitSlop={8}
          className="self-start mt-3 ml-12 active:opacity-60"
        >
          <Text className={`text-xs font-semibold ${subClass}`} style={sub}>
            Not now
          </Text>
        </Pressable>
      </>
    );
  }

  if (stage === "done") {
    const score = questions.reduce((n, q, i) => n + (picks[i] === q.answer ? 1 : 0), 0);
    const missed = questions.filter((q, i) => picks[i] !== q.answer);
    const line =
      score === questions.length ? "You caught it all." : score >= questions.length - 1 ? "Nice reading." : "Worth a second look.";
    return wrap(
      <Animated.View style={{ opacity: fade }}>
        <View className="flex-row items-baseline">
          <Text style={[{ fontFamily: serifFont, fontSize: 28, fontWeight: "700" }, text]} className={textClass}>
            {score} of {questions.length}
          </Text>
          <Text className={`text-sm ml-2 ${subClass}`} style={sub}>
            {line}
          </Text>
        </View>
        {missed.length > 0 ? (
          <View className="flex-row flex-wrap mt-2" style={{ gap: 8 }}>
            {missed.map((q) => (
              <Pressable
                key={`${q.verse}-${q.prompt}`}
                onPress={() => onSeeVerse(q.verse)}
                accessibilityRole="button"
                className="rounded-full px-3 py-1.5 active:opacity-60"
                style={{ backgroundColor: `${BLUE}1A` }}
              >
                <Text className="text-xs font-semibold" style={{ color: themeColors?.accent ?? BLUE }}>
                  See verse {q.verse}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <View className="flex-row items-center justify-between mt-4">
          <Pressable
            onPress={() => {
              setEnabled(false);
              setStage("hidden");
            }}
            accessibilityRole="button"
            accessibilityHint="You can turn quick checks back on in Reader settings, the gear in Read"
            hitSlop={8}
            className="active:opacity-60"
          >
            <Text className={`text-xs ${subClass}`} style={sub}>
              Turn off quick checks
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setStage("hidden")}
            accessibilityRole="button"
            className="rounded-full px-4 py-2 active:opacity-70"
            style={{ backgroundColor: `${BLUE}1F` }}
          >
            <Text className="text-[13px] font-semibold" style={{ color: themeColors?.accent ?? BLUE }}>
              Done
            </Text>
          </Pressable>
        </View>
      </Animated.View>
    );
  }

  const q = questions[index];
  const picked = picks[index];
  const answered = picked !== undefined;
  const last = index === questions.length - 1;

  const choose = (choice: number) => {
    if (answered) return;
    const next = [...picks];
    next[index] = choice;
    setPicks(next);
  };

  const advance = () => {
    if (last) {
      const score = questions.reduce((n, item, i) => n + (picks[i] === item.answer ? 1 : 0), 0);
      track("quick_check", `${bookId} ${chapter} ${score}/${questions.length}`);
      // All but one right passes, for the Read with care badge.
      if (score >= questions.length - 1) {
        useAppStore.getState().noteBadgeEvent("quick-check", `${localDateString()}|${bookId}:${chapter}`);
      }
      setStage("done");
    } else {
      setIndex(index + 1);
    }
    onStepChange?.();
    fadeIn();
  };

  return wrap(
    <Animated.View style={{ opacity: fade }}>
      <View className="flex-row items-center mb-3">
        <Text className={`flex-1 text-[11px] font-semibold uppercase tracking-wide ${subClass}`} style={sub}>
          Quick check
        </Text>
        <View className="flex-row" style={{ gap: 4 }}>
          {questions.map((item, i) => (
            <View
              key={i}
              className="rounded-full"
              style={{
                width: 18,
                height: 4,
                backgroundColor:
                  picks[i] === undefined
                    ? i === index
                      ? BLUE
                      : dark
                        ? "#374151"
                        : "#E5E7EB"
                    : picks[i] === item.answer
                      ? GREEN
                      : RED,
              }}
            />
          ))}
        </View>
      </View>

      <Text style={[{ fontFamily: serifFont, fontSize: 18, lineHeight: 25, fontWeight: "600" }, text]} className={textClass}>
        {q.prompt}
      </Text>

      <View className="mt-3" style={{ gap: 8 }}>
        {q.choices.map((choice, i) => {
          const isRight = i === q.answer;
          const isPicked = i === picked;
          const tone = answered && isRight ? GREEN : answered && isPicked ? RED : null;
          return (
            <Pressable
              key={`${index}-${i}`}
              onPress={() => choose(i)}
              disabled={answered}
              accessibilityRole="button"
              accessibilityState={{ selected: isPicked, disabled: answered }}
              accessibilityLabel={answered ? `${choice}${isRight ? ", right answer" : isPicked ? ", your answer" : ""}` : choice}
              className="flex-row items-center rounded-xl px-3.5 py-3 active:opacity-70"
              style={{
                borderWidth: 1.5,
                borderColor: tone ?? border,
                backgroundColor: tone ? `${tone}14` : "transparent",
                opacity: answered && !isRight && !isPicked ? 0.5 : 1,
              }}
            >
              <Text className={`flex-1 text-[15px] ${textClass}`} style={text}>
                {choice}
              </Text>
              {tone ? <Ionicons name={isRight ? "checkmark-circle" : "close-circle"} size={18} color={tone} /> : null}
            </Pressable>
          );
        })}
      </View>

      {answered ? (
        <View className="mt-4 pl-3" style={{ borderLeftWidth: 2, borderLeftColor: themeColors?.accent ?? "#C19A6B" }}>
          <Text className="text-xs font-semibold" style={{ color: picked === q.answer ? GREEN : RED }}>
            {picked === q.answer ? "Right" : "Not quite"}
          </Text>
          <ScriptureText
            text={q.why}
            here={{ bookId, chapter }}
            style={[{ fontFamily: serifFont, fontSize: 16, lineHeight: 24 }, text]}
            className={`mt-0.5 ${textClass}`}
          />
        </View>
      ) : null}

      {answered ? (
        <View className="flex-row items-center mt-4">
          <Pressable onPress={() => onSeeVerse(q.verse)} accessibilityRole="button" hitSlop={8} className="flex-1 active:opacity-60">
            <Text className="text-xs font-semibold" style={{ color: themeColors?.accent ?? BLUE }}>
              See verse {q.verse}
            </Text>
          </Pressable>
          <Pressable
            onPress={advance}
            accessibilityRole="button"
            className="rounded-full px-4 py-2 active:opacity-70"
            style={{ backgroundColor: BLUE }}
          >
            <Text className="text-[13px] font-semibold text-white">{last ? "See how you did" : "Next"}</Text>
          </Pressable>
        </View>
      ) : null}
    </Animated.View>
  );
}
