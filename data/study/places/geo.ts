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
  light: { sea: "#DCE7F3", land: "#F4EDE1", coast: "#D8C9AE", lake: "#B7CDE7", river: "#8FB0D6", label: "#7C6A55", water: "#5677A3", town: "#5C5146", name: "#3D3328", halo: "#F4EDE1" },
  dark: { sea: "#121C28", land: "#221E18", coast: "#3A3024", lake: "#24415F", river: "#3E6797", label: "#A99A86", water: "#7FA0CB", town: "#B9AB98", name: "#EDE4D6", halo: "#221E18" },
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

export type MapTextKind = "pin" | "region" | "water" | "town";

export interface MapText {
  kind: MapTextKind;
  text: string;
  /** The point it hangs from, as a share of the frame (0–1)… */
  fx: number;
  fy: number;
  /** …plus a fixed nudge in pixels, so names stay snug to their pins at any size. */
  dx: number;
  dy: number;
  /** "left": text starts at the point; "right": ends at it; "center": centred on it. */
  align: "left" | "center" | "right";
}

export interface MapLayout {
  pins: Pin[];
  /** Every name on the map: pin names, regions, seas and rivers, and reference towns. */
  texts: MapText[];
  /** Small dots for reference towns the chapter doesn't name. */
  dots: { fx: number; fy: number }[];
  /** The number each place carries in the list (areas and off-map places have none). */
  numbers: Record<string, number>;
  /** Places the map can't show, listed as "off the map". */
  offMap: string[];
}

type Spot = { ll: LonLat; align: "left" | "center" | "right" };
interface RefFeature {
  /** The place id it stands for, so it isn't drawn twice when the chapter names it. */
  id: string;
  name: string;
  /** A shorter name to try where the full one doesn't fit. */
  short?: string;
  kind: "region" | "water" | "town";
  /** Where the name can go, best first. */
  spots: Spot[];
}

const c = (lon: number, lat: number): Spot => ({ ll: [lon, lat], align: "center" });
const l = (lon: number, lat: number): Spot => ({ ll: [lon, lat], align: "left" });
const r = (lon: number, lat: number): Spot => ({ ll: [lon, lat], align: "right" });

