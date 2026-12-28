import Ionicons from "@expo/vector-icons/Ionicons";
import { Link } from "expo-router";
import { useSyncExternalStore } from "react";
import { Pressable, Text, View } from "react-native";
import { Modal } from "./duo-modal";

import { answerAiConsent, getAiConsentState, subscribeAiConsent } from "../lib/ai-consent";

/**
 * Shown once, the first time someone asks the AI anything (see lib/ai-consent.ts). Plain words,
 * one calm card, so the first question still feels quick.
 */
export function AiConsentSheet() {
  const { open } = useSyncExternalStore(subscribeAiConsent, getAiConsentState, getAiConsentState);

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => answerAiConsent(false)}>
      <View className="flex-1 items-center justify-center px-6" style={{ backgroundColor: "#00000066" }}>
        <View
          accessibilityViewIsModal
          className="w-full rounded-3xl bg-white dark:bg-gray-900 px-6 pt-6 pb-5"
          style={{ maxWidth: 440, gap: 14 }}
        >
          <View
            className="h-11 w-11 items-center justify-center rounded-full"
            style={{ backgroundColor: "#8B5CF61F" }}
          >
            <Ionicons name="sparkles" size={20} color="#8B5CF6" />
          </View>
          <Text className="text-xl font-semibold text-gray-900 dark:text-white">Before you ask</Text>
          <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300">
            Omeora&apos;s answers are written by Claude, an AI made by Anthropic. When you ask a question or use an AI
            study tool, we send what you asked or wrote there, and the passage, to Anthropic so it can answer.
          </Text>
          <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300">
            Anthropic doesn&apos;t train its AI on it, and we don&apos;t keep a copy. Please leave out private
            details about yourself or others.{" "}
            <Link href="/privacy" onPress={() => answerAiConsent(false)} className="text-brand-blue font-semibold">
              Privacy Policy
            </Link>
          </Text>
          <View className="flex-row mt-1" style={{ gap: 10 }}>
            <Pressable
              onPress={() => answerAiConsent(false)}
              accessibilityRole="button"
              className="flex-1 items-center justify-center rounded-full border border-gray-300 dark:border-gray-600 active:opacity-70"
              style={{ minHeight: 46 }}
            >
              <Text className="text-base font-semibold text-gray-700 dark:text-gray-200">Not now</Text>
            </Pressable>
            <Pressable
              onPress={() => answerAiConsent(true)}
              accessibilityRole="button"
              className="flex-1 items-center justify-center rounded-full bg-brand-blue active:opacity-80"
              style={{ minHeight: 46 }}
            >
              <Text className="text-base font-semibold text-white">Continue</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
