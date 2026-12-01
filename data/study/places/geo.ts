/**
 * Places in a chapter and the small map that shows them. Pure functions, so tests can run
 * them without React. Locations come from OpenBible.info's Bible Geocoding Data (CC BY 4.0);
 * the base maps are drawn from Natural Earth (public domain). See places.json / basemaps.json.
 */

/**
 * Chapters with places, so the Setting card can show its Places row without loading the data.
 * tests/places.test.ts checks this matches places.json.
 */
const all = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
export const PLACE_CHAPTERS: Record<string, readonly number[]> = {
  matthew: [1, 2, 3, 4, 5, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 19, 20, 21, 23, 24, 26, 27, 28],
  mark: [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16],
  luke: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 17, 18, 19, 21, 22, 23, 24],
  john: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 18, 19, 21],
  acts: all(28),
};

export function hasPlaces(bookId: string, chapter: number) {
  return PLACE_CHAPTERS[bookId]?.includes(chapter) ?? false;
}

export type LonLat = [number, number];

export interface Place {
  /** Name shown, e.g. "Antioch in Syria". */
  n: string;
  /** Where it is today, e.g. "Antakya, Turkey". */
  t: string;
  /** One or two sentences about it, in Omeora's own words. */
  a: string;
  /** "p" = a town or site (a numbered pin), "a" = a region, sea or river (a label). */
  k: "p" | "a";
  /** Longitude, latitude. For an area, where its name sits on the map. */
  ll: LonLat;
  /** OpenBible's confidence in the site, 0–1000 (pins only). */
  c?: number;
  /** Other chapters that name it: [bookId, chapter, first verse], Old Testament first. */
  x: [string, number, number][];
}

export interface PlacesData {
  places: Record<string, Place>;
  /** "john.4" -> [placeId, verses][] in the order the chapter names them. */
  chapters: Record<string, [string, number[]][]>;
}

export type MapId = "land" | "med";

export interface BaseMap {
  /** lon0, lat0, lon1, lat1 */
  b: [number, number, number, number];
  /** Map units across and down (already corrected for latitude). */
  w: number;
  h: number;
  /** Stroke width for coast and rivers, in map units. */
  sw: number;
  land: string;
  river: string;
  lake: string;
}

export interface ChapterPlace {
  id: string;
  place: Place;
  verses: number[];
}

/** The bounds of the two base maps, so a view can be worked out before basemaps.json loads. */
export const MAP_BOUNDS: Record<MapId, { b: [number, number, number, number]; w: number; h: number }> = {
  land: { b: [33.9, 30.5, 36.9, 33.8], w: 254, h: 330 },
  med: { b: [10, 27.5, 47, 43], w: 1208.6, h: 620 },
};

/** Smallest view, in map units: about 0.6° of latitude on the Holy Land map, 4° on the wider one. */
const MIN_SPAN: Record<MapId, number> = { land: 60, med: 160 };

export const MAP_COLORS = {
  light: { sea: "#DCE7F3", land: "#F4EDE1", coast: "#D8C9AE", lake: "#B7CDE7", river: "#8FB0D6", label: "#7C6A55" },
  dark: { sea: "#121C28", land: "#221E18", coast: "#3A3024", lake: "#24415F", river: "#3E6797", label: "#A99A86" },
};

export function chapterPlaces(data: PlacesData, bookId: string, chapter: number): ChapterPlace[] {
  const rows = data.chapters[`${bookId}.${chapter}`] ?? [];
  return rows.flatMap(([id, verses]) => {
    const place = data.places[id];
    return place ? [{ id, place, verses }] : [];
  });
}

export function inMap(ll: LonLat, map: MapId) {
  const [lon0, lat0, lon1, lat1] = MAP_BOUNDS[map].b;
  return ll[0] >= lon0 && ll[0] <= lon1 && ll[1] >= lat0 && ll[1] <= lat1;
}

