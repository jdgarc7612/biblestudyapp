import { useFocusEffect, useRouter } from "expo-router";
import { useCallback } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";

import { BackButton } from "../../components/back-button";
import { CircleCard, circleLine } from "../../components/circles/circle-card";
import { Avatar } from "../../components/friends/ui";
import { BLUE, GrowList, GrowRow, RowPill } from "../../components/grow/ui";
import { SafeAreaView } from "../../components/safe-area-view";
import { serifTitle } from "../../constants/fonts";
import { useAccount } from "../../lib/auth/account";
import { refreshCircles, useCircles } from "../../lib/circles";
import { useSocial } from "../../lib/friends";

/**
 * Circles: the few friends you check in with each week. A tab only for people who put it on
 * their tab bar; everyone else reaches it from Profile.
 */
export default function CirclesScreen() {
  const router = useRouter();
  const user = useAccount((s) => s.user);
  const profile = useSocial((s) => s.social?.profile ?? null);
  const circles = useCircles((s) => s.circles);

  useFocusEffect(
    useCallback(() => {
      if (user) void refreshCircles();
    }, [user])
  );

  const invites = (circles ?? []).filter((c) => c.status === "invited");
  const mine = (circles ?? []).filter((c) => c.status !== "invited");

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 16, paddingBottom: 40, maxWidth: 720, width: "100%", alignSelf: "center" }}
        showsVerticalScrollIndicator={false}
      >
        <BackButton onlyAfterLink className="self-start -ml-1 mb-3" />
        <Text accessibilityRole="header" style={serifTitle} className="text-[30px] leading-10 text-gray-900 dark:text-white mt-1 mb-2">
          Circles
        </Text>
        <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mb-6">
          A few friends who check in honestly once a week and pray for each other by name.
        </Text>

        {!user || !profile ? (
          <GrowList>
            <GrowRow
              icon="person-add"
              color="blue"
              title={user ? "Pick a username first" : "Sign in to start a circle"}
              sub={user ? "Friends find you by it, and circles are made of friends" : "Circles are shared with friends, so they need an account"}
              onPress={() => router.push(user ? "/friends/username" : "/sign-in")}
            />
          </GrowList>
        ) : circles === null ? (
          <ActivityIndicator color={BLUE} style={{ marginTop: 24 }} />
        ) : (
          <>
            {invites.length > 0 && (
              <GrowList label={invites.length === 1 ? "Invite" : "Invites"}>
                {invites.map((c) => (
                  <GrowRow
                    key={c.id}
                    art={
                      <View className="mr-3">
                        {c.invited_by ? <Avatar person={c.invited_by} size={30} /> : null}
                      </View>
                    }
                    title={c.name}
                    sub={circleLine(c)}
                    onPress={() => router.push(`/circles/${c.id}`)}
                    right={<RowPill label="See invite" onPress={() => router.push(`/circles/${c.id}`)} />}
                  />
                ))}
              </GrowList>
            )}

            {mine.map((c) => (
              <View key={c.id} className="mb-4">
                <CircleCard circle={c} compact />
              </View>
            ))}

            <View className={mine.length > 0 ? "mt-3" : ""}>
              <GrowList>
                <GrowRow
                  icon="add"
                  color="rose"
                  title={mine.length > 0 ? "Start another circle" : "Start a circle"}
                  sub="Pick a name, a check-in day and who's in it"
                  onPress={() => router.push("/circles/start")}
                />
              </GrowList>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
