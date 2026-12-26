import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  KeyboardAvoidingView,
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import type { ScrollViewInstance } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeAreaView } from "../components/safe-area-view";

import { BackButton } from "../components/back-button";
import { BLUE, DEEP_EARTH, EARTH } from "../components/journal/journal-ui";
import { PassagePicker } from "../components/study/passage-picker";
import { AI_PURPLE } from "../constants/ai";
import { serifFont } from "../constants/fonts";
import { claimStudyBonus } from "../lib/ai-client";
import { formatReference, getBook, useChapter, type TranslationId } from "../lib/bible";
import { localDateString } from "../lib/date";
import {
  askAboutPhrase,
  composePrayer,
  listenReference,
  parsePrayer,
  phraseOf,
  QUIET_MINUTES,
  STRANDS,
  tapWord,
  todaysListenPassage,
  tokenize,
  type Strand,
  type Strands,
} from "../lib/listen";
import { canFinish, stepText, WHOLE_CHAPTER, type Passage, type StudyStep } from "../lib/study-journal";
import { useAppStore } from "../store/useAppStore";
import { growHref } from "../constants/nav";

/**
 * Listen and pray: a guided few minutes that start with listening to Scripture before talking.
 * Be still over one verse, read a short passage twice, notice what stands out and why it matters,
 * then pray it back in four short parts (Learn, Thank, Confess, Ask). It's saved as a Listen and
 * pray study (lib/listen.ts), so it sits with the other studies in the Journal and earns the same
 * study bonus. Nothing here goes to the AI; "Ask about" only drafts a question about the words.
 *
 * Params: `id` resumes a study; `book`, `chapter`, `start`, `end` start one on that passage.
 */
type Stage = "start" | "still" | "read" | "notice" | "pray" | "keep";
const STAGES: { id: Stage; label: string }[] = [
  { id: "still", label: "Be still" },
  { id: "read", label: "Read" },
  { id: "notice", label: "Notice" },
  { id: "pray", label: "Pray" },
  { id: "keep", label: "Keep" },
];

