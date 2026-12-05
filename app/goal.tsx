import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "../components/safe-area-view";

import { AI_PURPLE } from "../constants/ai";
import { useColorScheme } from "../hooks/use-color-scheme";
import { GOAL_OPTIONS, isHomeGoal, type HomeGoal } from "../lib/home-goal";
import { useAppStore } from "../store/useAppStore";

const BLUE = "#4A6FA5";
const EARTH = "#C19A6B";

const ICONS: Record<HomeGoal, { name: keyof typeof Ionicons.glyphMap; color: string }> = {
  read: { name: "book-outline", color: BLUE },
  understand: { name: "school-outline", color: EARTH },
  grow: { name: "heart-outline", color: EARTH },
  memorize: { name: "albums-outline", color: BLUE },
  new: { name: "sparkles", color: AI_PURPLE },
};

/**
 * "What brings you here?" Asked once, the first time someone reaches Home, and again from the
 * Change link on Home's main card. The answer only sets that card; nothing else is hidden.
 */
export default function GoalScreen() {
  const router = useRouter();
  const dark = useColorScheme() === "dark";
  const current = useAppStore((s) => s.homeGoal);
  const setHomeGoal = useAppStore((s) => s.setHomeGoal);
  const changing = isHomeGoal(current);
  const [picked, setPicked] = useState<HomeGoal | null>(changing ? current : null);
  const hint = GOAL_OPTIONS.find((o) => o.id === picked)?.hint;

  const leave = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const save = (goal: HomeGoal | "skipped") => {
    setHomeGoal(goal);
    leave();
  };

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900">
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20, paddingTop: 28, paddingBottom: 20 }}>
        <View className="w-full self-center flex-1" style={{ maxWidth: 480 }}>
          <Image
            source={
              dark ? require("../assets/images/omeora-mark-dark.png") : require("../assets/images/omeora-mark-light.png")
            }
            accessibilityRole="image"
            accessibilityLabel="Omeora"
            resizeMode="contain"
            style={{ width: 48, height: 48 }}
          />
          <Text className="text-[28px] font-bold text-gray-900 dark:text-white mt-5" accessibilityRole="header">
            What brings you here?
          </Text>
          <Text className="text-[15px] leading-[21px] text-gray-500 dark:text-gray-400 mt-2">
            Pick what matters most right now. It sets your first step on Home. Everything else stays one tap away, and
            you can change it anytime.
          </Text>

          <View className="mt-5" style={{ gap: 8 }} accessibilityRole="radiogroup">
            {GOAL_OPTIONS.map((o) => {
              const selected = picked === o.id;
              const icon = ICONS[o.id];
              return (
                <Pressable
                  key={o.id}
                  onPress={() => setPicked(o.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`${o.title}. ${o.desc}`}
                  className={`flex-row items-center rounded-[18px] px-3.5 py-2.5 active:opacity-80 ${
                    selected
                      ? "bg-brand-blue/10 dark:bg-brand-blue/20"
                      : "bg-gray-50 dark:bg-gray-800/60"
                  }`}
                  style={{ minHeight: 68, borderWidth: 1.5, borderColor: selected ? BLUE : "transparent", gap: 14 }}
                >
                  <View
                    className="w-[42px] h-[42px] rounded-full items-center justify-center"
                    style={{ backgroundColor: `${icon.color}26` }}
                  >
                    <Ionicons name={icon.name} size={20} color={icon.color} />
                  </View>
                  <View className="flex-1">
                    <Text className="text-base font-semibold text-gray-900 dark:text-white">{o.title}</Text>
                    <Text className="text-[13px] leading-[18px] text-gray-500 dark:text-gray-400 mt-0.5">{o.desc}</Text>
                  </View>
                  <View
                    className="w-6 h-6 rounded-full items-center justify-center"
                    style={selected ? { backgroundColor: BLUE } : { borderWidth: 1.5, borderColor: "#9CA3AF" }}
                  >
                    {selected && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View className="flex-1 min-h-6" />

          <Text className="text-[13px] leading-[18px] text-gray-500 dark:text-gray-400 text-center mb-3 mt-4">
            {hint ? `Home will start you with ${hint}.` : " "}
          </Text>
          <Pressable
            onPress={() => picked && save(picked)}
            disabled={!picked}
            accessibilityRole="button"
            className="h-[54px] rounded-2xl items-center justify-center active:opacity-80"
            style={{ backgroundColor: picked ? BLUE : "#9CA3AF55" }}
          >
            <Text className="text-base font-semibold text-white">Continue</Text>
          </Pressable>
          <Pressable
            onPress={() => (changing ? leave() : save("skipped"))}
            accessibilityRole="button"
            className="h-11 mt-1.5 items-center justify-center active:opacity-60"
          >
            <Text className="text-[15px] font-medium text-gray-500 dark:text-gray-400">
              {changing ? "Keep my current goal" : "Skip for now"}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
