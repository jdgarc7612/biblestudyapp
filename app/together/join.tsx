import Ionicons from "@expo/vector-icons/Ionicons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "../../components/safe-area-view";

import { BackButton } from "../../components/back-button";
import { BLUE, EARTH, Notice } from "../../components/friends/ui";
import { useAccount } from "../../lib/auth/account";
import { joinGroupByCode, refreshSocial, useSocial } from "../../lib/friends";
import { getPlan } from "../../lib/plans";
import { parseGroupCode } from "../../lib/together";

/** Joining a study a friend shared by link (?code=), or by a pasted link or code. */
export default function JoinStudyScreen() {
  const router = useRouter();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const user = useAccount((s) => s.user);
  const social = useSocial((s) => s.social);
  const [input, setInput] = useState(typeof code === "string" ? code : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const parsed = parseGroupCode(input);

  useEffect(() => {
    if (user && !social) void refreshSocial();
  }, [user, social]);

  const join = async () => {
    if (!parsed) return;
    setBusy(true);
    setError(null);
    const r = await joinGroupByCode(parsed);
    setBusy(false);
    if (r.error !== null) setError(r.error);
    else if (getPlan(r.data.plan_id)) router.replace({ pathname: "/study/plans/[id]", params: { id: r.data.plan_id } });
    else router.replace("/friends");
  };

  const action = !user
    ? { label: "Sign in to join", onPress: () => router.push("/sign-in") }
    : !social
      ? null
      : !social.profile
        ? { label: "Choose a username to join", onPress: () => router.push("/friends/username") }
        : { label: "Join the study", onPress: join };

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <View className="flex-row items-center px-4 py-2" style={{ maxWidth: 720, width: "100%", alignSelf: "center" }}>
        <BackButton fallback="/study" label="Study" className="p-1" />
      </View>
      <ScrollView automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 48, maxWidth: 720, width: "100%", alignSelf: "center" }}
      >
        <View className="w-12 h-12 rounded-full bg-brand-earth/15 items-center justify-center mb-3">
          <Ionicons name="people" size={22} color={EARTH} />
        </View>
        <Text className="text-3xl font-bold text-gray-900 dark:text-white" accessibilityRole="header">
          Study together
        </Text>
        <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mt-2">
          A friend invited you to a guided study. You&apos;ll read the same passage each day, see each other&apos;s
          progress, and can share answers and prayer requests if you want to. Your notes stay yours.
        </Text>

        <Text className="text-xs font-semibold uppercase tracking-wide text-brand-earth mt-7 mb-2">Link or code</Text>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Paste the link or code"
          placeholderTextColor="#9CA3AF"
          autoCapitalize="characters"
          autoCorrect={false}
          className="rounded-2xl border border-gray-200 dark:border-gray-700 px-4 py-3 text-base text-gray-900 dark:text-gray-100"
          accessibilityLabel="Study link or code"
        />
        {!!input.trim() && !parsed && (
          <Text className="text-xs text-red-600 dark:text-red-400 mt-1.5">That doesn&apos;t look like a study link or code.</Text>
        )}

        <Notice text={error} />

        {action ? (
          <Pressable
            onPress={action.onPress}
            disabled={busy || (action.onPress === join && !parsed)}
            accessibilityRole="button"
            className={`items-center justify-center rounded-2xl mt-6 active:opacity-80 ${action.onPress === join && !parsed ? "opacity-50" : ""}`}
            style={{ height: 50, backgroundColor: BLUE }}
          >
            {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-base font-semibold text-white">{action.label}</Text>}
          </Pressable>
        ) : (
          <ActivityIndicator color={BLUE} style={{ marginTop: 28 }} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
