import type Ionicons from "@expo/vector-icons/Ionicons";

import { displayMemoryMethod, type MemoryMethod } from "../../lib/memory";

/** Methods a session (or the default) can use. "In order" (stitch) shows only on long passages. */
export const METHODS: { id: MemoryMethod; label: string; sub: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: "smart", label: "Smart", sub: "Picks an exercise in extra practice", icon: "sparkles" },
  { id: "flashcard", label: "Flashcard", sub: "See the reference, type the words from memory", icon: "albums-outline" },
  { id: "blanks", label: "Fill in the blanks", sub: "Tap the missing words in order", icon: "grid-outline" },
  { id: "firstLetter", label: "First letter", sub: "Type the first letter of each word", icon: "text-outline" },
  { id: "wordOrder", label: "Word order", sub: "Put the scrambled words back in order", icon: "shuffle-outline" },
  { id: "listen", label: "Listen", sub: "Hear it read aloud, then check", icon: "headset-outline" },
  { id: "recite", label: "Recite", sub: "Say it aloud start to finish, then check", icon: "chatbubbles-outline" },
  { id: "reference", label: "Reference", sub: "Optional recall of the address, not the words", icon: "locate-outline" },
];

export const STITCH_METHOD = {
  id: "stitch" as const,
  label: "In order",
  sub: "One verse at a time, then the whole passage",
  icon: "git-merge-outline" as keyof typeof Ionicons.glyphMap,
};

export const methodLabel = (id: MemoryMethod | "learn") =>
  id === "learn" ? "Learn" : id === "stitch" ? STITCH_METHOD.label : (METHODS.find((m) => m.id === displayMemoryMethod(id))?.label ?? "Smart");