/** Map units for a point. */
export function project(ll: LonLat, map: MapId): [number, number] {
  const { b, w, h } = MAP_BOUNDS[map];
  return [((ll[0] - b[0]) / (b[2] - b[0])) * w, ((b[3] - ll[1]) / (b[3] - b[1])) * h];
}

/**
 * The Holy Land map when every pin fits on it, else the wider map. Areas only steer the
 * choice when a chapter has no pins (e.g. a chapter that names only Galilee).
 */
export function chooseMap(items: ChapterPlace[]): MapId | null {
  const pins = items.filter((i) => i.place.k === "p");
  const steer = pins.length ? pins : items;
  if (!steer.length) return null;
  if (steer.every((i) => inMap(i.place.ll, "land"))) return "land";
  if (steer.some((i) => inMap(i.place.ll, "med"))) return "med";
  return null;
}

export interface View {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The part of the map to show: the pins' box with some room around it, at least MIN_SPAN
 * tall, stretched to the frame's shape (width / height) and kept on the map where it fits.
 */
export function viewFor(map: MapId, items: ChapterPlace[], aspect: number): View {
  const { w: W, h: H } = MAP_BOUNDS[map];
  const pins = items.filter((i) => i.place.k === "p" && inMap(i.place.ll, map));
  const pts = (pins.length ? pins : items.filter((i) => inMap(i.place.ll, map))).map((i) => project(i.place.ll, map));
  if (!pts.length) return fit({ x: 0, y: 0, w: W, h: H }, aspect, W, H);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  let x0 = Math.min(...xs);
  let x1 = Math.max(...xs);
  let y0 = Math.min(...ys);
  let y1 = Math.max(...ys);
  const padX = Math.max((x1 - x0) * 0.2, 6);
  const padY = Math.max((y1 - y0) * 0.2, 6);
  x0 -= padX;
  x1 += padX;
  y0 -= padY;
  y1 += padY;
  const min = MIN_SPAN[map];
  if (y1 - y0 < min) {
    const c = (y0 + y1) / 2;
    y0 = c - min / 2;
    y1 = c + min / 2;
  }
  return fit({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, aspect, W, H);
}

function fit(v: View, aspect: number, W: number, H: number): View {
  let { x, y, w, h } = v;
  if (w / h < aspect) {
    const nw = h * aspect;
    x -= (nw - w) / 2;
    w = nw;
  } else {
    const nh = w / aspect;
    y -= (nh - h) / 2;
    h = nh;
  }
  // Keep the view on the map where it fits; a view wider than the map stays centred on it.
  x = w <= W ? Math.min(Math.max(x, 0), W - w) : (W - w) / 2;
  y = h <= H ? Math.min(Math.max(y, 0), H - h) : (H - h) / 2;
  return { x, y, w, h };
}

export interface Pin {
  /** Position in the frame, 0–1 across and down. */
  fx: number;
  fy: number;
  num: number;
  ids: string[];
}

export interface AreaLabel {
  fx: number;
  fy: number;
  id: string;
  name: string;
}

export interface MapLayout {
  pins: Pin[];
  labels: AreaLabel[];
  /** The number each place carries in the list (areas and off-map places have none). */
  numbers: Record<string, number>;
  /** Places the map can't show, listed as "off the map". */
  offMap: string[];
}

/**
 * Numbered pins in list order. Pins closer than `minGap` (as a share of the frame's width)
 * share one number, so Jerusalem's gates and pools don't pile up on top of each other.
 */
export function layout(map: MapId, view: View, items: ChapterPlace[], minGap = 0.07, aspect = view.w / view.h): MapLayout {
  const pins: Pin[] = [];
  const labels: AreaLabel[] = [];
  const numbers: Record<string, number> = {};
  const offMap: string[] = [];
  for (const it of items) {
    const [px, py] = project(it.place.ll, map);
    const fx = (px - view.x) / view.w;
    const fy = (py - view.y) / view.h;
    const inside = inMap(it.place.ll, map) && fx >= 0 && fx <= 1 && fy >= 0 && fy <= 1;
    if (it.place.k === "a") {
      if (inside && fx > 0.08 && fx < 0.92 && fy > 0.06 && fy < 0.94) labels.push({ fx, fy, id: it.id, name: it.place.n });
      continue;
    }
    if (!inside) {
      offMap.push(it.id);
      continue;
    }
    const near = pins.find((p) => Math.hypot(p.fx - fx, (p.fy - fy) / aspect) < minGap);
    if (near) {
      near.ids.push(it.id);
      numbers[it.id] = near.num;
    } else {
      const num = pins.length + 1;
      pins.push({ fx, fy, num, ids: [it.id] });
      numbers[it.id] = num;
    }
  }
  // Move a region's name up or down off a pin or another name, or leave it out if it can't fit.
  const halfWidth = (name: string) => name.length * 0.009 + 0.02;
  const kept: AreaLabel[] = [];
  for (const l of labels) {
    for (const dy of [0, -0.11, 0.11]) {
      const fy = l.fy + dy;
      if (fy < 0.06 || fy > 0.94) continue;
      const onPin = pins.some((p) => Math.abs(p.fx - l.fx) < halfWidth(l.name) + 0.03 && Math.abs(p.fy - fy) < 0.08);
      const onLabel = kept.some((k) => Math.abs(k.fx - l.fx) < halfWidth(l.name) + halfWidth(k.name) && Math.abs(k.fy - fy) < 0.07);
      if (!onPin && !onLabel) {
        kept.push({ ...l, fy });
        break;
      }
    }
  }
  return { pins, labels: kept, numbers, offMap };
}

/** The base map as an SVG, cut to the view, for an <Image> data URI. */
export function basemapSvg(base: BaseMap, view: View, dark: boolean) {
  const c = dark ? MAP_COLORS.dark : MAP_COLORS.light;
  const f = (n: number) => Math.round(n * 10) / 10;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(view.x)} ${f(view.y)} ${f(view.w)} ${f(view.h)}" preserveAspectRatio="none">` +
    `<rect x="${f(view.x)}" y="${f(view.y)}" width="${f(view.w)}" height="${f(view.h)}" fill="${c.sea}"/>` +
    `<path d="${base.land}" fill="${c.land}" stroke="${c.coast}" stroke-width="${base.sw}" stroke-linejoin="round"/>` +
    `<path d="${base.river}" fill="none" stroke="${c.river}" stroke-width="${f(base.sw * 1.3)}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="${base.lake}" fill="${c.lake}"/></svg>`
  );
}

