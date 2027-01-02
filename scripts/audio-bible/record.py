#!/usr/bin/env python3
"""Record one Bible book (BSB or WEB) as audio with Gemini TTS (voice Algenib, the faster take
Josh picked), check every verse by transcribing it with Whisper and comparing it
with the text, re-record verses that fail, and build one MP3 per chapter with
verse timings.

Usage: record.py --book ruth --out out [--translation web]
Needs GOOGLE_APPLICATION_CREDENTIALS (service account JSON) and ffmpeg.
Writes out/audio/<translation>/<book>/ (MP3s + timings.json) and out/report/<book>.json.
"""
import argparse, base64, concurrent.futures as cf, difflib, json, math, os, random, re
import subprocess, sys, threading, time, wave
from collections import Counter
from pathlib import Path

import numpy as np
import requests
from google.auth.transport.requests import Request
from google.oauth2 import service_account
from num2words import num2words

URL = 'https://texttospeech.googleapis.com/v1/text:synthesize'
MODEL, VOICE = 'gemini-2.5-flash-tts', 'Algenib'
PROMPT = ('Read this aloud as Holy Scripture: reverent, warm and sincere, at a brisk, natural '
          'speaking pace, like a modern audiobook narrator. Keep it flowing; do not slow down, '
          'linger or draw out words.')
# A retake uses a plainer direction: the first one was sometimes read aloud
# on short verses, and asking again with the same words repeated the mistake.
ALT_PROMPT = 'Narrate this passage from the Bible like a modern audiobook narrator, at a natural pace.'
SPEAKING_RATE = 1.15
RATE = 24000
LEAD, HEAD_GAP, VERSE_GAP, TAIL = 0.4, 1.2, 0.75, 0.3  # seconds of silence
CPS = 14.0            # characters of text per second of speech (from the sample)
MAX_RETAKES = 2
# Gemini 2.5 Flash TTS list prices (Google Cloud TTS pricing page, Nov 2026)
USD_PER_M_AUDIO_TOKENS, USD_PER_M_INPUT_TOKENS, AUDIO_TOKENS_PER_SEC = 10.0, 0.5, 25

ROOT = Path(__file__).resolve().parents[2]


# ---------- text ----------
def spoken_book(name):
    return re.sub(r'^([123]) ', lambda m: ('First ', 'Second ', 'Third ')[int(m.group(1)) - 1], name)


def clean(s):
    s = re.sub(r'\b[A-Z]{2,}\b', lambda m: m.group().capitalize(), s)  # LORD -> Lord, GOD -> God
    s = s.replace('—', ', ')
    return re.sub(r'\s+,', ',', re.sub(r' {2,}', ' ', s)).strip()


def heading(book_id, name, n_chapters, ch, titles):
    if book_id == 'psalms':
        t = titles.get(str(ch))
        t = re.sub(r'^A Psalms of', 'A Psalm of', t or '')  # one source typo (Psalm 3)
        return f'Psalm {ch}.' + (f' {clean(t)}' if t else '')
    if n_chapters == 1:
        return f'{spoken_book(name)}.'
    return f'{spoken_book(name)}, chapter {ch}.'


def _num(m):
    return ' ' + num2words(int(m.group().replace(',', ''))).replace(' and ', ' ') + ' '


def norm(s):
    s = s.lower().replace('’', "'").replace('‘', "'")
    s = re.sub(r'\d[\d,]*\d|\d', _num, s)
    s = re.sub(r"'s\b", 's', s).replace("'", '')
    s = re.sub(r'[^a-z]+', ' ', s)
    return s.split()


# ---------- checking ----------
def same(a, b):
    if a == b:
        return True
    if min(len(a), len(b)) < 4:
        return False
    r = difflib.SequenceMatcher(None, a, b).ratio()
    return r >= 0.75 or (a[0] == b[0] and min(len(a), len(b)) >= 5 and r >= 0.6)


def align(ref, hyp):
    n, m = len(ref), len(hyp)
    D = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n + 1):
        D[i][0] = i
    for j in range(m + 1):
        D[0][j] = j
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            c = 0 if same(ref[i - 1], hyp[j - 1]) else 1
            D[i][j] = min(D[i - 1][j - 1] + c, D[i - 1][j] + 1, D[i][j - 1] + 1)
    ops, i, j = [], n, m
    while i or j:
        if i and j and D[i][j] == D[i - 1][j - 1] + (0 if same(ref[i - 1], hyp[j - 1]) else 1):
            ops.append(('ok' if same(ref[i - 1], hyp[j - 1]) else 'sub', ref[i - 1], hyp[j - 1]))
            i, j = i - 1, j - 1
        elif i and D[i][j] == D[i - 1][j] + 1:
            ops.append(('del', ref[i - 1], None)); i -= 1
        else:
            ops.append(('ins', None, hyp[j - 1])); j -= 1
    return ops[::-1]


