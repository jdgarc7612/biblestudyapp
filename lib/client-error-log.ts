/**
 * The rules for the crash log (lib/client-errors.ts), kept free of app imports so tests can run
 * them with plain Node. Only the error's name and message, the screen and the app version are
 * kept: never note, journal, prayer, nudge or AI text. A nudge address is stored as the screen
 * only, so a line in the path or the query never lands in the crash log.
 */

export const MAX_ERRORS_PER_SESSION = 5;

export interface ClientErrorRow {
  name: string;
  message: string;
  screen: string | null;
  app_version: string | null;
  platform: string | null;
}

/** What the database answered: nothing wrong, or an error code (PostgREST or Postgres). */
export type SendResult = { code?: string } | null;

/** PostgREST and Postgres codes for "there's no client_errors table yet". */
const MISSING_TABLE = new Set(["PGRST205", "42P01", "PGRST106"]);

/** The screen to store. Query strings are dropped, and a nudge path never keeps what follows. */
export function safeErrorScreen(screen: string | null): string | null {
  if (!screen) return null;
  const path = screen.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  if (path === "/nudge" || path.startsWith("/nudge/")) return "/nudge";
  return path.slice(0, 200);
}

export function errorRow(
  error: unknown,
  screen: string | null,
  appVersion: string,
  platform: string
): ClientErrorRow {
  const err = error instanceof Error ? error : null;
  const message = err ? err.message : typeof error === "string" ? error : "Unknown error";
  return {
    name: (err?.name || "Error").slice(0, 120),
    message: (message || "Unknown error").slice(0, 500),
    screen: safeErrorScreen(screen),
    app_version: appVersion.slice(0, 40) || null,
    platform: platform.slice(0, 40) || null,
  };
}

/**
 * Sends at most MAX_ERRORS_PER_SESSION rows, never throws, and stops for the session once the
 * database says the table doesn't exist yet. Resolves true when a row was sent.
 */
export function createErrorLogger(send: (row: ClientErrorRow) => Promise<SendResult>) {
  let sent = 0;
  let off = false;
  return async (row: ClientErrorRow): Promise<boolean> => {
    if (off || sent >= MAX_ERRORS_PER_SESSION) return false;
    sent += 1;
    try {
      const result = await send(row);
      if (result?.code && MISSING_TABLE.has(result.code)) off = true;
      return !result;
    } catch {
      return false;
    }
  };
}
