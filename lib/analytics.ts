/**
 * Google Analytics (GA4) for the web app at app.omeora.com. Native builds use analytics.native.ts,
 * which does nothing.
 *
 * Only page paths and a few named events are sent. Never an email, name, account id, note,
 * prayer, journal text or AI text. The address sent is always the path alone, so a sign-in
 * code or anything else in a link's query or hash never reaches Google. Paths that carry an
 * id (an answer, a memory collection) are sent as their pattern.
 *
 * It only runs on app.omeora.com, so local builds and previews don't count as visits.
 */
import { normalizeScreen } from "./activity-events";

export const GA_ID = "G-W4RVCXRC6R";
const HOST = "app.omeora.com";

export type AnalyticsEvent = "sign_up" | "login" | "verse_memorized" | "memory_practice_complete" | "listen_play";

type Gtag = (...args: unknown[]) => void;
declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
  }
}

let ready = false;

/** The path GA sees: no query or hash, and ids replaced by the route's pattern. */
export function analyticsPath(pathname: string): string {
  const { screen } = normalizeScreen(pathname);
  if (screen === "/answers/[id]" || screen === "/memory/collection/[id]") return screen;
  return (pathname || "/").split(/[?#]/)[0].replace(/\/+$/, "") || "/";
}

/** Loads gtag.js once. Page views are sent by hand on each route change (see pageView). */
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
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.appendChild(script);

  const path = analyticsPath(window.location.pathname);
  window.gtag("js", new Date());
  window.gtag("config", GA_ID, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    page_location: window.location.origin + path,
    page_referrer: cleanReferrer(),
  });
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
  if (!ready || !window.gtag) return;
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
  if (!ready || !window.gtag) return;
  window.gtag("event", name, params ?? {});
}