export default function ListenScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; book?: string; chapter?: string; start?: string; end?: string }>();
  const startStudy = useAppStore((s) => s.startStudy);
  const translation = useAppStore((s) => s.translation);
  const [id, setId] = useState<string | null>(params.id ?? null);
  const entry = useAppStore((s) => (id ? s.studyEntries[id] : undefined));

  const [passage, setPassage] = useState<Passage>(() => {
    if (params.book && params.chapter) {
      const start = Number(params.start) || 1;
      return { book: params.book, chapter: Number(params.chapter), start, end: params.end ? Number(params.end) : params.start ? start : WHOLE_CHAPTER };
    }
    return todaysListenPassage();
  });
  const fromParams = !!(params.book && params.chapter);

  const [stage, setStage] = useState<Stage>(() => {
    const saved = params.id ? useAppStore.getState().studyEntries[params.id] : undefined;
    if (!saved || saved.deleted) return "start";
    if (stepText(saved, "respond").trim()) return "keep";
    if (stepText(saved, "read").trim() || stepText(saved, "reflect").trim()) return "notice";
    return "read";
  });
  const go = (next: Stage) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setStage(next);
  };

  // A finished one is read back with the other studies.
  useEffect(() => {
    if (entry?.finishedAt && id) router.replace({ pathname: "/journal/entry", params: { id } });
  }, [entry?.finishedAt, id, router]);

  const missing = !!params.id && (!entry || entry.deleted);
  const [minutes, setMinutes] = useState<number>(1);
  const shown: Passage = entry ? { book: entry.book, chapter: entry.chapter, start: entry.start, end: entry.end } : passage;

  const begin = () => {
    const newId = startStudy(passage, "prayerful");
    setId(newId);
    router.setParams({ id: newId, book: undefined, chapter: undefined, start: undefined, end: undefined });
    go(minutes > 0 ? "still" : "read");
  };

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top", "bottom"]}>
      <View className="flex-row items-center px-5 py-3 border-b border-gray-100 dark:border-gray-800">
        <BackButton fallback={growHref("pray")} className="p-1 mr-2" />
        <Text className="text-lg font-bold text-gray-900 dark:text-white flex-1" numberOfLines={1}>
          {stage === "start" ? "Listen and pray" : listenReference(shown)}
        </Text>
      </View>

      {missing ? (
        <View className="flex-1 items-center justify-center px-8">
          <Text className="text-[15px] text-gray-500 dark:text-gray-400 text-center mb-4">This isn&apos;t here any more.</Text>
          <Pressable onPress={() => router.replace("/listen")} className="rounded-2xl px-5 py-3 active:opacity-80" style={{ backgroundColor: BLUE }}>
            <Text className="text-[15px] font-semibold text-white">Start again</Text>
          </Pressable>
        </View>
      ) : stage === "start" ? (
        <Start
          passage={passage}
          fromParams={fromParams}
          translation={translation}
          minutes={minutes}
          onMinutes={setMinutes}
          onPassage={setPassage}
          onBegin={begin}
        />
      ) : entry && id ? (
        <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <Progress stage={stage} onStage={(s) => s !== "still" && go(s)} />
          {stage === "still" ? (
            <Still minutes={minutes} translation={entry.translation} onDone={() => go("read")} />
          ) : stage === "read" ? (
            <ReadTwice passage={shown} translation={entry.translation} onDone={() => go("notice")} />
          ) : stage === "notice" ? (
            <Notice id={id} passage={shown} translation={entry.translation} onNext={() => go("pray")} />
          ) : stage === "pray" ? (
            <PrayItBack id={id} onNext={() => go("keep")} />
          ) : (
            <Keep id={id} onEdit={() => go("pray")} onMissing={() => go("notice")} />
          )}
        </KeyboardAvoidingView>
      ) : null}
    </SafeAreaView>
  );
}

function Scroll({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 40, maxWidth: 720, width: "100%", alignSelf: "center" }}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

function PrimaryButton({ label, icon, onPress, disabled }: { label: string; icon?: keyof typeof Ionicons.glyphMap; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityState={{ disabled: !!disabled }}
      className="flex-row items-center justify-center rounded-2xl py-3.5 active:opacity-80"
      style={{ backgroundColor: disabled ? "#D1D5DB" : BLUE }}
    >
      {icon && <Ionicons name={icon} size={17} color="#FFFFFF" />}
      <Text className={`text-[15px] font-semibold text-white ${icon ? "ml-2" : ""}`}>{label}</Text>
    </Pressable>
  );
}

