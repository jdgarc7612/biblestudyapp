/**
 * Free daily questions for signed-in readers, counted in Supabase (see supabase/schema.sql).
 * The reader's own access token is passed through, so Supabase checks who they are and the
 * database functions only ever touch that person's count.
 */

export type QuotaCheck = number | "signed_out" | "unavailable";
/** "missing" means the database function hasn't been created yet (supabase/ai-guards.sql). */
export type ExtraCheck = QuotaCheck | "missing";

export interface AccountQuota {
  used(): Promise<QuotaCheck>;
  record(): Promise<QuotaCheck>;
  /**
   * Counts one hint, reflection or verse suggestion today while the day is under `cap`. Returns
   * the count including this request; more than `cap` means the day was full and nothing counted.
   */
  recordExtra(cap: number): Promise<ExtraCheck>;
}

/** Today's date (YYYY-MM-DD) in the reader's time zone, falling back to UTC. */
export function accountDay(timeZone: string | null, now = new Date()): string {
  try {
    if (timeZone && timeZone.length <= 64) {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(now);
    }
  } catch {
    // Unknown zone: use UTC below.
  }
  return now.toISOString().slice(0, 10);
}

export function makeAccountQuota(
  supabaseUrl: string,
  supabaseKey: string,
  accessToken: string,
  day: string
): AccountQuota {
  const call = async (fn: string, extra: Record<string, number> = {}): Promise<ExtraCheck> => {
    try {
      const res = await fetch(`${supabaseUrl.replace(/\/+$/, "")}/rest/v1/rpc/${fn}`, {
        method: "POST",
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ p_day: day, ...extra }),
      });
      if (res.status === 401 || res.status === 403) return "signed_out";
      if (res.status === 404) {
        console.error("Supabase function missing", fn);
        return "missing";
      }
      if (!res.ok) {
        console.error("Supabase quota call failed", fn, res.status);
        return "unavailable";
      }
      const value = await res.json();
      return typeof value === "number" ? value : "unavailable";
    } catch (err) {
      console.error("Supabase quota call error", fn, err);
      return "unavailable";
    }
  };
  // A missing question function is a broken setup, so it stays "unavailable" as before.
  const strict = async (fn: string): Promise<QuotaCheck> => {
    const check = await call(fn);
    return check === "missing" ? "unavailable" : check;
  };
  return {
    used: () => strict("ai_questions_used"),
    record: () => strict("record_ai_question"),
    recordExtra: (cap) => call("record_ai_extra", { p_cap: cap }),
  };
}

/**
 * True while Omeora's invite-only test gate is on (supabase/schema.sql, beta_status). Then only
 * signed-in, invited readers may ask, and their access is checked by record_ai_question.
 * Remembered for a minute so guests can't make every request call Supabase.
 */
let gateCache: { on: boolean; until: number } | null = null;

export async function inviteGateOn(supabaseUrl: string, supabaseKey: string): Promise<boolean> {
  const now = Date.now();
  if (gateCache && gateCache.until > now) return gateCache.on;
  let on = false;
  try {
    const res = await fetch(`${supabaseUrl.replace(/\/+$/, "")}/rest/v1/rpc/beta_status`, {
      method: "POST",
      headers: { apikey: supabaseKey, "Content-Type": "application/json" },
      body: "{}",
    });
    if (res.status === 404) {
      on = false; // The gate's SQL hasn't been run: guests can ask as before.
    } else if (res.ok) {
      const value = (await res.json()) as { enabled?: unknown } | null;
      on = value?.enabled === true;
    } else {
      on = true; // Unsure: stay closed rather than open.
    }
  } catch {
    on = true;
  }
  gateCache = { on, until: now + 60_000 };
  return on;
}
