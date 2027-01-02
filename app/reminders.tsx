import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { SafeAreaView } from "../components/safe-area-view";

import { BackButton } from "../components/back-button";
import { Sheet } from "../components/memory/sheet";
import { useColorScheme } from "../hooks/use-color-scheme";
import { track } from "../lib/activity";
import { useAccount } from "../lib/auth/account";
import { pushSupport, thisDeviceIsOn, turnOnThisDevice } from "../lib/push";
import { changeNudgeShowText, learnNudgeShowText } from "../lib/nudge-push";
import { deviceTimeZone, reminderFacts } from "../lib/reminder-facts";
import {
  DEFAULT_REMINDERS,
  loadReminderSettings,
  saveReminderSettings,
  sendTestReminder,
  type ReminderSettings,
  type ReminderType,
} from "../lib/reminder-settings";
import { useAppStore } from "../store/useAppStore";

const BLUE = "#4A6FA5";
const EARTH = "#C19A6B";

const TYPES: { type: ReminderType; icon: keyof typeof Ionicons.glyphMap; title: string; detail: string }[] = [
  { type: "reading", icon: "book-outline", title: "Daily reading", detail: "If you haven't read yet that day" },
  { type: "memory", icon: "albums-outline", title: "Memory verses", detail: "When verses are due, and a weekly reminder to add one" },
  { type: "study", icon: "compass-outline", title: "Your study", detail: "When your next study day opens, or a weekly reminder to start one" },
  { type: "encouragement", icon: "sunny-outline", title: "Encouragement", detail: "A short verse to carry with you" },
];

const HOURS = Array.from({ length: 18 }, (_, i) => i + 5); // 5 AM to 10 PM

const timeLabel = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
};
const pad = (n: number) => String(n).padStart(2, "0");

