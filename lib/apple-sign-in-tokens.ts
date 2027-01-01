// Sign in with Apple token handling for the server functions (apple-sign-in and delete-account).
// Kept here with no imports so the app's tests can check it and the Deno functions can import it.
//
// Apple requires that deleting an account also revokes the person's Sign in with Apple tokens.
// Revoking needs a refresh token, which Apple hands over only in exchange for the one-time
// authorization code from the sign-in sheet. So at sign-in the app sends that code to the
// apple-sign-in function, which swaps it for a refresh token and stores it (table
// public.apple_sign_in_tokens, server only). When the account is deleted, delete-account revokes it.
//
// Both calls sign a short-lived "client secret" with the Sign in with Apple key. The key and its
// IDs live only in the functions' secrets: APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY (the
// .p8 file's text) and, optionally, APPLE_CLIENT_ID (default com.omeora.app, the app's bundle ID).

export interface AppleConfig {
  teamId: string;
  keyId: string;
  clientId: string;
  privateKeyPem: string;
}

export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{
  ok: boolean;
  status: number;
  text(): Promise<string>;
}>;

const APPLE = "https://appleid.apple.com";
export const DEFAULT_APPLE_CLIENT_ID = "com.omeora.app";

/** The config from the functions' secrets, or null while any part is missing. */
export function appleConfigFromEnv(get: (name: string) => string | undefined): AppleConfig | null {
  const teamId = get("APPLE_TEAM_ID")?.trim();
  const keyId = get("APPLE_KEY_ID")?.trim();
  // Secrets pasted into a dashboard sometimes keep their line breaks as the two characters "\n".
  const privateKeyPem = get("APPLE_PRIVATE_KEY")?.replace(/\\n/g, "\n").trim();
  const clientId = get("APPLE_CLIENT_ID")?.trim() || DEFAULT_APPLE_CLIENT_ID;
  if (!teamId || !keyId || !privateKeyPem) return null;
  return { teamId, keyId, clientId, privateKeyPem };
}

const b64url = (bytes: Uint8Array) => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const b64urlText = (text: string) => b64url(new TextEncoder().encode(text));

function pemToPkcs8(pem: string): ArrayBuffer {
  const body = pem.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, "").replace(/\s+/g, "");
  const bin = atob(body);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/** The ES256-signed JWT Apple takes as client_secret, valid for five minutes. */
export async function appleClientSecret(cfg: AppleConfig, nowSeconds = Math.floor(Date.now() / 1000)): Promise<string> {
  const header = b64urlText(JSON.stringify({ alg: "ES256", kid: cfg.keyId, typ: "JWT" }));
  const claims = b64urlText(
    JSON.stringify({ iss: cfg.teamId, iat: nowSeconds, exp: nowSeconds + 300, aud: APPLE, sub: cfg.clientId }),
  );
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToPkcs8(cfg.privateKeyPem),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  // Web Crypto returns the raw r||s signature, which is the form JWTs use.
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(`${header}.${claims}`));
  return `${header}.${claims}.${b64url(new Uint8Array(sig))}`;
}

const form = (fields: Record<string, string>) =>
  Object.entries(fields)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");

const FORM_HEADERS = { "Content-Type": "application/x-www-form-urlencoded" };

/** Swaps a sign-in sheet's authorization code for a refresh token. Throws if Apple gives none. */
export async function exchangeAppleCode(cfg: AppleConfig, code: string, fetchFn: FetchLike): Promise<string> {
  const res = await fetchFn(`${APPLE}/auth/token`, {
    method: "POST",
    headers: FORM_HEADERS,
    body: form({
      client_id: cfg.clientId,
      client_secret: await appleClientSecret(cfg),
      code,
      grant_type: "authorization_code",
    }),
  });
  const text = await res.text();
  let data: { refresh_token?: string; error?: string } = {};
  try {
    data = JSON.parse(text);
  } catch {
    // leave data empty
  }
  if (!res.ok || !data.refresh_token) throw new Error(`apple token ${res.status}: ${data.error ?? "no refresh token"}`);
  return data.refresh_token;
}

/**
 * Revokes a refresh token. Apple answers 200 when it's revoked; "invalid_grant" means the token
 * is already revoked or expired, which is the outcome we want too. Anything else throws, so
 * deletion stops and can be tried again.
 */
export async function revokeAppleToken(cfg: AppleConfig, refreshToken: string, fetchFn: FetchLike): Promise<void> {
  const res = await fetchFn(`${APPLE}/auth/revoke`, {
    method: "POST",
    headers: FORM_HEADERS,
    body: form({
      client_id: cfg.clientId,
      client_secret: await appleClientSecret(cfg),
      token: refreshToken,
      token_type_hint: "refresh_token",
    }),
  });
  if (res.ok) return;
  const text = await res.text();
  if (res.status === 400 && /invalid_grant/.test(text)) return;
  throw new Error(`apple revoke ${res.status}`);
}
