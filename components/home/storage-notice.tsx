import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, Text, View } from "react-native";

import { useStorageHealth } from "../../lib/storage-health";
import { useAppStore } from "../../store/useAppStore";

const EARTH = "#C19A6B";

/** Shown once on Home when this browser couldn't save the app's data. */
export function StorageNotice() {
  const show = useStorageHealth((s) => s.saveFailed && !s.dismissed);
  const dismiss = useStorageHealth((s) => s.dismiss);
  const signedIn = useAppStore((s) => !!s.syncedUserId);
  if (!show) return null;
  const message = signedIn
    ? "This browser is full, so your study is saved only to your account."
    : "This browser isn't saving your study. Sign in to keep it safe.";
  return (
    <View
      className="flex-row items-start rounded-2xl bg-gray-50 dark:bg-gray-800 px-4 py-3.5 mb-4"
      style={{ gap: 10, borderWidth: 1, borderColor: `${EARTH}66` }}
      accessibilityRole="alert"
    >
      <Ionicons name="alert-circle-outline" size={20} color={EARTH} style={{ marginTop: 1 }} />
      <Text className="flex-1 text-[13.5px] leading-5 text-gray-700 dark:text-gray-200">{message}</Text>
      <Pressable onPress={dismiss} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close this notice">
        <Ionicons name="close" size={18} color="#9CA3AF" />
      </Pressable>
    </View>
  );
}
