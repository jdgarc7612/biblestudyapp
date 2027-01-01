import { useState } from "react";
import { Pressable, Text, TextInput, useWindowDimensions, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useAccount } from "../../lib/auth/account";
import { useSocial, refreshSocial } from "../../lib/friends";
import { personShort } from "../../lib/together";
import { COUPLE_STUDY_ENABLED, invitePartner, respondPartner, leavePartner, refreshCouple, saveTogetherCommitment } from "../../lib/couple-study";
import { pairWeek, weeklyCommitmentId, updatePrivateCommitment, type PairState } from "../../lib/couple-weekly";
import { StudyText, useStudyTextStyle } from "./study-text";
import { useAppStore } from "../../store/useAppStore";

const card = "rounded-3xl border border-brand-earth/30 bg-brand-earth/10 px-4 py-4";
const heading = "text-[16px] font-semibold text-gray-900 dark:text-white";
const body = "text-[14px] leading-6 text-gray-700 dark:text-gray-200";

function Action({ label, onPress, disabled = false, outline = false }: { label: string; onPress: () => void; disabled?: boolean; outline?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    className={`min-h-[44px] rounded-xl px-3 py-3 items-center justify-center ${outline ? "border border-brand-blue/30" : "bg-brand-blue"} ${disabled ? "opacity-40" : "active:opacity-70"}`}>
    <Text className={`font-semibold text-sm text-center ${outline ? "text-brand-blue dark:text-blue-300" : "text-white"}`}>{label}</Text>
  </Pressable>;
}

export function CoupleCard({ pair, phase, busy, message }: { pair: PairState | null; phase: string; busy: boolean; message: string | null }) {
  const router = useRouter();
  const user = useAccount((s) => s.user);
  const social = useSocial((s) => s.social);
  const [choose, setChoose] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const friend = social?.friends.find((f) => f.user_id === selected);
  if (!COUPLE_STUDY_ENABLED) return null;
  return <View className={card} style={{ gap: 9 }}>
    <View className="flex-row items-center" style={{ gap: 8 }}>
      <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name="heart-outline" size={20} color="#C19A6B" />
      <Text className={heading}>Study with your spouse</Text>
    </View>
    <Text className={body}>Use one device or link two accounts by mutual invitation. In linked mode, either of you can complete a week for both. Your private notes and personal Nudges never transfer. Only a commitment you explicitly save as shared is visible to your spouse.</Text>
    {!user ? <Action label="Sign in to link accounts" onPress={() => router.push("/account")} /> :
      phase !== "ready" ? (
        <>
          <Text className={body}>{phase === "unavailable" ? "Shared study is unavailable. Reconnect to check the current link before changing shared progress." : "Checking shared study…"}</Text>
          {phase === "unavailable" && <Action label="Check again" outline onPress={() => void refreshCouple(true)} />}
        </>
      ) : pair?.status === "linked" ? (
        <>
          <Text className={heading}>Linked with {personShort(pair.partner)}</Text>
          <Text className={body}>Weeks completed together are shown on both accounts. You can unlink at any time without changing your own private data.</Text>
          {!confirmLeave ? <Action label="Unlink this study" outline disabled={busy} onPress={() => setConfirmLeave(true)} /> : <View style={{ gap: 8 }}>
            <Text className={body}>Unlinking removes access to this shared study history and shared commitments for both of you. Your separate private progress and notes stay as they were. A new link starts fresh and requires consent again.</Text>
            <Action label="Confirm unlink" disabled={busy} onPress={() => void leavePartner(pair.id)} />
            <Action label="Cancel" outline onPress={() => setConfirmLeave(false)} />
          </View>}
        </>
      ) : pair?.status === "pending" ? (
        <>
          <Text className={heading}>{pair.is_inviter ? `Waiting for ${personShort(pair.partner)} to accept` : `${personShort(pair.partner)} invited you`}</Text>
          <Text className={body}>Accepting creates a new shared journey. Your existing solo progress and private notes are not imported or exposed.</Text>
          {pair.is_inviter ? <Action label="Cancel invitation" disabled={busy} outline onPress={() => void leavePartner(pair.id)} /> : <>
            <Action label="Accept and link our progress" disabled={busy} onPress={() => void respondPartner(pair.id, true)} />
            <Action label="Decline invitation" disabled={busy} outline onPress={() => void respondPartner(pair.id, false)} />
          </>}
        </>
      ) : !choose ? <Action label="Invite my spouse" onPress={() => { setChoose(true); void refreshSocial(); }} />
      : <>
        <Text className={body}>Select your spouse from your accepted Omeora friends. They must accept the invitation before anything is shared.</Text>
        {social?.friends.map((f) => <Pressable key={f.user_id} accessibilityRole="radio" accessibilityLabel={`${personShort(f)} (@${f.username})`} accessibilityState={{ checked: selected === f.user_id }} aria-checked={selected === f.user_id} onPress={() => setSelected(f.user_id)} className="flex-row items-center min-h-[48px] border-b border-gray-200 dark:border-gray-700">
          <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name={selected === f.user_id ? "radio-button-on" : "radio-button-off"} color="#4A6FA5" size={19} />
          <Text className={`${heading} ml-2 flex-1`}>{personShort(f)} (@{f.username})</Text>
        </Pressable>)}
        {!social?.friends.length && <Text className={body}>Add your spouse as a friend first, then return here.</Text>}
        {friend && <Text className={body}>Invite {personShort(friend)} to share completion and explicitly saved commitments on Rooted Together only.</Text>}
        <Action label="Send invitation" disabled={!friend || busy} onPress={() => friend && void invitePartner(friend.user_id)} />
        <Action label="Cancel" outline onPress={() => setChoose(false)} />
      </>}
    {!!message && <Text accessibilityLiveRegion="polite" className={body}>{message}</Text>}
  </View>;
}

export function WeeklyCommitment({ planId, week, pair, busy }: { planId: string; week: number; pair: PairState | null; busy: boolean }) {
  const userId = useAccount((s) => s.user?.id ?? null);
  const ownerId = useAppStore((s) => s.liveItOwnerId);
  const accountReady = useAccount((s) => s.ready);
  const linked = pair?.status === "linked";
  const personalId = weeklyCommitmentId(planId, week);
  const privateText = useAppStore((s) => s.planAnswers[personalId]?.text ?? "");
  const current = linked ? pairWeek(pair, week) : null;
  const text = linked ? current?.commitment ?? "" : privateText;
  if (!accountReady || ownerId !== userId) return null;
  return <CommitmentEditor key={`${userId ?? "guest"}/${pair?.id ?? "solo"}/${week}`} initial={text} revision={current?.commitment_revision ?? 0} linked={linked} busy={busy}
    onSave={async (value, revision) => {
      if ((useAccount.getState().user?.id ?? null) !== userId) return false;
      if (linked && pair) return saveTogetherCommitment(pair.id, week, value.trim() || null, revision);
      if (useAppStore.getState().liveItOwnerId !== userId) return false;
      useAppStore.setState((s) => ({ planAnswers: updatePrivateCommitment(s.planAnswers, planId, week, value, Date.now()) }));
      return true;
    }} />;
}

function CommitmentEditor({ initial, revision, linked, busy, onSave }: { initial: string; revision: number; linked: boolean; busy: boolean; onSave: (text: string, revision: number) => Promise<boolean> }) {
  const readingStyle = useStudyTextStyle();
  const { height, fontScale } = useWindowDimensions();
  const minEditorHeight = Math.max(90, Math.ceil(readingStyle.lineHeight * fontScale * 2 + 24));
  const maxEditorHeight = Math.max(minEditorHeight, Math.min(280, height * 0.45));
  const [contentHeight, setContentHeight] = useState(0);
  const [editing, setEditing] = useState<{ draft: string; base: string; revision: number } | null>(null);
  const [notice, setNotice] = useState("");
  const draft = editing?.draft ?? initial;
  const dirty = !!editing && draft.trim() !== editing.base;
  const stale = linked && !!editing && revision !== editing.revision && dirty;
  const change = (value: string) => {
    setEditing((previous) => ({ draft: value, base: previous?.base ?? initial, revision: previous?.revision ?? revision }));
    setNotice("");
  };
  const save = async (value: string) => {
    const ok = await onSave(value, editing?.revision ?? revision);
    if (ok) {
      setEditing(null);
      setNotice(value.trim() ? (linked ? "Shared commitment saved." : "Private commitment saved.") : "Commitment cleared.");
    } else setNotice("Not saved. Check the latest version and try again.");
  };
  return <View className={card} style={{ gap: 10 }}>
    <Text className={heading}>Our commitment this week <Text className="text-sm text-gray-500 dark:text-gray-400">(optional)</Text></Text>
    <Text className={body}>{linked ? "Only words you explicitly save here are shared with your linked spouse. Your private notes remain private." : "Write one concrete way to live out what you read, if you like. Saved privately to this account or device."}</Text>
    <TextInput value={draft} onChangeText={change} placeholder="This week, we want to…" placeholderTextColor="#9CA3AF" multiline maxLength={500}
      onContentSizeChange={(e) => setContentHeight(e.nativeEvent.contentSize.height)}
      style={{ ...readingStyle, textAlignVertical: "top", height: Math.min(maxEditorHeight, Math.max(minEditorHeight, contentHeight)) }}
      accessibilityLabel={linked ? "Your shared commitment" : "Your private commitment"}
      className="min-h-[90px] rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-3 text-gray-900 dark:text-white" />
    {stale && <View style={{ gap: 6 }}>
      <Text className={body}>This shared commitment changed on your partner&apos;s device. Review their latest words before making another change.</Text>
      <StudyText className="text-gray-700 dark:text-gray-200">{initial || "No commitment saved."}</StudyText>
      <Action label="Load latest commitment" outline onPress={() => { setEditing(null); setNotice(""); }} />
    </View>}
    <Action label={linked ? "Save shared commitment" : "Save private commitment"} disabled={!dirty || stale || busy} onPress={() => void save(draft)} />
    {!!initial && <Action label={linked ? "Clear shared commitment for both" : "Clear commitment"} outline disabled={stale || busy} onPress={() => void save("")} />}
    {!!notice && <Text accessibilityLiveRegion="polite" className={body}>{notice}</Text>}
  </View>;
}

/** Show the previous week's optional practice at the beginning of the next study,
 * without recording an outcome, assigning blame or requiring another action. */
export function CommitmentCheckIn({ planId, week, pair, unavailable }: { planId: string; week: number; pair: PairState | null; unavailable: boolean }) {
  const userId = useAccount((s) => s.user?.id ?? null);
  const accountReady = useAccount((s) => s.ready);
  const owner = useAppStore((s) => s.liveItOwnerId);
  const privateText = useAppStore((s) => week > 1 ? s.planAnswers[weeklyCommitmentId(planId, week - 1)]?.text ?? "" : "");
  const previous = pair?.status === "linked" ? pairWeek(pair, week - 1).commitment ?? "" : privateText;
  if (!accountReady || owner !== userId || unavailable || !previous || week <= 1) return null;
  return <View className={card} style={{ gap: 7 }}>
    <Text className={heading}>Looking back at last week</Text>
    <StudyText className="text-gray-700 dark:text-gray-200">{previous}</StudyText>
    <Text className={body}>How did it go? If you like, take a moment to encourage each other. There is nothing to submit, score or make up.</Text>
  </View>;
}
