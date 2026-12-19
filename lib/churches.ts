/**
 * Find my church: the calls to supabase/migrations/20261217191000_churches.sql, the free map
 * listing (OpenStreetMap), and church logos.
 *
 * The map listing has no key or bill: places come from OpenStreetMap through Overpass, and a typed
 * city or ZIP is found with Nominatim, both free public services that ask for light use, so the
 * app searches only when you ask. A paid listing (Google Places) could replace it later.
 */
import { create } from "zustand";

import { pickSquare } from "./avatar";
import {
  mergePlaces,
  nameMatches,
  newPlaces,
  searchWord,
  overpassQuery,
  parseNominatim,
  parseOverpass,
  websiteIconUrl,
  type ChurchCard,
  type MapPlace,
} from "./church-helpers";
import { call, onSocialUser, type Result } from "./friends";
import { getSupabase, SUPABASE_URL } from "./supabase";
import type { Person } from "./together";

export type { ChurchCard, MapPlace } from "./church-helpers";

export interface MyChurch extends ChurchCard {
  visible: boolean;
  staff: boolean;
  leader: "youth_leader" | "mentor" | null;
  can_lead: boolean;
}

export interface ChurchPerson extends Person {
  relation: "friend" | "sent" | "received" | "none";
  mutual: number;
}

export interface ChurchLeader extends Person {
  role: "youth_leader" | "mentor";
  label: string | null;
}

export interface ChurchPage extends ChurchCard {
  is_mine: boolean;
  visible: boolean | null;
  staff: boolean;
  claim: "sent" | "review" | null;
  people: ChurchPerson[];
  leaders: ChurchLeader[];
}

export interface StaffView {
  leaders: ChurchLeader[];
  staff: Person[];
  duplicates: ChurchCard[];
}

/** Your church, shared by Profile, Account and the church screens. Undefined until loaded. */
export const useMyChurch = create<{ church: MyChurch | null | undefined }>(() => ({ church: undefined }));

export async function refreshMyChurch(): Promise<MyChurch | null> {
  const r = await call<MyChurch | null>("my_church");
  const church = r.error ? null : r.data;
  if (!r.error) useMyChurch.setState({ church });
  return church;
}

const LOGO_BUCKET = "church-logos";

/** Staff's logo first, else the website's icon, else null (the app shows initials). */
export function churchLogoUrl(c: Pick<ChurchCard, "logo" | "website">): string | null {
  if (c.logo) return `${SUPABASE_URL}/storage/v1/object/public/${LOGO_BUCKET}/${c.logo}`;
  return websiteIconUrl(c.website);
}

/**
 * Omeora churches by name, near a point if given. The server matches one piece of the name, so
 * the app sends the longest main word typed and checks the rest itself: "turning point community
 * church" still finds "Turning Point Church".
 */
export async function searchChurches(query: string, near: { lat: number; lon: number } | null): Promise<Result<ChurchCard[]>> {
  const r = await call<ChurchCard[]>("search_churches", { p_query: searchWord(query), p_lat: near?.lat ?? null, p_lon: near?.lon ?? null });
  return r.data ? { ...r, data: r.data.filter((c) => nameMatches(c.name, query)) } : r;
}

export async function addChurch(place: {
  name: string;
  address: string | null;
  lat: number;
  lon: number;
  website: string | null;
  osm: string | null;
  force?: boolean;
}) {
  return call<{ status: "added" | "exists" | "similar"; church: ChurchCard }>("add_church", {
    p_name: place.name,
    p_address: place.address,
    p_lat: place.lat,
    p_lon: place.lon,
    p_website: place.website,
    p_osm: place.osm,
    p_force: place.force ?? false,
  });
}

async function after<T>(r: Result<T>): Promise<string | null> {
  if (r.error) return r.error;
  await refreshMyChurch();
  return null;
}

export const joinChurch = async (id: string, visible: boolean) => after(await call("join_church", { p_church: id, p_visible: visible }));
export const leaveChurch = async () => after(await call("leave_church"));
export const setChurchVisible = async (on: boolean) => after(await call("set_church_visible", { p_on: on }));
export const loadChurchPage = (id: string) => call<ChurchPage | null>("church_page", { p_church: id });
export const startClaim = (id: string, email: string) => call<"sent" | "staff">("start_church_claim", { p_church: id, p_email: email });
export const confirmClaim = async (id: string, code: string) => {
  const r = await call<boolean>("confirm_church_claim", { p_church: id, p_code: code });
  if (r.data) await refreshMyChurch();
  return r;
};
export const requestReview = (id: string, email: string, note: string) =>
  call<null>("request_church_review", { p_church: id, p_email: email, p_note: note });
export const loadStaffView = (id: string) => call<StaffView>("church_staff_view", { p_church: id });
export const setChurchLeader = (id: string, username: string, role: "youth_leader" | "mentor", label: string) =>
  call<null>("set_church_leader", { p_church: id, p_username: username, p_role: role, p_label: label });
export const removeChurchLeader = (id: string, userId: string) =>
  call<null>("remove_church_leader", { p_church: id, p_user: userId });
export const mergeChurch = (keep: string, dup: string) => call<null>("merge_church", { p_keep: keep, p_dup: dup });

