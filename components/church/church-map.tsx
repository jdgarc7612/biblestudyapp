import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { useEffect, useMemo, useRef, useState } from "react";
import { PanResponder, Pressable, Text, View } from "react-native";

import { pointAt, tileFor } from "../../lib/church-helpers";
import type { MapPin } from "./map-preview";

const TILE = 256;
const MIN_ZOOM = 10;
const MAX_ZOOM = 18;

function globalPx(lat: number, lon: number, zoom: number) {
  const t = tileFor(lat, lon, zoom);
  return { x: t.x * TILE + t.px, y: t.y * TILE + t.py };
}

/** The zoom that shows the center and the first few pins together. */
function fitZoom(center: { lat: number; lon: number }, pins: MapPin[], width: number, height: number, maxZoom: number) {
  let zoom = maxZoom;
  for (; zoom > MIN_ZOOM; zoom--) {
    const c = globalPx(center.lat, center.lon, zoom);
    const fits = pins.slice(0, 6).every((p) => {
      const g = globalPx(p.lat, p.lon, zoom);
      return Math.abs(g.x - c.x) < width / 2 - 20 && Math.abs(g.y - c.y) < height / 2 - 26;
    });
    if (fits) break;
  }
  return zoom;
}

/**
 * A map you can move: drag to look around, the buttons to zoom, tap a pin to pick it, and, when
 * onPickSpot is given, tap anywhere else to drop a pin there. OpenStreetMap's free tiles, no key.
 */
export function ChurchMap({
  center,
  pins,
  selected,
  onSelect,
  onPickSpot,
  height = 260,
  maxZoom = 16,
}: {
  center: { lat: number; lon: number };
  pins: MapPin[];
  selected?: string | null;
  onSelect?: (key: string) => void;
  onPickSpot?: (spot: { lat: number; lon: number }) => void;
  height?: number;
  maxZoom?: number;
}) {
  const [width, setWidth] = useState(0);
  const [view, setView] = useState<{ x: number; y: number; zoom: number } | null>(null);
  const [drag, setDrag] = useState({ dx: 0, dy: 0 });

  // A new place or a new set of pins starts the view over, fitted to them.
  const pinKey = pins.map((p) => p.key).join(",");
  useEffect(() => {
    if (!width) return;
    const zoom = fitZoom(center, pins, width, height, maxZoom);
    const c = globalPx(center.lat, center.lon, zoom);
    setView({ x: c.x, y: c.y, zoom });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center.lat, center.lon, pinKey, width, height, maxZoom]);

  const live = useRef({ view, width, pins, onSelect, onPickSpot });
  live.current = { view, width, pins, onSelect, onPickSpot };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) + Math.abs(g.dy) > 4,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_e, g) => setDrag({ dx: g.dx, dy: g.dy }),
        onPanResponderRelease: (e, g) => {
          const { view: v, width: w, pins: ps, onSelect: sel, onPickSpot: pick } = live.current;
          setDrag({ dx: 0, dy: 0 });
          if (!v) return;
          if (Math.abs(g.dx) + Math.abs(g.dy) > 6) {
            setView({ ...v, x: v.x - g.dx, y: v.y - g.dy });
            return;
          }
          // A tap: the nearest pin within reach, or the spot itself.
          const { locationX, locationY } = e.nativeEvent;
          const left = v.x - w / 2;
          const top = v.y - height / 2;
          let best: { key: string; d: number } | null = null;
          for (const p of ps) {
            const gp = globalPx(p.lat, p.lon, v.zoom);
            const d = Math.hypot(gp.x - left - locationX, gp.y - top - locationY);
            if (d < 22 && (!best || d < best.d)) best = { key: p.key, d };
          }
          if (best) sel?.(best.key);
          else pick?.(pointAt(left + locationX, top + locationY, v.zoom));
        },
      }),
    [height]
  );

  const zoomBy = (step: number) => {
    if (!view) return;
    const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.zoom + step));
    if (zoom === view.zoom) return;
    const f = 2 ** (zoom - view.zoom);
    setView({ x: view.x * f, y: view.y * f, zoom });
  };

  const tiles: { x: number; y: number }[] = [];
  let left = 0;
  let top = 0;
  if (view && width) {
    left = view.x - drag.dx - width / 2;
    top = view.y - drag.dy - height / 2;
    const n = 2 ** view.zoom;
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + width) / TILE); tx++) {
      for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + height) / TILE); ty++) {
        if (ty >= 0 && ty < n) tiles.push({ x: tx, y: ty });
      }
    }
  }
  // The picked pin draws last, so it sits on top.
  const ordered = [...pins].sort((a, b) => Number(a.key === selected) - Number(b.key === selected));

  return (
    <View
      onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
      className="overflow-hidden rounded-2xl bg-[#E9EBEF] dark:bg-[#263043]"
      style={{ height }}
      accessibilityLabel={`Map${pins.length ? ` with ${pins.length} ${pins.length === 1 ? "church" : "churches"}` : ""}`}
    >
      <View style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, cursor: "grab" } as object} {...responder.panHandlers}>
        {view &&
          tiles.map((t) => {
            const n = 2 ** view.zoom;
            const wx = ((t.x % n) + n) % n;
            return (
              <Image
                key={`${view.zoom}-${t.x}-${t.y}`}
                source={{ uri: `https://tile.openstreetmap.org/${view.zoom}/${wx}/${t.y}.png` }}
                style={{ position: "absolute", left: t.x * TILE - left, top: t.y * TILE - top, width: TILE, height: TILE }}
                pointerEvents="none"
                accessibilityElementsHidden
                importantForAccessibility="no"
              />
            );
          })}
        {view &&
          ordered.map((p) => {
            const g = globalPx(p.lat, p.lon, view.zoom);
            const on = p.key === selected;
            const size = on ? 30 : 24;
            return (
              <View
                key={p.key}
                pointerEvents="none"
                className="items-center justify-center rounded-full border-2 border-white"
                style={{
                  position: "absolute",
                  left: g.x - left - size / 2,
                  top: g.y - top - size / 2,
                  width: size,
                  height: size,
                  backgroundColor: on || p.primary ? "#4A6FA5" : "#5F6B7D",
                  shadowColor: "#000",
                  shadowOpacity: 0.2,
                  shadowRadius: 3,
                  shadowOffset: { width: 0, height: 1 },
                }}
              >
                {p.label ? <Text className="text-[11px] font-bold text-white">{p.label}</Text> : null}
              </View>
            );
          })}
      </View>
      <View className="absolute right-2 top-2 overflow-hidden rounded-xl bg-white dark:bg-[#1C2433]" style={{ shadowColor: "#000", shadowOpacity: 0.12, shadowRadius: 4 }}>
        <Pressable onPress={() => zoomBy(1)} accessibilityRole="button" accessibilityLabel="Zoom in" className="w-9 h-9 items-center justify-center active:opacity-60">
          <Ionicons name="add" size={18} color="#4A6FA5" />
        </Pressable>
        <View className="h-px bg-gray-200 dark:bg-white/10" />
        <Pressable onPress={() => zoomBy(-1)} accessibilityRole="button" accessibilityLabel="Zoom out" className="w-9 h-9 items-center justify-center active:opacity-60">
          <Ionicons name="remove" size={18} color="#4A6FA5" />
        </Pressable>
      </View>
      <View pointerEvents="none" className="absolute right-0 bottom-0 px-1.5 py-0.5 bg-white/80 rounded-tl-md">
        <Text className="text-[10px] text-gray-600">© OpenStreetMap</Text>
      </View>
    </View>
  );
}
