import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeAreaView } from "../../components/safe-area-view";

import { FormattedText } from "../../components/ai/formatted-text";
import { ReadingText } from "../../components/plans/reading-text";
import { SettingCard } from "../../components/read/setting-card";
import { openReferenceInRead } from "../../components/read/scripture-text";
import { PassagePicker } from "../../components/study/passage-picker";
import { JournalNudge } from "../../components/journal/journal-card";
import { loadPassageText, ReflectBox } from "../../components/study/reflect-box";
import { serifFont, nativeLineHeight } from "../../constants/fonts";
import { claimStudyBonus, getStudyHint } from "../../lib/ai-client";
import { isLiveAiConfigured } from "../../lib/ai-config";
import { useAccount } from "../../lib/auth/account";
import { formatReference, getBook, useChapter } from "../../lib/bible";
import { useCrossReferences, useCrossReferenceText, type CrossReference } from "../../lib/cross-references";
import { useContextNote } from "../../hooks/use-context-note";
import { localDateString } from "../../lib/date";
import {
  hintsLeft,
  lastMethod,
  METHOD_ORDER,
  methodInfo,
  passageReference,
  resumeStep,
  stepsFor,
  stepText,
  studyReflectAnswers,
  studyStep,
  WHOLE_CHAPTER,
  type Passage,
  type StudyEntry,
  type StudyMethod,
  type StudyStep,
  type StudyStepInfo,
} from "../../lib/study-journal";
import { useAppStore } from "../../store/useAppStore";
import { BackButton } from "../../components/back-button";
import { useBack } from "../../hooks/use-back";
import { AI_PURPLE } from "../../constants/ai";
import { growHref } from "../../constants/nav";

const BLUE = "#4A6FA5";
const EARTH = "#C19A6B";

type View_ = { kind: "pick" } | { kind: "intro"; passage: Passage } | { kind: "step"; index: number } | { kind: "summary"; earned?: boolean };

/**
 * One Study journal study (SOAP, Listen and pray or Inductive), one step per screen. A new or
 * unfinished Listen and pray goes to its own guided screen, app/listen.tsx.
 * Opened with ?id= for a saved study, ?book=&chapter=&start=&end= to start on a passage,
 * or with nothing to pick a passage first. The method is chosen on the first screen.
 */
