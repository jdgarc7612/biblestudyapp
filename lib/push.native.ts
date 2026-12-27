/**
 * This device's push sign-up, iPhone and Android build: an Expo push token, sent by the same
 * server and settings as the web app (supabase/functions/push). Permission is asked only when
 * the person turns reminders on.
 */
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { getSupabase } from "./supabase";

export type PushSupport = "ready" | "home-screen" | "unsupported";

const CHANNEL = "reminders";
const OLD_LOCAL_PREFIX = "omeora-memory-";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export function pushSupport(): PushSupport {
  return "ready";
}

export function blockedHelp(): string {
  return Platform.OS === "ios"
    ? "Notifications are off for Omeora. Turn them on in Settings > Notifications > Omeora."
    : "Notifications are off for Omeora. Turn them on in your phone's Settings > Apps > Omeora > Notifications.";
}

async function ensureChannel() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: "Reminders",
    // eslint-plugin-import can't read this enum from the package build; it is exported.
    // eslint-disable-next-line import/namespace
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

async function token(): Promise<string | null> {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return null;
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}

async function register(t: string): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) return false;
  const { error } = await supabase.rpc("register_push_device", { p_kind: "expo", p_endpoint: t, p_platform: Platform.OS });
  return !error;
}

/** Earlier builds scheduled memory reminders on the phone itself; the server sends them now. */
async function clearOldLocalReminders() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.identifier.startsWith(OLD_LOCAL_PREFIX))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
  );
}

export async function turnOnThisDevice(): Promise<string | null> {
  try {
    await ensureChannel();
    let status = await Notifications.getPermissionsAsync();
    if (!status.granted && status.canAskAgain) status = await Notifications.requestPermissionsAsync();
    if (!status.granted) return blockedHelp();
    const t = await token();
    if (!t) return "Reminders couldn't be set up just now. Please try again.";
    void clearOldLocalReminders().catch(() => {});
    return (await register(t)) ? null : "Reminders couldn't be set up just now. Please try again.";
  } catch {
    return "Reminders couldn't be set up on this phone. Please try again.";
  }
}

export async function thisDeviceIsOn(): Promise<boolean> {
  try {
    return (await Notifications.getPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

export async function refreshThisDevice(): Promise<void> {
  try {
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    await clearOldLocalReminders();
    const t = await token();
    if (t) await register(t);
  } catch {
    // Reminders are a nicety; never let them break the app.
  }
}

export async function forgetThisDevice(): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  try {
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    const t = await token();
    if (t) await supabase.rpc("remove_push_device", { p_endpoint: t });
  } catch {
    // Nothing to forget.
  }
}

/** Opens the screen a tapped reminder points to, including one tapped while the app was closed. */
export function onReminderTap(open: (url: string) => void): () => void {
  const handle = (r: Notifications.NotificationResponse | null) => {
    const url = r?.notification.request.content.data?.url;
    if (typeof url === "string" && url.startsWith("/")) open(url);
  };
  void Notifications.getLastNotificationResponseAsync().then(handle).catch(() => {});
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}

/** The store apps are already on the Home Screen, so there's no tip to show. */
export function homeScreenTipKind(): "apple" | "other" | null {
  return null;
}