/** The five parts as small labelled dots; tapping one goes back to it. */
function Progress({ stage, onStage }: { stage: Stage; onStage: (s: Stage) => void }) {
  const at = STAGES.findIndex((s) => s.id === stage);
  return (
    <View className="flex-row justify-center px-5 pt-3" style={{ gap: 14 }} accessibilityLabel={`Step ${at + 1} of ${STAGES.length}`}>
      {STAGES.map((s, i) => (
        <Pressable key={s.id} onPress={() => i < at && onStage(s.id)} disabled={i >= at} hitSlop={6} className="items-center">
          <View className="w-2 h-2 rounded-full mb-1" style={{ backgroundColor: i <= at ? BLUE : "#D1D5DB" }} />
          <Text className={`text-[11px] ${i === at ? "font-semibold text-gray-700 dark:text-gray-200" : "text-gray-400 dark:text-gray-400"}`}>{s.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** A verse, quietly framed. */
function Verse({ book, chapter, verse, translation, big }: { book: string; chapter: number; verse: number; translation: TranslationId; big?: boolean }) {
  const data = useChapter(translation, book, chapter);
  const text = data.verses.find((v) => v.verse === verse)?.text;
  if (!text) return <ActivityIndicator color={BLUE} />;
  return (
    <View className="items-center">
      <Text style={{ fontFamily: serifFont }} className={`${big ? "text-[24px] leading-9" : "text-[19px] leading-8"} text-center text-gray-900 dark:text-white`}>
        {text}
      </Text>
      <Text className="text-xs font-semibold uppercase tracking-wide mt-2" style={{ color: DEEP_EARTH }}>
        {formatReference(getBook(book)?.name ?? "", chapter, verse)}
      </Text>
    </View>
  );
}

function Start({
  passage,
  fromParams,
  translation,
  minutes,
  onMinutes,
  onPassage,
  onBegin,
}: {
  passage: Passage;
  fromParams: boolean;
  translation: TranslationId;
  minutes: number;
  onMinutes: (m: number) => void;
  onPassage: (p: Passage) => void;
  onBegin: () => void;
}) {
  const [picking, setPicking] = useState(false);
  if (picking)
    return (
      <Scroll>
        <Text style={{ fontFamily: serifFont }} className="text-[24px] leading-8 text-gray-900 dark:text-white mb-2">
          What would you like to listen to?
        </Text>
        <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mb-5">A few verses is best. You&apos;ll read them slowly, twice.</Text>
        <PassagePicker
          onPick={(p) => {
            onPassage(p);
            setPicking(false);
          }}
        />
      </Scroll>
    );

  return (
    <Scroll>
      <View className="rounded-3xl px-5 py-6 mb-5 bg-brand-blue/5 dark:bg-brand-blue/15">
        <Verse book="1samuel" chapter={3} verse={10} translation={translation} />
      </View>
      <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mb-5">
        Most prayer is talking. This starts by listening: be still, read a short passage slowly, notice what stands out, then pray it back to God. About 8
        minutes.
      </Text>

      <Text className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2">What to listen to</Text>
      <Pressable
        onPress={() => setPicking(true)}
        className="flex-row items-center rounded-2xl border border-gray-200 dark:border-gray-700 px-4 py-3.5 mb-5 active:opacity-70"
        accessibilityLabel={`${listenReference(passage)}. Choose a different passage`}
      >
        <View className="flex-1">
          <Text style={{ fontFamily: serifFont }} className="text-[18px] text-gray-900 dark:text-white">
            {listenReference(passage)}
          </Text>
          <Text className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{fromParams ? "The passage you were reading" : "Today's passage"}</Text>
        </View>
        <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300 mr-1">Change</Text>
        <Ionicons name="chevron-forward" size={16} color={BLUE} />
      </Pressable>

      <Text className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2">Quiet first</Text>
      <View className="flex-row mb-7" style={{ gap: 8 }}>
        {[...QUIET_MINUTES, 0].map((m) => {
          const on = minutes === m;
          return (
            <Pressable
              key={m}
              onPress={() => onMinutes(m)}
              accessibilityState={{ selected: on }}
              className={`flex-1 items-center rounded-full py-2.5 border ${on ? "border-transparent" : "border-gray-200 dark:border-gray-700"}`}
              style={on ? { backgroundColor: BLUE } : undefined}
            >
              <Text className={`text-sm font-semibold ${on ? "text-white" : "text-gray-600 dark:text-gray-300"}`}>{m ? `${m} min` : "Skip"}</Text>
            </Pressable>
          );
        })}
      </View>

      <PrimaryButton label="Begin" icon="ear-outline" onPress={onBegin} />
      <Text className="text-xs text-center text-gray-400 dark:text-gray-400 mt-3">Saved privately to your Journal</Text>
    </Scroll>
  );
}

/** Quiet over Psalm 46:10, with a soft breathing ring and a countdown. */
function Still({ minutes, translation, onDone }: { minutes: number; translation: TranslationId; onDone: () => void }) {
  const [left, setLeft] = useState(minutes * 60);
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 4000, easing: Easing.inOut(Easing.ease), useNativeDriver: Platform.OS !== "web" }),
        Animated.timing(pulse, { toValue: 0, duration: 4000, easing: Easing.inOut(Easing.ease), useNativeDriver: Platform.OS !== "web" }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  const done = left <= 0;
  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, "0");

  return (
    <Scroll>
      <View className="items-center pt-6">
        <Animated.View
          style={{
            width: 132,
            height: 132,
            borderRadius: 66,
            backgroundColor: `${BLUE}1F`,
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 28,
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1.06] }) }],
          }}
        >
          <Text className="text-[22px] font-semibold text-brand-blue dark:text-blue-300" accessibilityLiveRegion="polite">
            {done ? "Amen" : `${mm}:${ss}`}
          </Text>
        </Animated.View>
        <Verse book="psalms" chapter={46} verse={10} translation={translation} big />
        <Text className="text-[14px] leading-6 text-center text-gray-500 dark:text-gray-400 mt-5 mb-8 px-4">
          {done ? "Now bring that stillness to the passage." : "Let your mind rest on this verse. If it wanders, read it again."}
        </Text>
      </View>
      <PrimaryButton label={done ? "Read the passage" : "I'm ready"} icon={done ? "book-outline" : undefined} onPress={onDone} />
    </Scroll>
  );
}

