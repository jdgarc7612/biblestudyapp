/**
 * On the web a page can't tell whether a screen reader is on (react-native-web always answers
 * yes), so the Read tab keeps its flowing paragraph here. Each verse in it is still its own
 * checkable stop for VoiceOver (see the chapter screen), so screen readers lose nothing.
 */
export function useScreenReader(): boolean {
  return false;
}
