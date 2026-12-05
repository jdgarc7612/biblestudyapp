import { Stack, useNavigationContainerRef, usePathname } from "expo-router";
import Head from "expo-router/head";
import { useEffect } from "react";
import "../global.css";

import { AiConsentSheet } from "../components/ai-consent-sheet";
import { ConsentBanner } from "../components/consent-banner";
import { WhatsNewPopup } from "../components/whats-new/whats-new-popup";
import { useAppearanceSync } from "../hooks/use-appearance-sync";
import { recordPlace } from "../hooks/use-back";
import { useGateView } from "../hooks/use-gate-view";
import { trackScreen } from "../lib/activity";
import { initAnalytics, pageView } from "../lib/analytics";
import { useReminders } from "../hooks/use-reminders";
import { initAccount } from "../lib/auth/account";
import { initBetaGate } from "../lib/auth/beta-gate";
import { noteScreen } from "../lib/feedback";
import { focusedPlace, type NavState } from "../lib/nav-trail";
import { initWhatsNew } from "../lib/whats-new-popup";

export default function RootLayout() {
  const pathname = usePathname();
  const gate = useGateView();
  const open = gate === "open";
  useReminders();
  useAppearanceSync();

  useEffect(() => {
    initAnalytics();
    initAccount();
    initBetaGate();
    initWhatsNew();
  }, []);

  // Remembered so feedback can say which screen someone was on.
  useEffect(() => {
    noteScreen(pathname);
    trackScreen(pathname);
    pageView(pathname);
  }, [pathname]);

  // The way back (lib/nav-trail.ts): every screen someone lands on goes on the trail.
  const navRef = useNavigationContainerRef();
  useEffect(() => {
    const record = () => {
      const state = navRef.getRootState() as unknown as NavState | undefined;
      const place = focusedPlace(state);
      if (place) recordPlace(place, state);
    };
    const unsubscribe = navRef.addListener("state", record);
    if (navRef.isReady()) record();
    return unsubscribe;
  }, [navRef]);

  return (
    <>
      <Head>
        <title>Omeora</title>
        <meta name="description" content="Omeora: Bible study companion" />
        <meta name="apple-mobile-web-app-title" content="Omeora" />
      </Head>
      {/* Invite-only test: until the gate says this person may come in, the only screens are
          the welcome, sign-in, privacy and terms. The database enforces the same rule. */}
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={!open}>
          <Stack.Screen name="welcome" />
        </Stack.Protected>
        <Stack.Protected guard={open}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="goal" />
          <Stack.Screen name="feedback" options={{ presentation: "modal" }} />
          <Stack.Screen name="invite-testers" />
          <Stack.Screen name="testers" />
          <Stack.Screen name="notes" />
          <Stack.Screen name="answers/index" />
          <Stack.Screen name="answers/[id]" />
          <Stack.Screen name="journal/index" />
          <Stack.Screen name="journal/entry" />
          <Stack.Screen name="journal/write" />
          <Stack.Screen name="journal/prayer" />
          <Stack.Screen name="listen" />
          <Stack.Screen name="shop" />
          <Stack.Screen name="reminders" />
          <Stack.Screen name="badges" />
          <Stack.Screen name="whats-new" />
          <Stack.Screen name="memory/index" />
          <Stack.Screen name="memory/challenge" />
          <Stack.Screen name="memory/collection/[id]" />
          <Stack.Screen name="memory/join" />
          <Stack.Screen name="memory/review" />
          <Stack.Screen name="friends/index" />
          <Stack.Screen name="friends/username" />
          <Stack.Screen name="friends/blocked" />
          <Stack.Screen name="friends/[id]" />
          <Stack.Screen name="together/join" />
        </Stack.Protected>
        <Stack.Protected guard={gate !== "not-invited"}>
          <Stack.Screen name="sign-in" options={{ presentation: "modal" }} />
        </Stack.Protected>
        <Stack.Screen name="privacy" />
        <Stack.Screen name="terms" />
        <Stack.Screen name="auth-callback" />
      </Stack>
      <ConsentBanner />
      <AiConsentSheet />
      <WhatsNewPopup appOpen={open} />
    </>
  );
}
