import { useRouter } from "expo-router";
import { Fragment, useEffect } from "react";
import { Pressable, Text, View } from "react-native";

import { useAccount } from "../../lib/auth/account";
import { refreshCircles, useCircles } from "../../lib/circles";
import { CIRCLE_COMMITMENTS, DAYS, namesLine, weekProgress, type CircleSummary } from "../../lib/circle-helpers";
import { Avatar } from "../friends/ui";
import { BLUE, CARD, KICKER, SEPARATOR, TextAction } from "../grow/ui";
import { serifTitle } from "../../constants/fonts";

/** Overlapping faces for the people in a circle. */
export function Faces({ circle, size = 28 }: { circle: Pick<CircleSummary, "members">; size?: number }) {
  const joined = circle.members.filter((m) => m.status === "joined").slice(0, 5);
  return (
    <View className="flex-row" accessibilityElementsHidden importantForAccessibility="no">
      {joined.map((m, i) => (
        <View
          key={m.user_id}
          style={{ marginLeft: i === 0 ? 0 : -size * 0.28, borderRadius: size, borderWidth: 2 }}
          className="border-[#F4F5F7] dark:border-[#1C2433]"
        >
          <Avatar person={m} size={size} />
        </View>
      ))}
    </View>
  );
}

/** What a circle needs from you this week, in one line. */
export function circleLine(c: CircleSummary): string {
  if (c.status === "invited") {
    const who = c.invited_by?.display_name || (c.invited_by ? `@${c.invited_by.username}` : "A friend");
    return `${who} invited you. ${c.kind === "led" ? `Led by ${who} at ${c.church ?? "your church"}.` : ""}`.trim();
  }
  if (c.status === "needs_parent") {
    return c.parent_pending ? "Waiting for your parent or guardian to say OK." : "A parent or guardian needs to say OK first.";
  }
  const p = weekProgress(c.members);
  if (p.meDone) return p.done === p.joined ? "Everyone has checked in this week." : `You've checked in. ${p.done} of ${p.joined} so far.`;
  if (p.done > 0) {
    const shared = c.members.filter((m) => !m.is_me && m.checked_in);
    return `This week's check-in is open. ${namesLine(shared, 2)} ${shared.length === 1 ? "has" : "have"} shared.`;
  }
  return "This week's check-in is open. Be the first to share.";
}

/**
 * The card for your circle on Profile and Home: who's in it, where this week stands, and the one
 * thing to do next.
 */
export function CircleCard({
  circle,
  link,
  compact,
}: {
  circle: CircleSummary;
  /** Profile's small link at the top right, like "Start another". */
  link?: { label: string; onPress: () => void };
  compact?: boolean;
}) {
  const router = useRouter();
  const p = weekProgress(circle.members);
  const action =
    circle.status === "invited"
      ? "See the invite"
      : circle.status === "needs_parent"
        ? circle.parent_pending
          ? "Open circle"
          : "Ask a parent"
        : p.meDone
          ? "See check-ins"
          : "Check in";
  const go = () =>
    circle.status === "joined" && !p.meDone
      ? router.push({ pathname: "/circles/check-in", params: { id: circle.id } })
      : router.push(`/circles/${circle.id}`);

  return (
    <View className={`${CARD} px-4 pt-4 pb-4 ${compact ? "" : "mb-7"}`}>
      <View className="flex-row items-baseline justify-between mb-1.5">
        <Text className={KICKER} numberOfLines={1}>
          Your circle{circle.church ? <Text className="text-gray-500 dark:text-gray-400 font-medium"> · {circle.church}</Text> : null}
        </Text>
        {link ? <TextAction label={link.label} onPress={link.onPress} /> : null}
      </View>
      <Pressable onPress={() => router.push(`/circles/${circle.id}`)} accessibilityRole="button" className="active:opacity-70">
        <View className="flex-row items-center justify-between">
          <Text style={serifTitle} className="text-[21px] leading-7 text-gray-900 dark:text-white flex-1 mr-3" numberOfLines={1}>
            {circle.name}
          </Text>
          <Faces circle={circle} />
        </View>
        <Text className="text-[14px] leading-5 text-gray-500 dark:text-gray-400 mt-1">{circleLine(circle)}</Text>
      </Pressable>
      <Pressable
        onPress={go}
        accessibilityRole="button"
        className="items-center justify-center rounded-xl py-3 mt-4 active:opacity-80"
        style={{ backgroundColor: BLUE }}
      >
        <Text className="text-[15px] font-semibold text-white">{action}</Text>
      </Pressable>
      {circle.status === "joined" && !compact ? (
        <Text className="text-[12px] text-gray-400 dark:text-gray-500 mt-2 text-center">
          Check-ins open {DAYS[circle.checkin_day]}s and stay open all week.
        </Text>
      ) : null}
    </View>
  );
}

/** The three commitments, as on Start a circle and an invite. */
export function CommitmentList() {
  return (
    <View className={`${CARD} overflow-hidden`}>
      {CIRCLE_COMMITMENTS.map((c, i) => (
        <Fragment key={c.title}>
          {i > 0 && <View className={`${SEPARATOR} ml-4`} />}
          <View className="px-4 py-3">
            <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">{c.title}</Text>
            <Text className="text-[12.5px] leading-[18px] text-gray-500 dark:text-gray-400 mt-0.5">{c.line}</Text>
          </View>
        </Fragment>
      ))}
    </View>
  );
}

/**
 * Home's card, shown only while a circle's check-in is open and you haven't shared yet, so Home
 * never carries a card that wants nothing from you.
 */
export function HomeCircleCard() {
  const router = useRouter();
  const user = useAccount((s) => s.user);
  const circles = useCircles((s) => s.circles);
  useEffect(() => {
    if (user && circles === null) void refreshCircles();
  }, [user, circles]);

  const circle = (circles ?? []).find((c) => c.status === "joined" && !weekProgress(c.members).meDone);
  if (!user || !circle) return null;
  const shared = circle.members.filter((m) => !m.is_me && m.status === "joined" && m.checked_in);
  const closes = DAYS[(circle.checkin_day + 6) % 7];
  const line = shared.length
    ? `${namesLine(shared, 2)} ${shared.length === 1 ? "has" : "have"} shared. It closes ${closes} night.`
    : `Be the first to share. It closes ${closes} night.`;

  return (
    <View className={`${CARD} px-5 pt-5 pb-4 mt-4`}>
      <Text className={`${KICKER} mb-1.5`} numberOfLines={1}>
        Your circle<Text className="text-gray-500 dark:text-gray-400 font-medium"> · {circle.name}</Text>
      </Text>
      <View className="flex-row items-center justify-between">
        <Text style={serifTitle} className="text-[21px] leading-7 text-gray-900 dark:text-white flex-1 mr-3">
          Check in with your circle
        </Text>
        <Faces circle={circle} size={26} />
      </View>
      <Text className="text-[14px] leading-5 text-gray-500 dark:text-gray-400 mt-1">{line}</Text>
      <Pressable
        onPress={() => router.push({ pathname: "/circles/check-in", params: { id: circle.id } })}
        accessibilityRole="button"
        className="items-center justify-center rounded-xl py-3 mt-4 active:opacity-80"
        style={{ backgroundColor: BLUE }}
      >
        <Text className="text-[15px] font-semibold text-white">Check in</Text>
      </Pressable>
    </View>
  );
}
