import { Link } from "expo-router";
import { useSyncExternalStore } from "react";
import { Pressable, Text, View } from "react-native";

import {
  analyticsActive,
  getConsentState,
  openConsentSettings,
  setConsent,
  subscribeConsent,
  type ConsentChoice,
} from "../lib/analytics";

/**
 * The cookie choice for visitors in European time zones (web only; see lib/analytics.ts).
 * Accept and Decline look the same so neither is the easy way out.
 */
export function ConsentBanner() {
  const { open } = useSyncExternalStore(subscribeConsent, getConsentState, getConsentState);
  if (!open) return null;

  const button = (choice: ConsentChoice, label: string) => (
    <Pressable
      onPress={() => setConsent(choice)}
      accessibilityRole="button"
      className="flex-1 items-center justify-center rounded-full border border-gray-300 dark:border-gray-600 px-5 active:opacity-70"
      style={{ minHeight: 42 }}
    >
      <Text className="text-sm font-semibold text-gray-900 dark:text-white">{label}</Text>
    </Pressable>
  );

  return (
    <View
      pointerEvents="box-none"
      style={{ position: "absolute", left: 0, right: 0, bottom: 88, alignItems: "center", paddingHorizontal: 16, zIndex: 50 }}
    >
      <View
        accessibilityLabel="Cookie choice"
        className="w-full rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4"
        style={{ maxWidth: 520, gap: 12, boxShadow: "0 16px 40px -16px rgba(0,0,0,0.45)" }}
      >
        <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300">
          We use Google Analytics cookies to see how people use Omeora. No ads, and we never sell your data.{" "}
          <Link href="/privacy" className="text-brand-blue font-semibold">
            Privacy
          </Link>
        </Text>
        <View className="flex-row" style={{ gap: 10 }}>
          {button("denied", "Decline")}
          {button("granted", "Accept")}
        </View>
      </View>
    </View>
  );
}

/** "Change cookie choice" for the Privacy page. Shows only where Google Analytics runs. */
export function CookieSettingsButton() {
  useSyncExternalStore(subscribeConsent, getConsentState, getConsentState);
  if (!analyticsActive()) return null;
  return (
    <Pressable onPress={openConsentSettings} accessibilityRole="button" className="self-start mb-8 active:opacity-60">
      <Text className="text-base font-semibold text-brand-blue">Change your cookie choice</Text>
    </Pressable>
  );
}
