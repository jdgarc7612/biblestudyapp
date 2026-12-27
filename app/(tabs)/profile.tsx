import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeAreaView } from "../../components/safe-area-view";

import { AppearancePicker } from "../../components/appearance-picker";
import { ChurchName } from "../../components/church/church-ui";
import { CircleCard } from "../../components/circles/circle-card";
import { JourneyCard } from "../../components/friends/journey-card";
import { ActivityRow } from "../../components/friends/shared-activity";
import { MyAvatar } from "../../components/friends/my-avatar";
import { CARD, GrowList, GrowRow } from "../../components/grow/ui";
import { TranslationSheet } from "../../components/read/translation-picker";
import { useAccount } from "../../lib/auth/account";
import { useBetaGate } from "../../lib/auth/beta-gate";
import { TRANSLATIONS } from "../../lib/bible";
import { localDateString } from "../../lib/date";
import { loadPerson, pendingCount, useSocial, type PersonProfile } from "../../lib/friends";
import { journeyCounts, liveStreak } from "../../lib/journey";
import { isAccountsConfigured } from "../../lib/supabase";
import { getSyncStatus, onSyncStatus, SyncStatus } from "../../lib/sync";
import { useAppStore } from "../../store/useAppStore";
import { BackButton } from "../../components/back-button";
import { useBadges } from "../../hooks/use-badges";
import { refreshMyAccount, useMyAccount } from "../../lib/account-profile";
import { refreshMyChurch, useMyChurch } from "../../lib/churches";
import { refreshCircles, useCircles } from "../../lib/circles";
import { shareText, webAppUrl } from "../../lib/share";
import { serifTitle } from "../../constants/fonts";


const SYNC_LABEL: Record<SyncStatus, string> = {
  off: "Saved to your account",
  syncing: "Syncing…",
  synced: "Synced to your account",
  error: "Couldn't sync just now. We'll try again.",
};

function useSyncStatus() {
  const [status, setStatus] = useState<SyncStatus>(getSyncStatus());
  useEffect(() => onSyncStatus(setStatus), []);
  return status;
}

function SectionLabel({ children }: { children: string }) {
  return (
    <Text className="text-[11px] font-bold uppercase tracking-wider text-brand-earth mb-2 px-0.5">{children}</Text>
  );
}

function SettingsRow({
  icon,
  label,
  value,
  onPress,
  danger,
  busy,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  onPress: () => void;
  danger?: boolean;
  busy?: boolean;
}) {
  const color = danger ? "#DC2626" : "#4A6FA5";
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      className="flex-row items-center px-4 py-3.5 active:opacity-70"
    >
      <Ionicons name={icon} size={18} color={color} />
      <Text
        className={`flex-1 text-base ml-3 ${danger ? "text-red-600 dark:text-red-400" : "text-gray-900 dark:text-white"}`}
      >
        {label}
      </Text>
      {busy ? (
        <ActivityIndicator size="small" color={color} />
      ) : (
        <>
          {value ? <Text className="text-sm text-gray-400 dark:text-gray-400 mr-1">{value}</Text> : null}
          {!danger && <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />}
        </>
      )}
    </Pressable>
  );
}

function Divider() {
  return <View className="h-px bg-gray-100 dark:bg-gray-700/60 ml-11" />;
}

