import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeAreaView } from "../../components/safe-area-view";

import { AppearancePicker } from "../../components/appearance-picker";
import { JourneyCard } from "../../components/friends/journey-card";
import { ActivityRow } from "../../components/friends/shared-activity";
import { MyAvatar } from "../../components/friends/my-avatar";
import { CARD, GrowList, GrowRow } from "../../components/grow/ui";
import { TranslationSheet } from "../../components/read/translation-picker";
import { deleteAccount, signOut, useAccount } from "../../lib/auth/account";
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

function ConfirmDeleteSheet({
  visible,
  onCancel,
  onConfirm,
  busy,
  error,
}: {
  visible: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  busy: boolean;
  error: string | null;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <Pressable className="flex-1 justify-end" style={{ backgroundColor: "#00000066" }} onPress={onCancel}>
        <Pressable className="bg-white dark:bg-gray-900 rounded-t-3xl px-6 pt-5" style={{ paddingBottom: 36 }}>
          <View className="self-center w-10 h-1 rounded-full bg-gray-200 dark:bg-gray-700 mb-5" />
          <Text className="text-lg font-bold text-gray-900 dark:text-white mb-2">Delete your account?</Text>
          <Text className="text-sm text-gray-500 dark:text-gray-400 leading-5 mb-6">
            This permanently deletes your account and everything saved to it: your notes, study
            answers, memory verses, streaks, badges and tokens. It also clears them from this device. This can&apos;t be undone.
          </Text>
          {error && <Text className="text-sm text-red-600 dark:text-red-400 mb-3">{error}</Text>}
          <Pressable
            onPress={onConfirm}
            disabled={busy}
            className="items-center justify-center rounded-2xl active:opacity-80"
            style={{ height: 50, backgroundColor: "#DC2626" }}
          >
            {busy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text className="text-base font-semibold text-white">Delete account</Text>
            )}
          </Pressable>
          <Pressable onPress={onCancel} className="items-center justify-center mt-2" style={{ height: 48 }}>
            <Text className="text-base font-semibold text-gray-500 dark:text-gray-400">Keep my account</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Shown when sign-out stopped because this device's latest changes didn't reach the account. */
function UnsavedSignOutSheet({
  visible,
  onCancel,
  onRetry,
  onForce,
  busy,
}: {
  visible: boolean;
  onCancel: () => void;
  onRetry: () => void;
  onForce: () => void;
  busy: boolean;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <Pressable className="flex-1 justify-end" style={{ backgroundColor: "#00000066" }} onPress={onCancel}>
        <Pressable className="bg-white dark:bg-gray-900 rounded-t-3xl px-6 pt-5" style={{ paddingBottom: 36 }}>
          <View className="self-center w-10 h-1 rounded-full bg-gray-200 dark:bg-gray-700 mb-5" />
          <Text className="text-lg font-bold text-gray-900 dark:text-white mb-2">Not saved yet</Text>
          <Text className="text-sm text-gray-500 dark:text-gray-400 leading-5 mb-6">
            Your latest changes haven&apos;t reached your account yet. Check your connection and try
            again. If you sign out anyway, those changes will be cleared from this device.
          </Text>
          <Pressable
            onPress={onRetry}
            disabled={busy}
            className="items-center justify-center rounded-2xl active:opacity-80"
            style={{ height: 50, backgroundColor: "#4A6FA5" }}
          >
            {busy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text className="text-base font-semibold text-white">Try again</Text>
            )}
          </Pressable>
          <Pressable
            onPress={onForce}
            disabled={busy}
            className="items-center justify-center mt-2"
            style={{ height: 48 }}
          >
            <Text className="text-base font-semibold text-red-600 dark:text-red-400">Sign out anyway</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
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
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState<null | "signout" | "delete">(null);
  const [unsaved, setUnsaved] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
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
  const handleSignOut = async (force = false) => {
    setBusy("signout");
    const result = await signOut({ force });
    setBusy(null);
    setUnsaved(result === "unsaved");
  };
  const handleDelete = async () => {
    setDeleteError(null);
    setBusy("delete");
    const problem = await deleteAccount();
    setBusy(null);
    if (problem) setDeleteError(problem);
    else setConfirmDelete(false);
  };

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <ScrollView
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
            </Text>
          </View>
        </View>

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
                <SettingsRow
                  icon="log-out-outline"
                  label="Sign out"
                  onPress={() => void handleSignOut()}
                  busy={busy === "signout"}
                />
                <Divider />
                <SettingsRow
                  icon="trash-outline"
                  label="Delete account"
                  danger
                  onPress={() => {
                    setDeleteError(null);
                    setConfirmDelete(true);
                  }}
                />
              </View>
              <Text className="text-xs text-gray-400 dark:text-gray-400 mt-3 leading-5">
                Signing out keeps your progress in your account and clears it from this device.
              </Text>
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
      <UnsavedSignOutSheet
        visible={unsaved}
        onCancel={() => setUnsaved(false)}
        onRetry={() => void handleSignOut()}
        onForce={() => void handleSignOut(true)}
        busy={busy === "signout"}
      />
      <ConfirmDeleteSheet
        visible={confirmDelete}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
        busy={busy === "delete"}
        error={deleteError}
      />
    </SafeAreaView>
  );
}
