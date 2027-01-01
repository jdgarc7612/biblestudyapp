// Sign in with Apple tokens: the client secret is a valid ES256 JWT, the code swap keeps the refresh
// token, and revoking treats "already revoked" as done but stops on anything else.
import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, verify } from "node:crypto";

import {
  appleClientSecret,
  appleConfigFromEnv,
  exchangeAppleCode,
  revokeAppleToken,
  type AppleConfig,
  type FetchLike,
} from "../lib/apple-sign-in-tokens";

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const cfg: AppleConfig = { teamId: "TEAM123456", keyId: "KEY1234567", clientId: "com.omeora.app", privateKeyPem: pem };

const decode = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString());

test("the client secret is an ES256 JWT Apple can check", async () => {
  const jwt = await appleClientSecret(cfg, 1_800_000_000);
  const [h, c, s] = jwt.split(".");
  assert.deepEqual(decode(h), { alg: "ES256", kid: "KEY1234567", typ: "JWT" });
  assert.deepEqual(decode(c), {
    iss: "TEAM123456",
    iat: 1_800_000_000,
    exp: 1_800_000_300,
    aud: "https://appleid.apple.com",
    sub: "com.omeora.app",
  });
  const ok = verify("sha256", Buffer.from(`${h}.${c}`), { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url"));
  assert.equal(ok, true);
});

test("config comes from the secrets, with escaped line breaks fixed and the bundle ID as default", () => {
  const env: Record<string, string> = { APPLE_TEAM_ID: " T ", APPLE_KEY_ID: "K", APPLE_PRIVATE_KEY: "a\\nb" };
  assert.deepEqual(appleConfigFromEnv((n) => env[n]), { teamId: "T", keyId: "K", clientId: "com.omeora.app", privateKeyPem: "a\nb" });
  assert.equal(appleConfigFromEnv(() => undefined), null);
});

function fakeFetch(status: number, body: string, seen: { url?: string; body?: string } = {}): FetchLike {
  return async (url, init) => {
    seen.url = url;
    seen.body = init.body;
    return { ok: status >= 200 && status < 300, status, text: async () => body };
  };
}

test("the code swap sends the code and keeps the refresh token", async () => {
  const seen: { url?: string; body?: string } = {};
  const token = await exchangeAppleCode(cfg, "c0de", fakeFetch(200, JSON.stringify({ refresh_token: "r1" }), seen));
  assert.equal(token, "r1");
  assert.equal(seen.url, "https://appleid.apple.com/auth/token");
  const form = new URLSearchParams(seen.body);
  assert.equal(form.get("code"), "c0de");
  assert.equal(form.get("grant_type"), "authorization_code");
  assert.equal(form.get("client_id"), "com.omeora.app");
  await assert.rejects(exchangeAppleCode(cfg, "bad", fakeFetch(400, JSON.stringify({ error: "invalid_grant" }))), /invalid_grant/);
});

test("revoking: done on 200 or already revoked, stops on anything else", async () => {
  const seen: { url?: string; body?: string } = {};
  await revokeAppleToken(cfg, "r1", fakeFetch(200, "", seen));
  assert.equal(seen.url, "https://appleid.apple.com/auth/revoke");
  assert.equal(new URLSearchParams(seen.body).get("token_type_hint"), "refresh_token");
  await revokeAppleToken(cfg, "r1", fakeFetch(400, JSON.stringify({ error: "invalid_grant" })));
  await assert.rejects(revokeAppleToken(cfg, "r1", fakeFetch(503, "")), /503/);
  await assert.rejects(revokeAppleToken(cfg, "r1", fakeFetch(400, JSON.stringify({ error: "invalid_client" }))));
});
