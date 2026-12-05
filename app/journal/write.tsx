import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeAreaView } from "../../components/safe-area-view";

import { BackButton } from "../../components/back-button";
import { BLUE, longDate, usePassageWords } from "../../components/journal/journal-ui";
import { SuggestVersesButton } from "../../components/journal/verse-suggestions";
import { PassagePicker } from "../../components/study/passage-picker";
import { serifFont } from "../../constants/fonts";
import { useBack } from "../../hooks/use-back";
import { getBook } from "../../lib/bible";
import { ENTRY_PROMPTS, type JournalVerse } from "../../lib/journal";
import { passageReference, WHOLE_CHAPTER, type Passage } from "../../lib/study-journal";
import { useAppStore } from "../../store/useAppStore";
import { growHref } from "../../constants/nav";

function verseFrom(p: Passage): JournalVerse {
  return { book: p.book, chapter: p.chapter, start: p.start, end: p.end, reference: passageReference(p) };
}

/** A passage from the screen's params (book, chapter, start, end), if they name a real one. */
function passageParam(params: { book?: string; chapter?: string; start?: string; end?: string }): JournalVerse | null {
  const book = getBook(params.book);
  const chapter = Number(params.chapter);
  if (!book || !chapter || chapter > book.chapters) return null;
  const start = Math.max(1, Number(params.start) || 1);
  const end = Math.max(start, Number(params.end) || (params.start ? start : WHOLE_CHAPTER));
  return verseFrom({ book: book.id, chapter, start, end });
}

/**
 * Writes or edits one journal entry. It saves as you type; leaving an empty entry removes it.
 * `book`, `chapter`, `start`, `end` start a new entry tied to that passage.
 */
