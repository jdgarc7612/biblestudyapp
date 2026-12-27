import Ionicons from "@expo/vector-icons/Ionicons";
import { usePathname, useRouter, type Href } from "expo-router";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Modal } from "../duo-modal";

import { getAiConsentState, subscribeAiConsent } from "../../lib/ai-consent";
import { homeScreenTipKind } from "../../lib/push";
import { LATEST_RELEASE, visibleItems, type WhatsNewItem } from "../../lib/whats-new";
import { dismissWhatsNew, subscribeWhatsNew, whatsNewPending } from "../../lib/whats-new-popup";
import { WhatsNewList } from "./whats-new-list";

/** Screens where the popup waits: sign-in, the goal question and the legal pages. */
const WAIT_ON = ["/welcome", "/sign-in", "/goal", "/auth-callback", "/privacy", "/terms"];

/**
 * Shown once per release to people who used Omeora before it (lib/whats-new-popup.ts), a
 * moment after they land, and never over sign-in, the goal question or the AI notice.
 */
export function WhatsNewPopup({ appOpen }: { appOpen: boolean }) {
  const pending = useSyncExternalStore(subscribeWhatsNew, whatsNewPending, whatsNewPending);
  const consent = useSyncExternalStore(subscribeAiConsent, getAiConsentState, getAiConsentState);
  const pathname = usePathname();
  const router = useRouter();
  const calm = pending && appOpen && !consent.open && !WAIT_ON.includes(pathname);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!calm) {
      setVisible(false);
      return;
    }
    const t = setTimeout(() => setVisible(true), 900);
    return () => clearTimeout(t);
  }, [calm]);

  if (!LATEST_RELEASE || !visible) return null;
  const items = visibleItems(LATEST_RELEASE.items, homeScreenTipKind() !== null);

  const tryIt = (item: WhatsNewItem) => {
    dismissWhatsNew(item.id);
    if (item.href) router.push(item.href as Href);
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => dismissWhatsNew("close")}>
      <View className="flex-1 items-center justify-center px-5" style={{ backgroundColor: "#00000066" }}>
        <View
          accessibilityViewIsModal
          className="w-full rounded-3xl bg-white dark:bg-gray-900 pt-6 pb-5"
          style={{ maxWidth: 440, maxHeight: "88%" }}
        >
          <View className="flex-row items-start px-6 mb-4">
            <View className="flex-1">
              <Text className="text-xs font-semibold uppercase tracking-wide text-brand-earth">What&apos;s new</Text>
              <Text className="text-xl font-semibold text-gray-900 dark:text-white mt-1">{LATEST_RELEASE.title}</Text>
            </View>
            <Pressable
              onPress={() => dismissWhatsNew("close")}
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={10}
              className="p-1 -mr-1 active:opacity-60"
            >
              <Ionicons name="close" size={22} color="#9CA3AF" />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 24 }} showsVerticalScrollIndicator={false}>
            <WhatsNewList items={items} onTry={tryIt} />
          </ScrollView>
          <View className="px-6 mt-5">
            <Pressable
              onPress={() => dismissWhatsNew("done")}
              accessibilityRole="button"
              className="items-center justify-center rounded-full bg-brand-blue active:opacity-80"
              style={{ minHeight: 46 }}
            >
              <Text className="text-base font-semibold text-white">Got it</Text>
            </Pressable>
            <Text className="text-center text-xs text-gray-400 dark:text-gray-400 mt-3">
              You can find this again in Profile, under What&apos;s new.
            </Text>
          </View>
        </View>
      </View>
    </Modal>
  );
}
