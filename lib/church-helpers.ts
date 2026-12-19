/**
 * Find my church: plain helpers (no React, no Supabase) so they can be tested. The calls are in
 * lib/churches.ts and the server side in supabase/migrations/20261217191000_churches.sql.
 */

export interface ChurchCard {
  id: string;
  name: string;
  address: string | null;
  lat: number;
  lon: number;
  website: string | null;
  /** The logo staff uploaded, as a path in the church-logos bucket. */
  logo: string | null;
  verified: boolean;
  members: number;
  /** Friends of yours who show on this church's page. */
  you_know: number;
  /** Meters from where you searched, when you searched near a place. */
  distance?: number | null;
}

/** A place of worship from the map listing (OpenStreetMap), not yet in Omeora. */
export interface MapPlace {
  osm: string;
  name: string;
  address: string | null;
  lat: number;
  lon: number;
  website: string | null;
  distance: number | null;
}

/** "gracefw.org" from "https://www.gracefw.org/about". Null when it isn't a web address. */
export function websiteHost(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = /^(?:https?:\/\/)?([^/\s?#:]+)/i.exec(url.trim());
  if (!m || !m[1].includes(".")) return null;
  return m[1].toLowerCase().replace(/^www\./, "");
}

/** The website's own icon, for a church whose staff hasn't added a logo yet. */
export function websiteIconUrl(url: string | null | undefined): string | null {
  const host = websiteHost(url);
  return host ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128` : null;
}

const SMALL_WORDS = new Set(["the", "of", "and", "a", "at", "in", "on", "church"]);

/** Up to two letters for a church with no logo or website: "Grace Fellowship Church" is "GF". */
export function churchInitials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  const main = words.filter((w) => !SMALL_WORDS.has(w.toLowerCase()));
  const use = main.length > 0 ? main : words;
  return use
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}

/** "0.4 mi", "12 mi". */
export function milesLabel(meters: number | null | undefined): string | null {
  if (meters == null || !Number.isFinite(meters)) return null;
  const mi = meters / 1609.34;
  if (mi < 0.1) return "Nearby";
  return mi < 10 ? `${mi.toFixed(1)} mi` : `${Math.round(mi)} mi`;
}

export function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}

type OverpassElement = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

/** The street address an OpenStreetMap place gives, as one line. */
export function osmAddress(tags: Record<string, string>): string | null {
  const street = [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" ");
  const city = tags["addr:city"];
  const state = tags["addr:state"];
  const line = [street, [city, state].filter(Boolean).join(", ")].filter(Boolean).join(", ");
  return line || null;
}

/**
 * Christian places of worship from an Overpass answer, nearest first. Places with no name are
 * left out, since nobody could tell which church they are.
 */
export function parseOverpass(json: unknown, near: { lat: number; lon: number } | null): MapPlace[] {
  const elements = (json as { elements?: OverpassElement[] } | null)?.elements ?? [];
  const out: MapPlace[] = [];
  const seen = new Set<string>();
  for (const el of elements) {
    const tags = el.tags ?? {};
    const name = tags.name?.trim();
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (!name || lat == null || lon == null) continue;
    if (tags.religion && tags.religion !== "christian") continue;
    const osm = `${el.type}/${el.id}`;
    if (seen.has(osm)) continue;
    seen.add(osm);
    out.push({
      osm,
      name,
      address: osmAddress(tags),
      lat,
      lon,
      website: tags.website ?? tags["contact:website"] ?? null,
      distance: near ? distanceMeters(near.lat, near.lon, lat, lon) : null,
    });
  }
  return out.sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0));
}

/** The query for churches within a few miles of a point. */
export function overpassQuery(lat: number, lon: number, radiusMeters = 24000): string {
  const around = `around:${Math.round(radiusMeters)},${lat.toFixed(5)},${lon.toFixed(5)}`;
  const pow = `nwr["amenity"="place_of_worship"]`;
  // Every church in the area, with no cap. A cap came back in map order, not distance order, so in
  // a city with hundreds of churches it dropped ones at random, and a search by name missed them.
  // Places with no religion tag count too when the name reads like a church, since many are mapped
  // that way.
  return (
    `[out:json][timeout:25];(` +
    `${pow}["religion"="christian"](${around});` +
    `${pow}["denomination"](${around});` +
    `${pow}[!"religion"]["name"~"church|chapel|fellowship|ministr|cathedral|parish|assembly|tabernacle|baptist|methodist|lutheran|catholic|bible",i](${around});` +
    `);out center tags;`
  );
}

const LOOSE_WORDS = new Set(["the", "of", "and", "a", "at", "in", "on", "church", "community", "fellowship", "ministries", "ministry"]);

function nameWords(s: string): string[] {
  return s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
}

/** The one word to send the server for a typed name: the longest main word, or "" for none. */
export function searchWord(query: string): string {
  const typed = nameWords(query);
  const main = typed.filter((w) => !LOOSE_WORDS.has(w));
  return (main.length > 0 ? main : typed).reduce((a, b) => (b.length > a.length ? b : a), "");
}

/**
 * Whether a church's name fits what was typed: every main word typed starts a word in the name,
 * so "turning point community church" finds "Turning Point Church", and a half-typed word still
 * counts. Words like "church" and "community" only count when they're all that was typed.
 */
export function nameMatches(name: string, query: string): boolean {
  const typed = nameWords(query);
  if (typed.length === 0) return true;
  const main = typed.filter((w) => !LOOSE_WORDS.has(w));
  const need = main.length > 0 ? main : typed;
  const have = nameWords(name);
  return need.every((w) => have.some((h) => h.startsWith(w)));
}

/** Map places that aren't already Omeora churches (same map id, or the same name within 300 m). */
export function newPlaces(places: MapPlace[], churches: ChurchCard[]): MapPlace[] {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/\b(the|church|of|and|a|ministries|ministry|inc|fellowship)\b/g, "")
      .replace(/[^a-z0-9]/g, "");
  return places.filter(
    (p) =>
      !churches.some(
        (c) => distanceMeters(p.lat, p.lon, c.lat, c.lon) < 300 && norm(c.name) === norm(p.name)
      )
  );
}

/** The OpenStreetMap tile under a point, for the small map on Add your church. */
export function tileFor(lat: number, lon: number, zoom: number): { x: number; y: number; px: number; py: number } {
  const n = 2 ** zoom;
  const xf = ((lon + 180) / 360) * n;
  const rad = (lat * Math.PI) / 180;
  const yf = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n;
  const x = Math.floor(xf);
  const y = Math.floor(yf);
  return { x, y, px: Math.round((xf - x) * 256), py: Math.round((yf - y) * 256) };
}

/** The point under a spot on a map tile grid: the inverse of tileFor, in whole-map pixels. */
export function pointAt(x: number, y: number, zoom: number): { lat: number; lon: number } {
  const size = 256 * 2 ** zoom;
  const lon = (x / size) * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / size))) * 180) / Math.PI;
  return { lat, lon };
}

type NominatimRow = {
  osm_type?: string;
  osm_id?: number;
  lat?: string;
  lon?: string;
  name?: string;
  display_name?: string;
  category?: string;
  type?: string;
  address?: Record<string, string>;
  extratags?: Record<string, string> | null;
};

const CHURCHY = /church|chapel|fellowship|ministr|cathedral|parish|assembly|tabernacle|baptist|methodist|lutheran|catholic|bible|worship/i;

/**
 * Churches from a Nominatim search, nearest first. Nominatim is the map's own search, so it finds a
 * church by name when the place list (Overpass) is busy. Anything that isn't a place of worship or
 * named like a church is left out, so "Church on the Rock" doesn't bring back a rock shop.
 */
export function parseNominatim(json: unknown, near: { lat: number; lon: number } | null): MapPlace[] {
  const rows = Array.isArray(json) ? (json as NominatimRow[]) : [];
  const out: MapPlace[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const name = (r.name || "").trim();
    const lat = Number(r.lat);
    const lon = Number(r.lon);
    if (!name || !r.osm_type || r.osm_id == null || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const worship = r.type === "place_of_worship" || r.type === "church" || r.type === "chapel" || r.type === "cathedral";
    if (!worship && !CHURCHY.test(name)) continue;
    const religion = r.extratags?.religion;
    if (religion && religion !== "christian") continue;
    const osm = `${r.osm_type}/${r.osm_id}`;
    if (seen.has(osm)) continue;
    seen.add(osm);
    const a = r.address ?? {};
    const street = [a.house_number, a.road].filter(Boolean).join(" ");
    const city = a.city ?? a.town ?? a.village ?? a.hamlet;
    out.push({
      osm,
      name,
      address: [street, city].filter(Boolean).join(", ") || null,
      lat,
      lon,
      website: r.extratags?.website ?? r.extratags?.["contact:website"] ?? null,
      distance: near ? distanceMeters(near.lat, near.lon, lat, lon) : null,
    });
  }
  return out.sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0));
}

/** One list of map places with each place once, nearest first. */
export function mergePlaces(...lists: MapPlace[][]): MapPlace[] {
  const seen = new Set<string>();
  const out: MapPlace[] = [];
  for (const p of lists.flat()) {
    if (seen.has(p.osm)) continue;
    seen.add(p.osm);
    out.push(p);
  }
  return out.sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0));
}
