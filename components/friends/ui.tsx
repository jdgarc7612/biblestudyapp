import Ionicons from "@expo/vector-icons/Ionicons";
import { useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Modal } from "../duo-modal";

import { Image } from "expo-image";

import { avatarUrl } from "../../lib/avatar";
import { blockUser, removeFriend, reportUser } from "../../lib/friends";
import { initial, personLabel, REPORT_REASONS, type Person, type ReportReason } from "../../lib/together";

export const BLUE = "#4A6FA5";
export const EARTH = "#C19A6B";

/** Warm, quiet colors for avatar circles, picked by username so each person keeps theirs. */
const AVATAR_TONES = ["#4A6FA5", "#C19A6B", "#6B8F71", "#9A6B8F", "#B5735A", "#5A8DA8"];

export function Avatar({
  person,
  size = 40,
}: {
  person: Pick<Person, "username" | "display_name" | "avatar">;
  size?: number;
}) {
  if (person.avatar) {
    return (
      <Image
        source={{ uri: avatarUrl(person.avatar) }}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: "#4A6FA51A" }}
        contentFit="cover"
        transition={150}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
    );
  }
  let hash = 0;
  for (const ch of person.username) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const tone = AVATAR_TONES[hash % AVATAR_TONES.length];
  return (
    <View
      className="items-center justify-center rounded-full"
      style={{ width: size, height: size, backgroundColor: `${tone}26` }}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Text style={{ color: tone, fontSize: size * 0.42, fontWeight: "700" }}>{initial(person)}</Text>
    </View>
  );
}

/** A name over a username, as in every list of people. */
export function PersonName({ person, sub }: { person: Pick<Person, "username" | "display_name">; sub?: string }) {
  return (
    <View className="flex-1 ml-3">
      <Text className="text-[15px] font-semibold text-gray-900 dark:text-white" numberOfLines={1}>
        {person.display_name || `@${person.username}`}
      </Text>
      <Text className="text-xs text-gray-500 dark:text-gray-400 mt-0.5" numberOfLines={1}>
        {person.display_name ? `@${person.username}` : ""}
        {person.display_name && sub ? " · " : ""}
        {sub ?? ""}
      </Text>
    </View>
  );
}

export function SectionLabel({ children, right }: { children: string; right?: ReactNode }) {
  return (
    <View className="flex-row items-center justify-between mb-2.5 mt-7">
      <Text className="text-xs font-semibold text-gray-400 dark:text-gray-400 uppercase tracking-wide">{children}</Text>
      {right}
    </View>
  );
}

export function Notice({ text, tone = "error" }: { text: string | null; tone?: "error" | "ok" }) {
  if (!text) return null;
  const ok = tone === "ok";
  return (
    <View className={`flex-row items-start mt-3 px-3 py-2.5 rounded-xl ${ok ? "bg-brand-blue/10" : "bg-red-50 dark:bg-red-900/20"}`}>
      <Ionicons name={ok ? "checkmark-circle-outline" : "alert-circle-outline"} size={16} color={ok ? BLUE : "#DC2626"} />
      <Text className={`flex-1 text-sm ml-2 ${ok ? "text-gray-700 dark:text-gray-200" : "text-red-700 dark:text-red-300"}`}>{text}</Text>
    </View>
  );
}

/** A small pill button used in lists (Add, Accept, Invite…). */
export function PillButton({
  label,
  onPress,
  primary,
  busy,
  disabled,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  busy?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy || disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      className={`items-center justify-center rounded-full px-4 active:opacity-70 ${primary ? "" : "bg-gray-100 dark:bg-gray-800"} ${disabled ? "opacity-50" : ""}`}
      style={{ height: 34, minWidth: 72, ...(primary ? { backgroundColor: BLUE } : null) }}
    >
      {busy ? (
        <ActivityIndicator size="small" color={primary ? "#FFFFFF" : BLUE} />
      ) : (
        <Text className={`text-sm font-semibold ${primary ? "text-white" : "text-gray-800 dark:text-gray-100"}`}>{label}</Text>
      )}
    </Pressable>
  );
}

