import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { BackButton } from "../../../components/back-button";
import { GrowList, GrowRow } from "../../../components/grow/ui";
import { PlanCover } from "../../../components/plans/plan-cover";
import { SafeAreaView } from "../../../components/safe-area-view";
import { serifTitle } from "../../../constants/fonts";
import { planLengthLabel } from "../../../lib/plans";
import { catalogStudyStatus, findStudies } from "../../../lib/study-library";
import { useEffectiveStudyProgress } from "../../../lib/couple-study";
import { useAppStore } from "../../../store/useAppStore";

export default function StudyLibraryScreen() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const { activePlanId, progress } = useEffectiveStudyProgress();
  const saved = useAppStore((s) => s.savedPlans);
  const plans = findStudies(query);

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <ScrollView automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 40, maxWidth: 720, width: "100%", alignSelf: "center" }}
      >
        <BackButton label="Grow" fallback="/study" className="self-start -ml-1 mb-3" />
        <Text accessibilityRole="header" style={serifTitle} className="text-[30px] leading-10 text-gray-900 dark:text-white">
          All studies
        </Text>
        <Text className="text-[14px] leading-5 text-gray-600 dark:text-gray-300 mt-1 mb-4">
          Browse every guided study, including ones you’ve saved or completed.
        </Text>
        <View className="flex-row items-center rounded-xl bg-[#F4F5F7] dark:bg-[#1C2433] pl-3 mb-4" style={{ minHeight: 48 }}>
          <Ionicons name="search-outline" size={19} color="#7B8798" />
          <TextInput
            accessibilityLabel="Search studies"
            placeholder="Search by title or topic"
            placeholderTextColor="#7B8798"
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            className="flex-1 min-h-[48px] px-3 py-2.5 text-[15px] text-gray-900 dark:text-white"
          />
          {query.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={() => setQuery("")}
              className="min-h-[44px] min-w-[44px] items-center justify-center active:opacity-60"
            >
              <Ionicons name="close-circle" size={19} color="#7B8798" />
            </Pressable>
          )}
        </View>
        <Text accessibilityLiveRegion="polite" aria-live="polite" className="text-[13px] font-medium text-gray-600 dark:text-gray-300 mb-2 px-1">
          {plans.length} {plans.length === 1 ? "study" : "studies"}
        </Text>
        {plans.length ? (
          <GrowList>
            {plans.map((plan) => {
              const status = catalogStudyStatus(plan, progress[plan.id], activePlanId === plan.id, !!saved[plan.id]?.saved);
              return (
                <GrowRow
                  key={plan.id}
                  art={<PlanCover plan={plan} rounded={9} style={{ width: 54, height: 54, marginRight: 12 }} />}
                  title={plan.title}
                  sub={`${planLengthLabel(plan)} · ${status ?? plan.tag}`}
                  onPress={() => router.push({ pathname: "/study/plans/[id]", params: { id: plan.id } })}
                />
              );
            })}
          </GrowList>
        ) : (
          <Text className="text-[14px] leading-5 text-gray-600 dark:text-gray-300 px-1">
            No studies match your search. Try a different title or topic.
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
