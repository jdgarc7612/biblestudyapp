import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { ScreenTitle } from "../../components/account/rows";
import { BackButton } from "../../components/back-button";
import { ChurchRow, VerifiedBadge } from "../../components/church/church-ui";
import { MapPreview } from "../../components/church/map-preview";
import { Notice } from "../../components/friends/ui";
import { BLUE, CARD, KICKER, RowPill, SEPARATOR, TextAction } from "../../components/grow/ui";
import { SafeAreaView } from "../../components/safe-area-view";
import { milesLabel } from "../../lib/church-helpers";
import {
  currentPosition,
  findPlace,
  mapChurchesNear,
  searchChurches,
  useMyChurch,
  type ChurchCard,
  type MapPlace,
} from "../../lib/churches";

type Near = { lat: number; lon: number; label: string };

/** Find my church: search the churches people have added, near you or a place you type. */
export default function FindChurchScreen() {
  const router = useRouter();
  const mine = useMyChurch((s) => s.church);
  const [query, setQuery] = useState("");
  const [where, setWhere] = useState("");
  const [near, setNear] = useState<Near | null>(null);
  const [locating, setLocating] = useState(false);
  const [churches, setChurches] = useState<ChurchCard[] | null>(null);
  const [places, setPlaces] = useState<MapPlace[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mapDown, setMapDown] = useState(false);
  const seq = useRef(0);
  const looked = useRef("");

  const search = useCallback(async (q: string, at: Near | null) => {
    const n = ++seq.current;
    const r = await searchChurches(q, at);
    if (n !== seq.current) return;
    setError(r.error);
    const found = r.data ?? [];
    setChurches(found);
    if (at) {
      setPlaces(null);
      const map = await mapChurchesNear(at, found, q);
      if (n !== seq.current) return;
      setMapDown(map === null);
      setPlaces((map ?? []).slice(0, 8));
    } else setPlaces(null);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void search(query, near), 300);
    return () => clearTimeout(t);
  }, [query, near, search]);

  const useMyLocation = async () => {
    setLocating(true);
    setError(null);
    const at = await currentPosition();
    setLocating(false);
    if (!at) return setError("Your location isn't available. Type a city or ZIP instead.");
    setWhere("");
    looked.current = "";
    setNear({ ...at, label: "you" });
  };

  const lookUp = async () => {
    if (!where.trim()) {
      looked.current = "";
      return setNear(null);
    }
    if (where.trim() === looked.current) return;
    looked.current = where.trim();
    setLocating(true);
    setError(null);
    const hit = await findPlace(where);
    setLocating(false);
    if (!hit) {
      looked.current = "";
      return setError("We couldn't find that place. Try a city and state, or a ZIP.");
    }
    setNear(hit);
  };

  const shown = churches ?? [];
  const pins = near
    ? shown.slice(0, 3).map((c, i) => ({ key: c.id, lat: c.lat, lon: c.lon, label: String(i + 1), primary: i === 0 }))
    : [];

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <ScreenTitle title="Find my church" back={<BackButton fallback="/account" className="p-1 mr-1" />} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 48, maxWidth: 720, width: "100%", alignSelf: "center" }}
      >
        <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mb-5">
          Connect to the church you&apos;re part of. It&apos;s another way to find friends you already worship with.
        </Text>

        <View className={`${CARD} p-1.5 mb-3`}>
          <View className="flex-row items-center rounded-xl bg-white dark:bg-[#263043] px-3">
            <Ionicons name="search" size={16} color="#9CA3AF" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search churches"
              placeholderTextColor="#9CA3AF"
              autoCorrect={false}
              className="flex-1 px-2.5 py-3 text-[15px] text-gray-900 dark:text-white"
              accessibilityLabel="Search churches"
            />
          </View>
          <View className="flex-row items-center mt-1.5" style={{ gap: 6 }}>
            <View className="flex-1 flex-row items-center rounded-xl bg-white dark:bg-[#263043] px-3">
              <Ionicons name="location-outline" size={16} color="#9CA3AF" />
              <TextInput
                value={where}
                onChangeText={setWhere}
                onSubmitEditing={lookUp}
                onBlur={() => where.trim() && void lookUp()}
                returnKeyType="search"
                placeholder={near?.label === "you" ? "Near you" : "City or ZIP"}
                placeholderTextColor={near?.label === "you" ? BLUE : "#9CA3AF"}
                className="flex-1 px-2.5 py-3 text-[15px] text-gray-900 dark:text-white"
                accessibilityLabel="City or ZIP"
              />
            </View>
            <Pressable
              onPress={useMyLocation}
              accessibilityRole="button"
              accessibilityLabel="Use my location"
              className="items-center justify-center rounded-xl bg-white dark:bg-[#263043] active:opacity-70"
              style={{ width: 46, height: 46 }}
            >
              {locating ? <ActivityIndicator size="small" color={BLUE} /> : <Ionicons name="navigate" size={18} color={BLUE} />}
            </Pressable>
          </View>
        </View>
        <Notice text={error} />

        {near && pins.length > 0 ? (
          <View className="mt-3 mb-5">
            <MapPreview center={near} pins={pins} />
          </View>
        ) : null}

        {churches === null ? (
          <ActivityIndicator color={BLUE} style={{ marginTop: 24 }} />
        ) : (
          <>
            <View className="flex-row items-baseline justify-between mb-2 px-1 mt-3">
              <Text className={KICKER}>
                {shown.length === 0
                  ? "No churches found yet"
                  : near
                    ? `${shown.length} ${shown.length === 1 ? "church" : "churches"} near ${near.label === "you" ? "you" : near.label}`
                    : `${shown.length} ${shown.length === 1 ? "church" : "churches"}`}
              </Text>
            </View>
            {shown.length > 0 ? (
              <View className={`${CARD} overflow-hidden`}>
                {shown.map((c, i) => (
                  <Fragment key={c.id}>
                    {i > 0 && <View className={`${SEPARATOR} ml-[64px]`} />}
                    <ChurchRow
                      church={c}
                      onPress={() => router.push({ pathname: "/church/[id]", params: { id: c.id } })}
                      right={mine?.id === c.id ? <Text className="text-[12.5px] font-semibold text-gray-500 dark:text-gray-400 mr-1">Yours</Text> : undefined}
                    />
                  </Fragment>
                ))}
              </View>
            ) : null}
            <View className="flex-row items-center mt-2 px-1" style={{ gap: 6 }}>
              <VerifiedBadge size={13} />
              <Text className="flex-1 text-[12.5px] leading-[18px] text-gray-500 dark:text-gray-400">
                The blue check means church staff confirmed the page. It looks the same for every church.
              </Text>
            </View>
          </>
        )}

        {near && places === null ? (
          <View className="flex-row items-center mt-7 px-1">
            <ActivityIndicator size="small" color={BLUE} />
            <Text className="text-[13px] text-gray-500 dark:text-gray-400 ml-2">Checking the map for more churches…</Text>
          </View>
        ) : places && places.length > 0 ? (
          <View className="mt-7">
            <Text className={`${KICKER} mb-1 px-1`}>On the map, not added yet</Text>
            <Text className="text-[12.5px] text-gray-500 dark:text-gray-400 mb-2 px-1">Add yours and you&apos;ll be its first member.</Text>
            <View className={`${CARD} overflow-hidden`}>
              {places.map((p, i) => (
                <Fragment key={p.osm}>
                  {i > 0 && <View className={`${SEPARATOR} ml-4`} />}
                  <View className="flex-row items-center pl-4 pr-3 py-3">
                    <View className="flex-1 pr-3">
                      <Text className="text-[15px] font-semibold text-gray-900 dark:text-white" numberOfLines={1}>
                        {p.name}
                      </Text>
                      <Text className="text-[12.5px] text-gray-500 dark:text-gray-400 mt-0.5" numberOfLines={1}>
                        {[milesLabel(p.distance), p.address].filter(Boolean).join(" · ") || "Address not listed"}
                      </Text>
                    </View>
                    <RowPill
                      label="Add"
                      accessibilityLabel={`Add ${p.name}`}
                      onPress={() =>
                        router.push({
                          pathname: "/church/add",
                          params: {
                            osm: p.osm,
                            name: p.name,
                            lat: String(p.lat),
                            lon: String(p.lon),
                            ...(p.address ? { address: p.address } : {}),
                            ...(p.website ? { website: p.website } : {}),
                          },
                        })
                      }
                    />
                  </View>
                </Fragment>
              ))}
            </View>
          </View>
        ) : near && places && (mapDown || query.trim()) ? (
          <Text className="text-[13px] leading-5 text-gray-500 dark:text-gray-400 mt-6 px-1">
            {mapDown
              ? "The map didn't answer just now. Try again in a minute, or add your church by its street address."
              : `No church on the map near ${near.label === "you" ? "you" : near.label} matches "${query.trim()}". You can add it by its street address.`}
          </Text>
        ) : null}

        <View className={`${CARD} px-4 py-4 mt-7`}>
          <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">Don&apos;t see your church?</Text>
          <Text className="text-[13px] leading-5 text-gray-500 dark:text-gray-400 mt-0.5 mb-2">
            Pick it on the map, or add it by its street address.
          </Text>
          <TextAction
            label="Add your church"
            onPress={() =>
              router.push({
                pathname: "/church/add",
                params: {
                  ...(near && near.label !== "you" ? { where: where || near.label } : {}),
                  ...(query.trim() ? { q: query.trim() } : {}),
                },
              })
            }
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