/** Staff only: pick a square logo. "ok", "cancelled", or a sentence to show. */
export async function chooseChurchLogo(churchId: string, oldPath: string | null): Promise<string> {
  const supabase = getSupabase();
  if (!supabase) return "Sign in to add a logo.";
  let bytes: Uint8Array | null;
  try {
    bytes = await pickSquare();
  } catch {
    return "That image couldn't be opened. Try another.";
  }
  if (!bytes) return "cancelled";
  const path = `${churchId}/${Date.now()}.jpg`;
  const up = await supabase.storage.from(LOGO_BUCKET).upload(path, bytes, { contentType: "image/jpeg" });
  if (up.error) return "The logo couldn't be saved just now. Please try again.";
  const set = await call("set_church_logo", { p_church: churchId, p_path: path });
  if (set.error) {
    await supabase.storage.from(LOGO_BUCKET).remove([path]);
    return set.error;
  }
  if (oldPath) await supabase.storage.from(LOGO_BUCKET).remove([oldPath]);
  await refreshMyChurch();
  return "ok";
}

// ---------------------------------------------------------------------------------------------
// The map listing
// ---------------------------------------------------------------------------------------------

/** Where you are, if the browser or phone will say. Null if you say no or it can't tell. */
export function currentPosition(): Promise<{ lat: number; lon: number } | null> {
  const geo = (globalThis as { navigator?: { geolocation?: Geolocation } }).navigator?.geolocation;
  if (!geo) return Promise.resolve(null);
  return new Promise((resolve) => {
    geo.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }
    );
  });
}

// Nominatim asks for at most one search a second, and none while someone is still typing, so
// every call here waits its turn and the app only searches when asked.
let nominatimFree = 0;
async function nominatim(params: Record<string, string>): Promise<unknown | null> {
  const wait = nominatimFree - Date.now();
  nominatimFree = Math.max(Date.now(), nominatimFree) + 1100;
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  try {
    const qs = new URLSearchParams({ format: "jsonv2", countrycodes: "us", ...params }).toString();
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${qs}`, { headers: { Accept: "application/json" } });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

/** A typed city, ZIP or address, as a point and a short name. Null if nothing matched. */
export async function findPlace(text: string): Promise<{ lat: number; lon: number; label: string } | null> {
  const q = text.trim();
  if (!q) return null;
  const rows = (await nominatim({ q, limit: "1" })) as { lat: string; lon: string; display_name: string }[] | null;
  const hit = rows?.[0];
  if (!hit) return null;
  return { lat: Number(hit.lat), lon: Number(hit.lon), label: hit.display_name.split(",").slice(0, 2).join(",").trim() };
}

/** A box around a point, as Nominatim's viewbox: left, top, right, bottom. */
const box = (p: { lat: number; lon: number }, d: number) =>
  [p.lon - d * 1.2, p.lat + d, p.lon + d * 1.2, p.lat - d].map((n) => n.toFixed(4)).join(",");

// The public Overpass servers are often full (they answer "at capacity"), so each gets a few
// seconds and then the next is tried; after both, Nominatim's own search fills in.
const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
const mapCache = new Map<string, MapPlace[]>();
const nameCache = new Map<string, MapPlace[]>();
let overpassDownUntil = 0;

async function overpassAround(near: { lat: number; lon: number }): Promise<MapPlace[] | null> {
  if (Date.now() < overpassDownUntil) return null;
  const body = `data=${encodeURIComponent(overpassQuery(near.lat, near.lon))}`;
  for (const url of OVERPASS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body, signal: ctrl.signal });
      if (res.ok) return parseOverpass(await res.json(), near);
    } catch {
      // Busy or too slow; try the next server.
    } finally {
      clearTimeout(timer);
    }
  }
  overpassDownUntil = Date.now() + 60000;
  return null;
}

/**
 * Churches on the map around a point, nearest first, asked for once per place and kept, so typing
 * filters what's here instead of asking again. Null when neither source answered.
 */
async function mapAround(near: { lat: number; lon: number }): Promise<MapPlace[] | null> {
  const key = `${near.lat.toFixed(3)},${near.lon.toFixed(3)}`;
  const kept = mapCache.get(key);
  if (kept) return kept;
  let places = await overpassAround(near);
  if (!places) {
    const rows = await nominatim({ q: "church", viewbox: box(near, 0.12), bounded: "1", limit: "40", addressdetails: "1", extratags: "1" });
    if (rows === null) return null;
    places = parseNominatim(rows, near);
  }
  mapCache.set(key, places);
  return places;
}

/** Churches on the map near a point that aren't in Omeora yet, matching a typed name if given. */
export async function mapChurchesNear(
  near: { lat: number; lon: number },
  known: ChurchCard[],
  query = ""
): Promise<MapPlace[] | null> {
  const all = await mapAround(near);
  if (!all) return null;
  const q = query.trim().toLowerCase();
  const named = q ? (nameCache.get(`${near.lat.toFixed(3)},${near.lon.toFixed(3)}|${q}`) ?? []) : [];
  return newPlaces(mergePlaces(all, named), known).filter((p) => nameMatches(p.name, query));
}

/**
 * Asks the map's search for a church by name around a point, for when the nearby list doesn't
 * have it. Only on a tap or the search key, never per letter. Null when the map didn't answer.
 */
export async function searchMapByName(near: { lat: number; lon: number }, query: string): Promise<MapPlace[] | null> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const key = `${near.lat.toFixed(3)},${near.lon.toFixed(3)}|${q}`;
  const kept = nameCache.get(key);
  if (kept) return kept;
  const rows = await nominatim({ q: query.trim(), viewbox: box(near, 0.35), bounded: "1", limit: "15", addressdetails: "1", extratags: "1" });
  if (rows === null) return null;
  const places = parseNominatim(rows, near);
  nameCache.set(key, places);
  return places;
}

onSocialUser((userId) => {
  useMyChurch.setState({ church: undefined });
  if (userId) void refreshMyChurch();
});