def doubled(ws, n):
    return {tuple(ws[i:i + n]) for i in range(len(ws) - 2 * n + 1) if ws[i:i + n] == ws[i + n:i + 2 * n]}


def repeat_in(ref, hyp):
    # n = 1 catches a doubled single word ("And and"), which Josh heard in BSB Hebrews 1:10.
    for n in range(1, 9):
        extra = doubled(hyp, n) - doubled(ref, n)
        if extra:
            return ' '.join(sorted(extra)[0])
    for n in (4, 5, 6):
        r = Counter(tuple(ref[i:i + n]) for i in range(len(ref) - n + 1))
        h = Counter(tuple(hyp[i:i + n]) for i in range(len(hyp) - n + 1))
        extra = [g for g, k in h.items() if k > r.get(g, 0) and k > 1]
        if extra:
            return ' '.join(extra[0])
    return None


def check(text, heard, seconds):
    ref, hyp = norm(text), norm(heard)
    ops = align(ref, hyp)
    S = sum(o[0] == 'sub' for o in ops)
    Dl = sum(o[0] == 'del' for o in ops)
    I = sum(o[0] == 'ins' for o in ops)
    run = {'del': 0, 'ins': 0}
    best = {'del': [], 'ins': []}
    cur = {'del': [], 'ins': []}
    for o in ops:
        for k in ('del', 'ins'):
            if o[0] == k:
                cur[k].append(o[1] if k == 'del' else o[2])
                if len(cur[k]) > len(best[k]):
                    best[k] = list(cur[k])
            else:
                cur[k] = []
    reasons = []
    rep = repeat_in(ref, hyp)
    if rep:
        reasons.append(f'repeated "{rep}"')
    if len(best['del']) >= 2:
        reasons.append(f'skipped "{" ".join(best["del"])}"')
    if len(best['ins']) >= 3:
        reasons.append(f'added "{" ".join(best["ins"])}"')
    if S + Dl + I >= max(3, math.ceil(0.15 * len(ref))) and len(reasons) == 0:
        reasons.append(f'wording differs ({S + Dl + I} words)')
    expect = len(text) / CPS
    if seconds > expect * 1.8 + 1.5:
        reasons.append(f'too long ({seconds:.1f}s, expected about {expect:.1f}s)')
    elif seconds < expect * 0.45:
        reasons.append(f'too short ({seconds:.1f}s, expected about {expect:.1f}s)')
    score = S + 2 * (Dl + I) + 10 * len(reasons)
    return reasons, score


# ---------- audio ----------
def pcm(wav_bytes):
    i = 12
    while i < len(wav_bytes) - 8:
        cid = wav_bytes[i:i + 4]
        size = int.from_bytes(wav_bytes[i + 4:i + 8], 'little')
        if cid == b'data':
            return np.frombuffer(wav_bytes[i + 8:i + 8 + size], dtype='<i2')
        i += 8 + size
    return np.frombuffer(wav_bytes[44:], dtype='<i2')


def trim(a, th=400, keep=0.08):
    idx = np.nonzero(np.abs(a.astype(np.int32)) >= th)[0]
    if len(idx) == 0:
        return a[:0]
    k = int(keep * RATE)
    return a[max(0, idx[0] - k): min(len(a), idx[-1] + k + 1)]


def write_wav(path, a):
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE)
        w.writeframes(a.astype('<i2').tobytes())


def gap_after(text):
    # Short pause when the sentence runs on into the next verse, longer at a full stop.
    end = text.rstrip()[-1:]
    if end in (',', '') or end.isalpha():
        return 0.2
    if end in (';', ':', '—'):
        return 0.45
    return VERSE_GAP


def silence(sec):
    return np.zeros(int(round(sec * RATE)), dtype='<i2')


