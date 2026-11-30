// Launch video voiceover: Gemini TTS (Algenib), one WAV per line.
// Usage: node tts.mjs [lineIndex ...]  (no args = all lines)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createSign } from 'node:crypto';

async function saToken(file) {
  const sa = JSON.parse(readFileSync(file, 'utf8'));
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: sa.client_email, scope: 'https://www.googleapis.com/auth/cloud-platform',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  })}`;
  const sig = createSign('RSA-SHA256').update(unsigned).sign(sa.private_key, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` }),
  });
  const b = await r.json().catch(() => ({}));
  if (!b.access_token) { console.error(`token: HTTP ${r.status} ${b.error ?? ''}`); process.exit(1); }
  return { token: b.access_token, project: sa.project_id };
}
const { token, project } = await saToken(process.env.GOOGLE_APPLICATION_CREDENTIALS);
const AUTH = { Authorization: `Bearer ${token}`, 'x-goog-user-project': project };

export const LINES = JSON.parse(readFileSync(new URL('./lines.json', import.meta.url), 'utf8'));
const PROMPT = 'You are narrating a short, reverent launch trailer for a Bible study app. Read warmly and sincerely, quietly confident, at a natural, flowing pace: not slow, never rushed, no drawn-out words. Say the name Omeora as "oh-meh-OR-ah", with the stress on OR.';
const RATE = 24000;
const OUT = 'marketing-tmp/vo';
mkdirSync(OUT, { recursive: true });

const want = process.argv.slice(2).map(Number);
const idx = want.length ? want : LINES.map((_, i) => i);
for (const i of idx) {
  let res, body;
  for (let a = 0; a < 3; a++) {
    res = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...AUTH },
      body: JSON.stringify({
        input: { prompt: PROMPT, text: LINES[i] },
        voice: { languageCode: 'en-US', name: 'Algenib', modelName: 'gemini-2.5-flash-tts' },
        audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: RATE, speakingRate: 1.05 },
      }),
    });
    body = await res.json().catch(() => ({}));
    if (res.ok && body.audioContent) break;
    console.error(`line ${i}: HTTP ${res.status} ${body.error?.message ?? ''}`);
    await new Promise((r) => setTimeout(r, 3000));
  }
  if (!body.audioContent) process.exit(1);
  writeFileSync(`${OUT}/line${i}.wav`, Buffer.from(body.audioContent, 'base64'));
  console.log(`line ${i}: ok`);
}
