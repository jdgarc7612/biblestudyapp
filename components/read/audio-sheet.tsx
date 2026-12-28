import { Pressable, View } from "react-native";
import { Modal } from "../duo-modal";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { ThemeColors } from "../../lib/reading-prefs";
import { AudioPlayerBar } from "./audio-player-bar";

/**
 * The audio Bible's full controls, from the speaker button in the reader's top bar: where the
 * reading is, time left, speed, previous and next verse, play and pause, and stop.
 */
export function AudioSheet({
  visible,
  onClose,
  title,
  themeColors,
  dark,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  themeColors?: ThemeColors | null;
  dark: boolean;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "#00000055" }}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close the audio controls"
      >
        <Pressable
          onPress={() => undefined}
          accessibilityViewIsModal
          style={{
            width: "100%",
            maxWidth: 560,
            alignSelf: "center",
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            overflow: "hidden",
            paddingTop: 8,
            paddingBottom: Math.max(16, insets.bottom),
            backgroundColor: themeColors?.background ?? (dark ? "#111827" : "#FFFFFF"),
          }}
        >
          <View className="items-center pb-2">
            <View className="w-10 h-1 rounded-full bg-gray-200 dark:bg-gray-700" />
          </View>
          <AudioPlayerBar title={title} themeColors={themeColors} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}
