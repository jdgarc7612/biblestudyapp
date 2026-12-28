import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, Animated, Easing, Pressable, ScrollView, Text, View } from "react-native";
import { Modal } from "../duo-modal";

import { serifFont } from "../../constants/fonts";
import { useBadges } from "../../hooks/use-badges";
import { useSettled } from "../../hooks/use-nudge-tip";
import { getAiConsentState, subscribeAiConsent } from "../../lib/ai-consent";
import { useAccount } from "../../lib/auth/account";
import { badgeKey, freshBadgeAwards, storedTiers, type BadgeState } from "../../lib/badges";
import { useSocial } from "../../lib/friends";
import { getRemoteSyncRevision } from "../../lib/sync";
import { subscribeWhatsNew, whatsNewPending } from "../../lib/whats-new-popup";
import { useAppStore } from "../../store/useAppStore";
import { BadgeArt } from "./badge-art";

/** One app-wide award queue. Loading saved history never interrupts a reader. */
export function BadgeCelebrations() {
  const settled = useSettled();
  const account = useAccount((s) => s.user?.id ?? "guest");
  return settled ? <AwardQueue key={account} /> : null;
}

function AwardQueue() {
  const badges = useBadges();
  const socialReady = useSocial((s) => s.loadedFor !== null);
  const previous = useRef<{ badges: BadgeState[]; remoteRevision: number; socialReady: boolean } | null>(null);
  const [queue, setQueue] = useState<BadgeState[]>([]);

  useEffect(() => {
    const store = useAppStore.getState();
    const remoteRevision = getRemoteSyncRevision();
    const before = previous.current;
    previous.current = { badges, remoteRevision, socialReady };
    // A local streak can also earn a legacy token milestone on the same tap. That key
    // must not suppress the new badge animation; the previous snapshot handles old streaks.
    const recorded = storedTiers(store.milestonesAchieved.filter((key) => key.startsWith("badge:")));
    const awards = freshBadgeAwards(before?.remoteRevision === remoteRevision ? before.badges : null, badges, recorded);
    // Friends and groups finish loading separately from account progress. Their initial
    // fetch is also history, not an unlock caused by a tap on this device.
    const local = awards.filter((badge) => before?.socialReady || !socialReady ||
      (badge.def.id !== "first-friend" && badge.def.id !== "together"));
    if (local.length > 0) setQueue((current) => [...current, ...local]);
    const keys = badges.filter((badge) => badge.tier > 0).map((badge) => badgeKey(badge.def.id, badge.tier));
    store.recordBadges(keys);
  }, [badges, socialReady]);

  const releasePending = useSyncExternalStore(subscribeWhatsNew, whatsNewPending, whatsNewPending);
  const aiConsent = useSyncExternalStore(subscribeAiConsent, getAiConsentState, getAiConsentState);
  const current = queue[0];
  if (!current || releasePending || aiConsent.open) return null;
  return <BadgeCelebration badge={current} onClose={() => setQueue((items) => items.slice(1))} more={queue.length > 1} />;
}

export function BadgeCelebration({ badge, onClose, more = false, preview = false }: {
  badge: BadgeState; onClose: () => void; more?: boolean; preview?: boolean;
}) {
  const id = badgeKey(badge.def.id, badge.tier);
  const [detailedId, setDetailedId] = useState<string | null>(null);
  const details = detailedId === id;
  const motion = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let active = true;
    let animation: Animated.CompositeAnimation | null = null;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!active || reduce) return;
      motion.setValue(0);
      animation = Animated.timing(motion, { toValue: 1, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: true });
      animation.start();
    }).catch(() => {});
    return () => { active = false; animation?.stop(); };
  }, [id, motion]);
  const goal = badge.def.goals[badge.tier - 1];

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <View className="flex-1 justify-center px-5" style={{ backgroundColor: "#0C121ED9" }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingVertical: 24 }} keyboardShouldPersistTaps="handled">
          <View accessibilityViewIsModal className="self-center w-full rounded-3xl bg-white dark:bg-[#192333] px-6 pt-7 pb-5" style={{ maxWidth: 400 }}>
            <Text className="text-center text-xs uppercase tracking-widest font-bold text-[#8A602E] dark:text-[#F1C884]">
              {preview ? "Preview · Badge earned" : badge.tier > 1 ? "New tier earned" : "Badge earned"}
            </Text>
            <Animated.View
              style={{
                alignItems: "center",
                justifyContent: "center",
                marginTop: 8,
                opacity: motion.interpolate({ inputRange: [0, 0.28, 1], outputRange: [0.45, 1, 1] }),
                transform: [{ scale: motion.interpolate({ inputRange: [0, 0.68, 1], outputRange: [0.64, 1.08, 1] }) }, { rotate: motion.interpolate({ inputRange: [0, 1], outputRange: ["-12deg", "0deg"] }) }],
              }}
            >
              <View style={{ position: "absolute", width: 148, height: 148, borderRadius: 74, borderWidth: 1, borderColor: "#C7985838", backgroundColor: "#C7985817" }} />
              <Text accessibilityElementsHidden importantForAccessibility="no" className="absolute top-4 right-8 text-[23px] text-[#C39759]">✦</Text>
              <Text accessibilityElementsHidden importantForAccessibility="no" className="absolute bottom-7 left-8 text-[16px] text-[#C39759]">✧</Text>
              <BadgeArt badge={badge} size={152} />
            </Animated.View>
            <Text accessibilityRole="header" style={{ fontFamily: serifFont }} className="text-[27px] leading-9 text-center text-gray-900 dark:text-white">
              {badge.def.name}
            </Text>
            <Text className="mt-2 mb-6 text-[15px] leading-5 text-center text-gray-600 dark:text-gray-300">{badge.def.what(goal)}</Text>
            {details ? (
              <View className="mb-4 rounded-xl bg-gray-100 dark:bg-gray-800 px-3 py-3" style={{ gap: 7 }}>
                {badge.def.goals.map((target, index) => (
                  <Text key={target} className="text-[14px] leading-5 text-gray-800 dark:text-gray-100">
                    {index < badge.tier ? "Earned: " : "To earn: "}{badge.def.what(target)}
                  </Text>
                ))}
                {badge.def.ref ? <Text className="text-[13px] text-gray-600 dark:text-gray-300">{badge.def.ref}</Text> : null}
              </View>
            ) : (
              <Pressable accessibilityRole="button" onPress={() => setDetailedId(id)} className="items-center justify-center min-h-[48px] rounded-xl bg-brand-blue active:opacity-75">
                <Text className="text-[15px] font-semibold text-white">View badge</Text>
              </Pressable>
            )}
            <Pressable accessibilityRole="button" onPress={onClose} className="items-center justify-center min-h-[44px] active:opacity-65">
              <Text className="text-[14px] font-semibold text-gray-700 dark:text-gray-200">{more ? "Next badge" : "Continue"}</Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