/** Profile > Reminders: push notifications, each type with its own switch and time. */
export default function RemindersScreen() {
  const router = useRouter();
  const dark = useColorScheme() === "dark";
  const user = useAccount((s) => s.user);
  const ready = useAccount((s) => s.ready);
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [deviceOn, setDeviceOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [picking, setPicking] = useState<ReminderType | null>(null);
  const [testNote, setTestNote] = useState<string | null>(null);
  const support = pushSupport();

  useEffect(() => {
    if (!user) return;
    let live = true;
    loadReminderSettings()
      .then((s) => {
        if (!live || !s) return;
        learnNudgeShowText(s.nudge_show_text, useAppStore.getState().walkSteps);
        setSettings(s);
      })
      .catch(() => live && setLoadFailed(true));
    void thisDeviceIsOn().then((on) => live && setDeviceOn(on));
    return () => {
      live = false;
    };
  }, [user]);

  const save = useCallback(async (next: ReminderSettings) => {
    const showTextChanged = settings ? next.nudge_show_text !== settings.nudge_show_text : false;
    setSettings(next);
    const ok = await saveReminderSettings(next, reminderFacts(useAppStore.getState()));
    if (!ok) {
      setNote("That change didn't save. Check your connection and try again.");
      return;
    }
    if (showTextChanged) changeNudgeShowText(next.nudge_show_text, useAppStore.getState().walkSteps);
  }, [settings]);

  const turnOn = async () => {
    if (!settings) return;
    setNote(null);
    setBusy(true);
    const problem = await turnOnThisDevice();
    if (problem) {
      setBusy(false);
      setNote(problem);
      return;
    }
    setDeviceOn(true);
    await save({ ...settings, enabled: true });
    setBusy(false);
    track("reminders_on");
  };

  const turnOff = async () => {
    if (!settings) return;
    setNote(null);
    await save({ ...settings, enabled: false });
    track("reminders_off");
  };

  const test = async () => {
    setTestNote("Sending…");
    const r = await sendTestReminder();
    if (!r) setTestNote("The test couldn't be sent just now. Please try again.");
    else if (r.sent === 0) setTestNote("No device got it. Turn reminders on here again, then try another test.");
    else setTestNote(r.devices > 1 ? `Sent to your ${r.sent} devices.` : "Sent. It should arrive in a few seconds.");
  };

  const pickTime = (type: ReminderType, hhmm: string) => {
    if (!settings) return;
    void save({ ...settings, [`${type}_at`]: hhmm, [type]: true });
  };

  const pickedAt = picking && settings ? (settings[`${picking}_at`] as string) : DEFAULT_REMINDERS.reading_at;
  const pickedHour = Number(pickedAt.slice(0, 2));
  const pickedMinute = Number(pickedAt.slice(3, 5));

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top", "bottom"]}>
      <View className="flex-row items-center justify-between px-5 py-3 border-b border-gray-100 dark:border-gray-800">
        <BackButton fallback="/profile" className="p-1" />
        <Text className="text-base font-semibold text-gray-900 dark:text-white">Reminders</Text>
        <View style={{ width: 28 }} />
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 24, paddingBottom: 48, maxWidth: 640, width: "100%", alignSelf: "center" }}
        showsVerticalScrollIndicator={false}
      >
        <View className="items-center mb-6">
          <View className="w-14 h-14 rounded-full items-center justify-center mb-4" style={{ backgroundColor: `${BLUE}1A` }}>
            <Ionicons name="notifications" size={26} color={BLUE} />
          </View>
          <Text className="text-2xl font-bold text-gray-900 dark:text-white text-center">Reminders</Text>
          <Text className="text-[15px] text-gray-500 dark:text-gray-400 leading-6 text-center mt-2">
            Pick what you’d like a reminder for, and when. Each one only comes when there’s something to do.
          </Text>
        </View>

        {!ready ? (
          <ActivityIndicator color={BLUE} />
        ) : !user ? (
          <Card>
            <Text className="text-[15px] text-gray-700 dark:text-gray-300 leading-6">
              Reminders follow your account, so they reach every device you use. Sign in to turn them on.
            </Text>
            <PrimaryButton label="Sign in" onPress={() => router.push("/sign-in")} />
          </Card>
        ) : support === "home-screen" ? (
          <HomeScreenSteps />
        ) : support === "unsupported" ? (
          <Card>
            <Text className="text-[15px] text-gray-700 dark:text-gray-300 leading-6">
              This browser can’t show notifications. Open Omeora in Chrome, or on iPhone add it to your Home Screen and open it from there.
            </Text>
          </Card>
        ) : loadFailed ? (
          <Card>
            <Text className="text-[15px] text-gray-700 dark:text-gray-300 leading-6">
              Your reminder settings couldn’t load. Check your connection and try again.
            </Text>
          </Card>
        ) : !settings ? (
          <ActivityIndicator color={BLUE} />
        ) : (
          <>
            <Card>
              <View className="flex-row items-center">
                <View className="flex-1 pr-3">
                  <Text className="text-[16px] font-semibold text-gray-900 dark:text-white">Reminders</Text>
                  <Text className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    {settings.enabled ? (deviceOn ? "On, including this device" : "On for your other devices") : "Off"}
                  </Text>
                </View>
                {busy ? (
                  <ActivityIndicator color={BLUE} />
                ) : (
                  <Switch
                    value={settings.enabled && deviceOn}
                    onValueChange={(v) => void (v ? turnOn() : turnOff())}
                    trackColor={{ false: dark ? "#374151" : "#D1D5DB", true: BLUE }}
                    thumbColor="#FFFFFF"
                    {...({ activeThumbColor: "#FFFFFF" } as object)}
                    accessibilityLabel="Reminders"
                  />
                )}
              </View>
              {settings.enabled && !deviceOn && !busy && (
                <Pressable onPress={() => void turnOn()} accessibilityRole="button" className="mt-3 active:opacity-60">
                  <Text className="text-sm font-semibold text-brand-blue">Send them to this device too</Text>
                </Pressable>
              )}
              {note && <Text className="text-xs text-gray-500 dark:text-gray-400 mt-3 leading-5">{note}</Text>}
            </Card>

            {settings.enabled && (
              <>
                <Text className="text-xs font-semibold uppercase tracking-wide text-brand-earth mt-8 mb-2">
                  What and when
                </Text>
                <View className="rounded-2xl bg-gray-50 dark:bg-gray-800">
                  {TYPES.map((t, i) => {
                    const on = settings[t.type];
                    const at = settings[`${t.type}_at`] as string;
                    return (
                      <View
                        key={t.type}
                        className="flex-row items-center px-4 py-3.5"
                        style={i > 0 ? { borderTopWidth: 1, borderTopColor: "#9CA3AF26" } : undefined}
                      >
                        <Ionicons name={t.icon} size={19} color={on ? BLUE : "#9CA3AF"} />
                        <View className="flex-1 ml-3 pr-2">
                          <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">{t.title}</Text>
                          <Text className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{t.detail}</Text>
                          {on && (
                            <Pressable
                              onPress={() => setPicking(t.type)}
                              accessibilityRole="button"
                              accessibilityLabel={`${t.title} time: ${timeLabel(at)}. Change`}
                              className="flex-row items-center self-start mt-2 rounded-full px-3 py-1 active:opacity-70"
                              style={{ backgroundColor: `${BLUE}14` }}
                            >
                              <Ionicons name="time-outline" size={13} color={BLUE} />
                              <Text className="text-[13px] font-semibold text-brand-blue ml-1">{timeLabel(at)}</Text>
                            </Pressable>
                          )}
                        </View>
                        <Switch
                          value={on}
                          onValueChange={(v) => void save({ ...settings, [t.type]: v })}
                          trackColor={{ false: dark ? "#374151" : "#D1D5DB", true: BLUE }}
                          thumbColor="#FFFFFF"
                          {...({ activeThumbColor: "#FFFFFF" } as object)}
                          accessibilityLabel={t.title}
                        />
                      </View>
                    );
                  })}
                  <View className="flex-row items-center px-4 py-3.5" style={{ borderTopWidth: 1, borderTopColor: "#9CA3AF26" }}>
                    <Ionicons name="footsteps-outline" size={19} color={settings.nudges ? BLUE : "#9CA3AF"} />
                    <View className="flex-1 ml-3 pr-2">
                      <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">Nudges and saved steps</Text>
                      <Text className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">At the time you chose for a nudge or a saved step</Text>
                    </View>
                    <Switch
                      value={settings.nudges}
                      onValueChange={(v) => void save({ ...settings, nudges: v })}
                      trackColor={{ false: dark ? "#374151" : "#D1D5DB", true: BLUE }}
                      thumbColor="#FFFFFF"
                      {...({ activeThumbColor: "#FFFFFF" } as object)}
                      accessibilityLabel="Nudges and saved steps"
                    />
                  </View>
                  <View className="flex-row items-center px-4 py-3.5" style={{ borderTopWidth: 1, borderTopColor: "#9CA3AF26" }}>
                    <Ionicons name="chatbubble-ellipses-outline" size={19} color={settings.nudge_show_text ? BLUE : "#9CA3AF"} />
                    <View className="flex-1 ml-3 pr-2">
                      <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">Show what I wrote in the notification</Text>
                      <Text className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        {settings.nudge_show_text
                          ? "On: the notification shows your words, so they're kept with the reminder to send them."
                          : "Off: the notification only says to open your nudge, and your words aren't kept with it."}
                      </Text>
                    </View>
                    <Switch
                      value={settings.nudge_show_text}
                      onValueChange={(v) => void save({ ...settings, nudge_show_text: v })}
                      trackColor={{ false: dark ? "#374151" : "#D1D5DB", true: BLUE }}
                      thumbColor="#FFFFFF"
                      {...({ activeThumbColor: "#FFFFFF" } as object)}
                      accessibilityLabel="Show what I wrote in the notification"
                    />
                  </View>
                </View>
                <Text className="text-xs text-gray-400 dark:text-gray-400 mt-2 px-1 leading-5">
                  Times are in your time zone ({deviceTimeZone().replace(/_/g, " ")}). Reminders set for the same time arrive together.
                </Text>

                {deviceOn && (
                  <View className="items-center mt-8">
                    <Pressable
                      onPress={() => void test()}
                      accessibilityRole="button"
                      className="flex-row items-center rounded-full border px-5 py-2.5 active:opacity-70"
                      style={{ borderColor: `${BLUE}66` }}
                    >
                      <Ionicons name="paper-plane-outline" size={15} color={BLUE} />
                      <Text className="text-sm font-semibold text-brand-blue ml-2">Send a test</Text>
                    </Pressable>
                    {testNote && <Text className="text-xs text-gray-500 dark:text-gray-400 mt-2 text-center">{testNote}</Text>}
                  </View>
                )}
              </>
            )}
          </>
        )}
      </ScrollView>

      <Sheet
        visible={picking !== null}
        title={picking ? `${TYPES.find((t) => t.type === picking)!.title} time` : ""}
        subtitle="Pick the hour that fits your day."
        onClose={() => setPicking(null)}
      >
        <View className="flex-row flex-wrap mt-4" style={{ gap: 8 }}>
          {HOURS.map((h) => {
            const selected = h === pickedHour;
            return (
              <Pressable
                key={h}
                onPress={() => picking && pickTime(picking, `${pad(h)}:${pad(pickedMinute)}`)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                className="items-center justify-center rounded-xl active:opacity-70"
                style={{ width: "22.5%", height: 40, backgroundColor: selected ? BLUE : `${BLUE}12` }}
              >
                <Text className="text-[13px] font-semibold" style={{ color: selected ? "#FFFFFF" : BLUE }}>
                  {timeLabel(`${pad(h)}:00`).replace(":00", "")}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View className="flex-row items-center justify-center mt-5" style={{ gap: 8 }}>
          {[0, 30].map((m) => {
            const selected = m === pickedMinute;
            return (
              <Pressable
                key={m}
                onPress={() => picking && pickTime(picking, `${pad(pickedHour)}:${pad(m)}`)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                className="rounded-full px-4 py-1.5 active:opacity-70"
                style={selected ? { backgroundColor: EARTH } : { borderWidth: 1, borderColor: "#9CA3AF55" }}
              >
                <Text className="text-[13px] font-semibold" style={{ color: selected ? "#FFFFFF" : "#6B7280" }}>
                  :{pad(m)}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <PrimaryButton label={`Done · ${timeLabel(pickedAt)}`} onPress={() => setPicking(null)} />
      </Sheet>
    </SafeAreaView>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <View className="rounded-2xl bg-gray-50 dark:bg-gray-800 px-4 py-4">{children}</View>;
}

function PrimaryButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="items-center justify-center rounded-2xl mt-4 active:opacity-80"
      style={{ height: 48, backgroundColor: BLUE }}
    >
      <Text className="text-base font-semibold text-white">{label}</Text>
    </Pressable>
  );
}

/** iPhone and iPad only show web notifications from the Home Screen app. */
function HomeScreenSteps() {
  const steps = [
    "Tap the Share button in Safari's toolbar.",
    "Choose Add to Home Screen, then Add.",
    "Open Omeora from your Home Screen and come back here.",
  ];
  return (
    <Card>
      <Text className="text-[16px] font-semibold text-gray-900 dark:text-white">Add Omeora to your Home Screen first</Text>
      <Text className="text-[14px] text-gray-500 dark:text-gray-400 leading-6 mt-1 mb-3">
        On iPhone, reminders come through the Omeora icon on your Home Screen.
      </Text>
      {steps.map((s, i) => (
        <View key={s} className="flex-row items-start mt-2">
          <View className="w-6 h-6 rounded-full items-center justify-center mr-3" style={{ backgroundColor: `${BLUE}1A` }}>
            <Text className="text-xs font-bold text-brand-blue">{i + 1}</Text>
          </View>
          <Text className="flex-1 text-[14px] text-gray-700 dark:text-gray-300 leading-6">{s}</Text>
        </View>
      ))}
    </Card>
  );
}
