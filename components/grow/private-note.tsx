import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

/** The small "Private to you" line under Pray and Journal. */
export function PrivateNote() {
  return (
    <View className="flex-row items-center justify-center mt-6">
      <Ionicons name="lock-closed" size={12} color="#9CA3AF" />
      <Text className="text-xs font-semibold text-gray-400 dark:text-gray-400 ml-1">Private to you</Text>
    </View>
  );
}
