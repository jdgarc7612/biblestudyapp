import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Fragment, useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { ScreenTitle } from "../../components/account/rows";
import { BackButton } from "../../components/back-button";
import { ChurchLogo, ChurchName } from "../../components/church/church-ui";
import { Avatar, Notice, PersonName, PillButton } from "../../components/friends/ui";
import { BLUE, CARD, KICKER, SEPARATOR, TextAction } from "../../components/grow/ui";
import { SafeAreaView } from "../../components/safe-area-view";
import { serifTitle } from "../../constants/fonts";
import { websiteHost } from "../../lib/church-helpers";
import {
  chooseChurchLogo,
  confirmClaim,
  loadChurchPage,
  loadStaffView,
  mergeChurch,
  removeChurchLeader,
  requestReview,
  setChurchLeader,
  startClaim,
  type ChurchPage,
  type StaffView,
} from "../../lib/churches";

const FIELD = "rounded-xl bg-white dark:bg-[#263043] px-3.5 py-3 text-[15px] text-gray-900 dark:text-white";
const ROLE: Record<"youth_leader" | "mentor", string> = { youth_leader: "Youth leader", mentor: "Mentor" };

/** For church staff: claim the page with a church email, then the logo, leaders and duplicates. */
export default function ChurchStaffScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [page, setPage] = useState<ChurchPage | null | undefined>(undefined);
  const [view, setView] = useState<StaffView | null>(null);

  const load = useCallback(async () => {
    const r = await loadChurchPage(id);
    setPage(r.data ?? null);
    if (r.data?.staff) {
      const v = await loadStaffView(id);
      setView(v.data);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <ScreenTitle title="Church staff" back={<BackButton fallback={`/church/${id}`} className="p-1 mr-1" />} />
      <ScrollView automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 48, maxWidth: 720, width: "100%", alignSelf: "center" }}
      >
        {page === undefined ? (
          <ActivityIndicator color={BLUE} style={{ marginTop: 32 }} />
        ) : !page ? (
          <Text className="text-[15px] text-gray-600 dark:text-gray-300 pt-8 text-center">This church page isn&apos;t here anymore.</Text>
        ) : (
          <>
            <View className="flex-row items-center mb-6">
              <ChurchLogo church={page} size={44} />
              <View className="flex-1 ml-3">
                <ChurchName church={page} className="text-[17px] font-semibold text-gray-900 dark:text-white flex-shrink" />
                <Text className="text-[12.5px] text-gray-500 dark:text-gray-400 mt-0.5" numberOfLines={1}>
                  {page.address ?? ""}
                </Text>
              </View>
            </View>
            {page.staff ? <StaffTools page={page} view={view} reload={load} /> : <Claim page={page} reload={load} />}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

// ---- Claiming -----------------------------------------------------------------------------------

function Claim({ page, reload }: { page: ChurchPage; reload: () => Promise<void> }) {
  const [step, setStep] = useState<"email" | "code" | "review" | "reviewSent">(page.claim === "sent" ? "code" : page.claim === "review" ? "reviewSent" : "email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const host = websiteHost(page.website);

  const send = async () => {
    setBusy(true);
    setError(null);
    const r = await startClaim(page.id, email);
    setBusy(false);
    if (r.error) return setError(r.error);
    if (r.data === "staff") return reload();
    setStep("code");
  };
  const confirm = async () => {
    setBusy(true);
    setError(null);
    const r = await confirmClaim(page.id, code);
    setBusy(false);
    if (r.error) return setError(r.error);
    if (!r.data) return setError("That code doesn't match. Check the email, or send a new code.");
    await reload();
  };
  const review = async () => {
    setBusy(true);
    setError(null);
    const r = await requestReview(page.id, email, note);
    setBusy(false);
    if (r.error) return setError(r.error);
    setStep("reviewSent");
  };

  const Button = ({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) => (
    <Pressable
      onPress={onPress}
      disabled={busy || disabled}
      accessibilityRole="button"
      className={`items-center justify-center rounded-xl py-3.5 mt-5 active:opacity-80 ${disabled ? "opacity-50" : ""}`}
      style={{ backgroundColor: BLUE }}
    >
      {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-[15px] font-semibold text-white">{label}</Text>}
    </Pressable>
  );

  if (step === "reviewSent") {
    return (
      <View className={`${CARD} px-4 py-4`}>
        <Text className={`${KICKER} mb-1`}>We&apos;re checking</Text>
        <Text className="text-[15px] leading-6 text-gray-700 dark:text-gray-200">
          The Omeora team will confirm you work at {page.name} by hand and email you when the page is yours.
        </Text>
      </View>
    );
  }

  return (
    <>
      <Text accessibilityRole="header" style={serifTitle} className="text-[22px] leading-8 text-gray-900 dark:text-white mb-1">
        {page.verified ? "Join the staff on this page" : "Claim this church"}
      </Text>
      <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mb-5">
        Work at {page.name}? Confirm with your church email{page.verified ? "." : " and the page gets the blue check."}
      </Text>

      {step === "email" || step === "review" ? (
        <>
          <Text className={`${KICKER} mb-2 px-1`}>Your church email</Text>
          <View className={`${CARD} p-1.5`}>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder={host ? `name@${host}` : "name@yourchurch.org"}
              placeholderTextColor="#9CA3AF"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              className={FIELD}
              accessibilityLabel="Your church email"
            />
          </View>
        </>
      ) : null}

      {step === "email" ? (
        <>
          <Text className="text-[12.5px] leading-[18px] text-gray-500 dark:text-gray-400 mt-2 px-1">
            {host
              ? `It has to match the church's website, ${host}. We'll send a code to confirm.`
              : "This church has no website listed yet, so we'll check by hand. Use the link below."}
          </Text>
          <Notice text={error} />
          {host ? <Button label="Send code" onPress={send} disabled={!email.includes("@")} /> : null}
          <View className="items-center mt-4">
            <TextAction label="No church email? Verify another way" onPress={() => setStep("review")} />
          </View>
        </>
      ) : step === "code" ? (
        <>
          <Text className={`${KICKER} mb-2 px-1`}>The 6-digit code we emailed</Text>
          <View className={`${CARD} p-1.5`}>
            <TextInput
              value={code}
              onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
              placeholder="123456"
              placeholderTextColor="#9CA3AF"
              keyboardType="number-pad"
              autoComplete="one-time-code"
              className={`${FIELD} tracking-[4px]`}
              accessibilityLabel="Code"
            />
          </View>
          <Text className="text-[12.5px] leading-[18px] text-gray-500 dark:text-gray-400 mt-2 px-1">It works for 30 minutes.</Text>
          <Notice text={error} />
          <Button label="Confirm" onPress={confirm} disabled={code.length !== 6} />
          <View className="items-center mt-4">
            <TextAction label="Send a new code" onPress={() => setStep("email")} />
          </View>
        </>
      ) : (
        <>
          <Text className={`${KICKER} mt-5 mb-2 px-1`}>Anything that helps us check · optional</Text>
          <View className={`${CARD} p-1.5`}>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Your role, and a phone number for the church office"
              placeholderTextColor="#9CA3AF"
              multiline
              maxLength={500}
              className={FIELD}
              style={{ minHeight: 80 }}
              accessibilityLabel="Note for the Omeora team"
            />
          </View>
          <Text className="text-[12.5px] leading-[18px] text-gray-500 dark:text-gray-400 mt-2 px-1">
            The Omeora team checks by hand, usually within a few days, and emails you.
          </Text>
          <Notice text={error} />
          <Button label="Ask us to check" onPress={review} disabled={!email.includes("@")} />
          <View className="items-center mt-4">
            <TextAction label="Use a church email instead" onPress={() => setStep("email")} />
          </View>
        </>
      )}
    </>
  );
}

// ---- Staff tools --------------------------------------------------------------------------------

function StaffTools({ page, view, reload }: { page: ChurchPage; view: StaffView | null; reload: () => Promise<void> }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [username, setUsername] = useState("");
  const [role, setRole] = useState<"youth_leader" | "mentor">("youth_leader");
  const [label, setLabel] = useState("");

  const run = async (key: string, work: () => Promise<string | null>) => {
    setBusy(key);
    setError(null);
    const problem = await work();
    if (!problem) await reload();
    setBusy(null);
    setError(problem);
  };

  const logo = () =>
    run("logo", async () => {
      const r = await chooseChurchLogo(page.id, page.logo);
      return r === "ok" || r === "cancelled" ? null : r;
    });

  return (
    <>
      <Text className={`${KICKER} mb-2 px-1`}>Logo</Text>
      <View className={`${CARD} flex-row items-center px-4 py-3 mb-2`}>
        <ChurchLogo church={page} size={44} />
        <View className="flex-1 mx-3">
          <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">
            {page.logo ? "Your logo" : page.website ? "Using your website's icon" : "Using your initials"}
          </Text>
          <Text className="text-[12.5px] text-gray-500 dark:text-gray-400 mt-0.5">Upload your real logo so it looks right everywhere.</Text>
        </View>
        <PillButton label={page.logo ? "Change" : "Upload"} busy={busy === "logo"} onPress={logo} />
      </View>
      <Text className="text-[12.5px] text-gray-500 dark:text-gray-400 mb-7 px-1">A square image works best.</Text>

      <View className="flex-row items-baseline justify-between mb-2 px-1">
        <Text className={KICKER}>Leaders and mentors</Text>
        {!adding ? <TextAction label="Add" onPress={() => setAdding(true)} /> : null}
      </View>
      <View className={`${CARD} overflow-hidden`}>
        {(view?.leaders ?? []).map((l, i) => (
          <Fragment key={l.user_id}>
            {i > 0 && <View className={`${SEPARATOR} ml-[68px]`} />}
            <View className="flex-row items-center px-4 py-2.5">
              <Avatar person={l} size={40} />
              <PersonName person={l} sub={`${ROLE[l.role]}${l.label ? ` · ${l.label}` : ""}`} />
              <PillButton
                label="Remove"
                busy={busy === l.user_id}
                accessibilityLabel={`Remove ${l.display_name || l.username} as a leader`}
                onPress={() => run(l.user_id, async () => (await removeChurchLeader(page.id, l.user_id)).error)}
              />
            </View>
          </Fragment>
        ))}
        {(view?.leaders ?? []).length === 0 && !adding ? (
          <Text className="text-[14px] text-gray-500 dark:text-gray-400 px-4 py-3.5">No leaders marked yet.</Text>
        ) : null}
        {adding ? (
          <View className={`px-3 py-3 ${(view?.leaders ?? []).length ? "border-t border-[#E9EBEF] dark:border-[#263043]" : ""}`}>
            <TextInput
              value={username}
              onChangeText={(v) => setUsername(v.replace(/^@/, ""))}
              placeholder="Their username"
              placeholderTextColor="#9CA3AF"
              autoCapitalize="none"
              autoCorrect={false}
              className={FIELD}
              accessibilityLabel="Leader's username"
            />
            <View className="flex-row mt-2" style={{ gap: 6 }}>
              {(["youth_leader", "mentor"] as const).map((r) => (
                <Pressable
                  key={r}
                  onPress={() => setRole(r)}
                  accessibilityRole="radio"
                  aria-checked={role === r}
                  className={`flex-1 items-center rounded-xl py-2.5 ${role === r ? "" : "bg-white dark:bg-[#263043]"}`}
                  style={role === r ? { backgroundColor: BLUE } : undefined}
                >
                  <Text className={`text-[13px] font-semibold ${role === r ? "text-white" : "text-gray-700 dark:text-gray-200"}`}>{ROLE[r]}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              value={label}
              onChangeText={setLabel}
              placeholder={role === "mentor" ? "Who they mentor, like Young moms" : "Which group, like High school guys"}
              placeholderTextColor="#9CA3AF"
              maxLength={40}
              className={`${FIELD} mt-2`}
              accessibilityLabel="Group they lead"
            />
            <View className="flex-row justify-end mt-3" style={{ gap: 8 }}>
              <PillButton label="Cancel" onPress={() => setAdding(false)} />
              <PillButton
                label="Add"
                primary
                busy={busy === "add"}
                disabled={!username.trim()}
                onPress={() =>
                  run("add", async () => {
                    const r = await setChurchLeader(page.id, username.trim(), role, label.trim());
                    if (!r.error) {
                      setAdding(false);
                      setUsername("");
                      setLabel("");
                    }
                    return r.error;
                  })
                }
              />
            </View>
          </View>
        ) : null}
      </View>
      <Text className="text-[12.5px] leading-[18px] text-gray-500 dark:text-gray-400 mt-2 mb-7 px-1">
        Leaders you mark here can start circles with students or mentees. Every student under 18 still needs a parent&apos;s OK to join.
      </Text>

      {(view?.duplicates ?? []).length > 0 ? (
        <>
          <Text className={`${KICKER} mb-2 px-1`}>Possible duplicate</Text>
          {(view?.duplicates ?? []).map((d) => (
            <View key={d.id} className={`${CARD} px-4 py-3.5 mb-2`}>
              <View className="flex-row items-center">
                <ChurchLogo church={d} size={36} />
                <View className="flex-1 ml-3">
                  <ChurchName church={d} />
                  <Text className="text-[12.5px] text-gray-500 dark:text-gray-400 mt-0.5" numberOfLines={1}>
                    {[d.address, `${d.members} ${d.members === 1 ? "person" : "people"}`].filter(Boolean).join(" · ")}
                  </Text>
                </View>
              </View>
              <View className="flex-row mt-3">
                <PillButton
                  label="Merge into ours"
                  primary
                  busy={busy === d.id}
                  onPress={() => run(d.id, async () => (await mergeChurch(page.id, d.id)).error)}
                />
              </View>
            </View>
          ))}
          <Text className="text-[12.5px] leading-[18px] text-gray-500 dark:text-gray-400 mt-1 mb-7 px-1">
            Merging moves its members onto your page, and the other page goes away.
          </Text>
        </>
      ) : null}

      <Notice text={error} />
      <View className="items-center mt-2">
        <TextAction label="See the church page" onPress={() => router.back()} />
      </View>
    </>
  );
}
