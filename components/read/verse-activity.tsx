/**
 * "Your activity" in the Read tab's verse sheet: what the reader has already done on the selected
 * verses (Ask Ora answers, notes, journal entries, studies, Memory), read from lib/verse-activity.ts.
 * Only shown when there's something. Answers, notes and entries open in place; each has a link
 * to where it lives.
 */
import { useEffect, useMemo, useState } from "react";
import { LayoutAnimation, Platform, Pressable, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { AI_PURPLE } from "../../constants/ai";
import type { VerseActivityItem } from "../../lib/verse-activity";

const BLUE = "#4A6FA5";
const EARTH = "#C19A6B";
const FIRST_SHOWN = 3;

const LOOK: Record<VerseActivityItem["kind"], { icon: keyof typeof Ionicons.glyphMap; color: string; label: string; open: string }> = {
  answer: { icon: "sparkles", color: AI_PURPLE, label: "Ask Ora", open: "Open in Your answers" },
  note: { icon: "create", color: BLUE, label: "Note", open: "Open in Notes" },
  journal: { icon: "book", color: EARTH, label: "Journal", open: "Open entry" },
  study: { icon: "school", color: BLUE, label: "Study", open: "Open study" },
  memory: { icon: "albums", color: EARTH, label: "Memory", open: "Open Memory" },
};

function shortDate(at: number): string {
  const d = new Date(at);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) });
}

function headline(item: VerseActivityItem): string {
  switch (item.kind) {
    case "answer":
      return item.question;
    case "note":
    case "journal":
      return item.text;
    case "study":
      return item.preview ? `${item.title}: ${item.preview}` : item.title;
    case "memory":
      return "You're memorizing this";
  }
}

function meta(item: VerseActivityItem): string {
  const parts = [LOOK[item.kind].label, item.reference];
  if (item.kind === "memory") {
    const added = Date.parse(item.dateAdded);
    parts.push(Number.isFinite(added) ? `added ${shortDate(added)}` : "");
  } else {
    parts.push(shortDate(item.at));
  }
  if (item.kind === "answer" && item.saved) parts.push("Saved");
  if (item.kind === "study") parts.push(item.finished ? "Finished" : "In progress");
  return parts.filter(Boolean).join(" · ");
}

/** The full text that opens in place; studies and Memory go straight to their screens instead. */
function body(item: VerseActivityItem): string | null {
  if (item.kind === "answer") return item.answer;
  if (item.kind === "note" || item.kind === "journal") return item.text;
  return null;
}

export function VerseActivity({
  items,
  summary,
  reference,
  focus = null,
  onOpen,
}: {
  items: VerseActivityItem[];
  summary: string;
  reference: string;
  /** The kind of mark that was tapped: those items come first and the first one opens. */
  focus?: VerseActivityItem["kind"] | null;
  onOpen: (item: VerseActivityItem) => void;
}) {
  const ordered = useMemo(
    () => (focus ? [...items.filter((i) => i.kind === focus), ...items.filter((i) => i.kind !== focus)] : items),
    [items, focus]
  );
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  // A new selection starts folded up again, except the item its mark pointed to (or a lone one).
  useEffect(() => {
    const first = ordered[0];
    const unfold = first && body(first) && (ordered.length === 1 || (focus && first.kind === focus));
    setOpenKey(unfold ? `${first.kind}:${first.id}` : null);
    setShowAll(false);
  }, [reference, focus]); // eslint-disable-line react-hooks/exhaustive-deps

  if (ordered.length === 0) return null;
  const shown = showAll ? ordered : ordered.slice(0, FIRST_SHOWN);
  const animate = () => {
    if (Platform.OS !== "web") LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
  };

  return (
    <View className="mt-3">
      <View className="flex-row items-baseline mb-2">
        <Text className="text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-400">Your activity</Text>
        <Text className="text-xs text-gray-500 dark:text-gray-400 ml-2 flex-1" numberOfLines={1}>
          · {summary}
        </Text>
      </View>
      <View className="rounded-2xl border border-gray-100 dark:border-gray-800 overflow-hidden">
        {shown.map((item, i) => {
          const key = `${item.kind}:${item.id}`;
          const look = LOOK[item.kind];
          const text = body(item);
          const open = openKey === key;
          return (
            <View key={key} className={i > 0 ? "border-t border-gray-100 dark:border-gray-800" : ""}>
              <Pressable
                onPress={() => {
                  if (!text) return onOpen(item);
                  animate();
                  setOpenKey(open ? null : key);
                }}
                className="flex-row items-start px-3.5 py-3 active:bg-gray-50 dark:active:bg-gray-800"
                accessibilityRole="button"
                accessibilityState={text ? { expanded: open } : undefined}
                accessibilityLabel={`${look.label} on ${item.reference}: ${headline(item)}`}
                accessibilityHint={text ? (open ? "Hides the full text" : "Shows the full text") : look.open}
              >
                <View
                  className="items-center justify-center rounded-full mr-3 mt-0.5"
                  style={{ width: 28, height: 28, backgroundColor: `${look.color}22` }}
                >
                  <Ionicons name={look.icon} size={14} color={look.color} />
                </View>
                <View className="flex-1">
                  <Text
                    className="text-[14px] leading-5 font-semibold text-gray-900 dark:text-gray-100"
                    numberOfLines={open ? undefined : 2}
                  >
                    {headline(item)}
                  </Text>
                  <Text className="text-[11px] text-gray-400 dark:text-gray-400 mt-0.5" numberOfLines={1}>
                    {meta(item)}
                  </Text>
                </View>
                <Ionicons
                  name={text ? (open ? "chevron-up" : "chevron-down") : "chevron-forward"}
                  size={15}
                  color="#9CA3AF"
                  style={{ marginLeft: 8, marginTop: 6 }}
                />
              </Pressable>
              {open && text && item.kind === "answer" ? (
                <View className="px-3.5 pb-3.5" style={{ paddingLeft: 55 }}>
                  <Text selectable className="text-[14px] leading-[22px] text-gray-700 dark:text-gray-200">
                    {text}
                  </Text>
                  <OpenLink label={look.open} color={look.color} onPress={() => onOpen(item)} />
                </View>
              ) : open && text ? (
                <View className="px-3.5 pb-3.5" style={{ paddingLeft: 55 }}>
                  <OpenLink label={look.open} color={look.color} onPress={() => onOpen(item)} />
                </View>
              ) : null}
            </View>
          );
        })}
        {ordered.length > FIRST_SHOWN ? (
          <Pressable
            onPress={() => {
              animate();
              setShowAll((v) => !v);
            }}
            className="border-t border-gray-100 dark:border-gray-800 px-3.5 py-2.5 items-center active:opacity-60"
            accessibilityRole="button"
          >
            <Text className="text-xs font-semibold text-brand-blue dark:text-blue-300">
              {showAll ? "Show fewer" : `Show all ${ordered.length}`}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function OpenLink({ label, color, onPress }: { label: string; color: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} className="flex-row items-center self-start mt-2 active:opacity-60" accessibilityRole="link">
      <Text style={{ color }} className="text-xs font-semibold">
        {label}
      </Text>
      <Ionicons name="chevron-forward" size={12} color={color} />
    </Pressable>
  );
}
