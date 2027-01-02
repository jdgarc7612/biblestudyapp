import { BadgeCelebrations } from "../components/badges/badge-celebrations";
import { type ErrorBoundaryProps, Stack, useNavigationContainerRef, usePathname, useRouter } from "expo-router";
import Head from "expo-router/head";
import { useEffect, useState } from "react";
import { ActivityIndicator, Image, Platform, Pressable, Text, View } from "react-native";
import * as SplashScreen from "expo-splash-screen";
import "../global.css";

import { AiConsentSheet } from "../components/ai-consent-sheet";
import { NudgeLockScreenSheet } from "../components/nudge-lock-screen";
import { SafeAreaView } from "../components/safe-area-view";
import { DuoSafeArea } from "../components/duo-safe-area";
import { useDuoRotation } from "../hooks/use-duo-rotation";
import { useDuo } from "../hooks/use-duo";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ConsentBanner } from "../components/consent-banner";
import { WhatsNewPopup } from "../components/whats-new/whats-new-popup";
import { useAppearanceSync } from "../hooks/use-appearance-sync";
import { useColorScheme } from "../hooks/use-color-scheme";
import { recordPlace } from "../hooks/use-back";
import { useGateView } from "../hooks/use-gate-view";
import { trackScreen } from "../lib/activity";
import { logClientError } from "../lib/client-errors";
import { initAnalytics, pageView } from "../lib/analytics";
import { useAppFonts } from "../lib/app-fonts";
import { useReminders } from "../hooks/use-reminders";
import { initAccount } from "../lib/auth/account";
import { initBetaGate } from "../lib/auth/beta-gate";
import { noteScreen } from "../lib/feedback";
import { focusedPlace, type NavState } from "../lib/nav-trail";
import { initWhatsNew } from "../lib/whats-new-popup";

const BLUE = "#4A6FA5";

