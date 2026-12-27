import Ionicons from "@expo/vector-icons/Ionicons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";

import { ScreenTitle } from "../../components/account/rows";
import { BackButton } from "../../components/back-button";
import { Notice } from "../../components/friends/ui";
import { BLUE, CARD, KICKER } from "../../components/grow/ui";
import { SafeAreaView } from "../../components/safe-area-view";
import { serifTitle } from "../../constants/fonts";
import { actedNudgeThisWeek, DAYS, MOODS, type Mood } from "../../lib/circle-helpers";
import { loadCircle, saveCheckin, useCircles } from "../../lib/circles";
import { useAppStore } from "../../store/useAppStore";

const QUESTIONS = [
  { key: "seen", label: "Where did you see God at work?", help: "Big or small. A verse, a person, a moment.", placeholder: "This week I noticed…" },
  { key: "struggle", label: "Where are you struggling?", help: "A temptation, a worry, a habit. Say as much as you want.", placeholder: "I'm wrestling with…" },
  { key: "pray", label: "How can we pray for you?", help: "", placeholder: "Please pray that…" },
] as const;
type Key = (typeof QUESTIONS)[number]["key"];

/** This week's check-in: a mood, three honest questions and, if you choose, a nudge you acted on. */
export default function CheckInScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const summary = useCircles((s) => (s.circles ?? []).find((c) => c.id === id) ?? null);
  const detail = useCircles((s) => s.details[id] ?? null);
  const walkSteps = useAppStore((s) => s.walkSteps);
  const [mood, setMood] = useState<Mood | null>(null);
  const [text, setText] = useState<Record<Key, string>>({ seen: "", struggle: "", pray: "" });
  const [addPrayer, setAddPrayer] = useState(true);
  const [shareNudge, setShareNudge] = useState<boolean | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadCircle(id).then((r) => {
      setError(r.error);
      const me = r.circle?.members.find((m) => m.is_me)?.user_id;
      const mine = r.circle?.checkins.find((k) => k.user_id === me);
      if (mine) {
        setMood(mine.mood);
        setText({ seen: mine.seen_god ?? "", struggle: mine.struggle ?? "", pray: mine.pray_for ?? "" });
        setShareNudge(mine.nudge ? true : null);
        setAddPrayer(false);
      }
      setReady(true);
    });
  }, [id]);

  const week = detail?.week ?? summary?.week ?? "";
  const nudge = useMemo(() => actedNudgeThisWeek(walkSteps, week), [walkSteps, week]);
  const name = detail?.name ?? summary?.name ?? "your circle";
  const closes = DAYS[((detail?.checkin_day ?? summary?.checkin_day ?? 0) + 6) % 7];
  const empty = !mood && !text.seen.trim() && !text.struggle.trim() && !text.pray.trim() && !shareNudge;

  const save = async () => {
    setBusy(true);
    setError(null);
    const problem = await saveCheckin(id, {
      mood,
      seen: text.seen,
      struggle: text.struggle,
      pray: text.pray,
      nudge: shareNudge && nudge ? nudge.text : "",
      addPrayer: addPrayer && !!text.pray.trim(),
    });
    setBusy(false);
    if (problem) setError(problem);
    else router.replace(`/circles/${id}`);
  };

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <ScreenTitle title="Weekly check-in" back={<BackButton fallback={`/circles/${id}`} className="p-1 mr-1" />} />
      {!ready ? (
        <ActivityIndicator color={BLUE} style={{ marginTop: 32 }} />
      ) : (
        <ScrollView automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 48, maxWidth: 720, width: "100%", alignSelf: "center" }}
        >
          <Text className={`${KICKER} mb-1`}>{name}</Text>
          <Text accessibilityRole="header" style={serifTitle} className="text-[26px] leading-9 text-gray-900 dark:text-white">
            Your check-in
          </Text>
          <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mt-1 mb-6">
            Only {name} will see this. Share what you&apos;re ready to, and skip what you&apos;re not.
          </Text>

          <Text style={serifTitle} className="text-[18px] leading-6 text-gray-900 dark:text-white mb-3">
            How is it with your soul this week?
          </Text>
          <View className="flex-row flex-wrap mb-7" style={{ gap: 8 }} accessibilityRole="radiogroup">
            {MOODS.map((m) => {
              const on = mood === m.id;
              return (
                <Pressable
                  key={m.id}
                  onPress={() => setMood(on ? null : m.id)}
                  accessibilityRole="radio"
                  aria-checked={on}
                  className={`flex-row items-center rounded-full px-3.5 py-2 border ${on ? "" : "border-[#E3E6EB] dark:border-[#2C3850]"}`}
                  style={on ? { backgroundColor: BLUE, borderColor: BLUE } : undefined}
                >
                  <Ionicons name={m.icon} size={15} color={on ? "#FFFFFF" : "#6B7280"} />
                  <Text className={`text-[14px] font-semibold ml-1.5 ${on ? "text-white" : "text-gray-800 dark:text-gray-100"}`}>{m.line}</Text>
                </Pressable>
              );
            })}
          </View>

          {QUESTIONS.map((q) => (
            <View key={q.key} className="mb-6">
              <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">{q.label}</Text>
              {q.help ? <Text className="text-[13px] text-gray-500 dark:text-gray-400 mt-0.5">{q.help}</Text> : null}
              <View className={`${CARD} p-1.5 mt-2`}>
                <TextInput
                  value={text[q.key]}
                  onChangeText={(v) => setText((t) => ({ ...t, [q.key]: v }))}
                  placeholder={q.placeholder}
                  placeholderTextColor="#9CA3AF"
                  multiline
                  maxLength={q.key === "pray" ? 500 : 1500}
                  textAlignVertical="top"
                  className="rounded-xl bg-white dark:bg-[#263043] px-3.5 py-3 text-[15px] leading-6 text-gray-900 dark:text-white"
                  style={{ minHeight: 84 }}
                  accessibilityLabel={q.label}
                />
              </View>
              {q.key === "pray" && text.pray.trim() ? (
                <View className="flex-row items-center mt-2.5 px-1">
                  <Text className="flex-1 text-[14px] text-gray-700 dark:text-gray-200">Add this to our prayer list</Text>
                  <Switch
                    value={addPrayer}
                    onValueChange={setAddPrayer}
                    trackColor={{ true: BLUE, false: "#D1D5DB" }}
                    {...({ activeThumbColor: "#FFFFFF" } as object)}
                    thumbColor="#FFFFFF"
                    accessibilityLabel="Add this to our prayer list"
                  />
                </View>
              ) : null}
            </View>
          ))}

          {nudge ? (
            <View className={`${CARD} px-4 py-4 mb-6`}>
              <Text className={`${KICKER} mb-1`}>From your week · optional</Text>
              <Text className="text-[15px] leading-6 text-gray-800 dark:text-gray-100">
                You acted on a nudge on {nudge.day}: <Text style={serifTitle}>&ldquo;{nudge.text}&rdquo;</Text>
              </Text>
              <Text className="text-[13px] text-gray-500 dark:text-gray-400 mt-1">
                Share it with your circle? Nudges stay private unless you do.
              </Text>
              <View className="flex-row mt-3" style={{ gap: 8 }}>
                {[
                  { on: true, label: "Share it" },
                  { on: false, label: "Keep it private" },
                ].map((o) => {
                  const picked = shareNudge === o.on || (o.on === false && shareNudge === null);
                  return (
                    <Pressable
                      key={o.label}
                      onPress={() => setShareNudge(o.on)}
                      accessibilityRole="radio"
                      aria-checked={picked}
                      className={`rounded-full px-3.5 py-1.5 ${picked ? "" : "bg-white dark:bg-[#263043]"}`}
                      style={picked ? { backgroundColor: BLUE } : undefined}
                    >
                      <Text className={`text-[13px] font-semibold ${picked ? "text-white" : "text-gray-700 dark:text-gray-200"}`}>{o.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          <Notice text={error} />
          <Pressable
            onPress={save}
            disabled={busy || empty}
            accessibilityRole="button"
            className={`items-center justify-center rounded-xl py-3.5 mt-2 active:opacity-80 ${empty ? "opacity-50" : ""}`}
            style={{ backgroundColor: BLUE }}
          >
            {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-[15px] font-semibold text-white">Share with my circle</Text>}
          </Pressable>
          <Pressable onPress={() => router.back()} accessibilityRole="button" className="items-center py-3.5 active:opacity-60">
            <Text className="text-[15px] font-semibold text-gray-500 dark:text-gray-400">Not this week</Text>
          </Pressable>
          <Text className="text-[12.5px] text-gray-400 dark:text-gray-500 text-center">You can edit yours until {closes} night.</Text>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
