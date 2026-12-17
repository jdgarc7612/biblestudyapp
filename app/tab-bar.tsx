import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useState } from "react";

import { ScreenTitle } from "../components/account/rows";
import { BackButton } from "../components/back-button";
import { BLUE, CARD, KICKER, SEPARATOR, SquareIcon, TextAction, type IconColor } from "../components/grow/ui";
import { SafeAreaView } from "../components/safe-area-view";
import { AI_PURPLE } from "../constants/ai";
import { DEFAULT_TABS, MAX_MIDDLE_TABS, MIDDLE_TABS, toggleTab, type MiddleTab } from "../lib/tab-bar";
import { useAppStore } from "../store/useAppStore";

const TABS: Record<MiddleTab, { label: string; icon: keyof typeof Ionicons.glyphMap; color: IconColor; line: string; away: string }> = {
  read: { label: "Read", icon: "book", color: "blue", line: "The Bible, audio and your notes", away: "Read stays a tap away from Home's verse of the day." },
  study: { label: "Grow", icon: "leaf", color: "green", line: "Studies, prayer, memory and journal", away: "Grow stays on Home's Up next card." },
  ai: { label: "Ask Ora", icon: "sparkles", color: "purple", line: "Questions about what you're reading", away: "Ask Ora stays in the verse menu while you read." },
  circles: { label: "Circles", icon: "people", color: "rose", line: "Your weekly check-in with a few friends", away: "Circles stays on Profile." },
};

/** Picks the three tabs between Home and Profile. This device only. */
export default function TabBarScreen() {
  const tabs = useAppStore((s) => s.tabBar);
  const setTabBar = useAppStore((s) => s.setTabBar);
  const [note, setNote] = useState<string | null>(null);
  const off = MIDDLE_TABS.filter((t) => !tabs.includes(t));

  const flip = (t: MiddleTab) => {
    const next = toggleTab(tabs, t);
    if (!next) {
      setNote(tabs.includes(t) ? "Keep at least one tab in the middle." : `Take one off first. The bar has room for ${MAX_MIDDLE_TABS}.`);
      return;
    }
    setNote(null);
    setTabBar(next);
  };

  const Row = ({ t, on, first }: { t: MiddleTab; on: boolean; first: boolean }) => (
    <>
      {!first && <View className={`${SEPARATOR} ml-[58px]`} />}
      <Pressable
        onPress={() => flip(t)}
        accessibilityRole="switch"
        aria-checked={on}
        accessibilityLabel={`${TABS[t].label}. ${on ? "On the tab bar" : "Not on the tab bar"}`}
        className="flex-row items-center pl-4 pr-3 py-3 active:opacity-70"
      >
        <View className="mr-3">
          <SquareIcon icon={TABS[t].icon} color={TABS[t].color} />
        </View>
        <View className="flex-1 pr-3">
          <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">{TABS[t].label}</Text>
          <Text className="text-[12.5px] text-gray-500 dark:text-gray-400 mt-0.5" numberOfLines={1}>
            {TABS[t].line}
          </Text>
        </View>
        <Ionicons
          name={on ? "remove-circle" : "add-circle"}
          size={24}
          color={on ? "#9CA3AF" : BLUE}
        />
      </Pressable>
    </>
  );

  const bar: { key: string; label: string; icon: keyof typeof Ionicons.glyphMap; color?: string }[] = [
    { key: "home", label: "Home", icon: "home" },
    ...tabs.map((t) => ({ key: t, label: TABS[t].label, icon: TABS[t].icon, color: t === "ai" ? AI_PURPLE : undefined })),
    { key: "profile", label: "Profile", icon: "person" },
  ];

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <ScreenTitle title="Tab bar" back={<BackButton fallback="/profile" className="p-1 mr-1" />} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 48, maxWidth: 720, width: "100%", alignSelf: "center" }}>
        <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mb-5">
          Home and Profile always stay. Pick up to three tabs for the middle, like swapping Ask Ora for Circles.
        </Text>

        <View className={`${CARD} flex-row justify-around py-3 mb-7`} accessibilityLabel={`Preview: ${bar.map((b) => b.label).join(", ")}`}>
          {bar.map((b, i) => (
            <View key={b.key} className="items-center" style={{ minWidth: 56 }}>
              <Ionicons name={b.icon} size={20} color={i === 0 ? BLUE : (b.color ?? "#9CA3AF")} />
              <Text className="text-[11px] font-semibold mt-1" style={{ color: i === 0 ? BLUE : "#9CA3AF" }}>
                {b.label}
              </Text>
            </View>
          ))}
        </View>

        <Text className={`${KICKER} mb-2 px-1`}>On your tab bar</Text>
        <View className={`${CARD} overflow-hidden mb-7`}>
          {tabs.map((t, i) => (
            <Row key={t} t={t} on first={i === 0} />
          ))}
        </View>

        {off.length > 0 ? (
          <>
            <Text className={`${KICKER} mb-2 px-1`}>More tabs</Text>
            <View className={`${CARD} overflow-hidden`}>
              {off.map((t, i) => (
                <Row key={t} t={t} on={false} first={i === 0} />
              ))}
            </View>
            <Text className="text-[12.5px] leading-[18px] text-gray-500 dark:text-gray-400 mt-2 px-1">
              {off.map((t) => TABS[t].away).join(" ")}
            </Text>
          </>
        ) : null}

        {note ? (
          <Text className="text-[13px] text-[#8A6A44] dark:text-[#D6B68E] mt-4 px-1" accessibilityLiveRegion="polite">
            {note}
          </Text>
        ) : null}

        {tabs.join() !== DEFAULT_TABS.join() ? (
          <View className="items-center mt-7">
            <TextAction label="Reset to the usual tabs" onPress={() => setTabBar(DEFAULT_TABS)} />
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
