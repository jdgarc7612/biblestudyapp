import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { Fragment, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { ScreenTitle } from "../../components/account/rows";
import { BackButton } from "../../components/back-button";
import { CommitmentList } from "../../components/circles/circle-card";
import { Avatar, Notice } from "../../components/friends/ui";
import { BLUE, CARD, KICKER, SEPARATOR, TextAction } from "../../components/grow/ui";
import { SafeAreaView } from "../../components/safe-area-view";
import { DAYS, LED_LIMIT, PEER_LIMIT } from "../../lib/circle-helpers";
import { inviteToCircle, startCircle } from "../../lib/circles";
import { loadChurchPage, refreshMyChurch, useMyChurch, type ChurchPerson } from "../../lib/churches";
import { useSocial } from "../../lib/friends";
import type { Person } from "../../lib/together";

/** One empty list, so the friends selector returns the same value while friends load. */
const NO_FRIENDS: never[] = [];

const FIELD = "rounded-xl bg-white dark:bg-[#263043] px-3.5 py-3 text-[15px] text-gray-900 dark:text-white";

/** Start a circle: a name, what kind, who's in it and the day check-ins open. */
export default function StartCircleScreen() {
  const router = useRouter();
  const friends = useSocial((s) => s.social?.friends ?? NO_FRIENDS);
  const church = useMyChurch((s) => s.church);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"peer" | "led">("peer");
  const [day, setDay] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [churchPeople, setChurchPeople] = useState<ChurchPerson[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void refreshMyChurch();
  }, []);
  useEffect(() => {
    if (kind !== "led" || !church?.id) return;
    void loadChurchPage(church.id).then((r) => setChurchPeople(r.data?.people ?? []));
  }, [kind, church?.id]);

  const canLead = !!church?.can_lead;
  const limit = (kind === "led" ? LED_LIMIT : PEER_LIMIT) - 1;
  const people: Person[] = useMemo(() => {
    if (kind === "peer") return friends;
    const seen = new Set<string>();
    return [...churchPeople, ...friends].filter((p) => (seen.has(p.user_id) ? false : (seen.add(p.user_id), true)));
  }, [kind, friends, churchPeople]);

  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= limit ? p : [...p, id]));

  const switchKind = (k: "peer" | "led") => {
    setKind(k);
    setPicked([]);
  };

  const send = async () => {
    setBusy(true);
    setError(null);
    const r = await startCircle(name, kind, day);
    if (r.error) {
      setBusy(false);
      setError(r.error);
      return;
    }
    const id = r.data as string;
    let skipped = 0;
    if (picked.length > 0) {
      const sent = await inviteToCircle(id, picked);
      skipped = sent.error ? picked.length : picked.length - (sent.data ?? 0);
    }
    setBusy(false);
    router.replace({ pathname: "/circles/[id]", params: { id, ...(skipped > 0 ? { skipped: String(skipped) } : {}) } });
  };

  const needsBirthday = !!error && /birthday/i.test(error);

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <ScreenTitle title="Start a circle" back={<BackButton fallback="/circles" className="p-1 mr-1" />} />
      <ScrollView automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 48, maxWidth: 720, width: "100%", alignSelf: "center" }}
      >
        <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mb-6">
          A circle is a few friends who check in honestly once a week and pray for each other by name. It&apos;s modeled on the
          small bands John Wesley started, built for the people who actually know you.
        </Text>

        <Text className={`${KICKER} mb-2 px-1`}>Name</Text>
        <View className={`${CARD} p-1.5 mb-7`}>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Thursday guys"
            placeholderTextColor="#9CA3AF"
            maxLength={40}
            className={FIELD}
            accessibilityLabel="Circle name"
          />
        </View>

        {canLead ? (
          <>
            <Text className={`${KICKER} mb-2 px-1`}>Circle type</Text>
            <View className={`${CARD} overflow-hidden mb-7`}>
              {(
                [
                  { id: "peer", title: "Friends my age", line: "Everyone in it is 18 or older, or everyone is under 18." },
                  {
                    id: "led",
                    title: church?.leader === "mentor" ? "Mentor circle" : "Youth group circle",
                    line: `For people at ${church?.name ?? "your church"}. You lead it, and anyone under 18 joins with a parent's OK.`,
                  },
                ] as const
              ).map((o, i) => (
                <Fragment key={o.id}>
                  {i > 0 && <View className={`${SEPARATOR} ml-4`} />}
                  <Pressable
                    onPress={() => switchKind(o.id)}
                    accessibilityRole="radio"
                    aria-checked={kind === o.id}
                    className="flex-row items-start px-4 py-3 active:opacity-70"
                  >
                    <Ionicons
                      name={kind === o.id ? "radio-button-on" : "radio-button-off"}
                      size={20}
                      color={kind === o.id ? BLUE : "#9CA3AF"}
                      style={{ marginTop: 1, marginRight: 10 }}
                    />
                    <View className="flex-1">
                      <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">{o.title}</Text>
                      <Text className="text-[12.5px] leading-[18px] text-gray-500 dark:text-gray-400 mt-0.5">{o.line}</Text>
                    </View>
                  </Pressable>
                </Fragment>
              ))}
            </View>
          </>
        ) : null}

        <View className="flex-row items-baseline justify-between mb-2 px-1">
          <Text className={KICKER}>Who&apos;s in it</Text>
          <Text className="text-[12.5px] text-gray-500 dark:text-gray-400">
            {picked.length} of {limit} picked
          </Text>
        </View>
        {people.length === 0 ? (
          <View className={`${CARD} px-4 py-4 mb-2`}>
            <Text className="text-[14px] leading-5 text-gray-600 dark:text-gray-300">
              {kind === "led"
                ? "No one from your church shows on its page yet. You can start the circle now and invite people later."
                : "Add a friend first, then invite them here. You can also start the circle now and invite people later."}
            </Text>
            {kind === "peer" ? (
              <View className="mt-2 self-start">
                <TextAction label="Find friends" onPress={() => router.push("/friends")} />
              </View>
            ) : null}
          </View>
        ) : (
          <View className={`${CARD} overflow-hidden mb-2`}>
            {people.map((p, i) => {
              const on = picked.includes(p.user_id);
              const full = !on && picked.length >= limit;
              return (
                <Fragment key={p.user_id}>
                  {i > 0 && <View className={`${SEPARATOR} ml-[58px]`} />}
                  <Pressable
                    onPress={() => toggle(p.user_id)}
                    disabled={full}
                    accessibilityRole="checkbox"
                    aria-checked={on}
                    accessibilityLabel={p.display_name || `@${p.username}`}
                    className={`flex-row items-center px-4 py-2.5 active:opacity-70 ${full ? "opacity-50" : ""}`}
                  >
                    <Avatar person={p} size={30} />
                    <View className="flex-1 ml-3">
                      <Text className="text-[15px] font-semibold text-gray-900 dark:text-white" numberOfLines={1}>
                        {p.display_name || `@${p.username}`}
                      </Text>
                      {p.display_name ? (
                        <Text className="text-[12.5px] text-gray-500 dark:text-gray-400" numberOfLines={1}>
                          @{p.username}
                        </Text>
                      ) : null}
                    </View>
                    <Ionicons name={on ? "checkmark-circle" : "ellipse-outline"} size={22} color={on ? BLUE : "#C4C9D1"} />
                  </Pressable>
                </Fragment>
              );
            })}
          </View>
        )}
        <Text className="text-[12.5px] leading-[18px] text-gray-500 dark:text-gray-400 mb-7 px-1">
          {kind === "led"
            ? "Each person gets an invite and joins when they agree to the commitments below. Anyone under 18 needs a parent or guardian's OK."
            : "Only friends can be added. Each one gets an invite and joins when they agree to the commitments below. Circles stay in one age group, so friends in another one won't get the invite."}
        </Text>

        <Text className={`${KICKER} mb-2 px-1`}>Check-in day</Text>
        <View className="flex-row mb-2" style={{ gap: 6 }} accessibilityRole="radiogroup">
          {DAYS.map((d, i) => {
            const on = day === i;
            return (
              <Pressable
                key={d}
                onPress={() => setDay(i)}
                accessibilityRole="radio"
                aria-checked={on}
                accessibilityLabel={d}
                className={`flex-1 items-center rounded-xl py-2.5 border ${on ? "" : "border-[#E3E6EB] dark:border-[#2C3850]"}`}
                style={on ? { backgroundColor: BLUE, borderColor: BLUE } : undefined}
              >
                <Text className={`text-[13px] font-semibold ${on ? "text-white" : "text-gray-800 dark:text-gray-100"}`}>{d.slice(0, 3)}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text className="text-[12.5px] leading-[18px] text-gray-500 dark:text-gray-400 mb-7 px-1">
          The check-in opens that morning and stays open for the week.
        </Text>

        <Text className={`${KICKER} mb-2 px-1`}>Our commitments</Text>
        <CommitmentList />

        <Notice text={error} />
        {needsBirthday ? (
          <View className="mt-2 self-start">
            <TextAction label="Open Account" onPress={() => router.push("/account")} />
          </View>
        ) : null}

        <Pressable
          onPress={send}
          disabled={busy || name.trim().length === 0}
          accessibilityRole="button"
          className={`items-center justify-center rounded-xl py-3.5 mt-5 active:opacity-80 ${name.trim().length === 0 ? "opacity-50" : ""}`}
          style={{ backgroundColor: BLUE }}
        >
          {busy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text className="text-[15px] font-semibold text-white">{picked.length > 0 ? "Send invites" : "Start the circle"}</Text>
          )}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
