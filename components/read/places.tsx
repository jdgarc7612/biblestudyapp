import { useMemo, useState } from "react";
import { ActivityIndicator, LayoutAnimation, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { Modal } from "../duo-modal";
import { Image } from "expo-image";
import { SvgXml } from "react-native-svg";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";

import { AI_PURPLE } from "../../constants/ai";
import { serifFont } from "../../constants/fonts";
import { useColorScheme } from "../../hooks/use-color-scheme";
import { track } from "../../lib/activity";
import { getBook } from "../../lib/bible";
import {
  MAP_COLORS,
  alsoIn,
  basemapSvg,
  chapterPlaces,
  chooseMap,
  confidence,
  layout,
  svgDataUri,
  useBaseMaps,
  usePlaces,
  versesLabel,
  viewFor,
  type BaseMap,
  type ChapterPlace,
  type MapId,
  type MapLayout,
  type MapText,
} from "../../data/study/places";

const BLUE = "#4A6FA5";
const EARTH = "#C19A6B";
const EARTH_TEXT = "#8A6A44";
const ASPECT = 1.6;
const SHOWN = 6;
const CREDIT = "Locations: OpenBible.info (CC BY 4.0) · Map: Natural Earth";

/**
 * "Places and map" inside the Setting card: one row until opened, then a small map of the
 * chapter with numbered towns, and the list. Tapping a place opens its card.
 */
export function PlacesRow({ bookId, chapter }: { bookId: string; chapter: number }) {
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const [picked, setPicked] = useState<ChapterPlace | null>(null);
  const data = usePlaces(open);
  const maps = useBaseMaps(open);
  const dark = useColorScheme() === "dark";

  const items = useMemo(() => (data ? chapterPlaces(data, bookId, chapter) : []), [data, bookId, chapter]);
  const map = useMemo(() => chooseMap(items), [items]);
  const view = useMemo(() => (map ? viewFor(map, items, ASPECT) : null), [map, items]);
  const lay = useMemo(() => (map && view ? layout(map, view, items) : null), [map, view, items]);

  const toggle = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    if (!open) track("places_open", `${bookId} ${chapter}`);
    setOpen((o) => !o);
  };
  const pick = (item: ChapterPlace) => {
    track("place_card", `${bookId} ${chapter} ${item.id}`);
    setPicked(item);
  };

  const shown = all ? items : items.slice(0, SHOWN);

  return (
    <View className="mt-4 pt-3" style={{ borderTopWidth: 1, borderTopColor: `${EARTH}33` }}>
      <Pressable
        onPress={toggle}
        className="flex-row items-center active:opacity-70"
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel="Places and map"
      >
        <Ionicons name="map-outline" size={16} color={EARTH_TEXT} />
        <Text className="flex-1 text-sm font-semibold ml-2 text-gray-800 dark:text-gray-100">Places and map</Text>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={16} color="#9CA3AF" />
      </Pressable>

      {open ? (
        data === undefined || maps === undefined ? (
          <View className="py-8 items-center">
            <ActivityIndicator color={BLUE} />
          </View>
        ) : data === null || maps === null ? (
          <Text className="text-sm text-gray-500 dark:text-gray-400 py-4 leading-5">
            The map couldn&apos;t load. Check your connection and try again.
          </Text>
        ) : (
          <View className="mt-3">
            {map && view && lay ? (
              <MapFrame
                base={maps[map]}
                map={map}
                view={view}
                lay={lay}
                dark={dark}
                label={`Map of the places in this chapter: ${items.map((i) => i.place.n).join(", ")}`}
              />
            ) : null}
            <View className="mt-2">
              {shown.map((item) => (
                <PlaceListRow key={item.id} item={item} num={lay?.numbers[item.id]} onPress={() => pick(item)} />
              ))}
            </View>
            {items.length > SHOWN ? (
              <Pressable
                onPress={() => {
                  LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                  setAll((a) => !a);
                }}
                className="py-2 active:opacity-70"
                accessibilityRole="button"
              >
                <Text className="text-sm font-semibold" style={{ color: BLUE }}>
                  {all ? "Show fewer" : `Show all ${items.length} places`}
                </Text>
              </Pressable>
            ) : null}
            <Text className="text-xs text-gray-400 dark:text-gray-400 mt-2">{CREDIT}</Text>
          </View>
        )
      ) : null}

      <PlaceSheet
        item={picked}
        bookId={bookId}
        chapter={chapter}
        base={maps ?? null}
        dark={dark}
        onClose={() => setPicked(null)}
      />
    </View>
  );
}

