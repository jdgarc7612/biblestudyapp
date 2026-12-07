/**
 * Reminder settings (Profile > Reminders), kept in public.reminder_prefs so the push server can
 * send them to every device the person has turned on. Each type has its own switch and time.
 */
import { getSupabase } from "./supabase";
import { deviceTimeZone, type ReminderFacts } from "./reminder-facts";

export type ReminderType = "reading" | "memory" | "study" | "encouragement";

export interface ReminderSettings {
  enabled: boolean;
  reading: boolean;
  reading_at: string; // "08:00", local
  memory: boolean;
  memory_at: string;
  study: boolean;
  study_at: string;
  encouragement: boolean;
  encouragement_at: string;
  /** A notification at the time they chose for a nudge they saved. */
  nudges: boolean;
  /** When off, the notification line isn't stored and the notification doesn't include what they wrote. */
  nudge_show_text: boolean;
}

export const DEFAULT_REMINDERS: ReminderSettings = {
  enabled: false,
  reading: true,
  reading_at: "08:00",
  memory: true,
  memory_at: "12:00",
  study: true,
  study_at: "19:00",
  encouragement: false,
  encouragement_at: "07:00",
  nudges: true,
  nudge_show_text: true,
};

const COLUMNS = Object.keys(DEFAULT_REMINDERS).join(", ");
/** The columns from before nudge reminders, so a database without the migration still loads. */
const BASE_COLUMNS = Object.keys(DEFAULT_REMINDERS)
  .filter((key) => key !== "nudges" && key !== "nudge_show_text")
  .join(", ");

function missingNudgeColumn(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === "42703" || error.code === "PGRST204") return true;
  const message = (error.message ?? "").toLowerCase();
  return message.includes("nudge_show_text") || (message.includes("nudges") && message.includes("column"));
}

const hhmm = (t: unknown, fallback: string) =>
  typeof t === "string" && /^\d{2}:\d{2}/.test(t) ? t.slice(0, 5) : fallback;

async function userId(): Promise<string | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

/** The saved settings, the defaults if none were saved yet, or null when signed out. */
export async function loadReminderSettings(): Promise<ReminderSettings | null> {
  const supabase = getSupabase();
  const uid = await userId();
  if (!supabase || !uid) return null;
  let { data, error } = await supabase.from("reminder_prefs").select(COLUMNS).eq("user_id", uid).maybeSingle();
  // The migration isn't applied yet. Load the rest and keep the nudge switches at their defaults.
  if (error && missingNudgeColumn(error)) {
    ({ data, error } = await supabase.from("reminder_prefs").select(BASE_COLUMNS).eq("user_id", uid).maybeSingle());
  }
  if (error) throw error;
  if (!data) return { ...DEFAULT_REMINDERS };
  const row = data as unknown as Record<string, unknown>;
  const out = { ...DEFAULT_REMINDERS };
  for (const key of Object.keys(DEFAULT_REMINDERS) as (keyof ReminderSettings)[]) {
    if (key.endsWith("_at")) (out as Record<string, unknown>)[key] = hhmm(row[key], DEFAULT_REMINDERS[key] as string);
    else if (typeof row[key] === "boolean") (out as Record<string, unknown>)[key] = row[key];
  }
  return out;
}

/** Saves the settings along with today's facts, so the first reminder is already right. */
export async function saveReminderSettings(settings: ReminderSettings, facts: ReminderFacts): Promise<boolean> {
  const supabase = getSupabase();
  const uid = await userId();
  if (!supabase || !uid) return false;
  const stamp = new Date().toISOString();
  const { error } = await supabase
    .from("reminder_prefs")
    .upsert({ user_id: uid, ...settings, ...facts, updated_at: stamp }, { onConflict: "user_id" });
  if (!error) {
    lastFacts = JSON.stringify(facts);
    return true;
  }
  // Nudge columns aren't there yet. Save the rest, and don't bother the person about it.
  if (!missingNudgeColumn(error)) return false;
  const rest: Partial<ReminderSettings> = { ...settings };
  delete rest.nudges;
  delete rest.nudge_show_text;
  const again = await supabase
    .from("reminder_prefs")
    .upsert({ user_id: uid, ...rest, ...facts, updated_at: stamp }, { onConflict: "user_id" });
  if (!again.error) lastFacts = JSON.stringify(facts);
  return !again.error;
}

let lastFacts = "";

/**
 * Keeps the server's facts current (verses due, last read, current study). Only touches a row
 * that already exists, and only when something changed.
 */
export async function syncReminderFacts(facts: ReminderFacts): Promise<void> {
  const key = JSON.stringify(facts);
  if (key === lastFacts) return;
  const supabase = getSupabase();
  const uid = await userId();
  if (!supabase || !uid) return;
  const { error } = await supabase
    .from("reminder_prefs")
    .update({ ...facts, updated_at: new Date().toISOString() })
    .eq("user_id", uid);
  if (!error) lastFacts = key;
}

export function forgetSyncedFacts() {
  lastFacts = "";
}

/** Sends a test to every device this account has turned on. Resolves how many got it. */
export async function sendTestReminder(): Promise<{ sent: number; devices: number } | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.functions.invoke("push", { body: { action: "test" } });
  if (error || !data?.ok) return null;
  return { sent: Number(data.sent ?? 0), devices: Number(data.devices ?? 0) };
}

export { deviceTimeZone };