# ---------- Google TTS ----------
class TTS:
    def __init__(self, cred_file):
        self.creds = service_account.Credentials.from_service_account_file(
            cred_file, scopes=['https://www.googleapis.com/auth/cloud-platform'])
        self.project = self.creds.project_id
        self.lock = threading.Lock()
        self.rate = SPEAKING_RATE
        self.billed_seconds = 0.0
        self.input_chars = 0
        self.requests = 0
        self.timeouts = self.throttled = self.errors = 0
        self.gap = self.min_gap = 0.0  # seconds between request starts (set from --rpm)
        self.next_start = 0.0

    def pace(self):
        # Space request starts so all parallel jobs together stay under the
        # project's per-minute quota for this model.
        with self.lock:
            now = time.monotonic()
            start = max(now, self.next_start)
            self.next_start = start + self.gap
        if start > now:
            time.sleep(start - now)

    def headers(self):
        with self.lock:
            if not self.creds.valid:
                self.creds.refresh(Request())
            return {'Authorization': f'Bearer {self.creds.token}', 'x-goog-user-project': self.project,
                    'Content-Type': 'application/json'}

    def body(self, text, prompt=None):
        prompt = prompt or PROMPT  # read at call time (fix.py swaps PROMPT)
        ac = {'audioEncoding': 'LINEAR16', 'sampleRateHertz': RATE}
        if self.rate:
            ac['speakingRate'] = self.rate
        return {'input': {'prompt': prompt, 'text': text},
                'voice': {'languageCode': 'en-US', 'name': VOICE, 'modelName': MODEL},
                'audioConfig': ac}

    def probe(self):
        for attempt in range(30):
            self.pace()
            try:
                r = requests.post(URL, headers=self.headers(), json=self.body('In the beginning.'), timeout=(10, 60))
            except requests.RequestException:
                time.sleep(5); continue
            if r.status_code == 400 and self.rate:
                print(f'speakingRate rejected ({r.json().get("error", {}).get("message", "")[:200]}); '
                      'using the written direction alone', flush=True)
                self.rate = None; continue
            if r.status_code == 200:
                print(f'model {MODEL}, voice {VOICE}, speaking rate {self.rate or "default"}', flush=True)
                return
            if r.status_code == 429 or r.status_code >= 500:
                time.sleep(min(60, 5 * 2 ** min(attempt, 4)) + random.random() * 5); continue
            sys.exit(f'TTS probe failed: HTTP {r.status_code} {r.text[:300]}')
        sys.exit('TTS probe kept failing')

    def say(self, text, prompt=None):
        prompt = prompt or PROMPT
        # Most requests finish in 4-10 s, but about 1 in 4 hangs until Google's
        # gateway gives up (502 after 240 s). Cut those off early and retry.
        read_to = max(30.0, len(text) / CPS * 1.5 + 15)
        # Throttling and gateway errors are waited out (up to ~40 min per clip)
        # rather than crashing the book and losing what was already paid for.
        for attempt in range(60):
            self.pace()
            try:
                r = requests.post(URL, headers=self.headers(), json=self.body(text, prompt), timeout=(10, read_to))
            except requests.RequestException:
                with self.lock:
                    self.timeouts += 1
                time.sleep(1 + random.random() * 2); continue
            if r.status_code == 200:
                content = r.json().get('audioContent')
                if content:
                    a = pcm(base64.b64decode(content))
                    with self.lock:
                        self.gap = max(self.min_gap, self.gap * 0.98)
                        self.billed_seconds += len(a) / RATE
                        self.input_chars += len(text) + len(prompt)
                        self.requests += 1
                    return trim(a)
            elif r.status_code == 429:
                with self.lock:
                    self.throttled += 1
                    # Google is throttling: slow this job down, then creep back up.
                    self.gap = min(30.0, max(self.gap, self.min_gap, 0.5) * 1.5)
                time.sleep(min(60, 5 * 2 ** min(attempt, 4)) + random.random() * 3); continue
            elif r.status_code not in (500, 502, 503, 504):
                raise RuntimeError(f'TTS HTTP {r.status_code}: {r.text[:300]}')
            with self.lock:
                self.errors += 1
            time.sleep(2 + random.random() * 3)
        raise RuntimeError('TTS kept failing after 60 tries')

    def cost(self):
        return (self.billed_seconds * AUDIO_TOKENS_PER_SEC * USD_PER_M_AUDIO_TOKENS
                + self.input_chars / 4 * USD_PER_M_INPUT_TOKENS) / 1e6


