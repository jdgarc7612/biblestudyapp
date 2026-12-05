import Ionicons from "@expo/vector-icons/Ionicons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "../../components/safe-area-view";

import { BackButton } from "../../components/back-button";
import { BLUE, Notice } from "../../components/friends/ui";
import { useAccount } from "../../lib/auth/account";
import { refreshSocial, saveUsername, takenUsernames, useSocial } from "../../lib/friends";
import {
  friendNameProblem,
  normalizeUsername,
  suggestUsername,
  USERNAME_MAX,
  usernameIdeas,
  usernameProblem,
} from "../../lib/username";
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
  const check = useAvailability(clean, !!user && !problem, profile?.username, name || appName);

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
          {touched && problem ? (
            <Text className="text-xs mt-1.5 text-red-600 dark:text-red-400">{problem}</Text>
          ) : check ? (
            <Availability
              check={check}
              onPick={(idea) => {
                setTouched(true);
                setUsername(idea);
              }}
            />
          ) : (
            <Text className="text-xs mt-1.5 text-gray-400 dark:text-gray-400">3 to 20 letters, numbers or underscores.</Text>
          )}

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
          <Text className={`text-xs mt-1.5 ${nameProblem ? "text-red-600 dark:text-red-400" : "text-gray-400 dark:text-gray-400"}`}>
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

type Check = { name: string; status: "checking" | "free" | "taken" | "mine"; ideas: string[] };

/**
 * Checks, a moment after typing stops, whether someone else already has the username, and
 * when they do, finds up to three free ones built from it and the name. Null when there's
 * nothing to check, or the check couldn't run (Save still catches a taken name).
 */
function useAvailability(clean: string, enabled: boolean, mine: string | undefined, name: string): Check | null {
  const [check, setCheck] = useState<Check | null>(null);
  const nameRef = useRef(name);
  nameRef.current = name;

  useEffect(() => {
    if (!enabled || !clean) {
      setCheck(null);
      return;
    }
    if (clean === mine) {
      setCheck({ name: clean, status: "mine", ideas: [] });
      return;
    }
    setCheck({ name: clean, status: "checking", ideas: [] });
    let live = true;
    const timer = setTimeout(async () => {
      const ideas = usernameIdeas(clean, nameRef.current, 8);
      const r = await takenUsernames([clean, ...ideas]);
      if (!live) return;
      if (r.error !== null) {
        setCheck(null);
        return;
      }
      const taken = new Set(r.data);
      setCheck(
        taken.has(clean)
          ? { name: clean, status: "taken", ideas: ideas.filter((i) => !taken.has(i)).slice(0, 3) }
          : { name: clean, status: "free", ideas: [] }
      );
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [clean, enabled, mine]);

  return check;
}

function Availability({ check, onPick }: { check: Check; onPick: (idea: string) => void }) {
  if (check.status === "checking") {
    return <Text className="text-xs mt-1.5 text-gray-400 dark:text-gray-400">Checking @{check.name}…</Text>;
  }
  if (check.status === "mine") {
    return <Text className="text-xs mt-1.5 text-gray-400 dark:text-gray-400">This is your username now.</Text>;
  }
  if (check.status === "free") {
    return (
      <View className="flex-row items-center mt-1.5" accessibilityLiveRegion="polite">
        <Ionicons name="checkmark-circle" size={14} color="#059669" />
        <Text className="text-xs ml-1 text-emerald-700 dark:text-emerald-400">@{check.name} is available</Text>
      </View>
    );
  }
  return (
    <View className="mt-1.5" accessibilityLiveRegion="polite">
      <Text className="text-xs text-red-600 dark:text-red-400">
        @{check.name} is taken.{check.ideas.length > 0 ? " These are free:" : " Try another."}
      </Text>
      {check.ideas.length > 0 && (
        <View className="flex-row flex-wrap mt-2" style={{ gap: 8 }}>
          {check.ideas.map((idea) => (
            <Pressable
              key={idea}
              onPress={() => onPick(idea)}
              accessibilityRole="button"
              accessibilityLabel={`Use @${idea}`}
              className="rounded-full border border-gray-200 dark:border-gray-700 px-3 py-1.5 active:opacity-60"
            >
              <Text className="text-sm text-gray-800 dark:text-gray-100">@{idea}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
