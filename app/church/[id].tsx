import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Fragment, useCallback, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, View } from "react-native";

import { ScreenTitle, SettingRow, SettingsGroup, ToggleRow } from "../../components/account/rows";
import { BackButton } from "../../components/back-button";
import { ChurchLogo, VerifiedBadge } from "../../components/church/church-ui";
import { Avatar, Notice, PersonName, PillButton } from "../../components/friends/ui";
import { BLUE, CARD, KICKER, SEPARATOR, TextAction } from "../../components/grow/ui";
import { SafeAreaView } from "../../components/safe-area-view";
import { serifTitle } from "../../constants/fonts";
import { websiteHost } from "../../lib/church-helpers";
import { joinChurch, leaveChurch, loadChurchPage, refreshMyChurch, setChurchVisible, useMyChurch, type ChurchPage } from "../../lib/churches";
import { refreshSocial, sendFriendRequest, useSocial } from "../../lib/friends";

const ROLE: Record<"youth_leader" | "mentor", string> = { youth_leader: "Youth leader", mentor: "Mentor" };

/** A church's page: who goes there that you might know, who leads there, and your place in it. */
export default function ChurchPageScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const mine = useMyChurch((s) => s.church);
  const signedUp = useSocial((s) => !!s.social?.profile);
  const [page, setPage] = useState<ChurchPage | null | undefined>(undefined);
  const [visible, setVisible] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);

  const load = useCallback(async () => {
    const r = await loadChurchPage(id);
    setError(r.error);
    setPage(r.error ? null : r.data);
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const run = async (key: string, work: () => Promise<string | null>) => {
    setBusy(key);
    setError(null);
    const problem = await work();
    if (!problem) await load();
    setBusy(null);
    setError(problem);
  };

  if (page === undefined) {
    return (
      <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
        <ScreenTitle title="Church" back={<BackButton fallback="/church/find" className="p-1 mr-1" />} />
        <ActivityIndicator color={BLUE} style={{ marginTop: 32 }} />
      </SafeAreaView>
    );
  }
  if (!page) {
    return (
      <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
        <ScreenTitle title="Church" back={<BackButton fallback="/church/find" className="p-1 mr-1" />} />
        <View className="px-6 pt-10 items-center">
          <Text className="text-[15px] text-gray-600 dark:text-gray-300 text-center mb-3">This church page isn&apos;t here anymore.</Text>
          <Notice text={error} />
          <TextAction label="Find my church" onPress={() => router.replace("/church/find")} />
        </View>
      </SafeAreaView>
    );
  }

  const host = websiteHost(page.website);
  const moving = !page.is_mine && mine && mine.id !== page.id ? mine.name : null;

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <ScreenTitle title="Church page" back={<BackButton fallback="/church/find" className="p-1 mr-1" />} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 48, maxWidth: 720, width: "100%", alignSelf: "center" }}>
        <View className="items-center mb-6">
          <ChurchLogo church={page} size={72} />
          <Text accessibilityRole="header" style={serifTitle} className="text-[26px] leading-9 text-gray-900 dark:text-white mt-3 text-center">
            {page.name}
          </Text>
          <Text className="text-[14px] text-gray-500 dark:text-gray-400 mt-0.5 text-center">
            {[page.address, `${page.members} ${page.members === 1 ? "member" : "members"}`].filter(Boolean).join(" · ")}
          </Text>
          <View className="flex-row items-center mt-2" style={{ gap: 6 }}>
            {page.verified ? <VerifiedBadge size={15} /> : <Ionicons name="ellipse-outline" size={13} color="#9CA3AF" />}
            <Text className={`text-[13px] font-semibold ${page.verified ? "text-brand-blue dark:text-blue-300" : "text-gray-500 dark:text-gray-400"}`}>
              {page.verified ? "Verified by church staff" : "Not claimed by staff yet"}
            </Text>
          </View>
        </View>

        {!signedUp ? (
          <View className={`${CARD} px-4 py-4 mb-7`}>
            <Text className="text-[14px] leading-5 text-gray-600 dark:text-gray-300 mb-2">
              Pick a username first. It&apos;s how people at your church find you.
            </Text>
            <TextAction label="Pick a username" onPress={() => router.push("/friends/username")} />
          </View>
        ) : page.is_mine ? (
          <SettingsGroup
            label="My church"
            note="Other members can find you and send a friend request. Turn it off and you're connected, but no one sees you here."
          >
            <ToggleRow
              label="Show me on this page"
              value={!!page.visible}
              busy={busy === "visible"}
              onChange={(on) => run("visible", () => setChurchVisible(on))}
            />
          </SettingsGroup>
        ) : (
          <View className={`${CARD} px-4 pt-4 pb-3 mb-7`}>
            <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">Is this your church?</Text>
            <Text className="text-[13px] leading-5 text-gray-500 dark:text-gray-400 mt-0.5">
              {moving ? `This takes the place of ${moving}. ` : ""}You can only have one church at a time.
            </Text>
            <View className="-mx-4 mt-1">
              <ToggleRow label="Show me on this page" sub="So other members can find you" value={visible} onChange={setVisible} />
            </View>
            <Pressable
              onPress={() => run("join", () => joinChurch(page.id, visible))}
              disabled={!!busy}
              accessibilityRole="button"
              className="items-center justify-center rounded-xl py-3 mt-1 active:opacity-80"
              style={{ backgroundColor: BLUE }}
            >
              {busy === "join" ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-[15px] font-semibold text-white">This is my church</Text>}
            </Pressable>
          </View>
        )}
        <Notice text={error} />

        {host ? (
          <SettingsGroup>
            <SettingRow label="Website" value={host} onPress={() => void Linking.openURL(page.website!.startsWith("http") ? page.website! : `https://${page.website}`)} />
          </SettingsGroup>
        ) : null}

        {page.is_mine && page.people.length > 0 ? (
          <View className="mb-7">
            <View className="flex-row items-baseline justify-between mb-2 px-1">
              <Text className={KICKER}>People you might know</Text>
              <Text className="text-[12.5px] text-gray-500 dark:text-gray-400">{page.people.length} showing</Text>
            </View>
            <View className={`${CARD} overflow-hidden`}>
              {page.people.map((p, i) => (
                <Fragment key={p.user_id}>
                  {i > 0 && <View className={`${SEPARATOR} ml-[68px]`} />}
                  <Pressable
                    onPress={() => router.push({ pathname: "/friends/[id]", params: { id: p.user_id } })}
                    accessibilityRole="button"
                    className="flex-row items-center px-4 py-2.5 active:opacity-70"
                  >
                    <Avatar person={p} size={40} />
                    <PersonName
                      person={p}
                      sub={p.relation === "friend" ? "Friends" : p.mutual > 0 ? `${p.mutual} mutual ${p.mutual === 1 ? "friend" : "friends"}` : undefined}
                    />
                    {p.relation === "friend" ? null : p.relation === "sent" ? (
                      <Text className="text-[13px] text-gray-500 dark:text-gray-400">Requested</Text>
                    ) : p.relation === "received" ? (
                      <PillButton label="Answer" onPress={() => router.push("/friends")} />
                    ) : (
                      <PillButton
                        label="Add"
                        primary
                        busy={busy === p.user_id}
                        accessibilityLabel={`Add ${p.display_name || p.username} as a friend`}
                        onPress={() =>
                          run(p.user_id, async () => {
                            const problem = await sendFriendRequest(p.user_id);
                            if (!problem) void refreshSocial();
                            return problem;
                          })
                        }
                      />
                    )}
                  </Pressable>
                </Fragment>
              ))}
            </View>
          </View>
        ) : null}

        {page.leaders.length > 0 ? (
          <View className="mb-7">
            <Text className={`${KICKER} mb-2 px-1`}>Youth leaders and mentors</Text>
            <View className={`${CARD} overflow-hidden`}>
              {page.leaders.map((l, i) => (
                <Fragment key={l.user_id}>
                  {i > 0 && <View className={`${SEPARATOR} ml-[68px]`} />}
                  <View className="flex-row items-center px-4 py-2.5">
                    <Avatar person={l} size={40} />
                    <PersonName person={{ username: l.username, display_name: l.display_name }} sub={`${ROLE[l.role]}${l.label ? ` · ${l.label}` : ""}`} />
                  </View>
                </Fragment>
              ))}
            </View>
            <Text className="text-[12.5px] leading-[18px] text-gray-500 dark:text-gray-400 mt-2 px-1">
              Church staff mark who leads here. Only they can start a circle with students or mentees outside their own age group.
            </Text>
          </View>
        ) : null}

        {signedUp ? (
          <SettingsGroup label="Church staff">
            {page.staff ? (
              <SettingRow label="Staff tools" sub="Logo, leaders and duplicate pages" onPress={() => router.push({ pathname: "/church/staff", params: { id: page.id } })} />
            ) : (
              <SettingRow
                label={page.claim === "sent" ? "Enter your code" : page.claim === "review" ? "We're checking your request" : page.verified ? "Work here too?" : "Work here? Claim this church"}
                sub={page.claim === "review" ? "We'll email you when it's done" : page.verified ? "Confirm with your church email to help run this page" : "Confirm with your church email and the page gets the blue check"}
                onPress={page.claim === "review" ? undefined : () => router.push({ pathname: "/church/staff", params: { id: page.id } })}
              />
            )}
          </SettingsGroup>
        ) : null}

        {page.is_mine ? (
          confirmLeave ? (
            <View className={`${CARD} px-4 py-4`}>
              <Text className="text-[15px] text-gray-800 dark:text-gray-100 mb-3">
                Leave {page.name}? You won&apos;t show on its page anymore{mine?.leader ? ", and staff would need to mark you as a leader again" : ""}.
              </Text>
              <View className="flex-row" style={{ gap: 8 }}>
                <PillButton
                  label="Leave"
                  busy={busy === "leave"}
                  onPress={() =>
                    run("leave", async () => {
                      const problem = await leaveChurch();
                      if (!problem) {
                        setConfirmLeave(false);
                        await refreshMyChurch();
                      }
                      return problem;
                    })
                  }
                />
                <PillButton label="Cancel" onPress={() => setConfirmLeave(false)} />
              </View>
            </View>
          ) : (
            <SettingsGroup>
              <SettingRow label="Leave this church" tone="danger" onPress={() => setConfirmLeave(true)} />
            </SettingsGroup>
          )
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
