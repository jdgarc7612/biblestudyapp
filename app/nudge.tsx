import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeAreaView } from "../components/safe-area-view";

import { BackButton } from "../components/back-button";
import { BLUE, DEEP_EARTH, EARTH, shortDate, usePassageWords } from "../components/journal/journal-ui";
import { NudgeReminder } from "../components/nudge-reminder";
import { PassagePicker } from "../components/study/passage-picker";
import { serifFont } from "../constants/fonts";
import { growHref } from "../constants/nav";
import { useBack } from "../hooks/use-back";
import { useAccount } from "../lib/auth/account";
import { recordHomeNudgeCompletion } from "../lib/home-nudge-completion";
import { getBook } from "../lib/bible";
import type { JournalVerse } from "../lib/journal";
import { getLiveItSuggestion, LIVE_IT_TEXT_LIMIT } from "../lib/live-it";
import { isLiveItStepId } from "../lib/nudge-reminders";
import { getSavedStep } from "../lib/nudges";
import { passageReference, WHOLE_CHAPTER, type Passage } from "../lib/study-journal";
import { useAppStore } from "../store/useAppStore";

function verseFrom(p: Passage): JournalVerse {
  return { book: p.book, chapter: p.chapter, start: p.start, end: p.end, reference: passageReference(p) };
}

/** The chapter open in Read, when the nudge was saved from there. */
function chapterVerse(book?: string, chapter?: string): JournalVerse | null {
  const n = Number(chapter);
  if (!getBook(book) || !Number.isInteger(n) || n < 1) return null;
  return verseFrom({ book: book!, chapter: n, start: 1, end: WHOLE_CHAPTER });
}

/**
 * Saves a nudge (something they felt nudged to do, or not do) in one field, or opens one to come
 * back to it: a time to come back, a passage, and how it went (did it, not yet, let it go).
 * `book` and `chapter` attach the chapter open in Read. `outcome` ("did" or "later", from the Home
 * card) opens it ready to say how it went.
 */
