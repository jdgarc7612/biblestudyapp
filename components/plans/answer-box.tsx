import { useEffect, useRef, useState } from "react";
import { TextInput, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useStudyTextStyle } from "./study-text";
import { useAppStore } from "../../store/useAppStore";

/** A private answer to one question. Saves as you type; it also shows in My notes. */
export function AnswerBox({ id }: { id: string }) {
  const readingStyle = useStudyTextStyle();
  const saved = useAppStore((s) => s.planAnswers[id]?.text ?? "");
  const savePlanAnswer = useAppStore((s) => s.savePlanAnswer);
  const [text, setText] = useState(saved);
  const [height, setHeight] = useState(44);
  const latest = useRef(text);
  latest.current = text;

  // Save a moment after typing stops, and whatever is left when the day closes.
  useEffect(() => {
    if (text === saved) return;
    const timer = setTimeout(() => savePlanAnswer(id, text), 600);
    return () => clearTimeout(timer);
  }, [id, text, saved, savePlanAnswer]);
  useEffect(() => () => savePlanAnswer(id, latest.current), [id, savePlanAnswer]);

  return (
    <View className="flex-row items-start rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 mt-2.5">
      <TextInput
        value={text}
        onChangeText={setText}
        onBlur={() => savePlanAnswer(id, text)}
        placeholder="Write your answer"
        placeholderTextColor="#9CA3AF"
        multiline
        onContentSizeChange={(e) => setHeight(e.nativeEvent.contentSize.height)}
        style={{ ...readingStyle, height: Math.max(44, height), minWidth: 0 }}
        className="flex-1 py-2.5 text-gray-900 dark:text-gray-100"
        accessibilityLabel="Your answer, only you can see it"
      />
      <Ionicons accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden={true} name="lock-closed-outline" size={13} color="#9CA3AF" style={{ marginTop: 14, marginLeft: 6 }} />
    </View>
  );
}