/**
 * Shown in place of a screen that crashed. Try again re-renders it; Send feedback opens the
 * feedback form instead. One short row about the crash goes to the error log (lib/client-errors.ts).
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const router = useRouter();
  const pathname = usePathname();
  const dark = useColorScheme() === "dark";

  useEffect(() => {
    logClientError(error, pathname);
  }, [error, pathname]);

  const sendFeedback = () => {
    // Swap the broken screen for the form first, so trying again shows the form, not the crash.
    router.replace("/feedback");
    retry();
  };

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900">
      <View className="flex-1 items-center justify-center px-8">
        <View className="w-full items-center" style={{ maxWidth: 360 }}>
          <Image
            source={
              dark ? require("../assets/images/omeora-mark-dark.png") : require("../assets/images/omeora-mark-light.png")
            }
            accessibilityRole="image"
            accessibilityLabel="Omeora"
            resizeMode="contain"
            style={{ width: 56, height: 56 }}
          />
          <Text
            className="text-[22px] leading-[28px] font-bold text-gray-900 dark:text-white text-center mt-5"
            accessibilityRole="header"
          >
            Something went wrong on this screen.
          </Text>
          <Text className="text-[15px] leading-[21px] text-gray-500 dark:text-gray-400 text-center mt-2">
            Your study is safe. Try again, or tell us what happened.
          </Text>
          <Pressable
            onPress={retry}
            accessibilityRole="button"
            className="w-full h-[52px] rounded-2xl items-center justify-center mt-7 active:opacity-80"
            style={{ backgroundColor: BLUE }}
          >
            <Text className="text-base font-semibold text-white">Try again</Text>
          </Pressable>
          <Pressable
            onPress={sendFeedback}
            accessibilityRole="button"
            className="w-full h-11 mt-1.5 items-center justify-center active:opacity-60"
          >
            <Text className="text-[15px] font-medium text-brand-blue">Send feedback</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

// Hold the splash while the app's serif loads (at most a moment; see lib/app-fonts.ts).
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const fontsReady = useAppFonts();
  const pathname = usePathname();
  const gate = useGateView();
  const open = gate === "open";
  const [gateChecked, setGateChecked] = useState(false);
  useReminders(open && fontsReady);
  useAppearanceSync();
  useDuoRotation();

  useEffect(() => {
    initAnalytics();
    initAccount();
    initBetaGate();
    initWhatsNew();
  }, []);

  useEffect(() => {
    if (gate !== "loading") setGateChecked(true);
  }, [gate]);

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

  useEffect(() => {
    if (fontsReady) SplashScreen.hideAsync().catch(() => {});
  }, [fontsReady]);

  if (!fontsReady) return null;
  // On a cold start, don't let the protected stack discard its initial URL while
  // the beta check is still running. Once mounted, keep the navigator mounted.
  if (gate === "loading" && !gateChecked) {
    return (
      <View className="flex-1 items-center justify-center bg-white dark:bg-gray-900">
        <ActivityIndicator accessibilityLabel="Opening Omeora" color={BLUE} />
      </View>
    );
  }

  return (
    <DuoSafeArea>
      {/* Page title and meta tags are for the web app only. On iPhone, expo-router's Head
          turns on Handoff and shows an alert asking for an origin, so it stays off there. */}
      {Platform.OS === "web" ? (
        <Head>
          <title>Omeora</title>
          <meta name="description" content="Omeora: Bible study companion" />
          <meta name="apple-mobile-web-app-title" content="Omeora" />
        </Head>
      ) : null}
      {/* Invite-only test: until the gate says this person may come in, the only screens are
          the welcome, sign-in, privacy and terms. The database enforces the same rule. */}
      {/* redirectTo matters on a cold start: without it, Expo Router falls back to the first
          screen outside every guard (privacy, terms) and a signed-out phone opens on a page
          with no way to sign in. */}
      <AppStack>
        <Stack.Protected guard={!open} redirectTo="/">
          <Stack.Screen name="welcome" />
        </Stack.Protected>
        <Stack.Protected guard={open} redirectTo="/welcome">
          {/* The tabs keep the Duo's status strip for their rail (app/(tabs)/_layout.tsx). */}
          <Stack.Screen name="(tabs)" options={{ contentStyle: NO_SIDE_PADDING }} />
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
          <Stack.Screen name="nudge" />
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
          <Stack.Screen name="account" />
          <Stack.Screen name="tab-bar" />
          <Stack.Screen name="church/find" />
          <Stack.Screen name="church/add" />
          <Stack.Screen name="church/[id]" />
          <Stack.Screen name="church/staff" />
          <Stack.Screen name="circles/start" />
          <Stack.Screen name="circles/[id]" />
          <Stack.Screen name="circles/check-in" />
        </Stack.Protected>
        <Stack.Protected guard={gate !== "not-invited"}>
          <Stack.Screen name="sign-in" options={{ presentation: "modal" }} />
        </Stack.Protected>
        <Stack.Screen name="privacy" />
        <Stack.Screen name="terms" />
        <Stack.Screen name="auth-callback" />
        {/* A parent's OK for a circle opens from an email, with no sign-in. */}
        <Stack.Screen name="parent-ok" />
      </AppStack>
      <ConsentBanner />
      <AiConsentSheet />
      <NudgeLockScreenSheet />
      <WhatsNewPopup appOpen={open} />
      {open ? <BadgeCelebrations /> : null}
    </DuoSafeArea>
  );
}

const NO_SIDE_PADDING = { paddingLeft: 0, paddingRight: 0 };

/**
 * iPhone Duo: the status strip (time, signal, camera) runs down one side of the screen. The tabs
 * put their rail there, but every other full page (a prayer, a journal entry, a friend, a circle)
 * drew under it, so text ran beneath the time (Josh, Jan 2). Those pages now stay out of the strip.
 * Lives inside DuoSafeArea so it reads the same insets the tabs do, on the web too.
 */
function AppStack({ children }: { children: React.ReactNode }) {
  const duo = useDuo();
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === "dark";
  const left = duo && insets.left >= 40 ? insets.left : 0;
  const right = duo && insets.right >= 40 ? insets.right : 0;
  const side =
    left || right
      ? { paddingLeft: left, paddingRight: right, backgroundColor: isDark ? "#111827" : "#FFFFFF" }
      : undefined;
  return <Stack screenOptions={{ headerShown: false, ...(side ? { contentStyle: side } : null) }}>{children}</Stack>;
}
