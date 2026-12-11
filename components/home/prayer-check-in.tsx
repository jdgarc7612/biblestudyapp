import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { serifFont } from "../../constants/fonts";
import { checkInCueKey, type CheckInKind } from "../../lib/home-check-in-cues";
import { nextCheckIn, prayerCheckInContext } from "../../lib/journal";
import { useAppStore } from "../../store/useAppStore";
import { PrayerCheckInIcon } from "./check-in-icons";

const CARD = "mt-4 rounded-2xl border border-[#E5CBD7] bg-[#FCF2F6] dark:border-[#755365] dark:bg-[#2D232F]";
const ROSE_INK = "text-[#743451] dark:text-[#F1C4D7]";
const ACTION = "min-h-[44px] min-w-[44px] justify-center active:opacity-70";

function PrayerHeading({ context, play }: { context?: string; play?: boolean }) {
  return (
    <View className="flex-row items-center" style={{ gap: 8 }}>
      <PrayerCheckInIcon play={play} />
      <View className="flex-1">
        <Text accessibilityRole="header" className={`text-[14px] font-bold ${ROSE_INK}`}>Prayer check-in</Text>
        {context ? <Text className="mt-0.5 text-[12px] leading-4 text-gray-600 dark:text-gray-300">{context}</Text> : null}
      </View>
    </View>
  );
}

/** A due prayer gets one check-in on Home. The existing journal owns the outcomes. */
export function PrayerCheckIn({ dateKey, reportCue, playingKey }: {
  dateKey: string; reportCue: (kind: CheckInKind, key: string | null) => void; playingKey?: string;
}) {
  const router = useRouter();
  const prayers = useAppStore((s) => s.prayerRequests);
  const checkInPrayer = useAppStore((s) => s.checkInPrayer);
  // Keep a brief receipt, not an extra copy of the user's prayer text. Home remounts this on account changes.
  const [checkedDay, setCheckedDay] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => setNow(Date.now()), [dateKey, prayers]);
  const prayer = nextCheckIn(prayers, now);

  const cueKey = prayer ? checkInCueKey("prayer", prayer.id, prayer.checkedAt ?? prayer.createdAt) : null;
  useEffect(() => {
    reportCue("prayer", cueKey);
    return () => reportCue("prayer", null);
  }, [reportCue, cueKey]);

  if (!prayer) {
    return checkedDay === dateKey ? (
      <View className={`${CARD} px-4 py-3`}>
        <PrayerHeading />
        <Text accessibilityLiveRegion="polite" className="mt-2 text-[14px] leading-5 text-gray-800 dark:text-gray-200">
          Still praying. We&apos;ll check in again later.
        </Text>
      </View>
    ) : null;
  }

  const openPrayer = (answer?: "yes" | "differently") => router.push({
    pathname: "/journal/prayer", params: { id: prayer.id, ...(answer ? { answer } : {}) },
  });

  return (
    <View testID="home-prayer-check-in" className={`${CARD} px-4 pt-3 pb-2`}>
      <PrayerHeading context={prayerCheckInContext(prayer.createdAt, now)} play={cueKey !== null && playingKey === cueKey} />
      <Text style={{ fontFamily: serifFont }} className="mt-2 text-[16px] leading-6 text-gray-900 dark:text-gray-100" numberOfLines={3}>
        {prayer.text}
      </Text>
      {prayer.verse ? (
        <Text className="mt-1 text-[12px] leading-5 text-gray-600 dark:text-gray-300" numberOfLines={2}>
          Praying from {prayer.verse.reference}
          {prayer.heard ? ` · “${prayer.heard}”` : ""}
        </Text>
      ) : null}
      <Pressable accessibilityRole="link" onPress={() => openPrayer()} className={`self-start ${ACTION}`}>
        <Text className={`text-[13px] font-semibold ${ROSE_INK}`}>Open prayer ›</Text>
      </Pressable>
      <View className="flex-row flex-wrap items-center" style={{ columnGap: 6 }}>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            checkInPrayer(prayer.id);
            setCheckedDay(dateKey);
          }}
          className={`${ACTION} items-center rounded-full bg-[#834360] px-3.5 dark:bg-[#E4B2C5]`}
        >
          <Text className="text-[13px] font-bold text-white dark:text-[#36202B]">Still praying</Text>
        </Pressable>
        <View className="max-w-full flex-row flex-wrap items-center" style={{ columnGap: 4 }}>
          <Pressable accessibilityRole="button" onPress={() => openPrayer("yes")} className={`${ACTION} px-1.5`}>
            <Text className={`text-[13px] font-semibold ${ROSE_INK}`}>Answered</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => openPrayer("differently")} className={`${ACTION} px-1.5`}>
            <Text className={`text-[13px] font-semibold ${ROSE_INK}`}>Answered differently</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
