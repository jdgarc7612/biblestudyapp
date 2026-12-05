import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeAreaView } from "../../components/safe-area-view";

import { BackButton } from "../../components/back-button";
import { BLUE, DEEP_EARTH, EARTH, PrayerCategoryPicker, QuotedVerse, shortDate, usePassageWords } from "../../components/journal/journal-ui";
import { PassagePicker } from "../../components/study/passage-picker";
import { serifFont } from "../../constants/fonts";
import { useBack } from "../../hooks/use-back";
import { isPrayerCategory, prayedForLabel, type JournalVerse, type PrayerCategory } from "../../lib/journal";
import { passageReference, type Passage } from "../../lib/study-journal";
import { useAppStore } from "../../store/useAppStore";
import { growHref } from "../../constants/nav";

function verseFrom(p: Passage): JournalVerse {
  return { book: p.book, chapter: p.chapter, start: p.start, end: p.end, reference: passageReference(p) };
}

/**
 * Adds a prayer, or opens one to edit it, file it under a category, tie it to a passage, mark it
 * answered (as asked, or differently), or move it back to praying. `category` starts a new prayer
 * filed under that category; `answer` ("yes" or "differently", from a check-in) opens it ready to
 * mark answered.
 */
export default function PrayerScreen() {
  const router = useRouter();
  const back = useBack(growHref("pray"));
  const { id, category: startCategory, answer } = useLocalSearchParams<{ id?: string; category?: string; answer?: string }>();
  const prayer = useAppStore((s) => (id ? s.prayerRequests[id] : undefined));
  const translation = useAppStore((s) => s.translation);
  const savePrayer = useAppStore((s) => s.savePrayer);
  const setPrayerAnswered = useAppStore((s) => s.setPrayerAnswered);
  const deletePrayer = useAppStore((s) => s.deletePrayer);
  const setPrayerCategory = useAppStore((s) => s.setPrayerCategory);
  const setPrayerVerse = useAppStore((s) => s.setPrayerVerse);

  const [text, setText] = useState(prayer?.text ?? "");
  const [answering, setAnswering] = useState(!!prayer && !prayer.answeredAt && (answer === "yes" || answer === "differently"));
  const [differently, setDifferently] = useState(answer === "differently");
  const [picking, setPicking] = useState(false);
  const [newVerse, setNewVerse] = useState<JournalVerse | null>(null);
  const [note, setNote] = useState(prayer?.answerNote ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newCategory, setNewCategory] = useState<PrayerCategory | null>(isPrayerCategory(startCategory) ? startCategory : null);

  const isNew = !id;
  const missing = !!id && (!prayer || prayer.deleted);
  const answered = !!prayer?.answeredAt;
  const verse = isNew ? newVerse : (prayer?.verse ?? null);
  const words = usePassageWords(verse, translation);
  const pickVerse = (v: JournalVerse | null) => (isNew ? setNewVerse(v) : setPrayerVerse(id!, v));

  const saveText = () => {
    if (id && prayer && !prayer.deleted && text.trim()) savePrayer(id, text);
  };

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top", "bottom"]}>
      <View className="flex-row items-center px-5 py-3 border-b border-gray-100 dark:border-gray-800">
        <BackButton fallback={growHref("pray")} className="p-1 mr-2" />
        <Text className="text-lg font-bold text-gray-900 dark:text-white flex-1">
          {isNew ? "New prayer" : answered ? "Answered prayer" : "Prayer"}
        </Text>
      </View>

      {missing ? (
        <View className="flex-1 items-center justify-center px-8">
          <Text className="text-[15px] text-gray-500 dark:text-gray-400 text-center mb-4">This prayer isn&apos;t here any more.</Text>
          <Pressable onPress={() => router.dismissTo(growHref("pray"))} className="rounded-2xl px-5 py-3 active:opacity-80" style={{ backgroundColor: BLUE }}>
            <Text className="text-[15px] font-semibold text-white">See your prayers</Text>
          </Pressable>
        </View>
      ) : picking ? (
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 48, maxWidth: 720, width: "100%", alignSelf: "center" }}>
          <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mb-5">
            Pray from a passage: a promise to hold on to, or the words you&apos;re praying with.
          </Text>
          <PassagePicker
            onPick={(p) => {
              pickVerse(verseFrom(p));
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
            {isNew ? (
              <>
                <Text style={{ fontFamily: serifFont }} className="text-[24px] leading-8 text-gray-900 dark:text-white mb-1.5">
                  What would you like to pray for?
                </Text>
                <Text className="text-sm leading-5 text-gray-500 dark:text-gray-400 mb-4">
                  Someone you love, something you&apos;re facing, a hope you&apos;re carrying. Mark it answered when it is, and look back on what God has done.
                </Text>
              </>
            ) : (
              <Text className="text-xs font-semibold uppercase tracking-wide text-brand-earth mb-3">
                Added {shortDate(prayer!.createdAt)}
                {answered ? ` · answered ${shortDate(prayer!.answeredAt!)}` : ""}
              </Text>
            )}

            <View className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-4 mb-4">
              <TextInput
                value={text}
                onChangeText={setText}
                onBlur={saveText}
                placeholder="Lord, I'm praying for…"
                placeholderTextColor="#9CA3AF"
                multiline
                autoFocus={isNew}
                textAlignVertical="top"
                style={{ fontFamily: serifFont, minHeight: 110 }}
                className="py-3 text-[17px] leading-7 text-gray-900 dark:text-gray-100"
                accessibilityLabel="Your prayer"
              />
            </View>

            {verse ? (
              <View className="rounded-2xl bg-brand-blue/5 dark:bg-brand-blue/15 px-4 py-3 mb-4">
                <View className="flex-row items-center mb-1">
                  <Text className="text-[10px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mr-2">Praying from</Text>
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
                  <Pressable onPress={() => pickVerse(null)} hitSlop={8} accessibilityLabel={`Remove ${verse.reference} from this prayer`}>
                    <Ionicons name="close" size={16} color="#9CA3AF" />
                  </Pressable>
                </View>
                {words ? (
                  <Text style={{ fontFamily: serifFont }} className="text-[15px] leading-6 text-gray-700 dark:text-gray-200" numberOfLines={4}>
                    {words}
                  </Text>
                ) : null}
                {!isNew && prayer?.heard ? (
                  <Text className="text-[13px] leading-5 text-gray-500 dark:text-gray-400 mt-2">
                    What stood out: <Text style={{ fontFamily: serifFont }} className="text-gray-700 dark:text-gray-200">“{prayer.heard}”</Text>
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
                <Text className="text-xs font-semibold text-brand-blue dark:text-blue-300 ml-1.5">Pray from a passage</Text>
              </Pressable>
            )}

            <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400 mb-2">
              What&apos;s it for? <Text className="font-normal text-gray-400 dark:text-gray-500">(optional)</Text>
            </Text>
            <View className="mb-5">
              <PrayerCategoryPicker
                value={isNew ? newCategory : isPrayerCategory(prayer?.category) ? prayer!.category : null}
                onChange={(c) => (isNew ? setNewCategory(c) : setPrayerCategory(id!, c))}
              />
            </View>

            {isNew ? (
              <>
                <Pressable
                  onPress={() => {
                    if (savePrayer(null, text, newCategory, newVerse ? { verse: newVerse } : undefined)) back.goBack();
                  }}
                  disabled={!text.trim()}
                  accessibilityState={{ disabled: !text.trim() }}
                  className="flex-row items-center justify-center rounded-2xl py-3 mb-6 active:opacity-80"
                  style={{ backgroundColor: text.trim() ? BLUE : "#D1D5DB" }}
                >
                  <Ionicons name="heart-outline" size={17} color="#FFFFFF" />
                  <Text className="text-[15px] font-semibold text-white ml-2">Add to my prayers</Text>
                </Pressable>
                <QuotedVerse lead="Bring it to God" book="philippians" chapter={4} verse={6} translation={translation} />
              </>
            ) : answered ? (
              <View className="rounded-2xl px-4 py-4 mb-4" style={{ backgroundColor: `${EARTH}14`, borderWidth: 1, borderColor: `${EARTH}40` }}>
                <View className="flex-row items-center mb-2">
                  <View className="w-6 h-6 rounded-full items-center justify-center mr-2" style={{ backgroundColor: EARTH }}>
                    <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                  </View>
                  <Text className="text-[15px] font-semibold" style={{ color: DEEP_EARTH }}>
                    {prayer!.answeredDifferently ? "Answered differently" : "Answered"} · {prayedForLabel(prayer!).replace(/^Prayed/, "prayed")}
                  </Text>
                </View>
                <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">
                  {prayer!.answeredDifferently ? "What happened instead" : "How God answered"}
                </Text>
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  onBlur={() => setPrayerAnswered(id!, { note })}
                  placeholder="Write what happened, so you remember"
                  placeholderTextColor="#9CA3AF"
                  multiline
                  textAlignVertical="top"
                  style={{ fontFamily: serifFont, minHeight: 70 }}
                  className="text-[16px] leading-7 text-gray-900 dark:text-gray-100"
                  accessibilityLabel="How God answered"
                />
                <Pressable onPress={() => setPrayerAnswered(id!, null)} hitSlop={6} className="self-start mt-2 active:opacity-60">
                  <Text className="text-xs font-semibold text-brand-blue dark:text-blue-300">Still praying? Move it back</Text>
                </Pressable>
              </View>
            ) : answering ? (
              <View className="rounded-2xl px-4 py-4 mb-4" style={{ backgroundColor: `${EARTH}14`, borderWidth: 1, borderColor: `${EARTH}40` }}>
                <Text className="text-[15px] font-semibold mb-2.5" style={{ color: DEEP_EARTH }}>
                  How did God answer?
                </Text>
                <View className="flex-row mb-2" style={{ gap: 8 }}>
                  {[
                    { on: false, label: "As I asked" },
                    { on: true, label: "Differently" },
                  ].map((o) => {
                    const on = differently === o.on;
                    return (
                      <Pressable
                        key={o.label}
                        onPress={() => setDifferently(o.on)}
                        accessibilityState={{ selected: on }}
                        className={`flex-1 items-center rounded-full py-2 active:opacity-70 ${on ? "" : "bg-white dark:bg-gray-800"}`}
                        style={on ? { backgroundColor: EARTH } : { borderWidth: 1, borderColor: `${EARTH}55` }}
                      >
                        <Text className="text-sm font-semibold" style={{ color: on ? "#FFFFFF" : DEEP_EARTH }}>
                          {o.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text className="text-xs leading-5 text-gray-500 dark:text-gray-400 mb-2">
                  {differently ? "Many answers are a no, a wait or something better. They count too." : "Write what happened, so you remember."}{" "}
                  <Text className="text-gray-400 dark:text-gray-500">(optional)</Text>
                </Text>
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  placeholder={differently ? "What happened instead" : "What happened"}
                  placeholderTextColor="#9CA3AF"
                  multiline
                  autoFocus
                  textAlignVertical="top"
                  style={{ fontFamily: serifFont, minHeight: 80 }}
                  className="text-[16px] leading-7 text-gray-900 dark:text-gray-100 mb-3"
                  accessibilityLabel="How God answered"
                />
                <View className="flex-row" style={{ gap: 8 }}>
                  <Pressable onPress={() => setAnswering(false)} className="rounded-2xl px-4 py-3 bg-white dark:bg-gray-800 active:opacity-70">
                    <Text className="text-[15px] font-semibold text-gray-600 dark:text-gray-300">Cancel</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      saveText();
                      setPrayerAnswered(id!, { note, differently });
                      setAnswering(false);
                    }}
                    className="flex-1 flex-row items-center justify-center rounded-2xl py-3 active:opacity-80"
                    style={{ backgroundColor: EARTH }}
                  >
                    <Ionicons name="checkmark-circle-outline" size={17} color="#FFFFFF" />
                    <Text className="text-[15px] font-semibold text-white ml-2">Mark answered</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <Pressable
                onPress={() => setAnswering(true)}
                className="flex-row items-center justify-center rounded-2xl py-3 mb-4 active:opacity-80"
                style={{ backgroundColor: `${EARTH}26` }}
              >
                <Ionicons name="checkmark-circle-outline" size={17} color={DEEP_EARTH} />
                <Text className="text-[15px] font-semibold ml-2" style={{ color: DEEP_EARTH }}>
                  This prayer was answered
                </Text>
              </Pressable>
            )}
          </ScrollView>

          {!isNew && (
            <View className="flex-row items-center px-5 py-3 border-t border-gray-100 dark:border-gray-800">
              <Ionicons name="lock-closed" size={12} color="#9CA3AF" />
              <Text className="text-xs text-gray-400 dark:text-gray-500 ml-1.5 flex-1">Only you can see this</Text>
              {confirmDelete ? (
                <View className="flex-row items-center" style={{ gap: 14 }}>
                  <Pressable onPress={() => setConfirmDelete(false)} hitSlop={8} className="active:opacity-60">
                    <Text className="text-sm font-semibold text-gray-500 dark:text-gray-400">Keep</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      deletePrayer(id!);
                      router.dismissTo(growHref("pray"));
                    }}
                    hitSlop={8}
                    className="active:opacity-60"
                  >
                    <Text className="text-sm font-semibold text-red-600 dark:text-red-400">Delete prayer</Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable onPress={() => setConfirmDelete(true)} hitSlop={8} className="flex-row items-center active:opacity-60">
                  <Ionicons name="trash-outline" size={14} color="#9CA3AF" />
                  <Text className="text-sm font-semibold text-gray-400 dark:text-gray-500 ml-1">Delete</Text>
                </Pressable>
              )}
            </View>
          )}
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}