/** Seas, rivers, regions and towns that are always worth seeing, so a map is never bare shapes. */
const REFERENCE: Record<MapId, RefFeature[]> = {
  land: [
    {
      id: "mediterranean-sea",
      name: "Mediterranean Sea",
      short: "Mediterranean",
      kind: "water",
      // Right-aligned against the coast, so the name always ends in open water.
      spots: [r(34.8, 32.5), r(34.68, 32.05), r(34.95, 33.0), r(34.45, 31.6), r(35.1, 33.4)],
    },
    { id: "sea-of-galilee", name: "Sea of Galilee", kind: "water", spots: [l(35.67, 32.83), r(35.51, 32.83), l(35.66, 32.75), r(35.53, 32.9), c(35.6, 32.67)] },
    { id: "dead-sea", name: "Dead Sea", kind: "water", spots: [l(35.62, 31.5), r(35.37, 31.5), r(35.41, 31.68), l(35.6, 31.68), r(35.38, 31.38)] },
    { id: "jordan-river", name: "Jordan River", short: "Jordan", kind: "water", spots: [l(35.6, 32.3), r(35.52, 32.3), l(35.6, 32.0), r(35.5, 32.0), r(35.5, 31.88), l(35.6, 32.55), r(35.53, 32.55)] },
    { id: "jerusalem", name: "Jerusalem", kind: "town", spots: [l(35.2342, 31.7767)] },
    { id: "nazareth", name: "Nazareth", kind: "town", spots: [l(35.2977, 32.7021)] },
    { id: "capernaum", name: "Capernaum", kind: "town", spots: [l(35.575, 32.8811)] },
    { id: "damascus", name: "Damascus", kind: "town", spots: [l(36.3064, 33.5111)] },
    { id: "mount-hermon", name: "Mt. Hermon", kind: "town", spots: [l(35.857, 33.416), r(35.857, 33.416)] },
    { id: "galilee", name: "Galilee", kind: "region", spots: [c(35.35, 32.85), c(35.3, 32.95)] },
    { id: "samaria", name: "Samaria", kind: "region", spots: [c(35.2, 32.25), c(35.15, 32.35), c(35.25, 32.12)] },
    { id: "syria", name: "Syria", kind: "region", spots: [c(36.55, 33.7), c(36.6, 33.15)] },
    { id: "decapolis", name: "Decapolis", kind: "region", spots: [c(35.95, 32.45), c(36.0, 32.25)] },
    { id: "phoenicia", name: "Phoenicia", kind: "region", spots: [c(35.4, 33.4), c(35.45, 33.25)] },
    { id: "idumea", name: "Idumea", kind: "region", spots: [c(35.0, 31.15), c(34.9, 31.0)] },
    { id: "judea", name: "Judea", kind: "region", spots: [c(35.05, 31.55), c(35.0, 31.45), c(34.98, 31.7), c(35.12, 31.85)] },
  ],
  med: [
    { id: "mediterranean-sea", name: "Mediterranean Sea", kind: "water", spots: [c(18.5, 34.0), c(27.5, 34.3), c(32.0, 33.6), c(15.5, 36.4), c(23.0, 35.6)] },
    { id: "aegean-sea", name: "Aegean Sea", kind: "water", spots: [c(25.0, 38.9), c(25.3, 37.6)] },
    { id: "black-sea", name: "Black Sea", kind: "water", spots: [c(34.5, 42.6), c(31.5, 42.5)] },
    { id: "nile-river", name: "Nile River", kind: "water", spots: [l(31.3, 28.6), r(30.9, 28.6)] },
    { id: "euphrates-river", name: "Euphrates River", short: "Euphrates", kind: "water", spots: [r(43.1, 33.55), l(44.6, 32.2)] },
    { id: "tigris-river", name: "Tigris River", short: "Tigris", kind: "water", spots: [l(43.85, 34.6), l(44.6, 33.6), l(43.3, 36.0)] },
    { id: "jerusalem", name: "Jerusalem", kind: "town", spots: [l(35.2342, 31.7767), r(35.2342, 31.7767)] },
    { id: "rome", name: "Rome", kind: "town", spots: [l(12.4852, 41.8922), r(12.4852, 41.8922)] },
    { id: "athens", name: "Athens", kind: "town", spots: [l(23.7267, 37.9719), r(23.7267, 37.9719)] },
    { id: "antioch-in-syria", name: "Antioch", kind: "town", spots: [l(36.1717, 36.2267), r(36.1717, 36.2267)] },
    { id: "alexandria", name: "Alexandria", kind: "town", spots: [r(29.8965, 31.1825), l(29.8965, 31.1825)] },
    { id: "egypt", name: "Egypt", kind: "region", spots: [c(30.8, 29.8), c(31.5, 28.6)] },
    { id: "greece", name: "Greece", kind: "region", spots: [c(22.3, 39.4), c(21.8, 38.6)] },
    { id: "italy", name: "Italy", kind: "region", spots: [c(15.5, 40.9), c(14.2, 42.4)] },
    { id: "mesopotamia", name: "Mesopotamia", kind: "region", spots: [c(42.0, 35.3), c(43.2, 34.2), c(41.5, 36.3)] },
    { id: "arabia", name: "Arabia", kind: "region", spots: [c(39.5, 29.6), c(41.0, 30.6), c(38.5, 28.6)] },
    // Roman provinces and islands from Acts, so close-ups of inland towns still have a frame of reference.
    ...([
      ["syria", "Syria", 36.8, 34.8],
      ["cyprus", "Cyprus", 33.2, 35.05],
      ["crete", "Crete", 24.9, 35.25],
      ["cilicia", "Cilicia", 35, 37],
      ["pamphylia", "Pamphylia", 31, 37],
      ["lycia", "Lycia", 29.9, 36.6],
      ["pisidia", "Pisidia", 31, 37.9],
      ["lycaonia", "Lycaonia", 33, 38],
      ["galatia", "Galatia", 33, 39.6],
      ["cappadocia", "Cappadocia", 35, 38.7],
      ["phrygia", "Phrygia", 30.5, 38.9],
      ["asia", "Asia", 28.3, 38.5],
      ["mysia", "Mysia", 27.8, 39.8],
      ["bithynia", "Bithynia", 30.5, 40.6],
      ["pontus", "Pontus", 37, 40.9],
      ["macedonia", "Macedonia", 22.5, 40.8],
      ["achaia", "Achaia", 22.2, 37.9],
      ["libya", "Libya", 22, 31],
    ] as const).map(([id, name, lon, lat]): RefFeature => ({ id, name, kind: "region", spots: [c(lon, lat), c(lon, lat + 0.5), c(lon, lat - 0.5)] })),
  ],
};

