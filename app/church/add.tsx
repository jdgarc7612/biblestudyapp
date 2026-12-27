import Ionicons from "@expo/vector-icons/Ionicons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Fragment, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { ScreenTitle } from "../../components/account/rows";
import { BackButton } from "../../components/back-button";
import { ChurchLogo, ChurchName } from "../../components/church/church-ui";
import { ChurchMap } from "../../components/church/church-map";
import { MapPreview } from "../../components/church/map-preview";
import { Notice } from "../../components/friends/ui";
import { BLUE, CARD, KICKER, SEPARATOR } from "../../components/grow/ui";
import { SafeAreaView } from "../../components/safe-area-view";
import { milesLabel } from "../../lib/church-helpers";
import { addChurch, findPlace, joinChurch, mapChurchesNear, searchMapByName, type ChurchCard, type MapPlace } from "../../lib/churches";

const FIELD = "rounded-xl bg-white dark:bg-[#263043] px-3.5 py-3 text-[15px] text-gray-900 dark:text-white";

type Spot = { lat: number; lon: number; address: string | null; osm: string | null };

/**
 * Add your church: pick the building on the map first, so every church is tied to a real place
 * and the same church can't be added twice under two spellings.
 */
export default function AddChurchScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ osm?: string; name?: string; lat?: string; lon?: string; address?: string; website?: string; where?: string; q?: string }>();
  const fromMap =
    params.lat && params.lon
      ? { lat: Number(params.lat), lon: Number(params.lon), address: params.address ?? null, osm: params.osm ?? null }
      : null;
  const [spot, setSpot] = useState<Spot | null>(fromMap);
  const [where, setWhere] = useState(params.where ?? "");
  const [options, setOptions] = useState<MapPlace[] | null>(null);
  const [looked, setLooked] = useState<{ lat: number; lon: number; label: string } | null>(null);
  const [name, setName] = useState(params.name ?? params.q ?? "");
  const [website, setWebsite] = useState(params.website ?? "");
  const [busy, setBusy] = useState<null | "find" | "add" | "join">(null);
  const [error, setError] = useState<string | null>(null);
  const [match, setMatch] = useState<{ status: "exists" | "similar"; church: ChurchCard } | null>(null);

  const lookUp = async () => {
    setBusy("find");
    setError(null);
    setOptions(null);
    const hit = await findPlace(where);
    if (!hit) {
      setBusy(null);
      return setError("We couldn't find that address. Try the street and city, or a ZIP.");
    }
    setLooked(hit);
    // The name typed on Find my church comes first; with no match, the nearest churches show.
    if (params.q) await searchMapByName(hit, params.q);
    const named = params.q ? await mapChurchesNear(hit, [], params.q) : null;
    const map = named?.length ? named : await mapChurchesNear(hit, []);
    setBusy(null);
    if (map === null) setError("The map didn't answer just now. You can still add it by the address you typed.");
    setOptions((map ?? []).slice(0, 6));
  };

  useEffect(() => {
    if (!fromMap && params.where) void lookUp();
    // Only on open, with the place typed on Find my church.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = (p: MapPlace) => {
    setSpot({ lat: p.lat, lon: p.lon, address: p.address, osm: p.osm });
    setName(p.name);
    setWebsite(p.website ?? "");
    setMatch(null);
  };

  const add = async (force = false) => {
    if (!spot) return;
    setBusy("add");
    setError(null);
    const r = await addChurch({ name, address: spot.address, lat: spot.lat, lon: spot.lon, website: website.trim() || null, osm: spot.osm, force });
    setBusy(null);
    if (r.error || !r.data) return setError(r.error ?? "That didn't save. Please try again.");
    if (r.data.status === "added") router.replace({ pathname: "/church/[id]", params: { id: r.data.church.id } });
    else setMatch({ status: r.data.status, church: r.data.church });
  };

  const joinMatch = async () => {
    if (!match) return;
    setBusy("join");
    const problem = await joinChurch(match.church.id, true);
    setBusy(null);
    if (problem) return setError(problem);
    router.replace({ pathname: "/church/[id]", params: { id: match.church.id } });
  };

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      <ScreenTitle title="Add a church" back={<BackButton fallback="/church/find" className="p-1 mr-1" />} />
      <ScrollView automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 48, maxWidth: 720, width: "100%", alignSelf: "center" }}
      >
        <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mb-5">
          Pick the building on the map first. Every church is tied to a real address, so the same church can&apos;t be added
          twice under different spellings.
        </Text>

        {!spot ? (
          <>
            <Text className={`${KICKER} mb-2 px-1`}>Where is it?</Text>
            <View className={`${CARD} p-1.5 flex-row items-center`} style={{ gap: 6 }}>
              <TextInput
                value={where}
                onChangeText={setWhere}
                onSubmitEditing={lookUp}
                returnKeyType="search"
                placeholder="Street address, city or ZIP"
                placeholderTextColor="#9CA3AF"
                className={`${FIELD} flex-1`}
                accessibilityLabel="Church address"
              />
              <Pressable
                onPress={lookUp}
                disabled={!where.trim() || busy === "find"}
                accessibilityRole="button"
                accessibilityLabel="Look it up"
                className="items-center justify-center rounded-xl active:opacity-80"
                style={{ width: 46, height: 46, backgroundColor: BLUE, opacity: where.trim() ? 1 : 0.5 }}
              >
                {busy === "find" ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Ionicons name="search" size={18} color="#FFFFFF" />}
              </Pressable>
            </View>
            <Notice text={error} />

            {looked ? (
              <View className="mt-5">
                <ChurchMap
                  center={looked}
                  pins={(options ?? []).map((p, i) => ({ key: p.osm, lat: p.lat, lon: p.lon, label: String(i + 1), primary: i === 0 }))}
                  onSelect={(key) => {
                    const p = (options ?? []).find((o) => o.osm === key);
                    if (p) pick(p);
                  }}
                  onPickSpot={(at) => {
                    setSpot({ lat: at.lat, lon: at.lon, address: null, osm: null });
                    setMatch(null);
                  }}
                />
                <Text className="text-[12.5px] text-gray-500 dark:text-gray-400 mt-2 px-1">
                  Tap a numbered church, or tap the map where yours is to drop a pin.
                </Text>
                <Text className={`${KICKER} mt-5 mb-2 px-1`}>
                  {options === null ? "Checking the map…" : options.length ? "Churches on the map near there" : "No churches on the map right there"}
                </Text>
                <View className={`${CARD} overflow-hidden`}>
                  {(options ?? []).map((p, i) => (
                    <Fragment key={p.osm}>
                      {i > 0 && <View className={`${SEPARATOR} ml-[52px]`} />}
                      <Pressable onPress={() => pick(p)} accessibilityRole="button" className="flex-row items-center px-4 py-3 active:opacity-70">
                        <View className="w-6 h-6 rounded-full items-center justify-center mr-3" style={{ backgroundColor: i === 0 ? BLUE : "#5F6B7D" }}>
                          <Text className="text-[11px] font-bold text-white">{i + 1}</Text>
                        </View>
                        <View className="flex-1 pr-2">
                          <Text className="text-[15px] font-semibold text-gray-900 dark:text-white" numberOfLines={1}>{p.name}</Text>
                          <Text className="text-[12.5px] text-gray-500 dark:text-gray-400 mt-0.5" numberOfLines={1}>
                            {[milesLabel(p.distance), p.address].filter(Boolean).join(" · ") || "Address not listed"}
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={15} color="#9CA3AF" />
                      </Pressable>
                    </Fragment>
                  ))}
                  {(options ?? []).length > 0 && <View className={`${SEPARATOR} ml-4`} />}
                  <Pressable
                    onPress={() => setSpot({ lat: looked.lat, lon: looked.lon, address: where.trim() || looked.label, osm: null })}
                    accessibilityRole="button"
                    className="px-4 py-3 active:opacity-70"
                  >
                    <Text className="text-[15px] font-semibold text-brand-blue dark:text-blue-300">It&apos;s at {looked.label}</Text>
                    <Text className="text-[12.5px] text-gray-500 dark:text-gray-400 mt-0.5">Use the address you typed</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
          </>
        ) : (
          <>
            <MapPreview center={spot} pins={[{ key: "spot", lat: spot.lat, lon: spot.lon, primary: true }]} maxZoom={17} />
            <View className="flex-row items-center justify-between mt-2 mb-6 px-1">
              <Text className="flex-1 text-[13px] text-gray-500 dark:text-gray-400" numberOfLines={1}>
                {spot.address ?? "Pinned on the map"}
              </Text>
              {!fromMap ? (
                <Pressable onPress={() => setSpot(null)} accessibilityRole="button" hitSlop={8} className="active:opacity-60">
                  <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300">Change</Text>
                </Pressable>
              ) : null}
            </View>

            <Text className={`${KICKER} mb-2 px-1`}>Church name</Text>
            <View className={`${CARD} p-1.5 mb-4`}>
              <TextInput
                value={name}
                onChangeText={(v) => {
                  setName(v);
                  setMatch(null);
                }}
                placeholder="Grace Fellowship"
                placeholderTextColor="#9CA3AF"
                maxLength={80}
                className={FIELD}
                accessibilityLabel="Church name"
              />
            </View>
            <Text className={`${KICKER} mb-2 px-1`}>Website · optional</Text>
            <View className={`${CARD} p-1.5`}>
              <TextInput
                value={website}
                onChangeText={setWebsite}
                placeholder="gracefw.org"
                placeholderTextColor="#9CA3AF"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                className={FIELD}
                accessibilityLabel="Church website"
              />
            </View>
            <Text className="text-[12.5px] leading-[18px] text-gray-500 dark:text-gray-400 mt-2 mb-6 px-1">
              The website shows its icon until staff add a logo, and lets staff confirm the page with their church email.
            </Text>

            {match ? (
              <View className={`${CARD} px-4 py-4`}>
                <Text className="text-[15px] font-semibold text-gray-900 dark:text-white mb-3">
                  {match.status === "exists" ? "This church is already here" : `Did you mean ${match.church.name}?`}
                </Text>
                <View className="flex-row items-center mb-4">
                  <ChurchLogo church={match.church} size={40} />
                  <View className="flex-1 ml-3">
                    <ChurchName church={match.church} />
                    <Text className="text-[12.5px] text-gray-500 dark:text-gray-400 mt-0.5" numberOfLines={1}>
                      {[match.church.address, `${match.church.members} ${match.church.members === 1 ? "member" : "members"}`].filter(Boolean).join(" · ")}
                    </Text>
                  </View>
                </View>
                <Pressable
                  onPress={joinMatch}
                  disabled={!!busy}
                  accessibilityRole="button"
                  className="items-center justify-center rounded-xl py-3 active:opacity-80"
                  style={{ backgroundColor: BLUE }}
                >
                  {busy === "join" ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-[15px] font-semibold text-white">Yes, join this one</Text>}
                </Pressable>
                {match.status === "similar" ? (
                  <Pressable onPress={() => add(true)} disabled={!!busy} accessibilityRole="button" className="items-center py-3 active:opacity-60">
                    {busy === "add" ? (
                      <ActivityIndicator color={BLUE} />
                    ) : (
                      <Text className="text-[15px] font-semibold text-gray-500 dark:text-gray-400">No, it&apos;s a different church</Text>
                    )}
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <Pressable
                onPress={() => add(false)}
                disabled={!!busy || name.trim().length < 2}
                accessibilityRole="button"
                className={`items-center justify-center rounded-xl py-3.5 active:opacity-80 ${name.trim().length < 2 ? "opacity-50" : ""}`}
                style={{ backgroundColor: BLUE }}
              >
                {busy === "add" ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-[15px] font-semibold text-white">Add church</Text>}
              </Pressable>
            )}
            <Notice text={error} />
            <Text className="text-[12.5px] leading-[18px] text-gray-500 dark:text-gray-400 mt-4 px-1">
              We check for churches nearby with a similar name before a new one is added. If two slip through anyway, church
              staff can merge them.
            </Text>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