export default function WriteEntryScreen() {
  const router = useRouter();
  const back = useBack(growHref("journal"));
  const params = useLocalSearchParams<{ id?: string; book?: string; chapter?: string; start?: string; end?: string; prompt?: string }>();
  const existing = useAppStore((s) => (params.id ? s.journalEntries[params.id] : undefined));
  const translation = useAppStore((s) => s.translation);
  const saveJournalEntry = useAppStore((s) => s.saveJournalEntry);
  const deleteJournalEntry = useAppStore((s) => s.deleteJournalEntry);

  const idRef = useRef<string | null>(existing && !existing.deleted ? params.id! : null);
  const [text, setText] = useState(existing?.text ?? "");
  const [verse, setVerse] = useState<JournalVerse | null>(existing ? (existing.verse ?? null) : passageParam(params));
  const [picking, setPicking] = useState(false);
  const [height, setHeight] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const deleted = useRef(false);
  const latest = useRef({ text, verse });
  latest.current = { text, verse };

  const save = () => {
    if (deleted.current) return;
    const { text: t, verse: v } = latest.current;
    if (!t.trim()) {
      // An entry emptied out isn't kept.
      if (idRef.current) deleteJournalEntry(idRef.current);
      idRef.current = null;
      return;
    }
    idRef.current = saveJournalEntry(idRef.current, t, v);
  };

  useEffect(() => {
    const timer = setTimeout(save, 700);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, verse]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => () => save(), []);

  const missing = !!params.id && (!existing || existing.deleted) && !idRef.current;
  const words = usePassageWords(verse, translation);
  const at = existing?.createdAt ?? Date.now();

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top", "bottom"]}>
      <View className="flex-row items-center px-5 py-3 border-b border-gray-100 dark:border-gray-800">
        <BackButton fallback={growHref("journal")} className="p-1 mr-2" />
        <Text className="text-lg font-bold text-gray-900 dark:text-white flex-1" numberOfLines={1}>
          {picking ? "Add a verse" : existing ? "Journal entry" : "New entry"}
        </Text>
        {!picking && !missing && (
          <Pressable
            onPress={() => {
              save();
              back.goBack();
            }}
            hitSlop={8}
            className="active:opacity-60"
          >
            <Text className="text-[15px] font-semibold text-brand-blue dark:text-blue-300">Done</Text>
          </Pressable>
        )}
      </View>

      {missing ? (
        <View className="flex-1 items-center justify-center px-8">
          <Text className="text-[15px] text-gray-500 dark:text-gray-400 text-center mb-4">This entry isn&apos;t here any more.</Text>
          <Pressable onPress={() => router.dismissTo(growHref("journal"))} className="rounded-2xl px-5 py-3 active:opacity-80" style={{ backgroundColor: BLUE }}>
            <Text className="text-[15px] font-semibold text-white">Open your Journal</Text>
          </Pressable>
        </View>
      ) : picking ? (
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 48, maxWidth: 720, width: "100%", alignSelf: "center" }}>
          <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mb-5">Tie this entry to the verse or passage it&apos;s about.</Text>
          <PassagePicker
            onPick={(p) => {
              setVerse(verseFrom(p));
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
            <Text className="text-xs font-semibold uppercase tracking-wide text-brand-earth mb-3">{longDate(at)}</Text>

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
                  <Pressable onPress={() => setVerse(null)} hitSlop={8} accessibilityLabel={`Remove ${verse.reference} from this entry`}>
                    <Ionicons name="close" size={16} color="#9CA3AF" />
                  </Pressable>
                </View>
                {words ? (
                  <Text style={{ fontFamily: serifFont }} className="text-[15px] leading-6 text-gray-700 dark:text-gray-200" numberOfLines={4}>
                    {words}
                  </Text>
                ) : null}
              </View>
            ) : (
              <View className="flex-row flex-wrap" style={{ columnGap: 8 }}>
                <Pressable
                  onPress={() => setPicking(true)}
                  className="flex-row items-center self-start rounded-full px-3 py-1.5 mb-4 bg-brand-blue/10 dark:bg-blue-300/15 active:opacity-70"
                >
                  <Ionicons name="book-outline" size={13} color={BLUE} />
                  <Text className="text-xs font-semibold text-brand-blue dark:text-blue-300 ml-1.5">Add a verse</Text>
                </Pressable>
                <SuggestVersesButton text={text} current={verse} onPick={setVerse} />
              </View>
            )}

            {/* A question to write from, when Home sends you here after today's reading. */}
            {!existing && params.prompt ? (
              <Text style={{ fontFamily: serifFont }} className="text-[17px] leading-7 text-gray-800 dark:text-gray-100 mb-3">
                {params.prompt}
              </Text>
            ) : null}

            {!text.trim() && (
              <View className="flex-row flex-wrap mb-2.5" style={{ gap: 6 }}>
                {ENTRY_PROMPTS.map((p) => (
                  <Pressable
                    key={p}
                    onPress={() => setText(`${p} `)}
                    accessibilityLabel={`Start with ${p}`}
                    className="rounded-full px-3 py-1 border border-gray-200 dark:border-gray-700 active:opacity-60"
                  >
                    <Text className="text-xs font-semibold text-gray-600 dark:text-gray-300">{p.replace(/:$/, "")}</Text>
                  </Pressable>
                ))}
              </View>
            )}

            <TextInput
              value={text}
              onChangeText={setText}
              onBlur={save}
              placeholder={verse ? `What is ${verse.reference} saying to you?` : "Write what's on your heart"}
              placeholderTextColor="#9CA3AF"
              multiline
              autoFocus={!existing}
              textAlignVertical="top"
              onContentSizeChange={(e) => setHeight(e.nativeEvent.contentSize.height)}
              style={{ fontFamily: serifFont, height: Math.max(260, height) }}
              className="text-[18px] leading-8 text-gray-900 dark:text-gray-100"
              accessibilityLabel="Journal entry"
            />
          </ScrollView>

          <View className="flex-row items-center px-5 py-3 border-t border-gray-100 dark:border-gray-800">
            <Ionicons name="lock-closed" size={12} color="#9CA3AF" />
            <Text className="text-xs text-gray-400 dark:text-gray-400 ml-1.5 flex-1">Only you can see this</Text>
            {idRef.current || existing ? (
              confirmDelete ? (
                <View className="flex-row items-center" style={{ gap: 14 }}>
                  <Pressable onPress={() => setConfirmDelete(false)} hitSlop={8} className="active:opacity-60">
                    <Text className="text-sm font-semibold text-gray-500 dark:text-gray-400">Keep</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      deleted.current = true;
                      if (idRef.current) deleteJournalEntry(idRef.current);
                      router.dismissTo(growHref("journal"));
                    }}
                    hitSlop={8}
                    className="active:opacity-60"
                  >
                    <Text className="text-sm font-semibold text-red-600 dark:text-red-400">Delete entry</Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable onPress={() => setConfirmDelete(true)} hitSlop={8} className="flex-row items-center active:opacity-60">
                  <Ionicons name="trash-outline" size={14} color="#9CA3AF" />
                  <Text className="text-sm font-semibold text-gray-400 dark:text-gray-400 ml-1">Delete</Text>
                </Pressable>
              )
            ) : null}
          </View>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}