/** Collision checks assume a narrow phone frame; on a wider screen the names only get more room. */
const NOMINAL_W = 310;
const LINE_H = 14;
const CHAR_PX: Record<MapTextKind, number> = { pin: 6.6, region: 7.2, water: 5.7, town: 5.9 };

type Box = { x0: number; y0: number; x1: number; y1: number };
const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/**
 * Numbered pins in list order, each with its name beside it where there's room. Pins closer
 * than `minGap` (as a share of the frame's width) share one number, so Jerusalem's gates and
 * pools don't pile up. Then the chapter's regions, then seas, rivers, towns and regions for
 * orientation, each only where it fits without covering anything already placed.
 */
export function layout(map: MapId, view: View, items: ChapterPlace[], minGap = 0.07, aspect = view.w / view.h): MapLayout {
  const W = NOMINAL_W;
  const H = W / aspect;
  const toPx = (ll: LonLat) => {
    const [px, py] = project(ll, map);
    return [((px - view.x) / view.w) * W, ((py - view.y) / view.h) * H] as const;
  };
  const pins: Pin[] = [];
  const regions: { id: string; name: string; x: number; y: number }[] = [];
  const numbers: Record<string, number> = {};
  const offMap: string[] = [];
  const shownIds = new Set<string>();
  for (const it of items) {
    const [x, y] = toPx(it.place.ll);
    const inside = inMap(it.place.ll, map) && x >= 0 && x <= W && y >= 0 && y <= H;
    if (it.place.k === "a") {
      if (inside) regions.push({ id: it.id, name: it.place.n, x, y });
      continue;
    }
    if (!inside) {
      offMap.push(it.id);
      continue;
    }
    shownIds.add(it.id);
    const near = pins.find((p) => Math.hypot(p.fx * W - x, p.fy * H - y) < minGap * W);
    if (near) {
      near.ids.push(it.id);
      numbers[it.id] = near.num;
    } else {
      const num = pins.length + 1;
      pins.push({ fx: x / W, fy: y / H, num, ids: [it.id] });
      numbers[it.id] = num;
    }
  }

  const taken: Box[] = pins.map((p) => ({ x0: p.fx * W - 10, y0: p.fy * H - 10, x1: p.fx * W + 10, y1: p.fy * H + 10 }));
  const texts: MapText[] = [];
  const dots: { fx: number; fy: number }[] = [];
  const fits = (b: Box) => b.x0 >= 2 && b.y0 >= 2 && b.x1 <= W - 2 && b.y1 <= H - 2 && !taken.some((t) => overlaps(t, b));
  type Try = { x: number; y: number; dx: number; dy: number; align: MapText["align"] };
  const boxOf = (kind: MapTextKind, text: string, t: Try): Box => {
    const w = text.length * CHAR_PX[kind] + 4;
    const ax = t.x + t.dx;
    const y0 = t.y + t.dy - LINE_H / 2;
    const x0 = t.align === "left" ? ax : t.align === "right" ? ax - w : ax - w / 2;
    return { x0, y0, x1: x0 + w, y1: y0 + LINE_H };
  };
  const place = (kind: MapTextKind, text: string, tries: Try[]) => {
    for (const t of tries) {
      const box = boxOf(kind, text, t);
      if (!fits(box)) continue;
      taken.push(box);
      texts.push({ kind, text, fx: t.x / W, fy: t.y / H, dx: t.dx, dy: t.dy, align: t.align });
      return true;
    }
    return false;
  };
  const gapFor = (align: Spot["align"], gap: number) => (align === "left" ? gap : align === "right" ? -gap : 0);

  // 1. Each pin's name: right, left, above, then below it.
  for (const p of pins) {
    const first = items.find((i) => i.id === p.ids[0])!.place.n;
    const more = p.ids.length > 1 ? ` +${p.ids.length - 1}` : "";
    const x = p.fx * W;
    const y = p.fy * H;
    // "Antioch in Syria" can drop to "Antioch" where the full name won't fit.
    const names = [first, first.replace(/ (in|of) .*$/, "")].filter((n, i, a) => a.indexOf(n) === i);
    names.some((n) => place("pin", n + more, [
      { x, y, dx: 13, dy: 0, align: "left" },
      { x, y, dx: -13, dy: 0, align: "right" },
      { x, y, dx: 11, dy: -10, align: "left" },
      { x, y, dx: 11, dy: 10, align: "left" },
      { x, y, dx: -11, dy: -10, align: "right" },
      { x, y, dx: -11, dy: 10, align: "right" },
      { x, y, dx: 0, dy: -19, align: "center" },
      { x, y, dx: 0, dy: 19, align: "center" },
    ]));
  }
  // 2. The chapter's own regions, seas and rivers, nudged up or down if something's in the way.
  for (const g of regions) {
    shownIds.add(g.id);
    const kind: MapTextKind = /sea|river/i.test(g.name) ? "water" : "region";
    const text = kind === "region" ? g.name.toUpperCase() : g.name;
    // Seas and rivers we know well sit beside the water rather than over a thin lake or line.
    const ref = REFERENCE[map].find((f) => f.id === g.id);
    const known = (ref?.spots ?? []).map((s) => {
      const [x, y] = toPx(s.ll);
      return { x, y, dx: gapFor(s.align, 4), dy: 0, align: s.align };
    });
    place(kind, text, [...known, ...[0, -22, 22].map((dy) => ({ x: g.x, y: g.y, dx: 0, dy, align: "center" as const }))]);
  }
  // 3. Reference seas and rivers, towns, then regions.
  const refs = REFERENCE[map].filter((f) => !shownIds.has(f.id));
  for (const kind of ["water", "town", "region"] as const) {
    for (const f of refs.filter((f) => f.kind === kind)) {
      const text = kind === "region" ? f.name.toUpperCase() : f.name;
      const tries = (name: string) =>
        f.spots.map((s) => {
          const [x, y] = toPx(s.ll);
          return { name, t: { x, y, dx: gapFor(s.align, 4), dy: 0, align: s.align } };
        });
      if (kind === "town") {
        const [x, y] = toPx(f.spots[0].ll);
        if (x < 4 || x > W - 4 || y < 4 || y > H - 4) continue;
        // A town the chapter already pins (or one right beside a pin) isn't repeated.
        if (pins.some((p) => Math.hypot(p.fx * W - x, p.fy * H - y) < 14)) continue;
        const dot: Box = { x0: x - 3, y0: y - 3, x1: x + 3, y1: y + 3 };
        if (!fits(dot)) continue;
        taken.push(dot);
        if (place("town", text, f.spots.map((s) => ({ x, y, dx: gapFor(s.align, 6), dy: 0, align: s.align })))) {
          dots.push({ fx: x / W, fy: y / H });
        } else taken.pop();
        continue;
      }
      // The full name anywhere it fits first, then the short one.
      for (const { name, t } of [...tries(text), ...(f.short ? tries(f.short) : [])]) {
        if (place(kind, name, [t])) break;
      }
    }
  }
  return { pins, texts, dots, numbers, offMap };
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