# ---------- main ----------
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--book', required=True)
    ap.add_argument('--out', default='out')
    ap.add_argument('--translation', default='bsb', choices=['bsb', 'web', 'kjv'])
    ap.add_argument('--workers', type=int, default=4)
    ap.add_argument('--whisper', default='small.en')
    ap.add_argument('--rpm', type=float, default=30, help='max TTS requests per minute for this job')
    ap.add_argument('--deadline', type=float, default=0,
                    help='minutes after which to stop, save progress and exit 3 (0 = none)')
    args = ap.parse_args()

    meta = {b['id']: b for b in json.loads((ROOT / 'data/bible/books.json').read_text())}[args.book]
    data = json.loads((ROOT / f'data/bible/{args.translation}/{args.book}.json').read_text())
    titles = data.get('t') or {}
    n_ch = len(data['c'])
    items = []  # (chapter, verse, text) verse 0 = heading
    for ci, verses in enumerate(data['c'], 1):
        items.append((ci, 0, heading(args.book, meta['name'], n_ch, ci, titles)))
        for vi, v in enumerate(verses, 1):
            if v.strip():
                items.append((ci, vi, clean(v)))
    chars = sum(len(t) for _, _, t in items)
    budget = (chars / CPS * 1.15 * AUDIO_TOKENS_PER_SEC * USD_PER_M_AUDIO_TOKENS / 1e6) * 2.0 + 0.10
    print(f'{meta["name"]}: {n_ch} chapters, {len(items)} clips, {chars} characters, '
          f'cost cap ${budget:.2f}', flush=True)

    out = Path(args.out)
    work = out / 'work' / args.book
    audio_dir = out / 'audio' / args.translation / args.book
    report_dir = out / 'report'
    for d in (work, audio_dir, report_dir):
        d.mkdir(parents=True, exist_ok=True)

    from faster_whisper import WhisperModel
    whisper = WhisperModel(args.whisper, device='cpu', compute_type='int8', cpu_threads=os.cpu_count() or 4)
    tts = TTS(os.environ['GOOGLE_APPLICATION_CREDENTIALS'])
    tts.gap = tts.min_gap = 60.0 / args.rpm
    t_start = time.time()

    # Progress from an earlier run of this book (restored by the workflow) is
    # kept, so a stopped book picks up where it left off instead of paying again.
    best = {}      # key -> (score, reasons, heard, path, take)
    takes = Counter()
    retakes = 0
    state_file = work / 'state.json'
    if state_file.exists():
        st = json.loads(state_file.read_text())
        for k, (score, reasons, heard, name, take) in st['best'].items():
            key = tuple(int(x) for x in k.split(':'))
            if (work / name).exists():
                best[key] = (score, reasons, heard, work / name, take)
        takes.update({tuple(int(x) for x in k.split(':')): n for k, n in st['takes'].items()})
        retakes = st.get('retakes', 0)
        for f in ('billed_seconds', 'input_chars', 'requests', 'timeouts', 'throttled', 'errors'):
            setattr(tts, f, st['tts'].get(f, 0))
        print(f'resuming: {len(best)} verses already recorded, about ${tts.cost():.2f} spent before', flush=True)

    def save_state():
        tmp = state_file.with_suffix('.tmp')
        tmp.write_text(json.dumps({
            'best': {f'{k[0]}:{k[1]}': [b[0], b[1], b[2], b[3].name, b[4]] for k, b in best.items()},
            'takes': {f'{k[0]}:{k[1]}': n for k, n in takes.items()}, 'retakes': retakes,
            'tts': {f: getattr(tts, f) for f in ('billed_seconds', 'input_chars', 'requests',
                                                 'timeouts', 'throttled', 'errors')}}))
        tmp.replace(state_file)

    def stop(msg, code=3):
        save_state()
        print(f'{meta["name"]}: stopped, progress saved ({len(best)} of {len(items)} verses). {msg}', flush=True)
        os._exit(code)

    def unfinished(it):
        b = best.get(it[:2])
        return b is None or (b[1] and takes[it[:2]] <= MAX_RETAKES)

    tts.probe()
    pool = cf.ThreadPoolExecutor(args.workers)
    pending = {}

    def submit(item):
        takes[item[:2]] += 1
        n = takes[item[:2]]
        pending[pool.submit(tts.say, item[2], ALT_PROMPT if n == 2 else PROMPT)] = (item, n)

    queue = [it for it in reversed(items) if unfinished(it)]
    done_clips = len(items) - len(queue)
    last_stat = time.time()
    while pending or queue:
        if args.deadline and time.time() - t_start > args.deadline * 60 and queue:
            queue = []  # out of time: finish what is in flight, then save and stop
        while queue and len(pending) < args.workers * 3:
            submit(queue.pop())
        if not pending:
            break
        fut = next(cf.as_completed(list(pending)))
        item, take = pending.pop(fut)
        ch, v, text = item
        try:
            audio = fut.result()
        except Exception as e:
            stop(f'TTS error: {e}')
        if time.time() - last_stat > 300:
            last_stat = time.time()
            print(f'  [{(time.time() - t_start) / 60:.0f} min] {done_clips}/{len(items)} done; '
                  f'{tts.requests} ok, {tts.throttled} throttled, {tts.timeouts} timeouts, {tts.errors} errors; '
                  f'pace {60 / max(tts.gap, 1e-6):.1f}/min', flush=True)
        path = work / f'{ch:03d}-{v:03d}-take{take}.wav'
        write_wav(path, audio)
        # Timestamps on: without them Whisper sometimes stops before a quotation.
        segs, _ = whisper.transcribe(str(path), language='en', beam_size=1, temperature=0.0,
                                     condition_on_previous_text=False, without_timestamps=False)
        heard = ' '.join(s.text.strip() for s in segs)
        reasons, score = check(text, heard, len(audio) / RATE)
        prev = best.get(item[:2])
        if prev is None or score < prev[0]:
            best[item[:2]] = (score, reasons, heard, path, take)
        cur = best[item[:2]]
        if cur[1] and take <= MAX_RETAKES:
            retakes += 1
            print(f'  {ch}:{v} take {take} flagged: {"; ".join(reasons)}; re-recording', flush=True)
            submit(item)
        else:
            done_clips += 1
            if done_clips % 100 == 0:
                print(f'  {done_clips}/{len(items)} clips done, about ${tts.cost():.2f} so far', flush=True)
            if done_clips % 25 == 0:
                save_state()
        if tts.cost() > budget:
            stop(f'Spend passed its cap of ${budget:.2f}', 2)
    pool.shutdown()
    save_state()
    if any(unfinished(it) for it in items):
        stop('Ran out of time; the next run carries on from here.')

    # build chapters
    timings = {'book': args.book, 'name': meta['name'], 'translation': args.translation.upper(), 'voice': f'{MODEL} {VOICE}',
               'chapters': []}
    texts = {(c, v): x for c, v, x in items}
    for ci in range(1, n_ch + 1):
        keys = sorted(k for k in best if k[0] == ci)
        parts, t, verses, head = [silence(LEAD)], LEAD, [], None
        for k in keys:
            with wave.open(str(best[k][3])) as w:
                a = np.frombuffer(w.readframes(w.getnframes()), dtype='<i2')
            start = t
            parts.append(a); t += len(a) / RATE
            if k[1] == 0:
                head = [round(start, 2), round(t, 2)]
                parts.append(silence(HEAD_GAP)); t += HEAD_GAP
            else:
                verses.append([k[1], round(start, 2), round(t, 2)])
                g = gap_after(texts[k])
                parts.append(silence(g)); t += g
        parts.append(silence(TAIL)); t += TAIL
        wav_path = work / f'chapter-{ci:03d}.wav'
        write_wav(wav_path, np.concatenate(parts))
        mp3 = audio_dir / f'{args.book}-{ci:03d}.mp3'
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', str(wav_path), '-ac', '1',
                        '-codec:a', 'libmp3lame', '-b:a', '96k', str(mp3)], check=True)
        timings['chapters'].append({'chapter': ci, 'file': mp3.name, 'duration': round(t, 2),
                                    'heading': head, 'verses': verses})
    (audio_dir / 'timings.json').write_text(json.dumps(timings, separators=(',', ':')))

    flagged = [{'chapter': k[0], 'verse': k[1], 'reasons': b[1], 'heard': b[2],
                'text': next(t for c, v, t in items if (c, v) == k), 'takes': b[4]}
               for k, b in sorted(best.items()) if b[1]]
    report = {'book': args.book, 'name': meta['name'], 'chapters': n_ch, 'clips': len(items),
              'characters': chars, 'retakes': retakes, 'requests': tts.requests,
              'billed_audio_seconds': round(tts.billed_seconds, 1),
              'audio_minutes': round(sum(c['duration'] for c in timings['chapters']) / 60, 1),
              'estimated_cost_usd': round(tts.cost(), 3), 'speaking_rate': tts.rate,
              'tts_timeouts': tts.timeouts, 'tts_throttled': tts.throttled, 'tts_errors': tts.errors,
              'flagged': flagged}
    (report_dir / f'{args.book}.json').write_text(json.dumps(report, indent=1))
    print(f'{meta["name"]}: done. {report["audio_minutes"]} min of audio, {retakes} re-recordings, '
          f'{len(flagged)} verses still flagged, about ${report["estimated_cost_usd"]:.2f}', flush=True)


if __name__ == '__main__':
    main()
