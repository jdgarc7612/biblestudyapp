import { useRouter, type Href } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { BackButton } from "../components/back-button";
import { WhatsNewList } from "../components/whats-new/whats-new-list";
import { homeScreenTipKind } from "../lib/push";
import { RELEASES, visibleItems } from "../lib/whats-new";

function releaseDate(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
}

/** Profile > What's new: every release the popup announced, newest first. */
export default function WhatsNewScreen() {
  const router = useRouter();
  const tip = homeScreenTipKind() !== null;

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top", "bottom"]}>
      <View className="flex-row items-center justify-between px-5 py-3 border-b border-gray-100 dark:border-gray-800">
        <BackButton fallback="/profile" className="p-1" />
        <Text className="text-base font-semibold text-gray-900 dark:text-white">What&apos;s new</Text>
        <View style={{ width: 28 }} />
      </View>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 24, paddingBottom: 48, maxWidth: 640, width: "100%", alignSelf: "center" }}
        showsVerticalScrollIndicator={false}
      >
        {RELEASES.map((r) => (
          <View key={r.id} className="mb-10">
            <Text className="text-xs font-semibold uppercase tracking-wide text-brand-earth">{releaseDate(r.date)}</Text>
            <Text className="text-xl font-semibold text-gray-900 dark:text-white mt-1 mb-5">{r.title}</Text>
            <WhatsNewList items={visibleItems(r.items, tip)} onTry={(item) => item.href && router.push(item.href as Href)} />
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
