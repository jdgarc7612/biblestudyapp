import type { ComponentProps } from "react";
import { Text, type TextProps } from "react-native";
import { ScriptureText } from "../read/scripture-text";
import { useReadingFont } from "../../lib/reading-font";
import { studyTextSize } from "../../lib/study-layout";
import { useAppStore } from "../../store/useAppStore";

/** Shared reading typography; controls and headings retain the app UI font and
 * OS Dynamic Type. This intentionally does not use a separate study preference. */
export function useStudyTextStyle() {
  const size = studyTextSize(useAppStore((s) => s.readerTextSize));
  const { fontFamily } = useReadingFont();
  return { fontFamily, ...size };
}

export function StudyText({ style, ...props }: TextProps) {
  const readingStyle = useStudyTextStyle();
  return <Text {...props} style={[readingStyle, style]} />;
}

/** Study reading text whose verse references ("John 3:16", "v. 35") open a verse popup. */
export function StudyScriptureText({ style, ...props }: ComponentProps<typeof ScriptureText>) {
  const readingStyle = useStudyTextStyle();
  return <ScriptureText {...props} style={[readingStyle, style]} />;
}
