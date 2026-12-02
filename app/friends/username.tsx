import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { BackButton } from "../../components/back-button";
import { BLUE, Notice } from "../../components/friends/ui";
import { useAccount } from "../../lib/auth/account";
import { refreshSocial, saveUsername, useSocial } from "../../lib/friends";
import { friendNameProblem, normalizeUsername, suggestUsername, USERNAME_MAX, usernameProblem } from "../../lib/username";
import { useAppStore } from "../../store/useAppStore";

/**
 * Choose (or change) the username friends find you by, and the name they see. Offered right
 * after making an account (`welcome=1`, with Skip), and from Profile -> Friends any time.
 */
export default function UsernameScreen() {
  const router = useRouter();
  const { welcome } = useLocalSearchParams<{ welcome?: string }>();
  const isWelcome = welcome === "1";
  const user = useAccount((s) => s.user);
  const profile = useSocial((s) => s.social?.profile);
  const appName = useAppStore((s) => s.displayName);
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!useSocial.getState().social) void refreshSocial();
  }, []);

  // Fill in what's there: the current username, or a suggestion from the first name.
  useEffect(() => {
    if (touched) return;
    if (profile) {
      setUsername(profile.username);
      setName(profile.display_name ?? "");
    } else {
      setUsername(suggestUsername(appName));
      setName(appName === "You" ? "" : appName);
    }
  }, [profile, appName, touched]);

  const clean = normalizeUsername(username);
  const nameProblem = friendNameProblem(name);
  const problem = useMemo(() => (clean ? usernameProblem(clean) : null), [clean]);

  // Back to where they were (a study invite link, say), or on to Friends.
  const leave = (saved = false) => {
    if (router.canGoBack()) router.back();
    else router.replace(isWelcome && !saved ? "/" : "/friends");
  };

  const save = async () => {
    if (!clean || problem || nameProblem) {
      setTouched(true);
      return;
    }
    setBusy(true);
    setError(null);
    const failed = await saveUsername(clean, name.trim());
    setBusy(false);
    if (failed) setError(failed);
    else leave(true);
  };

  const inputClass = "text-base text-gray-900 dark:text-gray-100 py-3";

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <View className="flex-row items-center px-5 py-3 border-b border-gray-100 dark:border-gray-800">
        {isWelcome ? <View className="w-2" /> : <BackButton fallback="/friends" className="p-1 mr-2" />}
        <Text className="text-lg font-bold text-gray-900 dark:text-white flex-1">
          {profile ? "Your username" : "Choose a username"}
        </Text>
        {isWelcome && (
          <Pressable onPress={() => leave()} hitSlop={10} accessibilityRole="button" className="active:opacity-60">
            <Text className="text-[15px] font-semibold text-gray-500 dark:text-gray-400">Skip for now</Text>
          </Pressable>
        )}
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} className="flex-1">
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 24, paddingBottom: 48, maxWidth: 560, width: "100%", alignSelf: "center" }}
          keyboardShouldPersistTaps="handled"
        >
          {isWelcome && (
            <View className="w-12 h-12 rounded-full bg-brand-blue/10 items-center justify-center mb-4">
              <Ionicons name="people" size={22} color={BLUE} />
            </View>
          )}
          <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mb-6">
            {isWelcome
              ? "Welcome to Omeora. Pick a username so friends can find you and study with you. Nobody can find you by your email."
              : "Friends find you by your username. Nobody can find you by your email."}
          </Text>

          <Text className="text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5">Username</Text>
          <View className="flex-row items-center border border-gray-200 dark:border-gray-700 rounded-2xl px-4">
            <Text className="text-base text-gray-400 mr-0.5">@</Text>
            <TextInput
              value={username}
              onChangeText={(t) => {
                setTouched(true);
                setUsername(t.replace(/\s/g, "_"));
              }}
              placeholder="grace_notes"
              placeholderTextColor="#9CA3AF"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={USERNAME_MAX + 1}
              returnKeyType="next"
              className={`flex-1 ${inputClass}`}
              accessibilityLabel="Username"
            />
          </View>
          <Text className={`text-xs mt-1.5 ${touched && problem ? "text-red-600 dark:text-red-400" : "text-gray-400 dark:text-gray-500"}`}>
            {touched && problem ? problem : "3 to 20 letters, numbers or underscores."}
          </Text>

          <Text className="text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5 mt-6">Name friends see (optional)</Text>
          <TextInput
            value={name}
            onChangeText={(t) => {
              setTouched(true);
              setName(t);
            }}
            placeholder="Your first name"
            placeholderTextColor="#9CA3AF"
            maxLength={40}
            returnKeyType="done"
            onSubmitEditing={save}
            className={`border border-gray-200 dark:border-gray-700 rounded-2xl px-4 ${inputClass}`}
            accessibilityLabel="Name friends see"
          />
          <Text className={`text-xs mt-1.5 ${nameProblem ? "text-red-600 dark:text-red-400" : "text-gray-400 dark:text-gray-500"}`}>
            {nameProblem ?? "Shown to friends and people in your study groups."}
          </Text>

          <Notice text={error} />

          <Pressable
            onPress={save}
            disabled={busy || !user}
            accessibilityRole="button"
            className="items-center justify-center rounded-2xl mt-6 active:opacity-80"
            style={{ height: 50, backgroundColor: BLUE }}
          >
            {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-base font-semibold text-white">Save</Text>}
          </Pressable>
          {!user && (
            <Text className="text-sm text-gray-500 dark:text-gray-400 text-center mt-3">Sign in first to choose a username.</Text>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
