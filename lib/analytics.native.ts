/** Google Analytics runs on the web app only (lib/analytics.ts). On iPhone and Android these do nothing. */
export type AnalyticsEvent = "sign_up" | "login" | "verse_memorized" | "memory_practice_complete" | "listen_play";

export function analyticsPath(pathname: string): string {
  return pathname;
}
export function initAnalytics() {}
export function pageView(_pathname: string) {}
export function analyticsEvent(_name: AnalyticsEvent, _params?: Record<string, string | number>) {}
