import type { ReactNode } from "react";
import { Modal as RNModal, Platform, View, type ModalProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useDuo } from "../hooks/use-duo";

/**
 * React Native's Modal, kept out of the iPhone Duo's status strip in the iPhone app. A native
 * modal covers the whole window, so sheets ran under the time, battery and camera and their close
 * buttons couldn't be tapped. The web does the same with CSS (DUO_HEAD_STYLE in lib/duo.ts), so
 * there it passes straight through. Every other phone gets no padding.
 */
export function Modal({ children, ...props }: ModalProps & { children?: ReactNode }) {
  if (Platform.OS === "web") return <RNModal {...props}>{children}</RNModal>;
  return (
    <RNModal {...props}>
      <DuoFrame>{children}</DuoFrame>
    </RNModal>
  );
}

function DuoFrame({ children }: { children?: ReactNode }) {
  const duo = useDuo();
  const insets = useSafeAreaInsets();
  // The strip is the side inset wide enough to hold the time and camera, whether the tabs sit in
  // it or float along the bottom (the front screen turned sideways).
  const strip = (inset: number) => (duo && inset >= 40 ? inset : 0);
  const right = strip(insets.right);
  const left = strip(insets.left);
  // Always the same View, so turning the phone never remounts an open sheet.
  return <View style={{ flex: 1, paddingRight: right, paddingLeft: left }}>{children}</View>;
}
