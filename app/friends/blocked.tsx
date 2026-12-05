import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "../../components/safe-area-view";

import { BackButton } from "../../components/back-button";
import { Avatar, Notice, PersonName, PillButton } from "../../components/friends/ui";
import { unblockUser, useSocial } from "../../lib/friends";

/** People you've blocked. They can't find you, add you or join your studies until you unblock them. */
export default function BlockedScreen() {
  const router = useRouter();
  const blocked = useSocial((s) => s.social?.blocked ?? []);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <View className="flex-row items-center px-5 py-3 border-b border-gray-100 dark:border-gray-800">
        <BackButton fallback="/friends" className="p-1 mr-2" />
        <Text className="text-lg font-bold text-gray-900 dark:text-white flex-1">Blocked people</Text>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 48, maxWidth: 720, width: "100%", alignSelf: "center" }}>
        <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mb-3">
          People you block can&apos;t find you, send you requests or join a study with you. They aren&apos;t told.
        </Text>
        <Notice text={error} />
        {blocked.length === 0 ? (
          <Text className="text-sm text-gray-500 dark:text-gray-400 py-4">You haven&apos;t blocked anyone.</Text>
        ) : (
          blocked.map((b) => (
            <View key={b.user_id} className="flex-row items-center py-2.5" style={{ gap: 8 }}>
              <Avatar person={{ username: b.username, display_name: null }} />
              <PersonName person={{ username: b.username, display_name: null }} />
              <PillButton
                label="Unblock"
                busy={busy === b.user_id}
                onPress={async () => {
                  setBusy(b.user_id);
                  const problem = await unblockUser(b.user_id);
                  setBusy(null);
                  setError(problem);
                  if (!problem && blocked.length === 1) router.back();
                }}
                accessibilityLabel={`Unblock @${b.username}`}
              />
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