function usePassageVerses(passage: Passage, translation: TranslationId) {
  const data = useChapter(translation, passage.book, passage.chapter);
  const verses = useMemo(
    () => data.verses.filter((v) => v.verse >= passage.start && (passage.end === WHOLE_CHAPTER || v.verse <= passage.end)),
    [data.verses, passage.start, passage.end]
  );
  return { verses, loading: data.loading, error: data.error, retry: data.retry };
}

/** The passage twice: once for the whole, once slower. */
function ReadTwice({ passage, translation, onDone }: { passage: Passage; translation: TranslationId; onDone: () => void }) {
  const [round, setRound] = useState(1);
  const { verses, loading, error, retry } = usePassageVerses(passage, translation);
  const scroll = useRef<ScrollViewInstance>(null);

  return (
    <ScrollView
      ref={scroll}
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 40, maxWidth: 720, width: "100%", alignSelf: "center" }}
    >
      <Text className="text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: DEEP_EARTH }}>
        Read {round} of 2
      </Text>
      <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mb-5">
        {round === 1 ? "Read it through once, out loud if you can." : "Read it again, slower this time. Notice any word that catches you."}
      </Text>
      {loading && !verses.length ? (
        <ActivityIndicator color={BLUE} />
      ) : error && !verses.length ? (
        <Pressable onPress={retry} className="py-6 items-center">
          <Text className="text-sm text-gray-500 dark:text-gray-400">Couldn&apos;t load the passage. Tap to try again.</Text>
        </Pressable>
      ) : (
        <Text
          style={{ fontFamily: serifFont }}
          className={`${round === 2 ? "text-[21px] leading-[38px]" : "text-[19px] leading-9"} text-gray-900 dark:text-gray-100 mb-8`}
        >
          {verses.map((v) => (
            <Text key={v.verse}>
              <Text className="text-[11px] text-gray-400 dark:text-gray-400">{v.verse} </Text>
              {v.text}{" "}
            </Text>
          ))}
        </Text>
      )}
      <PrimaryButton
        label={round === 1 ? "Read it again" : "I've read it"}
        icon={round === 1 ? "refresh-outline" : "checkmark"}
        onPress={() => {
          if (round === 1) {
            setRound(2);
            scroll.current?.scrollTo({ y: 0, animated: true });
          } else onDone();
        }}
      />
    </ScrollView>
  );
}

/** Saves one step's writing a moment after typing stops, and on leaving. */
function useStepDraft(id: string, step: StudyStep) {
  const saveStudyStep = useAppStore((s) => s.saveStudyStep);
  const initial = useAppStore((s) => (s.studyEntries[id] ? stepText(s.studyEntries[id], step) : ""));
  const [text, setText] = useState(initial);
  const latest = useRef(text);
  latest.current = text;
  useEffect(() => {
    if (text.trim() === initial.trim()) return;
    const t = setTimeout(() => saveStudyStep(id, step, text), 500);
    return () => clearTimeout(t);
  }, [id, step, text, initial, saveStudyStep]);
  useEffect(() => () => saveStudyStep(id, step, latest.current), [id, step, saveStudyStep]);
  return [text, setText] as const;
}

