/**
 * Crash log: when a screen crashes, one short row goes to the client_errors table in Supabase
 * (supabase/client-errors.sql) so Josh can see what broke. The error's name and message, the
 * screen and the app version only. Never throws, at most five a session, and does nothing until
 * the table exists.
 */
import { createErrorLogger, errorRow } from "./client-error-log";
import { appVersion, platformLabel } from "./feedback";
import { getSupabase } from "./supabase";

const send = createErrorLogger(async (row) => {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { error } = await supabase.from("client_errors").insert(row);
  return error ? { code: error.code } : null;
});

export function logClientError(error: unknown, screen: string | null): void {
  try {
    void send(errorRow(error, screen, appVersion(), platformLabel()));
  } catch {
    // Logging must never cause a second crash.
  }
}
