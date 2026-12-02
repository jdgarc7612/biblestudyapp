import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";

import { useAccount } from "../../lib/auth/account";
import { pendingCount, useSocial } from "../../lib/friends";
import { isAccountsConfigured } from "../../lib/supabase";
import { BLUE } from "./ui";

/** Profile's way in to Friends, with a count of requests and study invites waiting. */
export function FriendsProfileCard() {
  const router = useRouter();
  const user = useAccount((s) => s.user);
  const social = useSocial((s) => s.social);
  if (!isAccountsConfigured) return null;

  const waiting = pendingCount(social);
  const friends = social?.friends.length ?? 0;
  const sub = !user
    ? "Sign in to study with friends"
    : !social
      ? "Study together and encourage each other"
      : !social.profile
        ? "Choose a username so friends can find you"
        : `@${social.profile.username} · ${friends === 1 ? "1 friend" : `${friends} friends`}`;

  return (
    <Pressable
      onPress={() => router.push("/friends")}
      accessibilityRole="button"
      accessibilityLabel={`Friends${waiting ? `, ${waiting} waiting` : ""}`}
      className="flex-row items-center rounded-2xl border border-gray-100 dark:border-gray-800 px-5 py-4 mb-8 active:opacity-70"
    >
      <View className="w-9 h-9 rounded-full bg-brand-blue/10 items-center justify-center mr-3">
        <Ionicons name="people-outline" size={17} color={BLUE} />
      </View>
      <View className="flex-1">
        <Text className="text-base font-semibold text-gray-900 dark:text-white">Friends</Text>
        <Text className="text-xs text-gray-400 dark:text-gray-500">{sub}</Text>
      </View>
      {waiting > 0 && (
        <View className="rounded-full px-2 py-0.5 mr-2" style={{ backgroundColor: BLUE, minWidth: 22 }}>
          <Text className="text-xs font-bold text-white text-center">{waiting}</Text>
        </View>
      )}
      <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
    </Pressable>
  );
}
