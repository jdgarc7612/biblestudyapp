// Candidate takes for the revised voiceover. Gemini (Algenib) + Chirp 3 HD Algenib with an IPA pronunciation.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createSign } from 'node:crypto';
async function saToken(file) {
  const sa = JSON.parse(readFileSync(file, 'utf8'));
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/cloud-platform', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
  const sig = createSign('RSA-SHA256').update(unsigned).sign(sa.private_key, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` }) });
  const b = await r.json(); return { token: b.access_token, project: sa.project_id };
}
const { token, project } = await saToken(process.env.GOOGLE_APPLICATION_CREDENTIALS);
const AUTH = { Authorization: `Bearer ${token}`, 'x-goog-user-project': project };
const jobs = JSON.parse(readFileSync(new URL('./jobs.json', import.meta.url), 'utf8'));
const OUT = 'marketing-tmp/vo2'; mkdirSync(OUT, { recursive: true });
const PROMPT = 'Narrate warmly and reverently, with quiet confidence, at a natural pace.';
const IPA = [{ phrase: 'Omeora', phoneticEncoding: 'PHONETIC_ENCODING_IPA', pronunciation: 'oʊmeɪˈɔɹə' }];
for (const j of jobs) {
  const body = j.engine === 'gemini'
    ? { input: { prompt: PROMPT, text: j.text }, voice: { languageCode: 'en-US', name: 'Algenib', modelName: 'gemini-2.5-flash-tts' }, audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: 24000, speakingRate: 1.05 } }
    : { input: { text: j.text, customPronunciations: { pronunciations: IPA } }, voice: { languageCode: 'en-US', name: 'en-US-Chirp3-HD-Algenib' }, audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: 24000 } };
  let ok = false;
  for (let a = 0; a < 3 && !ok; a++) {
    const r = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', { method: 'POST', headers: { 'Content-Type': 'application/json', ...AUTH }, body: JSON.stringify(body) });
    const b = await r.json().catch(() => ({}));
    if (r.ok && b.audioContent) { writeFileSync(`${OUT}/${j.id}.wav`, Buffer.from(b.audioContent, 'base64')); ok = true; console.log(`${j.id}: ok`); }
    else { console.error(`${j.id}: HTTP ${r.status} ${b.error?.message ?? ''}`); await new Promise((s) => setTimeout(s, 2000)); }
  }
}