/** Tap the words that stood out, then say why they might matter today. */
function Notice({ id, passage, translation, onNext }: { id: string; passage: Passage; translation: TranslationId; onNext: () => void }) {
  const router = useRouter();
  const { verses, loading } = usePassageVerses(passage, translation);
  const tokens = useMemo(() => tokenize(verses), [verses]);
  const [phrase, setPhrase] = useStepDraft(id, "read");
  const [why, setWhy] = useStepDraft(id, "reflect");
  const [sel, setSel] = useState<{ from: number; to: number } | null>(null);
  const reference = listenReference(passage);

  const tap = (i: number) => {
    const next = tapWord(sel, i);
    setSel(next);
    setPhrase(phraseOf(tokens, next.from, next.to));
  };

  return (
    <Scroll>
      <Text style={{ fontFamily: serifFont }} className="text-[22px] leading-8 text-gray-900 dark:text-white mb-1">
        What stood out?
      </Text>
      <Text className="text-sm text-gray-500 dark:text-gray-400 mb-4">Tap a word, then another further on to make it a phrase.</Text>

      {loading && !tokens.length ? (
        <ActivityIndicator color={BLUE} />
      ) : (
        <Text style={{ fontFamily: serifFont }} className="text-[18px] leading-9 text-gray-800 dark:text-gray-100 mb-4">
          {tokens.map((t, i) => {
            const on = !!sel && i >= sel.from && i <= sel.to;
            const firstOfVerse = i === 0 || tokens[i - 1].verse !== t.verse;
            return (
              <Text key={i}>
                {firstOfVerse && <Text className="text-[11px] text-gray-400 dark:text-gray-400">{t.verse} </Text>}
                <Text
                  onPress={() => tap(i)}
                  accessibilityRole="button"
                  style={on ? { backgroundColor: `${BLUE}2E`, borderRadius: 4 } : undefined}
                  className={on ? "text-gray-900 dark:text-white" : undefined}
                >
                  {t.text}
                </Text>{" "}
              </Text>
            );
          })}
        </Text>
      )}

      <View className="rounded-2xl border border-gray-200 dark:border-gray-700 px-4 mb-3">
        <TextInput
          value={phrase}
          onChangeText={(v) => {
            setPhrase(v);
            setSel(null);
          }}
          placeholder="The words that stood out"
          placeholderTextColor="#9CA3AF"
          style={{ fontFamily: serifFont }}
          className="py-3 text-[16px] text-gray-900 dark:text-gray-100"
          accessibilityLabel="The words that stood out"
        />
      </View>
      {!!phrase.trim() && (
        <Pressable
          onPress={() => router.push({ pathname: "/ai", params: { draft: askAboutPhrase(phrase.trim(), reference) } })}
          className="flex-row items-center self-start rounded-full px-3 py-1.5 mb-5 active:opacity-70"
          style={{ backgroundColor: `${AI_PURPLE}1A` }}
          accessibilityLabel={`Ask what “${phrase.trim()}” means`}
        >
          <Ionicons name="sparkles-outline" size={13} color={AI_PURPLE} />
          <Text className="text-[13px] font-semibold ml-1.5" style={{ color: AI_PURPLE }} numberOfLines={1}>
            Ask what it means
          </Text>
        </Pressable>
      )}

      <Text className="text-[15px] font-semibold text-gray-900 dark:text-white mb-2 mt-1">Why might this matter for you today?</Text>
      <View className="rounded-2xl border border-gray-200 dark:border-gray-700 px-4 mb-2">
        <TextInput
          value={why}
          onChangeText={setWhy}
          placeholder="It matters because…"
          placeholderTextColor="#9CA3AF"
          multiline
          textAlignVertical="top"
          style={{ fontFamily: serifFont, minHeight: 96 }}
          className="py-3 text-[16px] leading-7 text-gray-900 dark:text-gray-100"
          accessibilityLabel="Why it might matter for you today"
        />
      </View>
      <Text className="text-xs leading-5 text-gray-400 dark:text-gray-400 mb-6">
        God speaks through his Word, so stay with what the passage says and test what you sense against it.
      </Text>
      <PrimaryButton label="Pray it back" icon="heart-outline" onPress={onNext} disabled={!phrase.trim() || !why.trim()} />
    </Scroll>
  );
}