/** A bottom sheet in the app's usual style. */
export function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable className="flex-1 justify-end" style={{ backgroundColor: "#00000066" }} onPress={onClose}>
        <Pressable
          className="bg-white dark:bg-gray-900 rounded-t-3xl px-6 pt-5"
          style={{ paddingBottom: 36, maxHeight: "88%", width: "100%", maxWidth: 720, alignSelf: "center" }}
        >
          <View className="self-center w-10 h-1 rounded-full bg-gray-200 dark:bg-gray-700 mb-5" />
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function SheetRow({ icon, label, onPress, danger }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" className="flex-row items-center py-3.5 active:opacity-60">
      <Ionicons name={icon} size={19} color={danger ? "#DC2626" : "#6B7280"} />
      <Text className={`text-base ml-3 ${danger ? "text-red-600 dark:text-red-400" : "text-gray-900 dark:text-white"}`}>{label}</Text>
    </Pressable>
  );
}

/**
 * The "…" menu on a person: unfriend (when friends), block, report. Blocking and reporting are
 * here for everyone you can see, which is what Apple asks of apps where people meet.
 */
export function PersonSheet({
  person,
  isFriend,
  onClose,
  report,
}: {
  person: Person | null;
  isFriend?: boolean;
  onClose: () => void;
  /** What's being reported, when it's a shared answer or prayer rather than the person. */
  report?: { context: "answer" | "prayer" | "checkin"; content: string };
}) {
  const [step, setStep] = useState<"menu" | "unfriend" | "block" | "report" | "done">("menu");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState("");
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [alsoBlock, setAlsoBlock] = useState(true);

  const close = () => {
    setStep("menu");
    setError(null);
    setReason(null);
    setNote("");
    setAlsoBlock(true);
    onClose();
  };

  if (!person) return null;
  const name = personLabel(person);

  const run = async (work: () => Promise<string | null>, message: string) => {
    setBusy(true);
    setError(null);
    const problem = await work();
    setBusy(false);
    if (problem) setError(problem);
    else {
      setDone(message);
      setStep("done");
    }
  };

  return (
    <Sheet visible={!!person} onClose={close}>
      {step === "menu" && (
        <>
          <Text className="text-lg font-bold text-gray-900 dark:text-white mb-2" numberOfLines={1}>{name}</Text>
          {report ? (
            <SheetRow icon="flag-outline" label={`Report this ${report.context === "checkin" ? "check-in" : report.context}`} onPress={() => setStep("report")} />
          ) : null}
          {isFriend && <SheetRow icon="person-remove-outline" label="Remove friend" onPress={() => setStep("unfriend")} />}
          <SheetRow icon="hand-left-outline" label="Block" onPress={() => setStep("block")} danger />
          {!report && <SheetRow icon="flag-outline" label="Report" onPress={() => setStep("report")} danger />}
        </>
      )}

      {step === "unfriend" && (
        <Confirm
          title={`Remove ${name}?`}
          body="You'll stop seeing each other's activity. They won't be told."
          action="Remove friend"
          busy={busy}
          error={error}
          onConfirm={() => run(() => removeFriend(person.user_id), `${name} is no longer your friend.`)}
          onCancel={close}
        />
      )}

      {step === "block" && (
        <Confirm
          title={`Block ${name}?`}
          body="They won't be able to find you, send you requests or invites, or see what you share, and you won't see theirs. This also removes them as a friend. They won't be told. You can unblock them in Friends."
          action="Block"
          busy={busy}
          error={error}
          onConfirm={() => run(() => blockUser(person.user_id), `${name} is blocked.`)}
          onCancel={close}
        />
      )}

      {step === "report" && (
        <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
          <Text className="text-lg font-bold text-gray-900 dark:text-white mb-1">
            {report ? `Report this ${report.context === "checkin" ? "check-in" : report.context}` : `Report ${name}`}
          </Text>
          <Text className="text-sm text-gray-500 dark:text-gray-400 leading-5 mb-3">
            Reports go to the Omeora team, who look at each one within a day. {person.display_name || "They"} won&apos;t know who reported.
          </Text>
          {REPORT_REASONS.map((r) => (
            <Pressable
              key={r.id}
              onPress={() => setReason(r.id)}
              accessibilityRole="radio"
              accessibilityState={{ checked: reason === r.id }}
              className="flex-row items-center py-2.5 active:opacity-60"
            >
              <Ionicons name={reason === r.id ? "radio-button-on" : "radio-button-off"} size={20} color={reason === r.id ? BLUE : "#9CA3AF"} />
              <Text className="text-base text-gray-900 dark:text-white ml-3">{r.label}</Text>
            </Pressable>
          ))}
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Anything we should know (optional)"
            placeholderTextColor="#9CA3AF"
            multiline
            maxLength={1000}
            className="text-[15px] text-gray-900 dark:text-gray-100 border border-gray-200 dark:border-gray-700 rounded-2xl px-4 py-3 mt-2"
            style={{ minHeight: 72 }}
          />
          <Pressable
            onPress={() => setAlsoBlock((b) => !b)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: alsoBlock }}
            className="flex-row items-center py-3 active:opacity-60"
          >
            <Ionicons name={alsoBlock ? "checkbox" : "square-outline"} size={20} color={alsoBlock ? BLUE : "#9CA3AF"} />
            <Text className="text-[15px] text-gray-900 dark:text-white ml-3">Also block {person.display_name || `@${person.username}`}</Text>
          </Pressable>
          <Notice text={error} />
          <Pressable
            onPress={() =>
              reason &&
              run(async () => {
                const problem = await reportUser(person.user_id, reason, note, report?.context ?? "profile", report?.content ?? null);
                if (problem) return problem;
                return alsoBlock ? blockUser(person.user_id) : null;
              }, alsoBlock ? "Thanks. We got your report, and they're blocked." : "Thanks. We got your report.")
            }
            disabled={!reason || busy}
            accessibilityRole="button"
            className={`items-center justify-center rounded-2xl mt-3 active:opacity-80 ${!reason ? "opacity-50" : ""}`}
            style={{ height: 50, backgroundColor: "#DC2626" }}
          >
            {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-base font-semibold text-white">Send report</Text>}
          </Pressable>
          <Pressable onPress={close} className="items-center justify-center mt-1" style={{ height: 46 }}>
            <Text className="text-base font-semibold text-gray-500 dark:text-gray-400">Cancel</Text>
          </Pressable>
        </ScrollView>
      )}

      {step === "done" && (
        <>
          <View className="flex-row items-center mb-4">
            <Ionicons name="checkmark-circle" size={22} color={BLUE} />
            <Text className="flex-1 text-base text-gray-900 dark:text-white ml-2">{done}</Text>
          </View>
          <Pressable onPress={close} className="items-center justify-center rounded-2xl active:opacity-80" style={{ height: 50, backgroundColor: BLUE }}>
            <Text className="text-base font-semibold text-white">Done</Text>
          </Pressable>
        </>
      )}
    </Sheet>
  );
}

function Confirm({
  title,
  body,
  action,
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  title: string;
  body: string;
  action: string;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <>
      <Text className="text-lg font-bold text-gray-900 dark:text-white mb-2">{title}</Text>
      <Text className="text-sm text-gray-500 dark:text-gray-400 leading-5 mb-5">{body}</Text>
      <Notice text={error} />
      <Pressable
        onPress={onConfirm}
        disabled={busy}
        accessibilityRole="button"
        className="items-center justify-center rounded-2xl mt-2 active:opacity-80"
        style={{ height: 50, backgroundColor: "#DC2626" }}
      >
        {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-base font-semibold text-white">{action}</Text>}
      </Pressable>
      <Pressable onPress={onCancel} className="items-center justify-center mt-1" style={{ height: 46 }}>
        <Text className="text-base font-semibold text-gray-500 dark:text-gray-400">Cancel</Text>
      </Pressable>
    </>
  );
}