export default function ProfileScreen() {
  const router = useRouter();
  const user = useAccount((s) => s.user);
  const isTestOrganizer = useBetaGate((s) => !!user && s.status?.isAdmin === true);
  const syncStatus = useSyncStatus();
  const translation = useAppStore((state) => state.translation);
  const setDisplayName = useAppStore((state) => state.setDisplayName);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [translationOpen, setTranslationOpen] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const account = useMyAccount((s) => s.account);
  const church = useMyChurch((s) => s.church);
  const circles = useCircles((s) => s.circles);
  const tabBar = useAppStore((s) => s.tabBar);
  const displayName = useAppStore((state) => state.displayName);
  const tokenBalance = useAppStore((state) => state.tokenBalance);
  const currentReadStreak = useAppStore((state) => state.currentReadStreak);
  const longestReadStreak = useAppStore((state) => state.longestReadStreak);
  const currentMemoryStreak = useAppStore((state) => state.currentMemoryStreak);
  const longestMemoryStreak = useAppStore((state) => state.longestMemoryStreak);
  const lastReadDate = useAppStore((state) => state.lastReadDate);
  const lastMemoryDate = useAppStore((state) => state.lastMemoryCompletionDate);
  const memoryDeck = useAppStore((state) => state.memoryDeck);
  const planProgress = useAppStore((state) => state.planProgress);
  const studyEntries = useAppStore((state) => state.studyEntries);
  const prayerRequests = useAppStore((state) => state.prayerRequests);
  const myProfile = useSocial((s) => s.social?.profile);
  const friendCount = useSocial((s) => s.social?.friends.length ?? 0);
  const waiting = useSocial((s) => pendingCount(s.social));
  const [shared, setShared] = useState<PersonProfile | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const today = localDateString();
  const journey = journeyCounts(
    { memoryDeck, planProgress, studyEntries, prayerRequests, currentReadStreak, lastReadDate },
    today
  );
  const memoryStreak = liveStreak(currentMemoryStreak, lastMemoryDate, today);
  const streaks = [
    { kind: "read" as const, current: journey.readStreak, best: longestReadStreak },
    { kind: "memory" as const, current: memoryStreak, best: longestMemoryStreak },
  ];
  const badges = useBadges();

  // What friends see of you: your own recent shared activity, read back from your profile.
  const sharing = !!myProfile?.share_activity;
  useFocusEffect(
    useCallback(() => {
      if (!user || !sharing) {
        setShared(null);
        return;
      }
      let live = true;
      void loadPerson(user.id).then((r) => {
        if (live && r.error === null) setShared(r.data);
      });
      return () => {
        live = false;
      };
    }, [user, sharing])
  );

  const translationName = TRANSLATIONS.find((t) => t.id === translation)?.name ?? translation;

  const startEditingName = () => {
    setDraftName(displayName === "You" ? "" : displayName);
    setEditingName(true);
  };
  const saveName = () => {
    const name = draftName.trim().slice(0, 40);
    if (name) setDisplayName(name);
    setEditingName(false);
  };
  // Your circle, church and About line come from the account, so look again each visit.
  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      void refreshMyAccount();
      void refreshMyChurch();
      void refreshCircles();
    }, [user])
  );
  const circle = (circles ?? []).find((c) => c.status !== "invited") ?? (circles ?? [])[0] ?? null;
  const joinedOn = user?.createdAt ? new Date(user.createdAt) : null;
  const joined =
    joinedOn && !Number.isNaN(joinedOn.getTime())
      ? `joined ${joinedOn.toLocaleDateString("en-US", { month: "short", year: "numeric" })}`
      : null;
  const shareProfile = async () => {
    if (!myProfile) return;
    const r = await shareText(`Add me as a friend on Omeora, a Bible app: @${myProfile.username}\n${webAppUrl("/friends")}`);
    setShareNote(r === "copied" ? "Copied. Paste it in a text to a friend." : null);
  };
  const tabNames: Record<string, string> = { read: "Read", study: "Grow", ai: "Ask Ora", circles: "Circles" };

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <ScrollView automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 16, paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
      >
        <BackButton onlyAfterLink className="self-start -ml-1 mb-3" />
        <View className="flex-row items-center mb-6">
          <View className="mr-4">
            {myProfile ? (
              <MyAvatar profile={myProfile} size={60} onError={setPhotoError} />
            ) : (
              <View className="w-[60px] h-[60px] rounded-full bg-brand-blue/10 items-center justify-center">
                <Ionicons name="person" size={26} color="#4A6FA5" />
              </View>
            )}
          </View>
          <View className="flex-1">
            {editingName ? (
              <TextInput
                value={draftName}
                onChangeText={setDraftName}
                onSubmitEditing={saveName}
                onBlur={saveName}
                autoFocus
                placeholder="Your first name"
                placeholderTextColor="#9CA3AF"
                maxLength={40}
                returnKeyType="done"
                style={serifTitle}
                className="text-[30px] text-gray-900 dark:text-white border-b border-brand-blue py-0.5"
              />
            ) : (
              <Pressable
                onPress={startEditingName}
                accessibilityRole="button"
                accessibilityLabel="Edit your name"
                className="flex-row items-center active:opacity-70"
                style={{ gap: 6 }}
              >
                <Text style={serifTitle} className="text-[30px] leading-10 text-gray-900 dark:text-white shrink" numberOfLines={1}>
                  {displayName}
                </Text>
                <Ionicons name="pencil" size={14} color="#9CA3AF" />
              </Pressable>
            )}
            <Text className="text-sm text-gray-400 dark:text-gray-400" numberOfLines={1}>
              {myProfile ? `@${myProfile.username}` : user ? "Signed in" : "Guest · saved on this device only"}
              {myProfile && joined ? ` · ${joined}` : ""}
            </Text>
            {church ? (
              <Pressable
                onPress={() => router.push(`/church/${church.id}`)}
                accessibilityRole="link"
                className="flex-row items-center mt-1 self-start active:opacity-70"
                style={{ gap: 5 }}
              >
                <Ionicons name="business-outline" size={13} color="#8A6A44" />
                <ChurchName church={church} className="text-[13px] font-medium text-[#8A6A44] dark:text-[#D6B68E] flex-shrink" />
              </Pressable>
            ) : null}
          </View>
        </View>
        {account?.bio ? (
          <Text className="text-[15px] leading-[22px] text-gray-700 dark:text-gray-300 -mt-2 mb-4">{account.bio}</Text>
        ) : null}
        {user ? (
          <View className="flex-row mb-6" style={{ gap: 10 }}>
            <Pressable
              onPress={() => router.push("/account")}
              accessibilityRole="button"
              className="flex-1 items-center justify-center rounded-xl py-2.5 bg-[#F4F5F7] dark:bg-[#1C2433] active:opacity-70"
            >
              <Text className="text-[14px] font-semibold text-gray-900 dark:text-white">Edit profile</Text>
            </Pressable>
            {myProfile ? (
              <Pressable
                onPress={() => void shareProfile()}
                accessibilityRole="button"
                className="flex-1 items-center justify-center rounded-xl py-2.5 bg-[#F4F5F7] dark:bg-[#1C2433] active:opacity-70"
              >
                <Text className="text-[14px] font-semibold text-gray-900 dark:text-white">Share profile</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {shareNote ? <Text className="text-[13px] text-gray-500 dark:text-gray-400 -mt-4 mb-4">{shareNote}</Text> : null}

        {circle ? (
          <CircleCard
            circle={circle}
            link={
              (circles ?? []).length > 1
                ? { label: "All circles", onPress: () => router.push("/circles") }
                : { label: "Start another", onPress: () => router.push("/circles/start") }
            }
          />
        ) : myProfile ? (
          <GrowList label="Circles">
            <GrowRow
              icon="people-circle-outline"
              color="rose"
              title="Start a circle"
              sub="A few friends who check in each week and pray for each other"
              onPress={() => router.push("/circles")}
            />
          </GrowList>
        ) : null}

        {photoError ? (
          <Text className="text-[13px] text-red-600 dark:text-red-400 -mt-3 mb-4" accessibilityLiveRegion="polite">
            {photoError}
          </Text>
        ) : null}
        <Text className="text-[11px] font-bold uppercase tracking-wider text-brand-earth mb-2 px-0.5">Your journey</Text>
        <JourneyCard
          counts={[
            { value: journey.verses, label: "memory verses" },
            { value: journey.studies, label: "studies finished" },
            { value: journey.answered, label: "prayers answered", onlyYou: true },
          ]}
          streaks={streaks}
          badges={badges}
          onSeeAll={() => router.push("/badges")}
        />

        {myProfile &&
          (sharing ? (
            <GrowList label="Shared with friends" action="Friends" onAction={() => router.push("/friends")}>
              {(shared?.activity ?? []).length === 0 ? (
                <GrowRow
                  icon="people-outline"
                  title="Nothing shared lately"
                  sub="Your highlights, study days and memory verses show here"
                />
              ) : (
                (shared?.activity ?? []).slice(0, 3).map((a) => <ActivityRow key={`${a.kind}-${a.ref}`} item={a} />)
              )}
            </GrowList>
          ) : (
            <GrowList label="Shared with friends">
              <GrowRow
                icon="eye-off-outline"
                title="You're not sharing yet"
                sub="Turn it on in Friends. Notes and prayers stay private."
                onPress={() => router.push("/friends")}
              />
            </GrowList>
          ))}

        <GrowList label={myProfile ? undefined : "Friends and rewards"}>
          {isAccountsConfigured ? (
            <GrowRow
              icon="people-outline"
              title="Friends"
              sub={
                !user
                  ? "Sign in to study with friends"
                  : !myProfile
                    ? "Choose a username so friends can find you"
                    : `${friendCount === 1 ? "1 friend" : `${friendCount} friends`}${waiting ? ` · ${waiting} waiting` : ""}`
              }
              onPress={() => router.push("/friends")}
            />
          ) : null}
          <GrowRow
            icon="gift-outline"
            title="Rewards Shop"
            sub={`${tokenBalance} tokens`}
            onPress={() => router.push("/shop")}
          />
        </GrowList>

        <View className="mt-2">
          <SectionLabel>Settings</SectionLabel>
          <View className={`${CARD} mb-6`}>
            {user ? (
              <>
                <SettingsRow icon="person-circle-outline" label="Account and privacy" onPress={() => router.push("/account")} />
                <Divider />
              </>
            ) : null}
            <SettingsRow
              icon="book-outline"
              label="Translation"
              value={translationName}
              onPress={() => setTranslationOpen(true)}
            />
            <Divider />
            <SettingsRow icon="notifications-outline" label="Reminders" onPress={() => router.push("/reminders")} />
            <Divider />
            <View className="px-4 pt-3.5 pb-4">
              <View className="flex-row items-center mb-3">
                <Ionicons name="contrast-outline" size={18} color="#4A6FA5" />
                <Text className="flex-1 text-base ml-3 text-gray-900 dark:text-white">Appearance</Text>
              </View>
              <AppearancePicker />
            </View>
            <Divider />
            <SettingsRow
              icon="apps-outline"
              label="Tab bar"
              value={tabBar.map((t) => tabNames[t]).join(", ")}
              onPress={() => router.push("/tab-bar")}
            />
          </View>

          {isTestOrganizer && (
            <>
              <SectionLabel>Private test</SectionLabel>
              <View className={`${CARD} mb-6`}>
                <SettingsRow
                  icon="people-outline"
                  label="Invite testers"
                  onPress={() => router.push("/invite-testers")}
                />
                <Divider />
                <SettingsRow
                  icon="pulse-outline"
                  label="Testers"
                  value="Who's using it"
                  onPress={() => router.push("/testers")}
                />
              </View>
            </>
          )}

          <SectionLabel>Help and feedback</SectionLabel>
          <View className={`${CARD} mb-6`}>
            <SettingsRow icon="newspaper-outline" label="What's new" onPress={() => router.push("/whats-new")} />
            <Divider />
            <SettingsRow
              icon="chatbubble-ellipses-outline"
              label="Send feedback"
              onPress={() => router.push("/feedback")}
            />
            <Divider />
            <SettingsRow icon="shield-checkmark-outline" label="Privacy Policy" onPress={() => router.push("/privacy")} />
            <Divider />
            <SettingsRow icon="document-text-outline" label="Terms of Use" onPress={() => router.push("/terms")} />
          </View>

          <SectionLabel>Account</SectionLabel>
          {user ? (
            <>
              <View className={CARD}>
                {user.email ? (
                  <>
                    <View className="flex-row items-center px-4 py-3.5">
                      <Ionicons name="mail-outline" size={18} color="#4A6FA5" />
                      <Text className="flex-1 text-sm text-gray-500 dark:text-gray-400 ml-3" numberOfLines={1}>
                        {user.email}
                      </Text>
                    </View>
                    <Divider />
                  </>
                ) : null}
                <View className="flex-row items-center px-4 py-3.5">
                  <Ionicons
                    name={syncStatus === "error" ? "cloud-offline-outline" : "cloud-done-outline"}
                    size={18}
                    color={syncStatus === "error" ? "#C19A6B" : "#4A6FA5"}
                  />
                  <Text className="flex-1 text-sm text-gray-500 dark:text-gray-400 ml-3">
                    {SYNC_LABEL[syncStatus]}
                  </Text>
                </View>
                <Divider />
                <SettingsRow icon="log-out-outline" label="Sign out or delete account" onPress={() => router.push("/account")} />
              </View>
            </>
          ) : (
            <View className={`${CARD} px-5 py-5`}>
              <View className="flex-row items-center mb-2" style={{ gap: 8 }}>
                <Ionicons name="cloud-upload-outline" size={18} color="#4A6FA5" />
                <Text className="text-base font-semibold text-gray-900 dark:text-white">
                  Keep your progress safe
                </Text>
              </View>
              <Text className="text-sm text-gray-500 dark:text-gray-400 leading-5 mb-4">
                {isAccountsConfigured
                  ? "Sign in to save your verses and streaks to your account and pick up on any device."
                  : "Accounts are coming soon. For now, your progress is saved on this device."}
              </Text>
              {isAccountsConfigured && (
                <Pressable
                  onPress={() => router.push("/sign-in")}
                  className="items-center justify-center rounded-2xl active:opacity-80"
                  style={{ height: 46, backgroundColor: "#4A6FA5" }}
                >
                  <Text className="text-base font-semibold text-white">Sign in or create an account</Text>
                </Pressable>
              )}
            </View>
          )}
        </View>
      </ScrollView>
      <TranslationSheet visible={translationOpen} onClose={() => setTranslationOpen(false)} />
    </SafeAreaView>
  );
}
