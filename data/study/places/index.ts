import { useEffect, useState } from "react";

import type { BaseMap, MapId, PlacesData } from "./geo";

export * from "./geo";

function lazy<T>(load: () => Promise<{ default: unknown }>) {
  let p: Promise<T | null> | null = null;
  return () => {
    if (!p) {
      p = load().then(
        (m) => m.default as T,
        () => {
          p = null;
          return null;
        }
      );
    }
    return p;
  };
}

const loadPlaces = lazy<PlacesData>(() => import("./places.json"));
const loadMaps = lazy<Record<MapId, BaseMap>>(() => import("./basemaps.json"));

/** undefined while loading, null if it couldn't load. Loads only once `enabled`. */
function useLazy<T>(load: () => Promise<T | null>, enabled: boolean) {
  const [value, setValue] = useState<T | null | undefined>(undefined);
  useEffect(() => {
    if (!enabled || value) return;
    let live = true;
    load().then((v) => {
      if (live) setValue(v);
    });
    return () => {
      live = false;
    };
  }, [enabled, load, value]);
  return value;
}

export function usePlaces(enabled: boolean) {
  return useLazy(loadPlaces, enabled);
}

export function useBaseMaps(enabled: boolean) {
  return useLazy(loadMaps, enabled);
}
