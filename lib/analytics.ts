/**
 * Google Analytics (GA4) for the web app at app.omeora.com. Native builds use analytics.native.ts,
 * which does nothing.
 *
 * Only page paths and a few named events are sent. Never an email, name, account id, note,
 * prayer, nudge, journal text or AI text. The address sent is always the path alone, so a sign-in
 * code or anything else in a link's query or hash never reaches Google. Paths that carry an
 * id (an answer, a memory collection) are sent as their pattern.
 *
 * It only runs on app.omeora.com, so local builds and previews don't count as visits. Visitors in
 * European time zones see a cookie banner (components/consent-banner.tsx) first, and the choice
 * is kept in an omeora_consent cookie shared with omeora.com.
 */
import { normalizeScreen } from "./activity-events";

export const GA_ID = "G-W4RVCXRC6R";
const HOST = "app.omeora.com";

export type AnalyticsEvent = "sign_up" | "login" | "verse_memorized" | "memory_practice_complete" | "listen_play" | "nudge_saved";

type Gtag = (...args: unknown[]) => void;
declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
  }
}

let ready = false;
let loaded = false;

/** Regions where Google treats analytics as off until someone says yes (EEA, UK, Switzerland). */
const CONSENT_REGIONS = [
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT",
  "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "IS", "LI", "NO", "GB", "CH",
];

export type ConsentChoice = "granted" | "denied";
export interface ConsentState {
  /** True while the cookie banner should show. */
  open: boolean;
  choice: ConsentChoice | null;
}

const CONSENT_COOKIE = "omeora_consent";
let consent: ConsentState = { open: false, choice: null };
const listeners = new Set<() => void>();
function setConsentState(next: ConsentState) {
  consent = next;
  listeners.forEach((l) => l());
}
export function getConsentState(): ConsentState {
  return consent;
}
export function subscribeConsent(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** People in European time zones are asked before Google Analytics runs. */
export function asksForConsent(timeZone: string): boolean {
  return /^(Europe|Arctic)\//.test(timeZone) || /^Atlantic\/(Reykjavik|Canary|Madeira|Azores|Faroe)$/.test(timeZone);
}

function readChoice(): ConsentChoice | null {
  const m = document.cookie.match(/(?:^|; )omeora_consent=(granted|denied)/);
  return m ? (m[1] as ConsentChoice) : null;
}

function loadScript() {
  if (loaded) return;
  loaded = true;
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.appendChild(script);
}

/** The path GA sees: no query or hash, and ids replaced by the route's pattern. */
export function analyticsPath(pathname: string): string {
  const { screen } = normalizeScreen(pathname);
  if (screen === "/answers/[id]" || screen === "/memory/collection/[id]" || screen === "/nudge") return screen;
  return (pathname || "/").split(/[?#]/)[0].replace(/\/+$/, "") || "/";
}

/**
 * Sets up gtag with Consent Mode v2 (ads storage always off; analytics off by default in the
 * EEA, UK and Switzerland). gtag.js itself loads only once it may run: right away for most
 * people, and after Accept for anyone the banner asks. Page views are sent by hand (pageView).
 */
export function initAnalytics() {
  if (ready || typeof window === "undefined" || typeof document === "undefined") return;
  if (window.location.hostname !== HOST) return;
  ready = true;

  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    // gtag.js reads the `arguments` object itself, so this must stay a plain function.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };
  const gtag = window.gtag;
  gtag("consent", "default", {
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    analytics_storage: "granted",
  });
  gtag("consent", "default", { analytics_storage: "denied", region: CONSENT_REGIONS });

  let timeZone = "";
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    // Unknown time zone: treated as not asked; Google's region default still applies.
  }
  const ask = asksForConsent(timeZone);
  const choice = readChoice();
  if (choice) gtag("consent", "update", { analytics_storage: choice });

  const path = analyticsPath(window.location.pathname);
  gtag("js", new Date());
  gtag("config", GA_ID, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    page_location: window.location.origin + path,
    page_referrer: cleanReferrer(),
  });
  if (choice === "granted" || (!ask && choice !== "denied")) loadScript();
  setConsentState({ open: ask && !choice, choice });
}

/** Saves Accept or Decline for omeora.com and app.omeora.com, for a year. */
export function setConsent(choice: ConsentChoice) {
  if (!ready || !window.gtag) return;
  document.cookie = `${CONSENT_COOKIE}=${choice}; Max-Age=31536000; Path=/; SameSite=Lax; Domain=omeora.com; Secure`;
  window.gtag("consent", "update", { analytics_storage: choice });
  if (choice === "granted") loadScript();
  setConsentState({ open: false, choice });
}

/** Opens the banner again so someone can change their choice. */
export function openConsentSettings() {
  if (!ready) return;
  setConsentState({ ...consent, open: true });
}

/** Whether this build measures traffic at all (only the live web app does). */
export function analyticsActive(): boolean {
  return ready;
}

function cleanReferrer(): string {
  try {
    if (!document.referrer) return "";
    const r = new URL(document.referrer);
    return r.origin + r.pathname;
  } catch {
    return "";
  }
}

let lastPath = "";

/** One page view per route change. */
export function pageView(pathname: string) {
  if (!ready || !window.gtag || consent.choice === "denied") return;
  const path = analyticsPath(pathname);
  if (path === lastPath) return;
  lastPath = path;
  const location = window.location.origin + path;
  // Set for every later event too, so none of them carries the full address.
  window.gtag("set", { page_location: location, page_path: path, page_title: normalizeScreen(path).screen });
  window.gtag("event", "page_view", { page_location: location, page_path: path, page_title: normalizeScreen(path).screen });
}

/** A named event. Params must be things the app built (a method, a count), never typed text. */
export function analyticsEvent(name: AnalyticsEvent, params?: Record<string, string | number>) {
  if (!ready || !window.gtag || consent.choice === "denied") return;
  window.gtag("event", name, params ?? {});
}