/** A compact SVG data URI: only the characters a URI can't carry are escaped (paths stay readable). */
export function svgDataUri(svg: string) {
  const body = svg.replace(/"/g, "'").replace(/[%#<>{}\n]/g, (ch) => encodeURIComponent(ch));
  return `data:image/svg+xml;charset=utf-8,${body}`;
}

/** How sure scholars are of the site, from OpenBible's confidence score. */
export function confidence(c: number | undefined): { label: string; tone: "sure" | "likely" | "debated" } | null {
  if (c === undefined) return null;
  if (c >= 800) return { label: "Known site", tone: "sure" };
  if (c >= 500) return { label: "Likely site", tone: "likely" };
  return { label: "Site debated", tone: "debated" };
}

/** "vv. 5, 39" or "v. 5" */
export function versesLabel(verses: number[]) {
  if (!verses.length) return "";
  const shown = verses.slice(0, 4).join(", ");
  return `${verses.length > 1 ? "vv." : "v."} ${shown}${verses.length > 4 ? "…" : ""}`;
}

/** Up to `n` other chapters that name the place, skipping the one being read. */
export function alsoIn(place: Place, bookId: string, chapter: number, n = 3) {
  return place.x.filter(([b, c]) => !(b === bookId && c === chapter)).slice(0, n);
}
