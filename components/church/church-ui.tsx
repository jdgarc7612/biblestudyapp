import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { churchInitials, milesLabel, type ChurchCard } from "../../lib/church-helpers";
import { churchLogoUrl } from "../../lib/churches";
import { BLUE } from "../grow/ui";

/**
 * The one verified mark, the same for every church: a blue circle with a white check. Churches
 * never get their own colors here, so the mark always means the same thing.
 */
export function VerifiedBadge({ size = 16 }: { size?: number }) {
  return (
    <View
      accessibilityLabel="Verified church"
      accessibilityRole="image"
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: BLUE, alignItems: "center", justifyContent: "center" }}
    >
      <Ionicons name="checkmark" size={Math.round(size * 0.72)} color="#FFFFFF" />
    </View>
  );
}

/** Staff's logo, else the website's icon, else the church's initials. */
export function ChurchLogo({ church, size = 40 }: { church: Pick<ChurchCard, "name" | "logo" | "website">; size?: number }) {
  const url = churchLogoUrl(church);
  const [failed, setFailed] = useState(false);
  const radius = Math.round(size * 0.27);
  if (url && !failed) {
    return (
      <View
        style={{ width: size, height: size, borderRadius: radius, overflow: "hidden" }}
        className="bg-white dark:bg-[#263043] items-center justify-center"
      >
        <Image
          source={{ uri: url }}
          style={{ width: church.logo ? size : size * 0.62, height: church.logo ? size : size * 0.62 }}
          contentFit="contain"
          transition={150}
          onError={() => setFailed(true)}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
      </View>
    );
  }
  return (
    <View
      style={{ width: size, height: size, borderRadius: radius, backgroundColor: `${BLUE}1F` }}
      className="items-center justify-center"
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Text style={{ color: BLUE, fontSize: size * 0.36, fontWeight: "700" }}>{churchInitials(church.name)}</Text>
    </View>
  );
}

/** A church's name with the verified mark after it. */
export function ChurchName({ church, className }: { church: Pick<ChurchCard, "name" | "verified">; className?: string }) {
  return (
    <View className="flex-row items-center flex-shrink" style={{ gap: 5 }}>
      <Text className={className ?? "text-[15px] font-semibold text-gray-900 dark:text-white flex-shrink"} numberOfLines={1}>
        {church.name}
      </Text>
      {church.verified ? <VerifiedBadge size={15} /> : null}
    </View>
  );
}

/** One church in a list: logo, name and mark, and one line of where it is and who you know. */
export function ChurchRow({ church, onPress, right }: { church: ChurchCard; onPress?: () => void; right?: React.ReactNode }) {
  const parts = [
    milesLabel(church.distance),
    church.address,
    church.you_know > 0 ? `${church.you_know} friend${church.you_know === 1 ? "" : "s"}` : null,
  ].filter(Boolean);
  return (
    <View className="flex-row items-center">
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? "button" : undefined}
        accessibilityLabel={`${church.name}${church.verified ? ", verified" : ""}${parts.length ? `. ${parts.join(", ")}` : ""}`}
        className="flex-1 flex-row items-center pl-4 py-3 active:opacity-70"
      >
        <View className="mr-3">
          <ChurchLogo church={church} size={36} />
        </View>
        <View className="flex-1 pr-3">
          <ChurchName church={church} />
          {parts.length ? (
            <Text className="text-[12.5px] text-gray-500 dark:text-gray-400 mt-0.5" numberOfLines={1}>
              {parts.join(" · ")}
            </Text>
          ) : null}
        </View>
        {!right && onPress ? <Ionicons name="chevron-forward" size={15} color="#9CA3AF" style={{ marginRight: 14 }} /> : null}
      </Pressable>
      {right ? <View className="pr-3">{right}</View> : null}
    </View>
  );
}