export default function StudyEntryScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; book?: string; chapter?: string; start?: string; end?: string; earned?: string }>();
  const startStudy = useAppStore((s) => s.startStudy);
  const [id, setId] = useState<string | null>(params.id ?? null);
  const entry = useAppStore((s) => (id ? s.studyEntries[id] : undefined));

  const [view, setView] = useState<View_>(() => {
    if (params.id) {
      const saved = useAppStore.getState().studyEntries[params.id];
      if (saved && !saved.deleted)
        return saved.finishedAt
          ? { kind: "summary", earned: params.earned === undefined ? undefined : params.earned === "1" }
          : { kind: "step", index: resumeStep(saved) };
    }
    if (params.book && params.chapter) {
      const start = Number(params.start) || 1;
      return {
        kind: "intro",
        passage: {
          book: params.book,
          chapter: Number(params.chapter),
          start,
          end: params.end ? Number(params.end) : params.start ? start : WHOLE_CHAPTER,
        },
      };
    }
    return { kind: "pick" };
  });

  const go = (next: View_) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setView(next);
  };
  const { goBack: close } = useBack(growHref("studies"));

  const missing = params.id && (!entry || entry.deleted) && view.kind !== "pick" && view.kind !== "intro";

  // Listen and pray runs on its own guided screen while it's unfinished; finished ones are read here.
  const toListen = !!entry && !!id && !entry.deleted && !entry.finishedAt && entry.method === "prayerful" && view.kind === "step";
  useEffect(() => {
    if (toListen) router.replace({ pathname: "/listen", params: { id: id! } });
  }, [toListen, id, router]);

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top", "bottom"]}>
      <View className="flex-row items-center px-5 py-3 border-b border-gray-100 dark:border-gray-800">
        <BackButton fallback={growHref("studies")} className="p-1 mr-2" />
        <Text className="text-lg font-bold text-gray-900 dark:text-white flex-1" numberOfLines={1}>
          {view.kind === "pick" ? "Start a study" : entry ? entry.reference : "Study a passage"}
        </Text>
      </View>

      {missing ? (
        <View className="flex-1 items-center justify-center px-8">
          <Text className="text-[15px] text-gray-500 dark:text-gray-400 text-center mb-4">This study isn&apos;t here any more.</Text>
          <Pressable onPress={() => router.dismissTo(growHref("journal"))} className="rounded-2xl px-5 py-3 active:opacity-80" style={{ backgroundColor: BLUE }}>
            <Text className="text-[15px] font-semibold text-white">Open your Journal</Text>
          </Pressable>
        </View>
      ) : view.kind === "pick" ? (
        <Scroll>
          <Text style={{ fontFamily: serifFont }} className="text-[26px] leading-9 text-gray-900 dark:text-white mb-2">
            What would you like to study?
          </Text>
          <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mb-6">
            Pick a short passage. Next you&apos;ll choose how to study it.
          </Text>
          <PassagePicker onPick={(passage) => go({ kind: "intro", passage })} />
        </Scroll>
      ) : view.kind === "intro" ? (
        <Intro
          passage={view.passage}
          onBegin={(method) => {
            if (method === "prayerful") {
              // Listen and pray has its own guided screen, starting with a moment of quiet.
              const p = view.passage;
              router.replace({
                pathname: "/listen",
                params: { book: p.book, chapter: String(p.chapter), start: String(p.start), end: String(p.end) },
              });
              return;
            }
            const newId = startStudy(view.passage, method);
            setId(newId);
            router.setParams({ id: newId, book: undefined, chapter: undefined, start: undefined, end: undefined });
            go({ kind: "step", index: 0 });
          }}
        />
      ) : entry && id && view.kind === "step" ? (
        <StepView
          key={view.index}
          id={id}
          entry={entry}
          index={view.index}
          onIndex={(index) => go({ kind: "step", index })}
          onFinished={(earned) => go({ kind: "summary", earned })}
        />
      ) : entry && id ? (
        <Summary
          id={id}
          entry={entry}
          earned={view.kind === "summary" ? view.earned : undefined}
          onEdit={(index) => go({ kind: "step", index })}
          onDone={close}
        />
      ) : null}
    </SafeAreaView>
  );
}

function Scroll({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 48, maxWidth: 720, width: "100%", alignSelf: "center" }}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

