import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";

import { useColorScheme } from "../hooks/use-color-scheme";
import { openNudgeCount } from "../lib/nudges";
import { useAppStore } from "../store/useAppStore";

/** Warm fill so the footsteps read as a control on Home, Read, and Grow, in either theme. */
export const NUDGE_FILL = "#A56B3C";
export const NUDGE_ON_FILL = "#FFFFFF";

/**
 * The footsteps icon on Home, Read, and Grow. One tap opens the sheet to save a nudge. In Read,
 * `book` and `chapter` attach the open chapter. A count sits on the icon while nudges are still
 * open. Home shows the hint separately, under the icon.
 */
export function NudgeButton({
  book,
  chapter,
  onDismissTip,
}: {
  book?: string;
  chapter?: number;
  onDismissTip?: () => void;
}) {
  const router = useRouter();
  const steps = useAppStore((s) => s.walkSteps);
  const count = openNudgeCount(steps);

  const open = () => {
    onDismissTip?.();
    router.push({ pathname: "/nudge", params: book && chapter ? { book, chapter: String(chapter) } : {} });
  };

  return (
    <View>
      <Pressable
        onPress={open}
        hitSlop={6}
        className="w-9 h-9 rounded-full items-center justify-center active:opacity-80"
        style={{
          backgroundColor: NUDGE_FILL,
          shadowColor: "#6B3E1F",
          shadowOpacity: 0.28,
          shadowRadius: 4,
          shadowOffset: { width: 0, height: 1 },
          elevation: 2,
        }}
        accessibilityRole="button"
        accessibilityLabel={count > 0 ? `Save a nudge, ${count} open` : "Save a nudge"}
      >
        <Ionicons name="footsteps" size={18} color={NUDGE_ON_FILL} />
        {count > 0 ? (
          <View
            style={{
              position: "absolute",
              top: -4,
              right: -4,
              minWidth: 16,
              height: 16,
              paddingHorizontal: 3,
              borderRadius: 8,
              backgroundColor: "#FFF8F0",
              borderWidth: 1.5,
              borderColor: NUDGE_FILL,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ color: "#6B3E1F", fontSize: 10, lineHeight: 12, fontWeight: "700" }}>
              {count > 9 ? "9+" : String(count)}
            </Text>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

/** The hint under the icon. Tapping the words opens capture; the × dismisses it. `align` puts the caret on the icon. */
export function NudgeTip({
  onOpen,
  onDismiss,
  align = "start",
}: {
  onOpen: () => void;
  onDismiss: () => void;
  align?: "start" | "end";
}) {
  const dark = useColorScheme() === "dark";
  const bubble = dark ? "#FFFFFF" : "#1F2937";
  const ink = dark ? "#111827" : "#FFFFFF";
  const atEnd = align === "end";
  return (
    <View style={{ marginTop: 8, width: 168, alignSelf: atEnd ? "flex-end" : "flex-start", zIndex: 30 }}>
      <View
        style={{
          position: "absolute",
          top: -4,
          width: 10,
          height: 10,
          backgroundColor: bubble,
          transform: [{ rotate: "45deg" }],
          ...(atEnd ? { right: 13 } : { left: 13 }),
        }}
      />
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: bubble,
          borderRadius: 12,
          paddingLeft: 12,
          paddingRight: 4,
          paddingVertical: 8,
        }}
      >
        <Pressable onPress={onOpen} style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel="Felt a nudge? Save it.">
          <Text style={{ color: ink, fontSize: 13, lineHeight: 18, fontWeight: "600" }}>Felt a nudge? Save it.</Text>
        </Pressable>
        <Pressable onPress={onDismiss} hitSlop={8} accessibilityRole="button" accessibilityLabel="Dismiss" style={{ padding: 4 }}>
          <Ionicons name="close" size={16} color={dark ? "#6B7280" : "#D1D5DB"} />
        </Pressable>
      </View>
    </View>
  );
}
