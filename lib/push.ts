/**
 * This device's push sign-up, web version: Web Push through a small service worker
 * (public/sw.js). On iPhone and iPad it works only from the Home Screen app (iOS 16.4+); in
 * Android and desktop browsers it works in the browser. The iPhone and Android apps use
 * push.native.ts (Expo push) with the same server and settings.
 */
import { getSupabase } from "./supabase";

export type PushSupport = "ready" | "home-screen" | "unsupported";

const SW_URL = "/sw.js";

function isAppleMobile() {
  const nav = navigator as Navigator & { standalone?: boolean };
  return /iPad|iPhone|iPod/.test(nav.userAgent) || (nav.platform === "MacIntel" && nav.maxTouchPoints > 1);
}

function isStandalone() {
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia?.("(display-mode: standalone)").matches === true;
}

export function pushSupport(): PushSupport {
  if (typeof window === "undefined" || typeof navigator === "undefined") return "unsupported";
  const capable = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (isAppleMobile() && !isStandalone()) return "home-screen";
  return capable ? "ready" : "unsupported";
}

/** Where to turn notifications back on, for this kind of device. */
export function blockedHelp(): string {
  if (typeof navigator !== "undefined" && isAppleMobile()) {
    return "Notifications are off for Omeora. Turn them on in your iPhone's Settings > Notifications > Omeora.";
  }
  return "Notifications are blocked for this site. Allow them in your browser's site settings, then try again.";
}

function platformLabel() {
  const ua = navigator.userAgent;
  if (isAppleMobile()) return "ios-web";
  if (/Android/i.test(ua)) return "android-web";
  return "desktop-web";
}

function keyBytes(b64u: string): Uint8Array<ArrayBuffer> {
  const s = b64u.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(s + "=".repeat((4 - (s.length % 4)) % 4));
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function sameKey(a: ArrayBuffer | null | undefined, b: Uint8Array) {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
}

async function serverKey(): Promise<string | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  let { data } = await supabase.rpc("push_public_key");
  if (!data) {
    await supabase.functions.invoke("push", { body: { action: "init" } });
    ({ data } = await supabase.rpc("push_public_key"));
  }
  return typeof data === "string" ? data : null;
}

async function register(sub: PushSubscription): Promise<boolean> {
  const supabase = getSupabase();
  const json = sub.toJSON();
  if (!supabase || !json.keys?.p256dh || !json.keys?.auth) return false;
  const { error } = await supabase.rpc("register_push_device", {
    p_kind: "web",
    p_endpoint: sub.endpoint,
    p_p256dh: json.keys.p256dh,
    p_auth: json.keys.auth,
    p_platform: platformLabel(),
  });
  return !error;
}

/**
 * Asks for permission (call straight from a tap: iPhone only asks then) and signs this device
 * up. Resolves null when it worked, or a message to show.
 */
export async function turnOnThisDevice(): Promise<string | null> {
  const support = pushSupport();
  if (support === "home-screen") return "Add Omeora to your Home Screen first, then turn reminders on from there.";
  if (support === "unsupported") return "This browser can't show notifications.";
  try {
    const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (permission !== "granted") return blockedHelp();
    const reg = await navigator.serviceWorker.register(SW_URL);
    await navigator.serviceWorker.ready;
    const key = await serverKey();
    if (!key) return "Reminders couldn't be set up just now. Please try again.";
    const appKey = keyBytes(key);
    let sub = await reg.pushManager.getSubscription();
    if (sub && !sameKey(sub.options.applicationServerKey, appKey)) {
      await sub.unsubscribe();
      sub = null;
    }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appKey });
    return (await register(sub)) ? null : "Reminders couldn't be set up just now. Please try again.";
  } catch {
    return "Reminders couldn't be set up on this device. Please try again.";
  }
}

/** True when this device is signed up and allowed to show notifications. */
export async function thisDeviceIsOn(): Promise<boolean> {
  if (pushSupport() !== "ready" || Notification.permission !== "granted") return false;
  try {
    const reg = await navigator.serviceWorker.getRegistration(SW_URL);
    return !!(await reg?.pushManager.getSubscription());
  } catch {
    return false;
  }
}

/** Quietly re-sends this device's sign-up (browsers can renew it). Never asks for anything. */
export async function refreshThisDevice(): Promise<void> {
  if (pushSupport() !== "ready" || Notification.permission !== "granted") return;
  try {
    const reg = await navigator.serviceWorker.getRegistration(SW_URL);
    const sub = await reg?.pushManager.getSubscription();
    if (sub) await register(sub);
  } catch {
    // Reminders are a nicety; never let them break the app.
  }
}

/** Stops sending to this device for the signed-in account (on sign-out). Keeps the permission. */
export async function forgetThisDevice(): Promise<void> {
  const supabase = getSupabase();
  if (!supabase || pushSupport() !== "ready") return;
  try {
    const reg = await navigator.serviceWorker.getRegistration(SW_URL);
    const sub = await reg?.pushManager.getSubscription();
    if (sub) await supabase.rpc("remove_push_device", { p_endpoint: sub.endpoint });
  } catch {
    // Nothing to forget.
  }
}

const OPEN_CACHE = "omeora-open";
const OPEN_KEY = "/__omeora-open";
const OPEN_FRESH_MS = 10 * 60 * 1000;

/** Takes the reminder tap the service worker left (public/sw.js), once. */
async function takeTappedReminder(): Promise<string | null> {
  if (typeof caches === "undefined") return null;
  try {
    const cache = await caches.open(OPEN_CACHE);
    const hit = await cache.match(OPEN_KEY);
    if (!hit) return null;
    const { url, at } = (await hit.json()) as { url?: unknown; at?: unknown };
    // Whoever deletes it first opens it, so a message and a wake can't both open it.
    if (!(await cache.delete(OPEN_KEY))) return null;
    if (typeof url !== "string" || !url.startsWith("/") || url.startsWith("//")) return null;
    if (typeof at !== "number" || Date.now() - at > OPEN_FRESH_MS) return null;
    return url;
  } catch {
    return null;
  }
}

/**
 * Opens the screen a tapped reminder points to. The service worker tells an open app by
 * message; when it had to start the app, the app finds the tap on launch or when it comes back
 * into view, since iPhone's Home Screen app may open at Home instead of the address it was given.
 */
export function onReminderTap(open: (url: string) => void): () => void {
  if (typeof window === "undefined" || typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return () => {};
  }
  const check = async () => {
    const url = await takeTappedReminder();
    if (!url) return;
    const here = window.location.pathname + window.location.search;
    if (url !== here) open(url);
  };
  const onMessage = (event: MessageEvent) => {
    if (event.data?.type === "omeora-open") void check();
  };
  const onVisible = () => {
    if (document.visibilityState === "visible") void check();
  };
  navigator.serviceWorker.addEventListener("message", onMessage);
  document.addEventListener("visibilitychange", onVisible);
  void check();
  return () => {
    navigator.serviceWorker.removeEventListener("message", onMessage);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

/**
 * Whether to suggest saving Omeora to the Home Screen (the What's new tip): only in a browser
 * tab, never once it already runs from the Home Screen. "apple" gets Safari's Share steps.
 */
export function homeScreenTipKind(): "apple" | "other" | null {
  if (typeof window === "undefined" || typeof navigator === "undefined") return null;
  if (isStandalone()) return null;
  return isAppleMobile() ? "apple" : "other";
}