export default function NudgeScreen() {
  const router = useRouter();
  const back = useBack(growHref("pray"));
  const { id, book, chapter, saved, outcome, live, fromHome } = useLocalSearchParams<{ id?: string; book?: string; chapter?: string; saved?: string; outcome?: string; live?: string; fromHome?: string }>();
  const step = useAppStore((s) => (id ? getSavedStep(s, id) : undefined));
  const source = getLiveItSuggestion(live);
  const liveIt = !!live || isLiveItStepId(id);
  const saveLiveItStep = useAppStore((s) => s.saveLiveItStep);
  const editLiveItStep = useAppStore((s) => s.editLiveItStep);
  const translation = useAppStore((s) => s.translation);
  const saveNudge = useAppStore((s) => s.saveNudge);
  const setStepVerse = useAppStore((s) => s.setStepVerse);
  const setStepReminder = useAppStore((s) => s.setStepReminder);
  const setStepStatus = useAppStore((s) => s.setStepStatus);
  const setStepOutcome = useAppStore((s) => s.setStepOutcome);
  const deleteStep = useAppStore((s) => s.deleteStep);

  const [text, setText] = useState(step?.text ?? source?.text ?? "");
  const [editingStep, setEditingStep] = useState(false);
  const [attached, setAttached] = useState<JournalVerse | null>(() => (id ? null : chapterVerse(book, chapter)));
  const [picking, setPicking] = useState(false);
  const [doing, setDoing] = useState(outcome === "did");
  const [note, setNote] = useState(step?.outcomeNote ?? "");
  const [notYet, setNotYet] = useState(outcome === "later");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isNew = !id;
  const missing = id ? !step || step.deleted : !!live && !source;
  const finished = step?.status === "acted" || step?.status === "let_go";
  const verse = isNew ? source?.verse ?? attached : (step?.verse ?? null);
  const words = usePassageWords(isNew ? null : verse, translation);

  // "Not yet" from the Home card: it's still to do, and the old time has passed.
  const handled = useRef(false);
  useEffect(() => {
    if (handled.current || outcome !== "later" || !id || !step || step.deleted || finished) return;
    handled.current = true;
    setStepStatus(id, "not_yet");
    setStepReminder(id, null);
  }, [outcome, id, step, finished, setStepStatus, setStepReminder]);

  const saveText = () => {
    if (!liveIt && id && step && !step.deleted && text.trim()) saveNudge(id, text);
  };

  const save = () => {
    const newId = liveIt ? (source ? saveLiveItStep(source.id, text) : null) : saveNudge(null, text, attached ?? undefined);
    if (newId) router.replace({ pathname: "/nudge", params: { id: newId, saved: "1" } });
  };

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top", "bottom"]}>
      <View className="flex-row items-center px-5 py-3 border-b border-gray-100 dark:border-gray-800">
        <BackButton fallback={growHref("pray")} className="p-1 mr-2" />
        <Text className="text-lg font-bold text-gray-900 dark:text-white flex-1">{liveIt ? (isNew ? "Make it mine" : "A step you saved") : isNew ? "Save a nudge" : "A nudge you saved"}</Text>
      </View>

      {missing ? (
        <View className="flex-1 items-center justify-center px-8">
          <Text className="text-[15px] text-gray-500 dark:text-gray-400 text-center mb-4">{liveIt ? "This step isn’t available here." : "This nudge isn’t here any more."}</Text>
          <Pressable onPress={() => router.dismissTo(growHref("pray"))} className="rounded-2xl px-5 py-3 active:opacity-80" style={{ backgroundColor: BLUE }}>
            <Text className="text-[15px] font-semibold text-white">{liveIt ? "Go to Pray" : "See your nudges"}</Text>
          </Pressable>
        </View>
      ) : picking ? (
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 48, maxWidth: 720, width: "100%", alignSelf: "center" }}>
          <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mb-5">Add the passage this came from, or one to carry with it.</Text>
          <PassagePicker
            onPick={(p) => {
              setStepVerse(id!, verseFrom(p));
              setPicking(false);
            }}
          />
          <Pressable onPress={() => setPicking(false)} className="self-center mt-6 active:opacity-60">
            <Text className="text-sm font-semibold text-gray-500 dark:text-gray-400">Cancel</Text>
          </Pressable>
        </ScrollView>
      ) : (
        <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView
            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 32, maxWidth: 720, width: "100%", alignSelf: "center" }}
            keyboardShouldPersistTaps="handled"
          >
            {saved && !finished ? (
              <View className="flex-row items-center mb-3">
                <Ionicons name="checkmark-circle" size={16} color={EARTH} />
                <Text className="text-[14px] font-semibold ml-1.5" style={{ color: DEEP_EARTH }}>
                  Saved
                </Text>
              </View>
            ) : !isNew ? (
              <Text className="text-xs font-semibold uppercase tracking-wide text-brand-earth mb-3">
                Saved {shortDate(step!.createdAt)}
                {step!.status === "acted" && step!.doneAt ? ` · done ${shortDate(step!.doneAt)}` : ""}
              </Text>
            ) : null}

            {liveIt && verse ? (
              <Text className="text-[14px] font-semibold text-[#78461D] dark:text-[#EDC18F] mb-2">Step from {verse.reference}</Text>
            ) : null}
            {liveIt && !isNew && !editingStep ? (
              <View className="rounded-2xl border border-gray-200 dark:border-gray-700 px-4 py-3 mb-3">
                <Text style={{ fontFamily: serifFont }} className="text-[17px] leading-7 text-gray-900 dark:text-gray-100">{step?.text}</Text>
                <Pressable accessibilityRole="button" className="min-h-[44px] self-start justify-center active:opacity-65" onPress={() => {
                  setText(step?.text ?? "");
                  setEditingStep(true);
                }}>
                  <Text className="text-[14px] font-semibold text-brand-blue dark:text-blue-300">Edit step</Text>
                </Pressable>
              </View>
            ) : (
              <View className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-4 mb-3">
                <TextInput
                  value={text}
                  onChangeText={setText}
                  onBlur={liveIt ? undefined : saveText}
                  placeholder={liveIt ? "Write the step in your own words" : "What did you feel nudged to do (or not do)?"}
                  placeholderTextColor="#9CA3AF"
                  multiline
                  autoFocus={isNew || editingStep}
                  maxLength={liveIt ? LIVE_IT_TEXT_LIMIT : undefined}
                  textAlignVertical="top"
                  style={{ fontFamily: serifFont, minHeight: isNew ? 110 : 70 }}
                  className="py-3 text-[17px] leading-7 text-gray-900 dark:text-gray-100"
                  accessibilityLabel={liveIt ? "Your step" : "Your nudge"}
                />
                {editingStep && id ? (
                  <View className="flex-row flex-wrap" style={{ gap: 14 }}>
                    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !text.trim() }} disabled={!text.trim()} className="min-h-[44px] justify-center active:opacity-65 disabled:opacity-40" onPress={() => {
                      editLiveItStep(id, text);
                      setEditingStep(false);
                    }}>
                      <Text className="text-[14px] font-semibold text-brand-blue dark:text-blue-300">Save changes</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" className="min-h-[44px] justify-center active:opacity-65" onPress={() => setEditingStep(false)}>
                      <Text className="text-[14px] font-semibold text-gray-600 dark:text-gray-300">Cancel edit</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            )}

            {isNew ? (
              <>
                {liveIt ? (
                  <Text className="text-[14px] leading-5 text-gray-600 dark:text-gray-300 mb-4">Put this suggestion in your own words. It stays private.</Text>
                ) : attached ? (
                  <View className="flex-row items-center self-start rounded-full pl-3 pr-2 py-1.5 mb-4 bg-brand-blue/10 dark:bg-blue-300/15">
                    <Ionicons name="book-outline" size={13} color={BLUE} />
                    <Text className="text-xs font-semibold text-brand-blue dark:text-blue-300 ml-1.5 mr-1">With {attached.reference}</Text>
                    <Pressable onPress={() => setAttached(null)} hitSlop={8} accessibilityLabel={`Don't attach ${attached.reference}`}>
                      <Ionicons name="close" size={15} color="#9CA3AF" />
                    </Pressable>
                  </View>
                ) : (
                  <View className="mb-4" />
                )}
                <Pressable
                  onPress={save}
                  accessibilityRole="button"
                  disabled={!text.trim()}
                  accessibilityState={{ disabled: !text.trim() }}
                  className="min-h-[44px] flex-row items-center justify-center rounded-2xl py-3 active:opacity-80"
                  style={{ backgroundColor: text.trim() ? BLUE : "#D1D5DB" }}
                >
                  <Text className="text-[15px] font-semibold text-white">{liveIt ? "Save this step" : "Save"}</Text>
                </Pressable>
              </>
            ) : (
              <>
                {verse ? (
                  <View className="rounded-2xl bg-brand-blue/5 dark:bg-brand-blue/15 px-4 py-3 mb-4">
                    <View className="flex-row items-center mb-1">
                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: "/read/[book]/[chapter]",
                            params: { book: verse.book, chapter: String(verse.chapter), ...(verse.start > 1 ? { at: String(verse.start) } : {}) },
                          })
                        }
                        hitSlop={6}
                        className="flex-1 active:opacity-60"
                        accessibilityLabel={`Read ${verse.reference}`}
                      >
                        <Text className="text-[13px] font-semibold text-brand-blue dark:text-blue-300">{verse.reference}</Text>
                      </Pressable>
                      {!liveIt ? (
                        <Pressable onPress={() => setStepVerse(id!, null)} hitSlop={8} accessibilityLabel={`Remove ${verse.reference} from this nudge`}>
                          <Ionicons name="close" size={16} color="#9CA3AF" />
                        </Pressable>
                      ) : null}
                    </View>
                    {words && verse.end < WHOLE_CHAPTER ? (
                      <Text style={{ fontFamily: serifFont }} className="text-[15px] leading-6 text-gray-700 dark:text-gray-200" numberOfLines={4}>
                        {words}
                      </Text>
                    ) : null}
                  </View>
                ) : (
                  <Pressable
                    onPress={() => {
                      saveText();
                      setPicking(true);
                    }}
                    className="flex-row items-center self-start rounded-full px-3 py-1.5 mb-4 bg-brand-blue/10 dark:bg-blue-300/15 active:opacity-70"
                  >
                    <Ionicons name="book-outline" size={13} color={BLUE} />
                    <Text className="text-xs font-semibold text-brand-blue dark:text-blue-300 ml-1.5">Add a passage</Text>
                  </Pressable>
                )}

                {step!.status === "acted" ? (
                  <View className="rounded-2xl px-4 py-4 mb-4" style={{ backgroundColor: `${EARTH}14`, borderWidth: 1, borderColor: `${EARTH}40` }}>
                    <View className="flex-row items-center mb-2">
                      <View className="w-6 h-6 rounded-full items-center justify-center mr-2" style={{ backgroundColor: EARTH }}>
                        <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                      </View>
                      <Text className="text-[15px] font-semibold" style={{ color: DEEP_EARTH }}>
                        You did it
                      </Text>
                    </View>
                    <TextInput
                      value={note}
                      onChangeText={setNote}
                      onBlur={() => setStepOutcome(id!, note)}
                      placeholder="How did it go? (optional)"
                      placeholderTextColor="#9CA3AF"
                      multiline
                      textAlignVertical="top"
                      style={{ fontFamily: serifFont, minHeight: 60 }}
                      className="text-[16px] leading-7 text-gray-900 dark:text-gray-100"
                      accessibilityLabel="How it went"
                    />
                    <Pressable onPress={() => setStepStatus(id!, "open")} hitSlop={6} className="self-start mt-2 active:opacity-60">
                      <Text className="text-xs font-semibold text-brand-blue dark:text-blue-300">Not done after all? Move it back</Text>
                    </Pressable>
                  </View>
                ) : step!.status === "let_go" ? (
                  <View className="rounded-2xl bg-gray-50 dark:bg-gray-800/60 px-4 py-3.5 mb-4">
                    <Text className="text-[14px] text-gray-600 dark:text-gray-300">You let this one go.</Text>
                    <Pressable onPress={() => setStepStatus(id!, "open")} hitSlop={6} className="self-start mt-2 active:opacity-60">
                      <Text className="text-xs font-semibold text-brand-blue dark:text-blue-300">Move it back</Text>
                    </Pressable>
                  </View>
                ) : doing ? (
                  <View className="rounded-2xl px-4 py-4 mb-4" style={{ backgroundColor: `${EARTH}14`, borderWidth: 1, borderColor: `${EARTH}40` }}>
                    <Text className="text-[15px] font-semibold mb-2" style={{ color: DEEP_EARTH }}>
                      How did it go?
                    </Text>
                    <TextInput
                      value={note}
                      onChangeText={setNote}
                      placeholder="What happened, so you remember (optional)"
                      placeholderTextColor="#9CA3AF"
                      multiline
                      autoFocus
                      textAlignVertical="top"
                      style={{ fontFamily: serifFont, minHeight: 70 }}
                      className="text-[16px] leading-7 text-gray-900 dark:text-gray-100 mb-3"
                      accessibilityLabel="How it went"
                    />
                    <View className="flex-row" style={{ gap: 8 }}>
                      <Pressable onPress={() => setDoing(false)} className="rounded-2xl px-4 py-3 bg-white dark:bg-gray-800 active:opacity-70">
                        <Text className="text-[15px] font-semibold text-gray-600 dark:text-gray-300">Cancel</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          saveText();
                          setStepStatus(id!, "acted", note);
                          if (fromHome === "1" && id && step?.origin === "nudge"
                            && useAppStore.getState().walkSteps[id]?.status === "acted") {
                            recordHomeNudgeCompletion(useAccount.getState().user?.id ?? "guest", id);
                          }
                          setDoing(false);
                        }}
                        className="flex-1 flex-row items-center justify-center rounded-2xl py-3 active:opacity-80"
                        style={{ backgroundColor: EARTH }}
                      >
                        <Ionicons name="checkmark-circle-outline" size={17} color="#FFFFFF" />
                        <Text className="text-[15px] font-semibold text-white ml-2">I did it</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <>
                    {notYet ? (
                      <Text className="text-[14px] leading-6 text-gray-600 dark:text-gray-300 mb-3">
                        That&apos;s okay. Pick a time to come back to it, or leave it here for now.
                      </Text>
                    ) : null}
                    <NudgeReminder id={id!} remindAt={step?.remindAt} />
                    {saved ? (
                      <Pressable onPress={back.goBack} className="flex-row items-center justify-center rounded-2xl py-3 mb-4 active:opacity-80" style={{ backgroundColor: BLUE }}>
                        <Text className="text-[15px] font-semibold text-white">Done</Text>
                      </Pressable>
                    ) : (
                      <>
                        <Text className="text-[14px] font-semibold text-gray-700 dark:text-gray-200 mb-2">How did it go?</Text>
                        <View className="flex-row mb-4" style={{ gap: 6 }}>
                          {[
                            { label: "Did it", onPress: () => setDoing(true) },
                            {
                              label: "Not yet",
                              onPress: () => {
                                setStepStatus(id!, "not_yet");
                                setNotYet(true);
                              },
                            },
                            { label: "Let it go", onPress: () => setStepStatus(id!, "let_go") },
                          ].map((b) => (
                            <Pressable key={b.label} onPress={b.onPress} className="flex-1 items-center rounded-full py-2 active:opacity-70" style={{ backgroundColor: `${EARTH}26` }}>
                              <Text className="text-[13px] font-semibold" style={{ color: DEEP_EARTH }}>
                                {b.label}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      </>
                    )}
                  </>
                )}
              </>
            )}
          </ScrollView>

          {!isNew && (
            <View className="flex-row items-center px-5 py-3 border-t border-gray-100 dark:border-gray-800">
              <Ionicons name="lock-closed" size={12} color="#9CA3AF" />
              <Text className="text-xs text-gray-400 dark:text-gray-400 ml-1.5 flex-1">Only you can see this</Text>
              {confirmDelete ? (
                <View className="flex-row items-center" style={{ gap: 14 }}>
                  <Pressable onPress={() => setConfirmDelete(false)} hitSlop={8} className="active:opacity-60">
                    <Text className="text-sm font-semibold text-gray-500 dark:text-gray-400">Keep</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      deleteStep(id!);
                      router.dismissTo(growHref("pray"));
                    }}
                    hitSlop={8}
                    className="active:opacity-60"
                  >
                    <Text className="text-sm font-semibold text-red-600 dark:text-red-400">{liveIt ? "Delete step" : "Delete nudge"}</Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable onPress={() => setConfirmDelete(true)} hitSlop={8} className="flex-row items-center active:opacity-60">
                  <Ionicons name="trash-outline" size={14} color="#9CA3AF" />
                  <Text className="text-sm font-semibold text-gray-400 dark:text-gray-400 ml-1">Delete</Text>
                </Pressable>
              )}
            </View>
          )}
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}
