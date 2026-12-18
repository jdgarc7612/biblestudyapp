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
  nameMatches,
  newPlaces,
  searchWord,
  overpassQuery,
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

/** A typed city, ZIP or address, as a point and a short name. Null if nothing matched. */
export async function findPlace(text: string): Promise<{ lat: number; lon: number; label: string } | null> {
  const q = text.trim();
  if (!q) return null;
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=us&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) return null;
    const rows = (await res.json()) as { lat: string; lon: string; display_name: string }[];
    const hit = rows[0];
    if (!hit) return null;
    return { lat: Number(hit.lat), lon: Number(hit.lon), label: hit.display_name.split(",").slice(0, 2).join(",").trim() };
  } catch {
    return null;
  }
}

const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
const mapCache = new Map<string, MapPlace[]>();
let mapDownUntil = 0;

/**
 * Every church on the map around a point, nearest first. Asked for once per place and kept, so
 * typing in the search box filters what's here instead of asking the map again on each letter
 * (the free map refuses quick repeat asks). Null when neither map server answered.
 */
async function mapAround(near: { lat: number; lon: number }): Promise<MapPlace[] | null> {
  const key = `${near.lat.toFixed(3)},${near.lon.toFixed(3)}`;
  const kept = mapCache.get(key);
  if (kept) return kept;
  // After both servers fail, wait a little before asking again, so typing doesn't keep knocking.
  if (Date.now() < mapDownUntil) return null;
  const body = `data=${encodeURIComponent(overpassQuery(near.lat, near.lon))}`;
  for (const url of OVERPASS) {
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
      if (!res.ok) continue;
      const places = parseOverpass(await res.json(), near);
      mapCache.set(key, places);
      return places;
    } catch {
      // Try the other server.
    }
  }
  mapDownUntil = Date.now() + 20000;
  return null;
}

/** Churches on the map near a point that aren't in Omeora yet, matching a typed name if given. */
export async function mapChurchesNear(
  near: { lat: number; lon: number },
  known: ChurchCard[],
  query = ""
): Promise<MapPlace[] | null> {
  const all = await mapAround(near);
  if (!all) return null;
  return newPlaces(all, known).filter((p) => nameMatches(p.name, query));
}

onSocialUser((userId) => {
  useMyChurch.setState({ church: undefined });
  if (userId) void refreshMyChurch();
});
