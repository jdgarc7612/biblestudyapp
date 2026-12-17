import Ionicons from "@expo/vector-icons/Ionicons";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";

import { CommitmentList } from "../components/circles/circle-card";
import { Notice } from "../components/friends/ui";
import { BLUE, CARD, KICKER } from "../components/grow/ui";
import { SafeAreaView } from "../components/safe-area-view";
import { serifTitle } from "../constants/fonts";
import { DAYS } from "../lib/circle-helpers";
import { answerParentConsent, parentConsentInfo, type ParentConsentInfo } from "../lib/circles";

/**
 * The page a parent or guardian opens from the email when someone under 18 asks to join a circle.
 * No sign-in: the private link is the key, and it works once.
 */
export default function ParentOkScreen() {
  const { t } = useLocalSearchParams<{ t?: string }>();
  const [info, setInfo] = useState<ParentConsentInfo | null | undefined>(undefined);
  const [busy, setBusy] = useState<null | "yes" | "no">(null);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<"approved" | "declined" | "closed" | null>(null);

  useEffect(() => {
    if (!t) return setInfo(null);
    void parentConsentInfo(t).then((r) => {
      setInfo(r.error ? null : r.data);
      setError(r.error);
    });
  }, [t]);

  const decide = async (ok: boolean) => {
    if (!t) return;
    setBusy(ok ? "yes" : "no");
    setError(null);
    const r = await answerParentConsent(t, ok);
    setBusy(null);
    if (r.error) setError(r.error);
    else setAnswer(r.data);
  };

  const status = answer ?? info?.status;
  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 32, paddingBottom: 48, maxWidth: 560, width: "100%", alignSelf: "center" }}>
        <Text className={`${KICKER} mb-1`}>Omeora · Bible study with friends</Text>
        {info === undefined ? (
          <ActivityIndicator color={BLUE} style={{ marginTop: 32 }} />
        ) : !info ? (
          <>
            <Text accessibilityRole="header" style={serifTitle} className="text-[28px] leading-9 text-gray-900 dark:text-white mb-2">
              This link doesn&apos;t work
            </Text>
            <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300">
              It may have been opened already or copied wrong. Your child can send a new one from the circle in Omeora.
            </Text>
            <Notice text={error} />
          </>
        ) : status === "approved" || status === "declined" || status === "expired" || status === "closed" ? (
          <>
            <View className="w-12 h-12 rounded-full items-center justify-center mt-2 mb-4" style={{ backgroundColor: `${BLUE}1A` }}>
              <Ionicons name={status === "approved" ? "checkmark" : status === "declined" ? "close" : "time-outline"} size={24} color={BLUE} />
            </View>
            <Text accessibilityRole="header" style={serifTitle} className="text-[28px] leading-9 text-gray-900 dark:text-white mb-2">
              {status === "approved" ? "Thanks, you said OK" : status === "declined" ? "Thanks, you said no" : "This request has closed"}
            </Text>
            <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300">
              {status === "approved"
                ? `${info.child} is now in ${info.circle}. If that changes, they can leave the circle any time from the app.`
                : status === "declined"
                  ? `${info.child} won't join ${info.circle}. They aren't told anything beyond that.`
                  : `It was already answered or it ran out after two weeks. ${info.child} can send a new one from the app.`}
            </Text>
          </>
        ) : (
          <>
            <Text accessibilityRole="header" style={serifTitle} className="text-[28px] leading-9 text-gray-900 dark:text-white mb-3">
              {info.child} would like to join a circle
            </Text>
            <Text className="text-[15px] leading-6 text-gray-700 dark:text-gray-200 mb-6">
              A circle is a small group in Omeora, a Bible study app, who check in once a week and pray for each other. Because{" "}
              {info.child} is under 18, they need your OK first.
            </Text>

            <View className={`${CARD} px-4 py-4 mb-6`}>
              <Text style={serifTitle} className="text-[20px] leading-7 text-gray-900 dark:text-white">{info.circle}</Text>
              <Text className="text-[14px] leading-5 text-gray-600 dark:text-gray-300 mt-1">
                {info.kind === "led" && info.leader
                  ? `Led by ${info.leader}${info.church ? `, a leader ${info.church} has verified in Omeora` : ""}.`
                  : "A circle of friends their own age."}
                {` Check-ins open ${DAYS[info.checkin_day]}s.`}
              </Text>
              {info.people && info.people.length > 0 ? (
                <Text className="text-[14px] leading-5 text-gray-600 dark:text-gray-300 mt-2">
                  <Text className="font-semibold text-gray-800 dark:text-gray-100">In it: </Text>
                  {info.people.join(", ")}
                </Text>
              ) : null}
            </View>

            <Text className={`${KICKER} mb-2 px-1`}>What they&apos;d agree to</Text>
            <CommitmentList />
            <Text className="text-[13px] leading-5 text-gray-500 dark:text-gray-400 mt-3 mb-6 px-1">
              You won&apos;t see what anyone shares. People can report anything that worries them, and
              the Omeora team reads every report.
            </Text>

            <Notice text={error} />
            <Pressable
              onPress={() => decide(true)}
              disabled={!!busy}
              accessibilityRole="button"
              className="items-center justify-center rounded-xl py-3.5 mt-2 active:opacity-80"
              style={{ backgroundColor: BLUE }}
            >
              {busy === "yes" ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-[15px] font-semibold text-white">Say OK</Text>}
            </Pressable>
            <Pressable onPress={() => decide(false)} disabled={!!busy} accessibilityRole="button" className="items-center py-3.5 active:opacity-60">
              {busy === "no" ? <ActivityIndicator color={BLUE} /> : <Text className="text-[15px] font-semibold text-gray-500 dark:text-gray-400">No thanks</Text>}
            </Pressable>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
