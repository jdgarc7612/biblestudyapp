import { Link, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { LayoutAnimation, Platform, Pressable, ScrollView, Text, UIManager, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeAreaView } from "../../../components/safe-area-view";

import { BookOverview } from "../../../components/read/book-overview";
import { ChapterGrid } from "../../../components/read/chapter-grid";
import { TranslationPill } from "../../../components/read/translation-picker";
import { serifFont, serifTitle } from "../../../constants/fonts";
import { BOOKS, chapterTitle, getBook, getTranslation } from "../../../lib/bible";
import { shouldResumeReading } from "../../../lib/reading-prefs";
import { useAppStore } from "../../../store/useAppStore";
import { BackButton } from "../../../components/back-button";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type Testament = "OT" | "NT";

/** Params for a chapter at the verse you stopped on (scrolled to, not selected). */
function resumeParams(location: { book: string; chapter: number; verse?: number }) {
  return {
    book: location.book,
    chapter: String(location.chapter),
    ...(location.verse && location.verse > 1 ? { at: String(location.verse) } : {}),
  };
}

export default function ReadScreen() {
  const translation = useAppStore((state) => state.translation);
  const lastRead = useAppStore((state) => state.lastRead);
  const lastBook = getBook(lastRead?.book);
  const router = useRouter();

  useEffect(() => {
    // The first time Read opens in a visit, go straight back to the chapter and verse you were on.
    // The book list is one back tap away (lib/reading-prefs.ts).
    if (!shouldResumeReading()) return;
    const location = useAppStore.getState().lastRead;
    if (!location || !getBook(location.book)) return;
    router.push({ pathname: "/read/[book]/[chapter]", params: resumeParams(location) });
    // Once, when the tab first opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [testament, setTestament] = useState<Testament>(lastBook?.testament ?? "NT");
  const [expanded, setExpanded] = useState<string | null>(null);

  const books = BOOKS.filter((b) => b.testament === testament);

  const toggleBook = (id: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded((current) => (current === id ? null : id));
  };

  const switchTestament = (next: Testament) => {
    if (next === testament) return;
    setExpanded(null);
    setTestament(next);
  };

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 16, paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
      >
        <BackButton onlyAfterLink pills className="self-start mb-3" />
        <View className="flex-row items-end justify-between mb-6">
          <View className="flex-1 pr-3">
            <Text className="text-sm font-medium text-gray-500 dark:text-gray-400">
              {getTranslation(translation).name}
            </Text>
            <Text style={serifTitle} className="text-[30px] leading-10 text-gray-900 dark:text-white mt-0.5">
              The Bible
            </Text>
          </View>
          <TranslationPill />
        </View>

        {lastRead && lastBook && (
          <Link
            href={{
              pathname: "/read/[book]/[chapter]",
              params: resumeParams(lastRead),
            }}
            asChild
          >
            <Pressable className="flex-row items-center rounded-3xl bg-brand-blue/10 dark:bg-brand-blue/20 border border-brand-blue/20 px-5 py-5 mb-3 active:opacity-80">
              <View className="w-11 h-11 rounded-full bg-brand-blue items-center justify-center mr-4">
                <Ionicons name="book" size={18} color="#FFFFFF" />
              </View>
              <View className="flex-1">
                <Text className="text-xs font-semibold tracking-wide uppercase text-brand-earth">
                  Continue reading
                </Text>
                <Text
                  style={{ fontFamily: serifFont }}
                  className="text-xl text-gray-900 dark:text-white mt-0.5"
                >
                  {chapterTitle(lastBook.name, lastRead.chapter)}
                </Text>
              </View>
              <Ionicons name="arrow-forward" size={18} color="#4A6FA5" />
            </Pressable>
          </Link>
        )}

        <View className="h-3" />

        <View className="flex-row rounded-2xl bg-gray-100 dark:bg-gray-800 p-1 mb-4">
          {(["OT", "NT"] as const).map((t) => {
            const active = t === testament;
            return (
              <Pressable
                key={t}
                onPress={() => switchTestament(t)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                className="flex-1 items-center rounded-xl py-2.5"
                style={active ? { backgroundColor: "#4A6FA5" } : undefined}
              >
                <Text
                  className="text-sm font-semibold"
                  style={{ color: active ? "#FFFFFF" : "#6B7280" }}
                >
                  {t === "OT" ? "Old Testament" : "New Testament"}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View>
          {books.map((book) => {
            const isOpen = expanded === book.id;
            return (
              <View key={book.id} className="border-b border-gray-100 dark:border-gray-800">
                <Pressable
                  onPress={() => toggleBook(book.id)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isOpen }}
                  className="flex-row items-center py-4 active:opacity-60"
                >
                  <Text
                    style={{ fontFamily: serifFont }}
                    className="flex-1 text-lg text-gray-900 dark:text-gray-100"
                  >
                    {book.name}
                  </Text>
                  <Text className="text-xs text-gray-400 dark:text-gray-400 mr-2">
                    {book.chapters} {book.chapters === 1 ? "chapter" : "chapters"}
                  </Text>
                  <Ionicons name={isOpen ? "chevron-up" : "chevron-down"} size={16} color="#9CA3AF" />
                </Pressable>
                {isOpen && (
                  <View className="pb-5">
                    <BookOverview book={book} />
                    <ChapterGrid
                      book={book}
                      current={lastRead?.book === book.id ? lastRead.chapter : undefined}
                    />
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