function PlaceListRow({ item, num, onPress }: { item: ChapterPlace; num?: number; onPress: () => void }) {
  const area = item.place.k === "a";
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center py-2.5 active:opacity-70"
      accessibilityRole="button"
      accessibilityLabel={`${item.place.n}, ${versesLabel(item.verses)}`}
    >
      <View className="w-6 h-6 rounded-full items-center justify-center" style={{ backgroundColor: area || !num ? `${EARTH}26` : EARTH }}>
        {area ? (
          <Ionicons name="earth-outline" size={12} color={EARTH_TEXT} />
        ) : num ? (
          <Text className="text-[11px] font-bold text-white">{num}</Text>
        ) : (
          <Ionicons name="location-outline" size={12} color={EARTH_TEXT} />
        )}
      </View>
      <View className="flex-1 ml-3">
        <Text className="text-sm font-semibold text-gray-800 dark:text-gray-100">{item.place.n}</Text>
        <Text className="text-xs text-gray-500 dark:text-gray-400" numberOfLines={1}>
          {item.place.t}
        </Text>
      </View>
      <Text className="text-[11px] font-semibold ml-2" style={{ color: BLUE }}>
        {versesLabel(item.verses)}
      </Text>
      <Ionicons name="chevron-forward" size={12} color={BLUE} />
    </Pressable>
  );
}

function MapFrame({
  base,
  map,
  view,
  lay,
  dark,
  label,
  aspect = ASPECT,
}: {
  base: BaseMap;
  map: MapId;
  view: ReturnType<typeof viewFor>;
  lay: MapLayout;
  dark: boolean;
  label: string;
  aspect?: number;
}) {
  const [width, setWidth] = useState(0);
  const height = width / aspect;
  const svg = useMemo(() => basemapSvg(base, view, dark), [base, view, dark]);
  // The web draws the map as an image. iOS can't load an SVG data URI (its URL parser rejects the
  // spaces in the path data), which left only the labels, so native draws the same SVG directly.
  const uri = useMemo(() => (Platform.OS === "web" ? svgDataUri(svg) : null), [svg]);
  const colors = dark ? MAP_COLORS.dark : MAP_COLORS.light;
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      className="rounded-xl overflow-hidden"
      style={{ width: "100%", aspectRatio: aspect, backgroundColor: colors.sea, borderWidth: 1, borderColor: `${EARTH}33` }}
      key={map}
    >
      {uri ? (
        <Image source={{ uri }} style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }} contentFit="fill" />
      ) : width > 0 ? (
        <SvgXml xml={svg} width={width} height={height} style={{ position: "absolute", left: 0, top: 0 }} />
      ) : null}
      <View style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, pointerEvents: "none" }}>
        {width > 0
          ? lay.dots.map((d, i) => (
              <View
                key={`dot${i}`}
                style={{
                  position: "absolute",
                  left: d.fx * width - 3,
                  top: d.fy * height - 3,
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: colors.town,
                }}
              />
            ))
          : null}
        {width > 0 ? lay.texts.map((t, i) => <MapName key={`${i}:${t.text}`} t={t} width={width} height={height} colors={colors} />) : null}
        {width > 0
          ? lay.pins.map((p) => (
              <View
                key={p.num}
                style={{
                  position: "absolute",
                  left: p.fx * width - 10,
                  top: p.fy * height - 10,
                  width: 20,
                  height: 20,
                  borderRadius: 10,
                  backgroundColor: EARTH,
                  borderWidth: 2,
                  borderColor: dark ? "#14171E" : "#FFFFFF",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ fontSize: 10, fontWeight: "700", color: "#FFFFFF" }}>{p.num}</Text>
              </View>
            ))
          : null}
      </View>
    </View>
  );
}

const NAME_STYLE: Record<MapText["kind"], { fontSize: number; fontWeight: "400" | "500" | "600" | "700"; italic?: boolean; spacing?: number }> = {
  pin: { fontSize: 11, fontWeight: "700" },
  town: { fontSize: 10, fontWeight: "500" },
  water: { fontSize: 10, fontWeight: "500", italic: true },
  region: { fontSize: 9, fontWeight: "600", spacing: 0.8 },
};

/** One name on the map, hung from its point; a soft halo keeps it readable over coastlines and rivers. */
function MapName({ t, width, height, colors }: { t: MapText; width: number; height: number; colors: (typeof MAP_COLORS)["light"] }) {
  const st = NAME_STYLE[t.kind];
  const x = t.fx * width + t.dx;
  const BOX = 220;
  const pos =
    t.align === "left" ? { left: x } : t.align === "right" ? { right: width - x } : { left: x - BOX / 2, width: BOX };
  const color = t.kind === "pin" ? colors.name : t.kind === "water" ? colors.water : t.kind === "town" ? colors.town : colors.label;
  return (
    <Text
      numberOfLines={1}
      style={{
        position: "absolute",
        top: t.fy * height + t.dy - 7,
        ...pos,
        lineHeight: 14,
        fontSize: st.fontSize,
        fontWeight: st.fontWeight,
        fontStyle: st.italic ? "italic" : "normal",
        letterSpacing: st.spacing ?? 0,
        textAlign: t.align,
        color,
        textShadowColor: t.kind === "region" ? "transparent" : colors.halo,
        textShadowRadius: 3,
        textShadowOffset: { width: 0, height: 0 },
      }}
    >
      {t.text}
    </Text>
  );
}

const TONES = {
  sure: { icon: "checkmark-circle-outline", color: "#3F7D5A" },
  likely: { icon: "help-circle-outline", color: BLUE },
  debated: { icon: "git-compare-outline", color: "#A86B1F" },
} as const;

