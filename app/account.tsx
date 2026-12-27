import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { BackButton } from "../components/back-button";
import { ScreenTitle, SettingRow, SettingsGroup, ToggleRow } from "../components/account/rows";
import { ConfirmDeleteSheet, UnsavedSignOutSheet } from "../components/account/sheets";
import { ChurchName } from "../components/church/church-ui";
import { MyAvatar } from "../components/friends/my-avatar";
import { Notice, Sheet } from "../components/friends/ui";
import { BLUE } from "../components/grow/ui";
import { SafeAreaView } from "../components/safe-area-view";
import { refreshMyAccount, saveBio, saveBirthday, useMyAccount } from "../lib/account-profile";
import { deleteAccount, signOut, useAccount } from "../lib/auth/account";
import { birthdayFrom } from "../lib/circle-helpers";
import { refreshMyChurch, setChurchVisible, useMyChurch } from "../lib/churches";
import { saveUsername, setShareActivity, useSocial } from "../lib/friends";
import { shareText } from "../lib/share";
import { snapshot } from "../lib/sync-merge";
import { useAppStore } from "../store/useAppStore";

const PROVIDERS: Record<string, string> = { email: "Email code", google: "Google", apple: "Apple" };

function monthYear(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

/** j••••@gmail.com, so the address isn't on show when someone glances at your screen. */
function maskEmail(email: string): string {
  const [name, domain] = email.split("@");
  if (!domain) return email;
  return `${name.slice(0, 1)}••••@${domain}`;
}

function downloadJson(name: string, json: string): boolean {
  if (Platform.OS !== "web" || typeof document === "undefined") return false;
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

type Editing = null | "name" | "about" | "birthday";

/**
 * Account and privacy: who you are to other people, how you sign in, what you share, and your
 * data. Opened from Profile's Edit profile and its Account and privacy row.
 */
export default function AccountScreen() {
  const router = useRouter();
  const user = useAccount((s) => s.user);
  const profile = useSocial((s) => s.social?.profile ?? null);
  const account = useMyAccount((s) => s.account);
  const church = useMyChurch((s) => s.church);
  const displayName = useAppStore((s) => s.displayName);
  const setDisplayName = useAppStore((s) => s.setDisplayName);

  const [editing, setEditing] = useState<Editing>(null);
  const [draft, setDraft] = useState("");
  const [bday, setBday] = useState({ month: "", day: "", year: "" });
  const [busy, setBusy] = useState<null | "save" | "share" | "church" | "signout" | "delete">(null);
  const [error, setError] = useState<string | null>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [unsaved, setUnsaved] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      void refreshMyAccount();
      void refreshMyChurch();
    }, [user])
  );
  useEffect(() => {
    if (!user) router.replace("/profile");
  }, [user, router]);

  const open = (what: Editing) => {
    setSheetError(null);
    if (what === "name") setDraft(displayName === "You" ? "" : displayName);
    if (what === "about") setDraft(account?.bio ?? "");
    if (what === "birthday") setBday({ month: "", day: "", year: "" });
    setEditing(what);
  };

  const saveSheet = async () => {
    setSheetError(null);
    if (editing === "name") {
      const name = draft.trim().slice(0, 40);
      if (!name) return setSheetError("Add your first name.");
      setBusy("save");
      setDisplayName(name);
      const problem = profile ? await saveUsername(profile.username, name) : null;
      setBusy(null);
      if (problem) return setSheetError(problem);
    } else if (editing === "about") {
      setBusy("save");
      const problem = await saveBio(draft);
      setBusy(null);
      if (problem) return setSheetError(problem);
    } else if (editing === "birthday") {
      const date = birthdayFrom(bday.month, bday.day, bday.year);
      if (!date) return setSheetError("Check the month, day and year.");
      setBusy("save");
      const problem = await saveBirthday(date);
      setBusy(null);
      if (problem) return setSheetError(problem);
    }
    setEditing(null);
  };

  const download = async () => {
    setDone(null);
    const state = useAppStore.getState();
    const json = JSON.stringify(
      {
        exported_at: new Date().toISOString(),
        account: {
          email: user?.email ?? null,
          username: profile?.username ?? null,
          name: profile?.display_name ?? displayName,
          about: account?.bio ?? null,
          church: church?.name ?? null,
        },
        data: snapshot(state),
      },
      null,
      2
    );
    if (downloadJson(`omeora-${new Date().toISOString().slice(0, 10)}.json`, json)) {
      setDone("Your data is downloading as a file.");
    } else {
      const r = await shareText(json);
      if (r === "copied") setDone("Your data is copied. Paste it into a note or email to keep it.");
    }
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

  if (!user) return null;
  const joined = monthYear(user.createdAt);
  const provider = PROVIDERS[user.provider ?? "email"] ?? user.provider ?? "Email code";

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <ScreenTitle title="Account and privacy" back={<BackButton fallback="/profile" className="p-1 mr-1" />} />
      <ScrollView automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 56, maxWidth: 720, width: "100%", alignSelf: "center" }}
        keyboardShouldPersistTaps="handled"
      >
        {profile ? (
          <View className="items-center mb-6">
            <MyAvatar profile={profile} size={76} onError={setError} />
            <Text className="text-[12.5px] text-gray-500 dark:text-gray-400 mt-2">Tap your photo to change it</Text>
          </View>
        ) : null}
        <Notice text={error} />

        <SettingsGroup
          label="Profile"
          note="Friends see your name, photo, username and About line. Your birthday is never shown to anyone. It keeps Circles safe for anyone under 18."
        >
          <SettingRow label="Name" value={displayName === "You" ? "Add" : displayName} onPress={() => open("name")} />
          <SettingRow
            label="Username"
            value={profile ? `@${profile.username}` : "Choose one"}
            onPress={() => router.push("/friends/username")}
          />
          <SettingRow
            label="About"
            sub={account?.bio ?? null}
            value={account?.bio ? undefined : "Add a line"}
            onPress={profile ? () => open("about") : () => router.push("/friends/username")}
          />
          <SettingRow
            label="Birthday"
            sub="Only you see this"
            value={account?.has_birthday ? "Added" : "Add"}
            onPress={account?.has_birthday ? undefined : () => (profile ? open("birthday") : router.push("/friends/username"))}
          />
          <SettingRow
            label="My church"
            value={
              church ? (
                <View style={{ maxWidth: "62%" }}>
                  <ChurchName church={church} className="text-[14px] text-gray-500 dark:text-gray-400 flex-shrink" />
                </View>
              ) : (
                "Find it"
              )
            }
            onPress={() => (church ? router.push(`/church/${church.id}`) : router.push("/church/find"))}
          />
        </SettingsGroup>

        <SettingsGroup
          label="Sign-in"
          note="Omeora signs you in with a code sent to your email, or with Google or Apple, so there's no password to remember."
        >
          {user.email ? <SettingRow label="Email" value={maskEmail(user.email)} /> : null}
          <SettingRow label="Signed in with" value={provider} />
          {joined ? <SettingRow label="Member since" value={joined} /> : null}
        </SettingsGroup>

        <SettingsGroup
          label="Privacy and sharing"
          note="Notes, journal entries and prayers stay private unless you share them in a group or circle."
        >
          {profile ? (
            <ToggleRow
              label="Share my activity with friends"
              sub="Highlights, study days and memory verses"
              value={profile.share_activity}
              busy={busy === "share"}
              onChange={async (on) => {
                setBusy("share");
                setError(await setShareActivity(on));
                setBusy(null);
              }}
            />
          ) : null}
          {church ? (
            <ToggleRow
              label="Show me on my church's page"
              sub="Other members can find you and add you as a friend"
              value={church.visible}
              busy={busy === "church"}
              onChange={async (on) => {
                setBusy("church");
                setError(await setChurchVisible(on));
                setBusy(null);
              }}
            />
          ) : null}
          <SettingRow label="Blocked people" onPress={() => router.push("/friends/blocked")} />
        </SettingsGroup>

        <SettingsGroup
          label="Your data"
          note={done ?? "Signing out keeps your progress in your account and clears it from this device."}
        >
          <SettingRow label="Download my data" tone="link" onPress={() => void download()} />
          <SettingRow label="Sign out" tone="link" busy={busy === "signout"} onPress={() => void handleSignOut()} />
          <SettingRow
            label="Delete account"
            tone="danger"
            onPress={() => {
              setDeleteError(null);
              setConfirmDelete(true);
            }}
          />
        </SettingsGroup>
      </ScrollView>

      <Sheet visible={editing !== null} onClose={() => setEditing(null)}>
        <Text className="text-lg font-bold text-gray-900 dark:text-white mb-1">
          {editing === "name" ? "Your name" : editing === "about" ? "About you" : "Your birthday"}
        </Text>
        <Text className="text-sm text-gray-500 dark:text-gray-400 leading-5 mb-4">
          {editing === "name"
            ? "Your first name, or what friends call you."
            : editing === "about"
              ? "One line friends see on your profile, like what you're reading or praying about."
              : "Saved once and never shown. It tells Circles whether you're 18 or older, so younger people need a parent's OK to join."}
        </Text>
        {editing === "birthday" ? (
          // Each field starts from zero width and shares the row. Without that, a web input keeps its
          // default width and pushes DD and YYYY off the sheet on a wide screen.
          <View className="flex-row" style={{ gap: 10 }}>
            {(
              [
                ["month", "MM", 2, 1],
                ["day", "DD", 2, 1],
                ["year", "YYYY", 4, 1.6],
              ] as const
            ).map(([key, ph, len, grow]) => (
              <TextInput
                key={key}
                value={bday[key]}
                onChangeText={(t) => setBday((b) => ({ ...b, [key]: t.replace(/\D/g, "").slice(0, len) }))}
                placeholder={ph}
                placeholderTextColor="#9CA3AF"
                keyboardType="number-pad"
                accessibilityLabel={key}
                maxLength={len}
                style={{ flexGrow: grow, flexShrink: 1, flexBasis: 0, minWidth: 0, width: 0 }}
                className="rounded-xl bg-[#F4F5F7] dark:bg-[#1C2433] px-4 py-3 text-[16px] text-center text-gray-900 dark:text-white"
              />
            ))}
          </View>
        ) : (
          <TextInput
            value={draft}
            onChangeText={setDraft}
            autoFocus
            multiline={editing === "about"}
            maxLength={editing === "about" ? 120 : 40}
            placeholder={editing === "about" ? "Reading through John this winter." : "Your first name"}
            placeholderTextColor="#9CA3AF"
            className="rounded-xl bg-[#F4F5F7] dark:bg-[#1C2433] px-4 py-3 text-[16px] text-gray-900 dark:text-white"
            style={editing === "about" ? { minHeight: 72, textAlignVertical: "top" } : undefined}
          />
        )}
        {editing === "about" ? (
          <Text className="text-xs text-gray-400 text-right mt-1">{draft.length}/120</Text>
        ) : null}
        <Notice text={sheetError} />
        <Pressable
          onPress={() => void saveSheet()}
          disabled={busy === "save"}
          accessibilityRole="button"
          className="items-center justify-center rounded-2xl mt-4 active:opacity-80"
          style={{ height: 50, backgroundColor: BLUE, opacity: busy === "save" ? 0.7 : 1 }}
        >
          <Text className="text-base font-semibold text-white">{editing === "birthday" ? "Save birthday" : "Save"}</Text>
        </Pressable>
      </Sheet>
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
