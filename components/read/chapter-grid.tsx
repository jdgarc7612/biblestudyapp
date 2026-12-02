import { Link } from "expo-router";
import { Pressable, Text, View } from "react-native";

import type { BookMeta } from "../../lib/bible";

/**
 * A book's chapters as tiles. By default each tile is a link to the chapter; with `onSelect` the
 * caller decides how to get there (the Reader's book picker swaps the chapter in place).
 */
export function ChapterGrid({
  book,
  current,
  onSelect,
}: {
  book: BookMeta;
  current?: number;
  onSelect?: (chapter: number) => void;
}) {
  return (
    <View className="flex-row flex-wrap" style={{ gap: 10 }}>
      {Array.from({ length: book.chapters }, (_, i) => i + 1).map((chapter) => {
        const isCurrent = chapter === current;
        const tile = (
          <Pressable
            key={chapter}
            onPress={onSelect ? () => onSelect(chapter) : undefined}
            accessibilityRole="button"
            accessibilityState={{ selected: isCurrent }}
            accessibilityLabel={`${book.name} chapter ${chapter}`}
            className="w-14 h-14 rounded-2xl items-center justify-center active:opacity-70"
            style={{ backgroundColor: isCurrent ? "#4A6FA5" : "#4A6FA50D" }}
          >
            <Text className="text-base font-semibold" style={{ color: isCurrent ? "#FFFFFF" : "#4A6FA5" }}>
              {chapter}
            </Text>
          </Pressable>
        );
        if (onSelect) return tile;
        return (
          <Link
            key={chapter}
            href={{ pathname: "/read/[book]/[chapter]", params: { book: book.id, chapter: String(chapter) } }}
            asChild
          >
            {tile}
          </Link>
        );
      })}
    </View>
  );
}