/** Choose a method and see its steps, before the first step. */
function Intro({ passage, onBegin }: { passage: Passage; onBegin: (method: StudyMethod) => void }) {
  const [method, setMethod] = useState<StudyMethod>(() => lastMethod(useAppStore.getState().studyEntries));
  const info = methodInfo(method);
  const choose = (m: StudyMethod) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setMethod(m);
  };
  return (
    <Scroll>
      <Text className="text-xs font-semibold uppercase tracking-wide text-brand-earth mb-2">Study a passage</Text>
      <Text style={{ fontFamily: serifFont }} className="text-[28px] leading-9 text-gray-900 dark:text-white mb-4">
        {passageReference(passage)}
      </Text>

      <Text className="text-[15px] font-semibold text-gray-900 dark:text-white mb-2.5">How would you like to study it?</Text>
      <View style={{ gap: 8 }} className="mb-6" accessibilityRole="radiogroup">
        {METHOD_ORDER.map((m) => {
          const mi = methodInfo(m);
          const on = m === method;
          return (
            <Pressable
              key={m}
              onPress={() => choose(m)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              className={`flex-row items-start rounded-2xl px-4 py-3.5 active:opacity-80 ${
                on ? "bg-brand-blue/10 dark:bg-brand-blue/20" : "bg-white dark:bg-gray-900"
              }`}
              style={{ borderWidth: 1.5, borderColor: on ? BLUE : "#E5E7EB55" }}
            >
              <Ionicons
                name={on ? "radio-button-on" : "radio-button-off"}
                size={18}
                color={on ? BLUE : "#9CA3AF"}
                style={{ marginTop: 1 }}
              />
              <View className="flex-1 ml-3">
                <View className="flex-row items-baseline justify-between">
                  <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">{mi.name}</Text>
                  <Text className="text-[11px] text-gray-400 dark:text-gray-400 ml-2">{mi.time}</Text>
                </View>
                <Text className="text-sm leading-5 text-gray-600 dark:text-gray-300 mt-0.5">{mi.tagline}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <Text style={{ fontFamily: serifFont }} className="text-[16px] leading-7 text-gray-700 dark:text-gray-200 mb-4">
        {info.intro}
      </Text>

      <View className="rounded-3xl bg-brand-blue/10 dark:bg-brand-blue/20 border border-brand-blue/20 px-5 py-4 mb-5" style={{ gap: 12 }}>
        {info.steps.map((s) => (
          <View key={s.id} className="flex-row items-start">
            <Letter step={s} on />
            <View className="flex-1 ml-3">
              <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">
                {s.title}
                {!s.required && <Text className="text-xs font-normal text-gray-400 dark:text-gray-400">  optional</Text>}
              </Text>
              <Text className="text-sm leading-5 text-gray-600 dark:text-gray-300">{s.prompt}</Text>
            </View>
          </View>
        ))}
      </View>

      <View className="flex-row items-center mb-5">
        <Ionicons name="lock-closed-outline" size={13} color="#9CA3AF" />
        <Text className="text-xs text-gray-500 dark:text-gray-400 ml-1.5 flex-1">
          Only you can see what you write. It&apos;s kept with your account.
        </Text>
      </View>

      <Pressable
        onPress={() => onBegin(method)}
        className="flex-row items-center justify-center rounded-2xl py-3.5 active:opacity-80"
        style={{ backgroundColor: BLUE }}
      >
        <Text className="text-[15px] font-semibold text-white">Begin {info.name.toLowerCase()}</Text>
        <Ionicons name="arrow-forward" size={16} color="#FFFFFF" style={{ marginLeft: 6 }} />
      </Pressable>
    </Scroll>
  );
}

function Letter({ step, on, done }: { step: StudyStepInfo; on?: boolean; done?: boolean }) {
  const color = on ? "#FFFFFF" : done ? BLUE : "#9CA3AF";
  return (
    <View
      className="w-8 h-8 rounded-full items-center justify-center"
      style={{ backgroundColor: on ? BLUE : done ? `${BLUE}33` : "#E5E7EB66" }}
    >
      {step.icon ? (
        <Ionicons name={step.icon as keyof typeof Ionicons.glyphMap} size={15} color={color} />
      ) : (
        <Text className="text-sm font-bold" style={{ color }}>
          {step.letter}
        </Text>
      )}
    </View>
  );
}

/** One step: the prompt, a writing box, and hints behind a small button. */
function StepView({
  id,
  entry,
  index,
  onIndex,
  onFinished,
}: {
  id: string;
  entry: StudyEntry;
  index: number;
  onIndex: (index: number) => void;
  onFinished: (earned: boolean) => void;
}) {
  const steps = stepsFor(entry);
  const step = steps[Math.min(index, steps.length - 1)];
  const saveStudyStep = useAppStore((s) => s.saveStudyStep);
  const finishStudy = useAppStore((s) => s.finishStudy);
  const [text, setText] = useState(stepText(entry, step.id));
  const [height, setHeight] = useState(140);
  const [showPassage, setShowPassage] = useState(!!step.showPassage);
  const latest = useRef(text);
  latest.current = text;
  const last = index === steps.length - 1;

  // Saves a moment after typing stops, and on leaving the step.
  useEffect(() => {
    if (text.trim() === stepText(entry, step.id)) return;
    const timer = setTimeout(() => saveStudyStep(id, step.id, text), 600);
    return () => clearTimeout(timer);
  }, [id, step.id, text, entry, saveStudyStep]);
  useEffect(() => () => saveStudyStep(id, step.id, latest.current), [id, step.id, saveStudyStep]);

  const filled = (s: StudyStepInfo) => (s.id === step.id ? text : stepText(entry, s.id)).trim().length > 0;
  const needed = steps.filter((s) => s.required && !filled(s)).map((s) => s.title);
  const ready = needed.length === 0;

  const finish = () => {
    saveStudyStep(id, step.id, text);
    const earned = finishStudy(id);
    if (earned) void claimStudyBonus(localDateString());
    onFinished(earned);
  };

  return (
    <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 32, maxWidth: 720, width: "100%", alignSelf: "center" }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="flex-row items-center mb-5" style={{ gap: 8 }} accessibilityLabel={`Step ${index + 1} of ${steps.length}`}>
          {steps.map((s, i) => (
            <Pressable key={s.id} onPress={() => onIndex(i)} hitSlop={4} accessibilityLabel={s.title} className="flex-row items-center">
              <Letter step={s} on={i === index} done={!!stepText(entry, s.id) && i !== index} />
              {i < steps.length - 1 && <View className="h-px w-4 ml-2 bg-gray-200 dark:bg-gray-700" />}
            </Pressable>
          ))}
        </View>

        <Text className="text-xs font-semibold uppercase tracking-wide text-brand-earth mb-1.5">{step.title}</Text>
        <Text style={{ fontFamily: serifFont }} className="text-[24px] leading-8 text-gray-900 dark:text-white mb-1.5">
          {step.prompt}
        </Text>
        <Text className="text-sm leading-5 text-gray-500 dark:text-gray-400 mb-4">{step.help}</Text>

        {step.id === "read" && <VerseLine lead="Before you read, pray" book="psalms" chapter={119} verse={18} translation={entry.translation} />}

        {step.id === "interpret" && <SettingFor entry={entry} />}

        {showPassage ? (
          <View className="mb-4">
            <View className="rounded-2xl bg-brand-blue/5 dark:bg-brand-blue/15">
              <ReadingText reading={{ book: entry.book, chapter: entry.chapter, start: entry.start, end: entry.end }} />
            </View>
            {!step.showPassage && (
              <Pressable onPress={() => setShowPassage(false)} hitSlop={6} className="self-start mt-1.5 active:opacity-60">
                <Text className="text-xs font-semibold text-brand-blue dark:text-blue-300">Hide passage</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <Pressable
            onPress={() => setShowPassage(true)}
            className="flex-row items-center self-start rounded-full px-3 py-1.5 mb-4 bg-brand-blue/10 dark:bg-blue-300/15 active:opacity-70"
          >
            <Ionicons name="book-outline" size={13} color={BLUE} />
            <Text className="text-xs font-semibold text-brand-blue dark:text-blue-300 ml-1.5">Show {entry.reference}</Text>
          </Pressable>
        )}

        {step.id === "rest" && <QuietMinute translation={entry.translation} />}
        {step.id === "connect" && <ConnectList entry={entry} />}

        {step.guide && (
          <View className="flex-row flex-wrap mb-2.5" style={{ gap: 6 }}>
            {step.guide.map((g) => (
              <Pressable
                key={g}
                onPress={() => setText((t) => (t.trim() ? `${t.replace(/\s+$/, "")}\n${g} ` : `${g} `))}
                accessibilityLabel={`Start a line with ${g}`}
                className="rounded-full px-3 py-1 border border-gray-200 dark:border-gray-700 active:opacity-60"
              >
                <Text className="text-xs font-semibold text-gray-600 dark:text-gray-300">{g.replace(/:$/, "")}</Text>
              </Pressable>
            ))}
          </View>
        )}

        <View className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-4">
          <TextInput
            value={text}
            onChangeText={setText}
            onBlur={() => saveStudyStep(id, step.id, text)}
            placeholder={step.placeholder}
            placeholderTextColor="#9CA3AF"
            multiline
            textAlignVertical="top"
            onContentSizeChange={(e) => setHeight(e.nativeEvent.contentSize.height)}
            style={{ fontFamily: serifFont, height: Math.max(140, height) }}
            className="py-3 text-[17px] leading-7 text-gray-900 dark:text-gray-100"
            accessibilityLabel={`${step.title}: ${step.prompt}`}
          />
        </View>

        <HintBox id={id} entry={entry} step={step.id} draft={text} />
      </ScrollView>

      <View className="flex-row items-center px-5 pt-3 pb-3 border-t border-gray-100 dark:border-gray-800" style={{ gap: 10 }}>
        {index > 0 ? (
          <Pressable onPress={() => onIndex(index - 1)} className="rounded-2xl px-4 py-3 bg-brand-blue/10 active:opacity-70">
            <Text className="text-[15px] font-semibold text-brand-blue dark:text-blue-300">Back</Text>
          </Pressable>
        ) : null}
        {last ? (
          <View className="flex-1">
            <Pressable
              onPress={finish}
              disabled={!ready}
              accessibilityState={{ disabled: !ready }}
              className="flex-row items-center justify-center rounded-2xl py-3 active:opacity-80"
              style={{ backgroundColor: ready ? EARTH : "#D1D5DB" }}
            >
              <Ionicons name="checkmark-circle-outline" size={17} color="#FFFFFF" />
              <Text className="text-[15px] font-semibold text-white ml-2">
                {entry.finishedAt ? "Save study" : "Finish study"}
              </Text>
            </Pressable>
            {!ready && (
              <Text className="text-[11px] text-gray-400 dark:text-gray-400 text-center mt-1.5">
                Write a little for {needed.join(", ")} to finish
              </Text>
            )}
          </View>
        ) : (
          <Pressable
            onPress={() => onIndex(index + 1)}
            className="flex-1 flex-row items-center justify-center rounded-2xl py-3 active:opacity-80"
            style={{ backgroundColor: BLUE }}
          >
            <Text className="text-[15px] font-semibold text-white">Next: {steps[index + 1].title}</Text>
            <Ionicons name="arrow-forward" size={15} color="#FFFFFF" style={{ marginLeft: 6 }} />
          </Pressable>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

/** Questions to get going, and an AI hint on this passage (a few per study). */
function HintBox({ id, entry, step, draft }: { id: string; entry: StudyEntry; step: StudyStep; draft: string }) {
  const info = studyStep(step);
  const recordStudyHint = useAppStore((s) => s.recordStudyHint);
  const signedIn = useAccount((s) => !!s.user);
  const chapter = useChapter(entry.translation, entry.book, entry.chapter);
  const [open, setOpen] = useState(!!entry.hints[step]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saved = entry.hints[step];
  const left = hintsLeft(entry);
  const canAskAi = isLiveAiConfigured ? signedIn : true;

  const passageText = chapter.verses
    .filter((v) => v.verse >= entry.start && v.verse <= entry.end)
    .map((v) => `${v.verse} ${v.text}`)
    .join(" ");

  const getHint = async () => {
    if (!passageText || loading) return;
    setLoading(true);
    setError(null);
    const result = await getStudyHint({
      method: entry.method,
      step,
      reference: entry.reference,
      text: passageText,
      translation: entry.translation,
      draft: draft.trim(),
    });
    if (result.ok) {
      if (!recordStudyHint(id, step, result.hint)) setError("That's all the hints for this study.");
    } else {
      setError(result.message);
    }
    setLoading(false);
  };

  return (
    <View className="mt-3">
      <Pressable
        onPress={() => {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          setOpen((v) => !v);
        }}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        className="flex-row items-center self-start rounded-full px-3 py-1.5 bg-brand-earth/10 active:opacity-70"
      >
        <Ionicons name="bulb-outline" size={13} color={EARTH} />
        <Text className="text-xs font-semibold text-brand-earth ml-1.5">{open ? "Hide hints" : "Need a hint?"}</Text>
      </Pressable>

      {open && (
        <View className="rounded-2xl bg-gray-50 dark:bg-gray-800 px-4 py-3.5 mt-2">
          {info.tips.map((t) => (
            <View key={t} className="flex-row items-start py-1">
              <Text className="text-brand-earth mr-2">•</Text>
              <Text className="flex-1 text-sm leading-5 text-gray-700 dark:text-gray-200">{t}</Text>
            </View>
          ))}

          <View className="h-px bg-gray-200 dark:bg-gray-700 my-3" />
          {saved ? (
            <View>
              <View className="flex-row items-center mb-1.5">
                <Ionicons name="sparkles" size={12} color={AI_PURPLE} />
                <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400 ml-1.5">For {entry.reference}</Text>
              </View>
              <FormattedText
                text={saved}
                onReferencePress={openReferenceInRead}
                translation={entry.translation}
                className="text-sm leading-6 text-gray-800 dark:text-gray-100"
              />
            </View>
          ) : !canAskAi ? (
            <Text className="text-xs text-gray-500 dark:text-gray-400">Sign in to get a hint written for this passage.</Text>
          ) : left <= 0 ? (
            <Text className="text-xs text-gray-500 dark:text-gray-400">You&apos;ve used this study&apos;s passage hints. The questions above still help.</Text>
          ) : (
            <Pressable onPress={getHint} disabled={loading || !passageText} className="flex-row items-center self-start active:opacity-60">
              {loading ? <ActivityIndicator size="small" color={AI_PURPLE} /> : <Ionicons name="sparkles" size={13} color={AI_PURPLE} />}
              <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300 ml-1.5">
                {loading ? "Thinking…" : "Hint for this passage"}
              </Text>
              {!loading && (
                <Text className="text-xs text-gray-400 dark:text-gray-400 ml-2">
                  {left} left · doesn&apos;t use your questions
                </Text>
              )}
            </Pressable>
          )}
          {error && <Text className="text-xs text-red-600 dark:text-red-400 mt-2">{error}</Text>}
        </View>
      )}
    </View>
  );
}

/** A finished study, read back in full. Each part can be edited. */
function Summary({
  id,
  entry,
  earned,
  onEdit,
  onDone,
}: {
  id: string;
  entry: StudyEntry;
  earned?: boolean;
  onEdit: (index: number) => void;
  onDone: () => void;
}) {
  const router = useRouter();
  const deleteStudy = useAppStore((s) => s.deleteStudy);
  const saveStudyReflection = useAppStore((s) => s.saveStudyReflection);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const finishedOn = entry.finishedAt
    ? new Date(entry.finishedAt).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })
    : null;

  return (
    <Scroll>
      {earned !== undefined && (
        <View className="rounded-3xl bg-brand-earth/10 border border-brand-earth/25 px-5 py-4 mb-6">
          <View className="flex-row items-center mb-1">
            <Ionicons name="checkmark-circle" size={18} color={EARTH} />
            <Text className="text-[15px] font-bold text-gray-900 dark:text-white ml-2">Study finished</Text>
          </View>
          <Text className="text-sm leading-5 text-gray-600 dark:text-gray-300">
            {earned
              ? "Well done. You've earned 1 extra Ask Ora question today."
              : "Well done. It's saved with your other studies."}
          </Text>
        </View>
      )}

      <Text className="text-xs font-semibold uppercase tracking-wide text-brand-earth mb-1">{methodInfo(entry.method).name}</Text>
      <Text style={{ fontFamily: serifFont }} className="text-[28px] leading-9 text-gray-900 dark:text-white">
        {entry.reference}
      </Text>
      {finishedOn && <Text className="text-xs text-gray-500 dark:text-gray-400 mt-1 mb-5">{finishedOn}</Text>}

      <View style={{ gap: 18 }}>
        {stepsFor(entry).map((s, i) =>
          !s.required && !stepText(entry, s.id).trim() ? null : (
          <View key={s.id}>
            <View className="flex-row items-center justify-between mb-1.5">
              <View className="flex-row items-center">
                <Letter step={s} done />
                <Text className="text-[15px] font-semibold text-gray-900 dark:text-white ml-2.5">{s.title}</Text>
              </View>
              <Pressable onPress={() => onEdit(i)} hitSlop={8} className="active:opacity-60" accessibilityLabel={`Edit ${s.title}`}>
                <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300">Edit</Text>
              </Pressable>
            </View>
            <Text style={{ fontFamily: serifFont }} className="text-[16px] leading-7 text-gray-800 dark:text-gray-200">
              {stepText(entry, s.id) || <Text className="text-gray-400 dark:text-gray-400">Nothing written</Text>}
            </Text>
          </View>
          )
        )}
      </View>

      <View className="mt-8">
        <ReflectBox
          kind={entry.method}
          reference={entry.reference}
          translation={entry.translation}
          answers={studyReflectAnswers(entry)}
          saved={entry.reflection}
          used={entry.reflectionsUsed ?? 0}
          getPassage={() =>
            loadPassageText(entry.translation, [
              { book: entry.book, chapter: entry.chapter, start: entry.start, end: entry.end },
            ])
          }
          onSave={(r) => saveStudyReflection(id, r)}
        />
      </View>

      <JournalNudge
        passage={{ book: entry.book, chapter: entry.chapter, start: entry.start, end: entry.end }}
        label="Add a journal entry about this"
        className="mt-5"
      />

      <View className="flex-row mt-4" style={{ gap: 8 }}>
        <Pressable onPress={onDone} className="flex-1 items-center rounded-2xl py-3 active:opacity-80" style={{ backgroundColor: BLUE }}>
          <Text className="text-[15px] font-semibold text-white">Done</Text>
        </Pressable>
        <Pressable
          onPress={() =>
            router.push({
              pathname: "/read/[book]/[chapter]",
              params: {
                book: entry.book,
                chapter: String(entry.chapter),
                ...(entry.end < WHOLE_CHAPTER ? { v: String(entry.start), e: String(entry.end) } : {}),
              },
            })
          }
          className="items-center rounded-2xl px-4 py-3 bg-brand-blue/10 active:opacity-70"
        >
          <Text className="text-[15px] font-semibold text-brand-blue dark:text-blue-300">Open in Bible</Text>
        </Pressable>
      </View>

      <View className="mt-8 items-center">
        {confirmDelete ? (
          <View className="flex-row items-center" style={{ gap: 16 }}>
            <Text className="text-sm text-gray-600 dark:text-gray-300">Delete this study everywhere?</Text>
            <Pressable onPress={() => setConfirmDelete(false)} hitSlop={8} className="active:opacity-60">
              <Text className="text-sm font-semibold text-gray-500 dark:text-gray-400">Keep</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                deleteStudy(id);
                router.dismissTo(growHref("journal"));
              }}
              hitSlop={8}
              className="active:opacity-60"
            >
              <Text className="text-sm font-semibold text-red-600 dark:text-red-400">Delete</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable onPress={() => setConfirmDelete(true)} hitSlop={8} className="flex-row items-center active:opacity-60">
            <Ionicons name="trash-outline" size={14} color="#9CA3AF" />
            <Text className="text-sm font-semibold text-gray-400 dark:text-gray-400 ml-1.5">Delete study</Text>
          </Pressable>
        )}
      </View>
    </Scroll>
  );
}

/** One verse in the reader's translation, with a small lead-in, e.g. a prayer before reading. */
function VerseLine({
  lead,
  book,
  chapter,
  verse,
  translation,
}: {
  lead: string;
  book: string;
  chapter: number;
  verse: number;
  translation: StudyEntry["translation"];
}) {
  const data = useChapter(translation, book, chapter);
  const text = data.verses.find((v) => v.verse === verse)?.text;
  if (!text) return null;
  return (
    <View className="rounded-2xl px-4 py-3 mb-4" style={{ backgroundColor: `${EARTH}12`, borderWidth: 1, borderColor: `${EARTH}33` }}>
      <Text className="text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: "#8A6A44" }}>
        {lead}
      </Text>
      <Text style={{ fontFamily: serifFont }} className="text-[15px] leading-6 text-gray-800 dark:text-gray-100">
        {text} <Text className="text-xs text-gray-500 dark:text-gray-400" style={nativeLineHeight(24)}>{formatReference(getBook(book)?.name ?? "", chapter, verse)}</Text>
      </Text>
    </View>
  );
}

/** A minute of quiet for the Rest step: a gentle countdown under Psalm 46:10. */
function QuietMinute({ translation }: { translation: StudyEntry["translation"] }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (left === null || left <= 0) return;
    const t = setTimeout(() => setLeft((n) => (n === null ? null : n - 1)), 1000);
    return () => clearTimeout(t);
  }, [left]);
  const running = left !== null && left > 0;

  return (
    <View className="mb-4">
      {left === null ? (
        <Pressable
          onPress={() => setLeft(60)}
          className="flex-row items-center self-start rounded-full px-4 py-2 bg-brand-blue/10 dark:bg-blue-300/15 active:opacity-70"
          accessibilityLabel="Be still for one minute"
        >
          <Ionicons name="leaf-outline" size={14} color={BLUE} />
          <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300 ml-1.5">Be still for a minute</Text>
        </Pressable>
      ) : (
        <View className="rounded-3xl items-center px-5 py-6 bg-brand-blue/5 dark:bg-brand-blue/15">
          <VerseLine lead={running ? "Be still" : "Amen"} book="psalms" chapter={46} verse={10} translation={translation} />
          <Text className="text-[13px] text-gray-500 dark:text-gray-400" accessibilityLiveRegion="polite">
            {running ? `${left} seconds` : "Take what you've been given into your day."}
          </Text>
          <Pressable onPress={() => setLeft(running ? 0 : null)} hitSlop={8} className="mt-2 active:opacity-60">
            <Text className="text-xs font-semibold text-brand-blue dark:text-blue-300">{running ? "Done" : "Again"}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

/** The chapter's Setting card, to help interpret what it meant to its first readers. */
function SettingFor({ entry }: { entry: StudyEntry }) {
  const router = useRouter();
  const note = useContextNote(entry.book, entry.chapter, entry.start, Math.min(entry.end, 200));
  return (
    <View className="mb-4">
      {note && (
        <SettingCard
          note={note}
          bookId={entry.book}
          onWord={(verse, strongs) =>
            router.push({
              pathname: "/read/[book]/[chapter]",
              params: { book: entry.book, chapter: String(entry.chapter), v: String(verse), study: "words", w: String(strongs) },
            })
          }
        />
      )}
      <Pressable
        onPress={() =>
          router.push({
            pathname: "/read/[book]/[chapter]",
            params: { book: entry.book, chapter: String(entry.chapter), ...(entry.end < WHOLE_CHAPTER ? { at: String(entry.start) } : {}) },
          })
        }
        hitSlop={6}
        className="flex-row items-center self-start mt-2 active:opacity-60"
      >
        <Ionicons name="reader-outline" size={13} color={BLUE} />
        <Text className="text-xs font-semibold text-brand-blue dark:text-blue-300 ml-1.5">Read the verses around it</Text>
      </Pressable>
    </View>
  );
}

const CONNECT_SHOWN = 6;

/** Related passages for the Connect step: tap one to read it here. */
function ConnectList({ entry }: { entry: StudyEntry }) {
  const end = entry.end >= WHOLE_CHAPTER ? entry.start + 40 : entry.end;
  const { refs, loading } = useCrossReferences(entry.book, entry.chapter, entry.start, end);
  const [open, setOpen] = useState<CrossReference | null>(null);
  const shown = refs.slice(0, CONNECT_SHOWN);
  if (loading) return <ActivityIndicator size="small" color={BLUE} style={{ alignSelf: "flex-start", marginBottom: 16 }} />;
  if (!shown.length) return null;
  return (
    <View className="mb-4">
      <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400 mb-2">Related passages</Text>
      <View className="flex-row flex-wrap" style={{ gap: 6 }}>
        {shown.map((r) => {
          const on = open?.label === r.label;
          return (
            <Pressable
              key={r.label}
              onPress={() => {
                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                setOpen(on ? null : r);
              }}
              accessibilityState={{ expanded: on }}
              className={`rounded-full px-3 py-1.5 active:opacity-70 ${on ? "bg-brand-blue" : "bg-brand-blue/10 dark:bg-blue-300/15"}`}
            >
              <Text className={`text-xs font-semibold ${on ? "text-white" : "text-brand-blue dark:text-blue-300"}`}>{r.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {open && <ConnectText reference={open} translation={entry.translation} />}
    </View>
  );
}

function ConnectText({ reference, translation }: { reference: CrossReference; translation: StudyEntry["translation"] }) {
  const text = useCrossReferenceText(reference, translation);
  return (
    <View className="rounded-2xl bg-gray-50 dark:bg-gray-800 px-4 py-3 mt-2">
      {text === null ? (
        <ActivityIndicator size="small" color={BLUE} />
      ) : (
        <Text style={{ fontFamily: serifFont }} className="text-[15px] leading-6 text-gray-800 dark:text-gray-100">
          {text || "Couldn't load this passage."}{" "}
          <Text className="text-xs text-gray-500 dark:text-gray-400" style={nativeLineHeight(24)}>{reference.label}</Text>
        </Text>
      )}
    </View>
  );
}
