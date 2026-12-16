// Ephemeral UI feedback for a personal Nudge completed from Home.
// No saved text, sync, or replay after restarting the app.
const RETURN_WINDOW_MS = 60_000;
let pending: { account: string; id: string; at: number } | null = null;

export function recordHomeNudgeCompletion(account: string, id: string, now = Date.now()) {
  pending = { account, id, at: now };
}

export function takeHomeNudgeCompletion(account: string, now = Date.now()): string | null {
  const receipt = pending;
  pending = null;
  if (!receipt || receipt.account !== account || now - receipt.at >= RETURN_WINDOW_MS) return null;
  return receipt.id;
}