/** Four short parts, one at a time: Learn, Thank, Confess, Ask. */
function PrayItBack({ id, onNext }: { id: string; onNext: () => void }) {
  const [saved, setSaved] = useStepDraft(id, "respond");
  const [strands, setStrands] = useState<Strands>(() => parsePrayer(saved));
  const [at, setAt] = useState<Strand>("learn");
  const i = STRANDS.findIndex((s) => s.id === at);
  const info = STRANDS[i];
  const update = (v: string) => {
    const next = { ...strands, [at]: v };
    setStrands(next);
    setSaved(composePrayer(next));
  };
  const any = STRANDS.some((s) => (strands[s.id] ?? "").trim());
  const last = i === STRANDS.length - 1;

  return (
    <Scroll>
      <Text style={{ fontFamily: serifFont }} className="text-[22px] leading-8 text-gray-900 dark:text-white mb-1">
        Pray it back
      </Text>
      <Text className="text-sm text-gray-500 dark:text-gray-400 mb-4">Turn the passage into prayer, a sentence or two each. Skip any part.</Text>
      <View className="flex-row flex-wrap mb-5" style={{ gap: 8 }}>
        {STRANDS.map((s) => {
          const on = s.id === at;
          const filled = !!(strands[s.id] ?? "").trim();
          return (
            <Pressable
              key={s.id}
              onPress={() => setAt(s.id)}
              accessibilityState={{ selected: on }}
              className={`flex-row items-center rounded-full px-3.5 py-1.5 border ${on ? "border-transparent" : "border-gray-200 dark:border-gray-700"}`}
              style={on ? { backgroundColor: BLUE } : undefined}
            >
              {filled && !on && <Ionicons name="checkmark" size={13} color={BLUE} style={{ marginRight: 4 }} />}
              <Text className={`text-[13px] font-semibold ${on ? "text-white" : "text-gray-600 dark:text-gray-300"}`}>{s.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text className="text-[16px] font-semibold text-gray-900 dark:text-white mb-2">{info.prompt}</Text>
      <View className="rounded-2xl border border-gray-200 dark:border-gray-700 px-4 mb-6">
        <TextInput
          key={at}
          value={strands[at] ?? ""}
          onChangeText={update}
          placeholder={info.placeholder}
          placeholderTextColor="#9CA3AF"
          multiline
          autoFocus={Platform.OS !== "web"}
          textAlignVertical="top"
          style={{ fontFamily: serifFont, minHeight: 110 }}
          className="py-3 text-[17px] leading-7 text-gray-900 dark:text-gray-100"
          accessibilityLabel={info.prompt}
        />
      </View>
      {last ? (
        <PrimaryButton label="See your prayer" icon="document-text-outline" onPress={onNext} disabled={!any} />
      ) : (
        <PrimaryButton label={`Next: ${STRANDS[i + 1].label}`} onPress={() => setAt(STRANDS[i + 1].id)} />
      )}
      {!last && any && (
        <Pressable onPress={onNext} hitSlop={8} className="self-center mt-4 active:opacity-60">
          <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300">See your prayer</Text>
        </Pressable>
      )}
    </Scroll>
  );
}

/** The four parts as one prayer, a line to carry into the day, and the Ask kept as a prayer. */
function Keep({ id, onEdit, onMissing }: { id: string; onEdit: () => void; onMissing: () => void }) {
  const router = useRouter();
  const entry = useAppStore((s) => s.studyEntries[id]);
  const finishStudy = useAppStore((s) => s.finishStudy);
  const savePrayer = useAppStore((s) => s.savePrayer);
  const [carry, setCarry] = useStepDraft(id, "rest");
  const strands = parsePrayer(stepText(entry, "respond"));
  const ask = (strands.ask ?? "").trim();
  // On unless they untick it; the Ask can arrive a moment after this opens, as it's saved.
  const [addAskChoice, setAddAsk] = useState<boolean | null>(null);
  const addAsk = addAskChoice ?? !!ask;

  const save = () => {
    useAppStore.getState().saveStudyStep(id, "rest", carry);
    // What stood out and why it matters are needed; send them back if either went missing.
    if (!canFinish(useAppStore.getState().studyEntries[id])) return onMissing();
    if (addAsk && ask) {
      savePrayer(null, ask, null, {
        verse: { book: entry.book, chapter: entry.chapter, start: entry.start, end: entry.end, reference: entry.reference },
        heard: stepText(entry, "read"),
      });
    }
    const earned = finishStudy(id);
    if (earned) void claimStudyBonus(localDateString());
    router.replace({ pathname: "/journal/entry", params: { id, earned: earned ? "1" : "0" } });
  };

  return (
    <Scroll>
      <Text className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: DEEP_EARTH }}>
        Your prayer
      </Text>
      <View className="rounded-3xl px-5 py-5 mb-2" style={{ backgroundColor: `${EARTH}12`, borderWidth: 1, borderColor: `${EARTH}33` }}>
        {STRANDS.map((s) =>
          strands[s.id] ? (
            <Text key={s.id} style={{ fontFamily: serifFont }} className="text-[17px] leading-7 text-gray-900 dark:text-gray-100 mb-2">
              {strands[s.id]}
            </Text>
          ) : null
        )}
        <Text style={{ fontFamily: serifFont }} className="text-[17px] leading-7 text-gray-900 dark:text-gray-100">
          Amen.
        </Text>
      </View>
      <Pressable onPress={onEdit} hitSlop={8} className="self-start mb-6 active:opacity-60">
        <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300">Edit</Text>
      </Pressable>

      <Text className="text-[15px] font-semibold text-gray-900 dark:text-white mb-2">
        Carry it <Text className="text-xs font-normal text-gray-400 dark:text-gray-400">(optional)</Text>
      </Text>
      <View className="rounded-2xl border border-gray-200 dark:border-gray-700 px-4 mb-5">
        <TextInput
          value={carry}
          onChangeText={setCarry}
          placeholder="Today I'll carry…"
          placeholderTextColor="#9CA3AF"
          style={{ fontFamily: serifFont }}
          className="py-3 text-[16px] text-gray-900 dark:text-gray-100"
          accessibilityLabel="One thing to carry into your day"
        />
      </View>

      {!!ask && (
        <Pressable
          onPress={() => setAddAsk(!addAsk)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: addAsk }}
          className="flex-row items-start rounded-2xl px-4 py-3.5 mb-6 border border-gray-200 dark:border-gray-700 active:opacity-70"
        >
          <Ionicons name={addAsk ? "checkbox" : "square-outline"} size={20} color={addAsk ? BLUE : "#9CA3AF"} />
          <View className="flex-1 ml-3">
            <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">Keep praying your Ask</Text>
            <Text className="text-[13px] leading-5 text-gray-500 dark:text-gray-400 mt-0.5">
              Adds it to your Prayers with this passage. You&apos;ll get a check-in in a week to see how it&apos;s going.
            </Text>
          </View>
        </Pressable>
      )}

      <PrimaryButton label="Save to my Journal" icon="bookmark-outline" onPress={save} />
    </Scroll>
  );
}
