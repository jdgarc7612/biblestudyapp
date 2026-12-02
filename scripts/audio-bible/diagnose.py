#!/usr/bin/env python3
"""Cheap TTS diagnostics: latency vs. audio length, sequential vs. parallel,
and the status codes Google returns (429s are otherwise hidden by retries)."""
import base64, concurrent.futures as cf, json, os, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import record as R
import requests

data = json.loads(Path('data/bible/bsb/ruth.json').read_text())
verses = [R.clean(v) for v in data['c'][0]]
tts = R.TTS(os.environ['GOOGLE_APPLICATION_CREDENTIALS'])
tts.probe()

def one(text):
    t0 = time.time()
    try:
        r = requests.post(R.URL, headers=tts.headers(), json=tts.body(text), timeout=300)
    except requests.RequestException as e:
        return 'timeout', time.time() - t0, len(text), 0.0, str(e)[:80]
    secs = 0.0
    if r.status_code == 200:
        secs = len(R.pcm(base64.b64decode(r.json()['audioContent']))) / R.RATE
    return r.status_code, time.time() - t0, len(text), secs, '' if r.status_code == 200 else r.text[:160]

def run(label, texts, workers):
    t0 = time.time()
    with cf.ThreadPoolExecutor(workers) as ex:
        for code, lat, n, secs, err in ex.map(one, texts):
            print(f'{label}: {code} latency {lat:.1f}s, {n} chars -> {secs:.1f}s audio {err}', flush=True)
    print(f'{label}: {len(texts)} requests in {time.time() - t0:.0f}s', flush=True)

run('sequential', verses[:6], 1)
run('parallel-4', verses[6:14], 4)
run('parallel-8', verses[14:22], 8)
run('long-chunk', [' '.join(verses[:8])], 1)
print(f'estimated spend ${tts.cost():.3f}', flush=True)