function PlaceSheet({
  item,
  bookId,
  chapter,
  base,
  dark,
  onClose,
}: {
  item: ChapterPlace | null;
  bookId: string;
  chapter: number;
  base: Record<MapId, BaseMap> | null;
  dark: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const { height } = useWindowDimensions();
  const bookName = getBook(bookId)?.name ?? "";
  const place = item?.place;
  const sure = confidence(place?.c);
  const ref = item ? `${bookName} ${chapter}:${item.verses[0]}` : "";

  const close = useMemo(() => {
    if (!item || !base) return null;
    const single = [item];
    const map = chooseMap(single);
    if (!map) return null;
    const view = viewFor(map, single, 2);
    return { map, view, lay: layout(map, view, single, 0.07, 2) };
  }, [item, base]);

  const go = (b: string, c: number, v: number) => {
    onClose();
    router.push({ pathname: "/read/[book]/[chapter]", params: { book: b, chapter: String(c), v: String(v) } });
  };
  const ask = () => {
    if (!place) return;
    onClose();
    router.push({
      pathname: "/ai",
      params: { draft: `Tell me about ${place.n} in ${ref}. What happened there, and why does it matter for this passage?` },
    });
  };

  return (
    <Modal visible={!!item} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable className="flex-1 justify-end" style={{ backgroundColor: "#00000066" }} onPress={onClose}>
        <Pressable
          className="bg-white dark:bg-gray-900 rounded-t-3xl"
          style={{ maxHeight: height * 0.88, width: "100%", maxWidth: 720, alignSelf: "center" }}
        >
          <View className="items-center pt-3 pb-1">
            <View className="w-10 h-1 rounded-full bg-gray-200 dark:bg-gray-700" />
          </View>
          {item && place ? (
            <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 32 }} showsVerticalScrollIndicator={false}>
              <View className="flex-row items-start justify-between">
                <View className="flex-1 pr-3">
                  <Text className="text-xs font-semibold uppercase tracking-wide" style={{ color: EARTH_TEXT }}>
                    Place · {ref}
                  </Text>
                  <Text style={{ fontFamily: serifFont }} className="text-[26px] leading-9 text-gray-900 dark:text-white mt-1">
                    {place.n}
                  </Text>
                  <Text className="text-sm text-gray-500 dark:text-gray-400">{place.t}</Text>
                </View>
                <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
                  <Ionicons name="close" size={22} color="#9CA3AF" />
                </Pressable>
              </View>

              {sure ? (
                <View
                  className="flex-row items-center self-start rounded-full px-2.5 py-1 mt-3"
                  style={{ backgroundColor: `${TONES[sure.tone].color}1A` }}
                >
                  <Ionicons name={TONES[sure.tone].icon} size={13} color={TONES[sure.tone].color} />
                  <Text className="text-xs font-semibold ml-1" style={{ color: TONES[sure.tone].color }}>
                    {sure.label}
                  </Text>
                </View>
              ) : null}

              {close && base ? (
                <View className="mt-4">
                  <MapFrame
                    base={base[close.map]}
                    map={close.map}
                    view={close.view}
                    lay={close.lay}
                    dark={dark}
                    aspect={2}
                    label={`Map showing ${place.n}`}
                  />
                </View>
              ) : null}

              <Text style={{ fontFamily: serifFont }} className="text-[16px] leading-7 text-gray-700 dark:text-gray-300 mt-4">
                {place.a}
              </Text>

              <AlsoIn item={item} bookId={bookId} chapter={chapter} onGo={go} />

              <Pressable
                onPress={ask}
                className="flex-row items-center justify-center rounded-2xl mt-6 active:opacity-80"
                style={{ height: 48, backgroundColor: AI_PURPLE }}
                accessibilityRole="button"
              >
                <Ionicons name="sparkles" size={16} color="#FFFFFF" />
                <Text className="text-[15px] font-semibold text-white ml-2">Ask about this place</Text>
              </Pressable>
              <Text className="text-xs text-gray-400 dark:text-gray-400 text-center mt-3">{CREDIT}</Text>
            </ScrollView>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function AlsoIn({
  item,
  bookId,
  chapter,
  onGo,
}: {
  item: ChapterPlace;
  bookId: string;
  chapter: number;
  onGo: (book: string, chapter: number, verse: number) => void;
}) {
  const refs = alsoIn(item.place, bookId, chapter);
  if (!refs.length) return null;
  return (
    <View className="mt-5">
      <Text className="text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-400 mb-1">
        Also in your Bible
      </Text>
      {refs.map(([b, c, v], i) => (
        <Pressable
          key={`${b}-${c}`}
          onPress={() => onGo(b, c, v)}
          className="flex-row items-center justify-between py-2.5 active:opacity-70"
          style={i < refs.length - 1 ? { borderBottomWidth: 1, borderBottomColor: "#9CA3AF26" } : undefined}
          accessibilityRole="button"
        >
          <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300">
            {getBook(b)?.name ?? b} {c}:{v}
          </Text>
          <Ionicons name="chevron-forward" size={14} color="#9CA3AF" />
        </Pressable>
      ))}
    </View>
  );
}
