import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { AccessibilityInfo, Platform, Pressable, Text, TextInput, View } from "react-native";

import { serifFont } from "../../constants/fonts";
import { hasDeepDive, useDeepDive } from "../../data/study/deep-dive";
import type { JournalVerse } from "../../lib/journal";
import type { ThemeColors } from "../../lib/reading-prefs";
import { REFLECTION_TEXT_LIMIT, reflectPlan } from "../../lib/reflections";
import { passageReference, WHOLE_CHAPTER } from "../../lib/study-journal";
import { useAppStore } from "../../store/useAppStore";
import { ScriptureText } from "./scripture-text";

type Stage = "ask" | "pause" | "nudge" | "nudged" | "done";

const shortDate = (at: number) => {
  const d = new Date(at);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) });
};

/**
 * Reflect, at the end of a chapter: one of the chapter's Application questions from Go Deeper,
 * answered in the reader's own words and kept with the chapter like a note in the margin (never a
 * step or a reminder). Then a pause to ask God what it means for them today, where anything that
 * comes can be saved as a nudge. A chapter read again shows the last answer and the next question.
 */
export function ReflectCard({
  book, chapter, dark, theme, fontSize, onGoDeeper,
}: {
  book: string;
  chapter: number;
  dark: boolean;
  theme: ThemeColors | null;
  fontSize: number;
  /** Opens Go Deeper on its Application tab, when the chapter has it. */
  onGoDeeper?: () => void;
}) {
  const router = useRouter();
  const enabled = useAppStore((s) => s.liveItCard);
  const reflections = useAppStore((s) => s.chapterReflections);
  const nudges = useAppStore((s) => s.walkSteps);
  const saveReflection = useAppStore((s) => s.saveReflection);
  const linkReflectionNudge = useAppStore((s) => s.linkReflectionNudge);
  const deleteReflection = useAppStore((s) => s.deleteReflection);
  const saveNudge = useAppStore((s) => s.saveNudge);
  const available = enabled && hasDeepDive(book, chapter);
  const study = useDeepDive(book, chapter, available);

  const [stage, setStage] = useState<Stage>("ask");
  const [asked, setAsked] = useState<number | null>(null);
  const [answer, setAnswer] = useState("");
  const [savedId, setSavedId] = useState<string | null>(null);
  const [nudge, setNudge] = useState("");
  const [nudgeId, setNudgeId] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);

  const items = study?.application ?? [];
  if (!available || dismissed || !items.length) return null;

  const plan = reflectPlan(reflections, book, chapter, items.length);
  const q = Math.min(asked ?? plan.question, items.length - 1);
  const item = items[q];
  const last = stage === "ask" && asked === null ? plan.last : null;
  const lastItem = last ? items[last.question] : null;
  const lastNudge = last?.nudgeId ? nudges[last.nudgeId] : undefined;
  const passage = { book, chapter, start: 1, end: WHOLE_CHAPTER };
  const reference = passageReference(passage);

  const ink = theme?.text ?? (dark ? "#F4ECE2" : "#30261E");
  const body = dark ? "#D3C6B6" : "#5B4D40";
  const muted = dark ? "#B3A493" : "#75665A";
  const accent = dark ? "#EDC18F" : "#78461D";
  const wash = theme?.background ?? (dark ? "#28221D" : "#FBF5EB");
  const stroke = dark ? "#5C4938" : "#E5D4BF";
  const field = dark ? "#1E1A16" : "#FFFFFF";
  const buttonBg = dark ? "#EDC18F" : "#78461D";
  const buttonInk = dark ? "#2A1D12" : "#FFFFFF";
  const blue = dark ? "#93B4E6" : "#3F6396";
  const blueInk = dark ? "#10213A" : "#FFFFFF";
  const serif = { fontFamily: serifFont };

  const announce = (message: string) => {
    if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(message);
  };
  const chapterVerse = (): JournalVerse => ({ ...passage, reference });

  const save = () => {
    const id = saveReflection(book, chapter, q, answer);
    if (!id) return;
    setSavedId(id);
    setAsked(q);
    setStage("pause");
    announce("Answer saved");
  };
  const notSure = () => {
    setSavedId(null);
    setAsked(q);
    setStage("pause");
  };
  const keepNudge = () => {
    const id = saveNudge(null, nudge, chapterVerse());
    if (!id) return;
    const reflectionId = savedId ?? saveReflection(book, chapter, q, "", true);
    if (reflectionId) linkReflectionNudge(reflectionId, id);
    setNudgeId(id);
    setStage("nudged");
    announce("Nudge saved");
  };

  const textAction = (label: string, onPress: () => void, color = accent, hint?: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint ?? label}
      onPress={onPress}
      className="min-h-[44px] justify-center self-start pr-1 active:opacity-65"
    >
      <Text className="text-[14px] font-semibold" style={{ color }}>{label}</Text>
    </Pressable>
  );

  const marginNote = (text: string, note: string) => (
    <View className="mt-3 pl-3 py-0.5" style={{ borderLeftWidth: 2, borderLeftColor: accent }}>
      {text ? (
        <Text style={[serif, { color: ink }]} className="text-[16px] leading-6">{text}</Text>
      ) : (
        <Text style={[serif, { color: body }]} className="text-[15px] leading-6 italic">You weren’t sure yet.</Text>
      )}
      <Text className="mt-1 text-[12px]" style={{ color: muted }}>{note}</Text>
    </View>
  );

  const question = (title: string, text: string, size: number) => (
    <>
      <Text accessibilityRole="header" className="mt-2 text-[19px] leading-7" style={[serif, { color: ink, fontWeight: "600" }]}>{title}</Text>
      <ScriptureText
        text={text}
        here={{ bookId: book, chapter }}
        className="mt-2 italic"
        style={[serif, { color: ink, fontSize: size, lineHeight: Math.round(size * 1.5) }]}
      />
    </>
  );

  return (
    <View className="mt-8 rounded-2xl px-4 pt-4 pb-2" style={{ backgroundColor: wash, borderWidth: 1, borderColor: stroke }}>
      <View className="flex-row items-center" style={{ gap: 8 }}>
        <View className="w-8 h-8 rounded-full items-center justify-center" style={{ backgroundColor: `${accent}19` }}>
          <Ionicons name="leaf-outline" size={16} color={accent} accessible={false} />
        </View>
        <Text className="flex-1 text-[11px] font-bold uppercase tracking-wide" style={{ color: accent }}>Reflect</Text>
        {stage === "ask" ? (
          <Pressable onPress={() => setDismissed(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Hide Reflect for now" className="w-9 h-9 items-center justify-center active:opacity-65">
            <Ionicons name="close" size={18} color={muted} />
          </Pressable>
        ) : null}
      </View>

      {last && lastItem ? (
        <View className="mb-4 pb-2" style={{ borderBottomWidth: 1, borderBottomColor: stroke }}>
          <Text className="mt-3 text-[12px] font-semibold uppercase tracking-wide" style={{ color: muted }}>Last time · {shortDate(last.createdAt)}</Text>
          {question(lastItem.title, lastItem.question, Math.max(15, fontSize - 2))}
          {marginNote(last.text, "Only you can see this")}
          {lastNudge && !lastNudge.deleted ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open the nudge you saved: ${lastNudge.text}`}
              onPress={() => router.push({ pathname: "/nudge", params: { id: last.nudgeId! } })}
              className="mt-3 flex-row min-h-[44px] items-start active:opacity-70"
              style={{ gap: 8 }}
            >
              <Ionicons name="footsteps-outline" size={16} color={blue} style={{ marginTop: 3 }} accessible={false} />
              <View className="flex-1">
                <Text className="text-[12px] font-semibold" style={{ color: blue }}>A nudge you saved</Text>
                <Text style={[serif, { color: ink }]} className="text-[15px] leading-6" numberOfLines={3}>{lastNudge.text}</Text>
              </View>
            </Pressable>
          ) : null}
          <View className="flex-row flex-wrap" style={{ columnGap: 18 }}>
            {textAction("Answer again", () => setAsked(last.question), accent, `Answer again: ${lastItem.title}`)}
            {textAction("Delete", () => deleteReflection(last.id), muted, "Delete this answer")}
          </View>
          <Text className="mt-1 text-[12px] font-semibold uppercase tracking-wide" style={{ color: muted }}>Next question</Text>
        </View>
      ) : null}

      {item ? question(item.title, item.question, fontSize) : null}

      {stage === "ask" && item ? (
        <>
          {last ? null : (
            <Text className="mt-2 text-[15px] leading-6" style={[serif, { color: body }]}>{item.body}</Text>
          )}
          <Text nativeID="reflect-answer-label" className="mt-4 text-[13px] font-semibold" style={{ color: accent }}>Your answer</Text>
          <TextInput
            value={answer}
            onChangeText={setAnswer}
            placeholder="Write what comes to mind…"
            placeholderTextColor={muted}
            multiline
            maxLength={REFLECTION_TEXT_LIMIT}
            textAlignVertical="top"
            accessibilityLabel="Your answer"
            accessibilityLabelledBy="reflect-answer-label"
            className="mt-1.5 rounded-xl px-3 py-3 text-[16px] leading-6"
            style={[serif, { minHeight: 96, color: ink, backgroundColor: field, borderWidth: 1, borderColor: stroke }]}
          />
          <View className="mt-2 flex-row flex-wrap items-center" style={{ columnGap: 16, rowGap: 4 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !answer.trim() }}
              disabled={!answer.trim()}
              onPress={save}
              className="min-h-[44px] justify-center rounded-xl px-4 active:opacity-75"
              style={{ backgroundColor: buttonBg, opacity: answer.trim() ? 1 : 0.5 }}
            >
              <Text className="text-[14px] font-semibold" style={{ color: buttonInk }}>Save answer</Text>
            </Pressable>
            {textAction("Not sure yet", notSure, body)}
          </View>
          <Text className="mt-1 text-[12px]" style={{ color: muted }}>Only you can see this.</Text>
        </>
      ) : null}

      {stage !== "ask" ? (
        <>
          {savedId ? marginNote(answer.trim(), `Saved with ${reference}`) : null}
          <View className="mt-4 pt-4" style={{ borderTopWidth: 1, borderTopColor: stroke }}>
            <Text className="text-[17px] leading-6" style={[serif, { color: ink, fontWeight: "600" }]}>Pause and ask God what this means for you today.</Text>
            <Text className="mt-1.5 text-[14px] leading-5" style={{ color: body }}>
              Take a quiet moment before you move on. If something comes to mind, you can save it in your own words.
            </Text>

            {stage === "pause" ? (
              <View className="mt-3 flex-row flex-wrap items-center" style={{ columnGap: 12, rowGap: 6 }}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setStage("nudge")}
                  className="min-h-[44px] flex-row items-center rounded-xl px-3.5 active:opacity-75"
                  style={{ gap: 8, borderWidth: 1.5, borderColor: blue }}
                >
                  <Ionicons name="footsteps-outline" size={17} color={blue} accessible={false} />
                  <Text className="text-[14px] font-semibold" style={{ color: blue }}>Save a nudge</Text>
                </Pressable>
                {textAction("I’m done for now", () => setStage("done"), body)}
              </View>
            ) : null}

            {stage === "nudge" ? (
              <>
                <Text nativeID="reflect-nudge-label" className="mt-4 text-[13px] font-semibold" style={{ color: blue }}>Save a nudge</Text>
                <TextInput
                  value={nudge}
                  onChangeText={setNudge}
                  placeholder="What did you feel nudged to do (or not do)?"
                  placeholderTextColor={muted}
                  multiline
                  autoFocus
                  textAlignVertical="top"
                  accessibilityLabel="Your nudge"
                  accessibilityLabelledBy="reflect-nudge-label"
                  className="mt-1.5 rounded-xl px-3 py-3 text-[16px] leading-6"
                  style={[serif, { minHeight: 80, color: ink, backgroundColor: field, borderWidth: 1, borderColor: stroke }]}
                />
                <View className="mt-2 flex-row justify-end items-center" style={{ columnGap: 12 }}>
                  {textAction("Cancel", () => setStage("pause"), body)}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: !nudge.trim() }}
                    disabled={!nudge.trim()}
                    onPress={keepNudge}
                    className="min-h-[44px] justify-center rounded-xl px-4 active:opacity-75"
                    style={{ backgroundColor: blue, opacity: nudge.trim() ? 1 : 0.5 }}
                  >
                    <Text className="text-[14px] font-semibold" style={{ color: blueInk }}>Save</Text>
                  </Pressable>
                </View>
              </>
            ) : null}

            {stage === "nudged" && nudgeId ? (
              <View className="mt-3 flex-row flex-wrap items-center" style={{ columnGap: 16 }}>
                <View className="flex-row items-center" style={{ gap: 6 }}>
                  <Ionicons name="checkmark-circle-outline" size={16} color={blue} accessible={false} />
                  <Text accessibilityLiveRegion="polite" className="text-[14px] font-semibold" style={{ color: blue }}>Saved to your Nudges</Text>
                </View>
                {textAction("Open it", () => router.push({ pathname: "/nudge", params: { id: nudgeId } }), blue, "Open the nudge you saved")}
              </View>
            ) : null}

            {stage === "done" ? (
              <Text className="mt-3 text-[14px]" style={{ color: body }}>
                {savedId ? `Your answer stays with ${reference}, like a note in the margin.` : "This question will be here when you come back."}
              </Text>
            ) : null}
          </View>
        </>
      ) : null}

      {onGoDeeper ? textAction("More questions in Go Deeper", onGoDeeper) : null}
    </View>
  );
}
