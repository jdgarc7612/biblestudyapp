import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";

import { BackButton } from "../../components/back-button";
import { BLUE, EARTH, QuotedVerse, shortDate } from "../../components/journal/journal-ui";
import { serifFont } from "../../constants/fonts";
import { useBack } from "../../hooks/use-back";
import { prayedForLabel } from "../../lib/journal";
import { useAppStore } from "../../store/useAppStore";

const DEEP_EARTH = "#8A6A44";

/** Adds a prayer, or opens one to edit it, mark it answered, or move it back to praying. */
export default function PrayerScreen() {
  const router = useRouter();
  const back = useBack("/journal?show=prayers");
  const { id } = useLocalSearchParams<{ id?: string }>();
  const prayer = useAppStore((s) => (id ? s.prayerRequests[id] : undefined));
  const translation = useAppStore((s) => s.translation);
  const savePrayer = useAppStore((s) => s.savePrayer);
  const setPrayerAnswered = useAppStore((s) => s.setPrayerAnswered);
  const deletePrayer = useAppStore((s) => s.deletePrayer);

  const [text, setText] = useState(prayer?.text ?? "");
  const [answering, setAnswering] = useState(false);
  const [note, setNote] = useState(prayer?.answerNote ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isNew = !id;
  const missing = !!id && (!prayer || prayer.deleted);
  const answered = !!prayer?.answeredAt;

  const saveText = () => {
    if (id && prayer && !prayer.deleted && text.trim()) savePrayer(id, text);
  };

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top", "bottom"]}>
      <View className="flex-row items-center px-5 py-3 border-b border-gray-100 dark:border-gray-800">
        <BackButton fallback="/journal?show=prayers" className="p-1 mr-2" />
        <Text className="text-lg font-bold text-gray-900 dark:text-white flex-1">
          {isNew ? "New prayer" : answered ? "Answered prayer" : "Prayer"}
        </Text>
      </View>

      {missing ? (
        <View className="flex-1 items-center justify-center px-8">
          <Text className="text-[15px] text-gray-500 dark:text-gray-400 text-center mb-4">This prayer isn&apos;t here any more.</Text>
          <Pressable onPress={() => router.replace("/journal?show=prayers")} className="rounded-2xl px-5 py-3 active:opacity-80" style={{ backgroundColor: BLUE }}>
            <Text className="text-[15px] font-semibold text-white">See your prayers</Text>
          </Pressable>
        </View>
      ) : (
        <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView
            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 32, maxWidth: 720, width: "100%", alignSelf: "center" }}
            keyboardShouldPersistTaps="handled"
          >
            {isNew ? (
              <>
                <Text style={{ fontFamily: serifFont }} className="text-[24px] leading-8 text-gray-900 dark:text-white mb-1.5">
                  What would you like to pray for?
                </Text>
                <Text className="text-sm leading-5 text-gray-500 dark:text-gray-400 mb-4">
                  Someone you love, something you&apos;re facing, a hope you&apos;re carrying. Mark it answered when it is, and look back on what God has done.
                </Text>
              </>
            ) : (
              <Text className="text-xs font-semibold uppercase tracking-wide text-brand-earth mb-3">
                Added {shortDate(prayer!.createdAt)}
                {answered ? ` · answered ${shortDate(prayer!.answeredAt!)}` : ""}
              </Text>
            )}

            <View className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-4 mb-4">
              <TextInput
                value={text}
                onChangeText={setText}
                onBlur={saveText}
                placeholder="Lord, I'm praying for…"
                placeholderTextColor="#9CA3AF"
                multiline
                autoFocus={isNew}
                textAlignVertical="top"
                style={{ fontFamily: serifFont, minHeight: 110 }}
                className="py-3 text-[17px] leading-7 text-gray-900 dark:text-gray-100"
                accessibilityLabel="Your prayer"
              />
            </View>

            {isNew ? (
              <>
                <Pressable
                  onPress={() => {
                    if (savePrayer(null, text)) back.goBack();
                  }}
                  disabled={!text.trim()}
                  accessibilityState={{ disabled: !text.trim() }}
                  className="flex-row items-center justify-center rounded-2xl py-3 mb-6 active:opacity-80"
                  style={{ backgroundColor: text.trim() ? BLUE : "#D1D5DB" }}
                >
                  <Ionicons name="heart-outline" size={17} color="#FFFFFF" />
                  <Text className="text-[15px] font-semibold text-white ml-2">Add to my prayers</Text>
                </Pressable>
                <QuotedVerse lead="Bring it to God" book="philippians" chapter={4} verse={6} translation={translation} />
              </>
            ) : answered ? (
              <View className="rounded-2xl px-4 py-4 mb-4" style={{ backgroundColor: `${EARTH}14`, borderWidth: 1, borderColor: `${EARTH}40` }}>
                <View className="flex-row items-center mb-2">
                  <View className="w-6 h-6 rounded-full items-center justify-center mr-2" style={{ backgroundColor: EARTH }}>
                    <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                  </View>
                  <Text className="text-[15px] font-semibold" style={{ color: DEEP_EARTH }}>
                    {prayedForLabel(prayer!)}
                  </Text>
                </View>
                <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">How God answered</Text>
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  onBlur={() => setPrayerAnswered(id!, { note })}
                  placeholder="Write what happened, so you remember"
                  placeholderTextColor="#9CA3AF"
                  multiline
                  textAlignVertical="top"
                  style={{ fontFamily: serifFont, minHeight: 70 }}
                  className="text-[16px] leading-7 text-gray-900 dark:text-gray-100"
                  accessibilityLabel="How God answered"
                />
                <Pressable onPress={() => setPrayerAnswered(id!, null)} hitSlop={6} className="self-start mt-2 active:opacity-60">
                  <Text className="text-xs font-semibold text-brand-blue dark:text-blue-300">Still praying? Move it back</Text>
                </Pressable>
              </View>
            ) : answering ? (
              <View className="rounded-2xl px-4 py-4 mb-4" style={{ backgroundColor: `${EARTH}14`, borderWidth: 1, borderColor: `${EARTH}40` }}>
                <Text className="text-[15px] font-semibold mb-1.5" style={{ color: DEEP_EARTH }}>
                  How did God answer? <Text className="text-xs font-normal text-gray-500 dark:text-gray-400">(optional)</Text>
                </Text>
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  placeholder="Write what happened, so you remember"
                  placeholderTextColor="#9CA3AF"
                  multiline
                  autoFocus
                  textAlignVertical="top"
                  style={{ fontFamily: serifFont, minHeight: 80 }}
                  className="text-[16px] leading-7 text-gray-900 dark:text-gray-100 mb-3"
                  accessibilityLabel="How God answered"
                />
                <View className="flex-row" style={{ gap: 8 }}>
                  <Pressable onPress={() => setAnswering(false)} className="rounded-2xl px-4 py-3 bg-white dark:bg-gray-800 active:opacity-70">
                    <Text className="text-[15px] font-semibold text-gray-600 dark:text-gray-300">Cancel</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      saveText();
                      setPrayerAnswered(id!, { note });
                      setAnswering(false);
                    }}
                    className="flex-1 flex-row items-center justify-center rounded-2xl py-3 active:opacity-80"
                    style={{ backgroundColor: EARTH }}
                  >
                    <Ionicons name="checkmark-circle-outline" size={17} color="#FFFFFF" />
                    <Text className="text-[15px] font-semibold text-white ml-2">Mark answered</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <Pressable
                onPress={() => setAnswering(true)}
                className="flex-row items-center justify-center rounded-2xl py-3 mb-4 active:opacity-80"
                style={{ backgroundColor: `${EARTH}26` }}
              >
                <Ionicons name="checkmark-circle-outline" size={17} color={DEEP_EARTH} />
                <Text className="text-[15px] font-semibold ml-2" style={{ color: DEEP_EARTH }}>
                  This prayer was answered
                </Text>
              </Pressable>
            )}
          </ScrollView>

          {!isNew && (
            <View className="flex-row items-center px-5 py-3 border-t border-gray-100 dark:border-gray-800">
              <Ionicons name="lock-closed" size={12} color="#9CA3AF" />
              <Text className="text-xs text-gray-400 dark:text-gray-500 ml-1.5 flex-1">Only you can see this</Text>
              {confirmDelete ? (
                <View className="flex-row items-center" style={{ gap: 14 }}>
                  <Pressable onPress={() => setConfirmDelete(false)} hitSlop={8} className="active:opacity-60">
                    <Text className="text-sm font-semibold text-gray-500 dark:text-gray-400">Keep</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      deletePrayer(id!);
                      router.replace("/journal?show=prayers");
                    }}
                    hitSlop={8}
                    className="active:opacity-60"
                  >
                    <Text className="text-sm font-semibold text-red-600 dark:text-red-400">Delete prayer</Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable onPress={() => setConfirmDelete(true)} hitSlop={8} className="flex-row items-center active:opacity-60">
                  <Ionicons name="trash-outline" size={14} color="#9CA3AF" />
                  <Text className="text-sm font-semibold text-gray-400 dark:text-gray-500 ml-1">Delete</Text>
                </Pressable>
              )}
            </View>
          )}
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}
