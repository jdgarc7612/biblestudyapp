import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, Text, View } from "react-native";
import { Modal } from "./duo-modal";

import { answerNudgeLockScreen, useNudgeLockScreenOpen } from "../lib/nudge-lock-screen";

const EARTH = "#C19A6B";

/**
 * Once per person, the first time they set a nudge reminder. Skip leaves the words on the
 * notification, which is the default. Reminders still has the switch.
 */
export function NudgeLockScreenSheet() {
  const open = useNudgeLockScreenOpen();

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => answerNudgeLockScreen("skip")}>
      <Pressable
        className="flex-1 items-center justify-center px-6"
        style={{ backgroundColor: "#00000066" }}
        onPress={() => answerNudgeLockScreen("skip")}
        accessibilityRole="button"
        accessibilityLabel="Close"
      >
        <Pressable
          accessibilityViewIsModal
          className="w-full rounded-3xl bg-white dark:bg-gray-900 px-6 pt-6 pb-5"
          style={{ maxWidth: 440 }}
          onPress={() => {}}
        >
          <View className="h-11 w-11 items-center justify-center rounded-full" style={{ backgroundColor: `${EARTH}24` }}>
            <Ionicons name="lock-closed-outline" size={20} color={EARTH} />
          </View>
          <Text className="text-xl font-semibold text-gray-900 dark:text-white mt-4" accessibilityRole="header">
            Show what you wrote on your lock screen?
          </Text>
          <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mt-2">
            A reminder can include your words. You can change this anytime in Reminders.
          </Text>
          <Pressable
            onPress={() => answerNudgeLockScreen("words")}
            accessibilityRole="button"
            className="mt-5 items-center justify-center rounded-full active:opacity-80"
            style={{ minHeight: 46, backgroundColor: EARTH }}
          >
            <Text className="text-base font-semibold text-white">Show my words</Text>
          </Pressable>
          <Pressable
            onPress={() => answerNudgeLockScreen("private")}
            accessibilityRole="button"
            className="mt-2.5 items-center justify-center rounded-full border border-gray-300 dark:border-gray-600 active:opacity-70"
            style={{ minHeight: 46 }}
          >
            <Text className="text-base font-semibold text-gray-700 dark:text-gray-200">Keep it private</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
