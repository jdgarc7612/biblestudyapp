import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useRef, useState } from "react";
import { LayoutAnimation, Pressable, ScrollView, Text, View } from "react-native";
import { Modal } from "../duo-modal";
import type { ScrollViewInstance } from "react-native";

import { serifFont } from "../../constants/fonts";
import { BOOKS, type BookMeta } from "../../lib/bible";
import { ChapterGrid } from "./chapter-grid";

type Testament = "OT" | "NT";

/**
 * Every book and chapter, one tap from the Reader's title. It opens on the book you're in with its
 * chapters showing, and choosing a chapter swaps it in place, so it works the same however you
 * got to the Reader (a Home card, a link from Ask AI, a reload) and never depends on going back.
 */
export function BookPickerSheet({
  visible,
  current,
  onClose,
  onSelect,
}: {
  visible: boolean;
  current: { book: BookMeta; chapter: number };
  onClose: () => void;
  onSelect: (book: BookMeta, chapter: number) => void;
}) {
  const [testament, setTestament] = useState<Testament>(current.book.testament);
  const [expanded, setExpanded] = useState<string | null>(current.book.id);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrolled = useRef(false);

  // Each time it opens: back to the book you're reading, chapters showing.
  useEffect(() => {
    if (!visible) return;
    setTestament(current.book.testament);
    setExpanded(current.book.id);
    scrolled.current = false;
  }, [visible, current.book]);

  const books = BOOKS.filter((b) => b.testament === testament);

  const toggleBook = (id: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded((open) => (open === id ? null : id));
  };

  const switchTestament = (next: Testament) => {
    if (next === testament) return;
    setExpanded(next === current.book.testament ? current.book.id : null);
    setTestament(next);
    scrolled.current = next !== current.book.testament;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable className="flex-1 justify-end" style={{ backgroundColor: "#00000066" }} onPress={onClose}>
        <Pressable className="bg-white dark:bg-gray-900 rounded-t-3xl pt-5" style={{ height: "88%" }}>
          <View className="self-center w-10 h-1 rounded-full bg-gray-200 dark:bg-gray-700 mb-4" />
          <View className="flex-row items-center justify-between px-6 mb-4">
            <Text className="text-lg font-bold text-gray-900 dark:text-white" accessibilityRole="header">
              Books
            </Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close" className="p-1 active:opacity-60">
              <Ionicons name="close" size={22} color="#9CA3AF" />
            </Pressable>
          </View>

          <View className="flex-row rounded-2xl bg-gray-100 dark:bg-gray-800 p-1 mx-6 mb-2">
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
                  <Text className="text-sm font-semibold" style={{ color: active ? "#FFFFFF" : "#6B7280" }}>
                    {t === "OT" ? "Old Testament" : "New Testament"}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView
            ref={scrollRef}
            contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}
            showsVerticalScrollIndicator={false}
          >
            {books.map((book) => {
              const isOpen = expanded === book.id;
              const isCurrent = book.id === current.book.id;
              return (
                <View
                  key={book.id}
                  className="border-b border-gray-100 dark:border-gray-800"
                  onLayout={(e) => {
                    // Land on the book you're reading, a row of context above it.
                    if (isCurrent && !scrolled.current) {
                      scrolled.current = true;
                      scrollRef.current?.scrollTo({ y: Math.max(0, e.nativeEvent.layout.y - 56), animated: false });
                    }
                  }}
                >
                  <Pressable
                    onPress={() => toggleBook(book.id)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isOpen }}
                    className="flex-row items-center py-4 active:opacity-60"
                  >
                    <Text
                      style={{ fontFamily: serifFont, ...(isCurrent ? { color: "#4A6FA5" } : null) }}
                      className={`flex-1 text-lg ${isCurrent ? "" : "text-gray-900 dark:text-gray-100"}`}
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
                      <ChapterGrid
                        book={book}
                        current={isCurrent ? current.chapter : undefined}
                        onSelect={(chapter) => onSelect(book, chapter)}
                      />
                    </View>
                  )}
                </View>
              );
            })}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
