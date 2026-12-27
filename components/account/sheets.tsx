import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { Modal } from "../duo-modal";

/** Asked before an account is deleted for good. */
export function ConfirmDeleteSheet({
  visible,
  onCancel,
  onConfirm,
  busy,
  error,
}: {
  visible: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  busy: boolean;
  error: string | null;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <Pressable className="flex-1 justify-end" style={{ backgroundColor: "#00000066" }} onPress={onCancel}>
        <Pressable className="bg-white dark:bg-gray-900 rounded-t-3xl px-6 pt-5" style={{ paddingBottom: 36 }}>
          <View className="self-center w-10 h-1 rounded-full bg-gray-200 dark:bg-gray-700 mb-5" />
          <Text className="text-lg font-bold text-gray-900 dark:text-white mb-2">Delete your account?</Text>
          <Text className="text-sm text-gray-500 dark:text-gray-400 leading-5 mb-6">
            This permanently deletes your account and everything saved to it: your notes, study
            answers, memory verses, streaks, badges and tokens. It also clears them from this device. This can&apos;t be undone.
          </Text>
          {error && <Text className="text-sm text-red-600 dark:text-red-400 mb-3">{error}</Text>}
          <Pressable
            onPress={onConfirm}
            disabled={busy}
            className="items-center justify-center rounded-2xl active:opacity-80"
            style={{ height: 50, backgroundColor: "#DC2626" }}
          >
            {busy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text className="text-base font-semibold text-white">Delete account</Text>
            )}
          </Pressable>
          <Pressable onPress={onCancel} className="items-center justify-center mt-2" style={{ height: 48 }}>
            <Text className="text-base font-semibold text-gray-500 dark:text-gray-400">Keep my account</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Shown when sign-out stopped because this device's latest changes didn't reach the account. */
export function UnsavedSignOutSheet({
  visible,
  onCancel,
  onRetry,
  onForce,
  busy,
}: {
  visible: boolean;
  onCancel: () => void;
  onRetry: () => void;
  onForce: () => void;
  busy: boolean;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <Pressable className="flex-1 justify-end" style={{ backgroundColor: "#00000066" }} onPress={onCancel}>
        <Pressable className="bg-white dark:bg-gray-900 rounded-t-3xl px-6 pt-5" style={{ paddingBottom: 36 }}>
          <View className="self-center w-10 h-1 rounded-full bg-gray-200 dark:bg-gray-700 mb-5" />
          <Text className="text-lg font-bold text-gray-900 dark:text-white mb-2">Not saved yet</Text>
          <Text className="text-sm text-gray-500 dark:text-gray-400 leading-5 mb-6">
            Your latest changes haven&apos;t reached your account yet. Check your connection and try
            again. If you sign out anyway, those changes will be cleared from this device.
          </Text>
          <Pressable
            onPress={onRetry}
            disabled={busy}
            className="items-center justify-center rounded-2xl active:opacity-80"
            style={{ height: 50, backgroundColor: "#4A6FA5" }}
          >
            {busy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text className="text-base font-semibold text-white">Try again</Text>
            )}
          </Pressable>
          <Pressable
            onPress={onForce}
            disabled={busy}
            className="items-center justify-center mt-2"
            style={{ height: 48 }}
          >
            <Text className="text-base font-semibold text-red-600 dark:text-red-400">Sign out anyway</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
