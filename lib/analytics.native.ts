/** Google Analytics runs on the web app only (lib/analytics.ts). On iPhone and Android these do nothing. */
export type AnalyticsEvent = "sign_up" | "login" | "verse_memorized" | "memory_practice_complete" | "listen_play";
export type ConsentChoice = "granted" | "denied";
export interface ConsentState {
  open: boolean;
  choice: ConsentChoice | null;
}

const closed: ConsentState = { open: false, choice: null };

export function analyticsPath(pathname: string): string {
  return pathname;
}
export function asksForConsent(_timeZone: string): boolean {
  return false;
}
export function initAnalytics() {}
export function pageView(_pathname: string) {}
export function analyticsEvent(_name: AnalyticsEvent, _params?: Record<string, string | number>) {}
export function getConsentState(): ConsentState {
  return closed;
}
export function subscribeConsent(_listener: () => void): () => void {
  return () => {};
}
export function setConsent(_choice: ConsentChoice) {}
export function openConsentSettings() {}
export function analyticsActive(): boolean {
  return false;
}
