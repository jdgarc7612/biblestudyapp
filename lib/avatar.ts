import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

import { refreshSocial } from "./friends";
import { getSupabase, SUPABASE_URL } from "./supabase";

/**
 * Profile photos (supabase/avatars.sql). The app turns whatever you pick into a small square
 * JPEG, so a photo is quick to load anywhere your name shows and stays well under the bucket's
 * 512 KB limit.
 */
const BUCKET = "avatars";
export const AVATAR_PIXELS = 384;
export const AVATAR_MAX_BYTES = 512 * 1024;

export function avatarUrl(path: string): string {
  return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`;
}

/** Each photo gets a new name, so a changed photo never shows an old cached copy. */
export function avatarPath(userId: string, now = Date.now()): string {
  return `${userId}/${now}.jpg`;
}

/** The centered square of an image, as a crop. */
export function squareCrop(width: number, height: number) {
  const side = Math.min(width, height);
  return { originX: Math.floor((width - side) / 2), originY: Math.floor((height - side) / 2), width: side, height: side };
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Opens the photo library. Null if you cancel or the library can't be opened. */
export async function pickSquare(): Promise<Uint8Array | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
  });
  const asset = picked.canceled ? null : picked.assets[0];
  if (!asset) return null;
  for (const compress of [0.8, 0.6, 0.4]) {
    const out = await ImageManipulator.manipulateAsync(
      asset.uri,
      [{ crop: squareCrop(asset.width, asset.height) }, { resize: { width: AVATAR_PIXELS, height: AVATAR_PIXELS } }],
      { compress, format: ImageManipulator.SaveFormat.JPEG, base64: true }
    );
    if (!out.base64) return null;
    const bytes = base64ToBytes(out.base64);
    if (bytes.length <= AVATAR_MAX_BYTES) return bytes;
  }
  return null;
}

/** "ok", "cancelled", or a sentence to show. */
export async function chooseAvatar(oldPath: string | null | undefined): Promise<string> {
  const supabase = getSupabase();
  const { data } = (await supabase?.auth.getSession()) ?? { data: null };
  const userId = data?.session?.user.id;
  if (!supabase || !userId) return "Sign in to add a photo.";
  let bytes: Uint8Array | null;
  try {
    bytes = await pickSquare();
  } catch {
    return "That photo couldn't be opened. Try another.";
  }
  if (!bytes) return "cancelled";
  const path = avatarPath(userId);
  const up = await supabase.storage.from(BUCKET).upload(path, bytes, { contentType: "image/jpeg" });
  if (up.error) return "Your photo couldn't be saved just now. Please try again.";
  const set = await supabase.rpc("set_avatar", { p_path: path });
  if (set.error) {
    await supabase.storage.from(BUCKET).remove([path]);
    return "Your photo couldn't be saved just now. Please try again.";
  }
  if (oldPath) await supabase.storage.from(BUCKET).remove([oldPath]);
  await refreshSocial();
  return "ok";
}

export async function removeAvatar(oldPath: string): Promise<string> {
  const supabase = getSupabase();
  if (!supabase) return "Sign in to change your photo.";
  const set = await supabase.rpc("set_avatar", { p_path: null });
  if (set.error) return "Your photo couldn't be removed just now. Please try again.";
  await supabase.storage.from(BUCKET).remove([oldPath]);
  await refreshSocial();
  return "ok";
}

/**
 * Deletes every photo in your folder, before your account goes. The bucket is public, so a photo
 * left behind would stay reachable after deletion: this throws if listing or removing fails.
 */
export async function removeAllMyPhotos(userId: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  const listed = await supabase.storage.from(BUCKET).list(userId, { limit: 1000 });
  if (listed.error) throw listed.error;
  const paths = (listed.data ?? []).map((f) => `${userId}/${f.name}`);
  if (!paths.length) return;
  const { error } = await supabase.storage.from(BUCKET).remove(paths);
  if (error) throw error;
}
