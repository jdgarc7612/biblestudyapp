import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { chooseAvatar, removeAvatar } from "../../lib/avatar";
import type { MyProfile } from "../../lib/friends";
import { Avatar, Sheet, SheetRow } from "./ui";

/**
 * Your avatar on Profile. Tap it to add a photo; with a photo, tap for a choice of a new one or
 * going back to your initial. A small camera mark says it can be tapped.
 */
export function MyAvatar({ profile, size = 60, onError }: { profile: MyProfile; size?: number; onError: (message: string | null) => void }) {
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);

  const run = async (work: () => Promise<string>) => {
    setMenu(false);
    onError(null);
    setBusy(true);
    const result = await work();
    setBusy(false);
    if (result !== "ok" && result !== "cancelled") onError(result);
  };
  const choose = () => run(() => chooseAvatar(profile.avatar));

  return (
    <>
      <Pressable
        onPress={() => (profile.avatar ? setMenu(true) : void choose())}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={profile.avatar ? "Change your profile photo" : "Add a profile photo"}
        className="active:opacity-80"
      >
        <Avatar person={profile} size={size} />
        {busy ? (
          <View className="absolute inset-0 items-center justify-center rounded-full" style={{ backgroundColor: "#00000040" }}>
            <ActivityIndicator color="#fff" />
          </View>
        ) : null}
        <View
          className="absolute items-center justify-center rounded-full bg-brand-blue border-2 border-white dark:border-gray-900"
          style={{ width: 22, height: 22, right: -2, bottom: -2 }}
        >
          <Ionicons name="camera" size={11} color="#fff" />
        </View>
      </Pressable>
      <Sheet visible={menu} onClose={() => setMenu(false)}>
        <Text className="text-lg font-semibold text-gray-900 dark:text-white mb-1">Profile photo</Text>
        <Text className="text-sm text-gray-500 dark:text-gray-400 mb-2">It shows wherever your name does.</Text>
        <SheetRow icon="image-outline" label="Choose a new photo" onPress={() => void choose()} />
        <SheetRow icon="trash-outline" label="Remove photo" danger onPress={() => void run(() => removeAvatar(profile.avatar!))} />
      </Sheet>
    </>
  );
}
