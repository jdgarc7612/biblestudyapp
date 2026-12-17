import { Image } from "expo-image";
import { useState } from "react";
import { Text, View } from "react-native";

import { tileFor } from "../../lib/church-helpers";

const TILE = 256;

export interface MapPin {
  key: string;
  lat: number;
  lon: number;
  label?: string;
  /** The one that matters most (your pick, the first result) is blue; the rest are gray. */
  primary?: boolean;
}

function globalPx(lat: number, lon: number, zoom: number) {
  const t = tileFor(lat, lon, zoom);
  return { x: t.x * TILE + t.px, y: t.y * TILE + t.py };
}

/**
 * A small, still map from OpenStreetMap's free tiles, with numbered pins. No key and no account;
 * the credit line is what OpenStreetMap asks for in return.
 */
export function MapPreview({
  center,
  pins,
  height = 150,
  maxZoom = 16,
}: {
  center: { lat: number; lon: number };
  pins: MapPin[];
  height?: number;
  maxZoom?: number;
}) {
  const [width, setWidth] = useState(0);

  let zoom = maxZoom;
  if (width > 0) {
    for (; zoom > 9; zoom--) {
      const c = globalPx(center.lat, center.lon, zoom);
      const fits = pins.every((p) => {
        const g = globalPx(p.lat, p.lon, zoom);
        return Math.abs(g.x - c.x) < width / 2 - 18 && Math.abs(g.y - c.y) < height / 2 - 24;
      });
      if (fits) break;
    }
  }
  const c = globalPx(center.lat, center.lon, zoom);
  const left = c.x - width / 2;
  const top = c.y - height / 2;
  const tiles: { x: number; y: number }[] = [];
  if (width > 0) {
    const n = 2 ** zoom;
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + width) / TILE); tx++) {
      for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + height) / TILE); ty++) {
        if (ty >= 0 && ty < n) tiles.push({ x: tx, y: ty });
      }
    }
  }

  return (
    <View
      onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
      className="overflow-hidden rounded-2xl bg-[#E9EBEF] dark:bg-[#263043]"
      style={{ height }}
      accessibilityLabel={`Map${pins.length ? ` with ${pins.length} ${pins.length === 1 ? "pin" : "pins"}` : ""}`}
    >
      {tiles.map((t) => {
        const n = 2 ** zoom;
        const wx = ((t.x % n) + n) % n;
        return (
          <Image
            key={`${zoom}-${t.x}-${t.y}`}
            source={{ uri: `https://tile.openstreetmap.org/${zoom}/${wx}/${t.y}.png` }}
            style={{ position: "absolute", left: t.x * TILE - left, top: t.y * TILE - top, width: TILE, height: TILE }}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
        );
      })}
      {width > 0 &&
        pins.map((p) => {
          const g = globalPx(p.lat, p.lon, zoom);
          const size = 24;
          return (
            <View
              key={p.key}
              className="items-center justify-center rounded-full border-2 border-white"
              style={{
                position: "absolute",
                left: g.x - left - size / 2,
                top: g.y - top - size / 2,
                width: size,
                height: size,
                backgroundColor: p.primary ? "#4A6FA5" : "#5F6B7D",
              }}
              accessibilityElementsHidden
              importantForAccessibility="no"
            >
              {p.label ? <Text className="text-[11px] font-bold text-white">{p.label}</Text> : null}
            </View>
          );
        })}
      <View className="absolute right-0 bottom-0 px-1.5 py-0.5 bg-white/80 rounded-tl-md">
        <Text className="text-[10px] text-gray-600">© OpenStreetMap</Text>
      </View>
    </View>
  );
}
