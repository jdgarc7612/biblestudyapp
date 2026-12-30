import { Text, type TextProps } from "react-native";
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
