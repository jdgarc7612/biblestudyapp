#!/usr/bin/env python3
"""Cheap TTS diagnostics: what quota Google reports for this project, and how
many requests per minute actually get through before Google throttles (429).
Spends well under $1."""
import base64, collections, concurrent.futures as cf, json, os, sys, threading, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import record as R
import requests

tts = R.TTS(os.environ['GOOGLE_APPLICATION_CREDENTIALS'])
P = tts.project

def get(url):
    try:
        r = requests.get(url, headers=tts.headers(), timeout=30)
        return r.status_code, r.text
    except requests.RequestException as e:
        return 'error', str(e)

print('== quota as Google reports it ==', flush=True)
for url in (f'https://cloudquotas.googleapis.com/v1/projects/{P}/locations/global/services/texttospeech.googleapis.com/quotaInfos',
            f'https://serviceusage.googleapis.com/v1beta1/projects/{P}/services/texttospeech.googleapis.com/consumerQuotaMetrics'):
    code, text = get(url)
    print(f'{url.split("/")[2]}: HTTP {code}', flush=True)
    if code != 200:
        print('  ' + text[:300].replace('\n', ' '), flush=True); continue
    j = json.loads(text)
    for q in j.get('quotaInfos', []):
        vals = [d.get('value') for d in q.get('dimensionsInfos', [])][:3]
        print(f"  {q.get('metric')} | {q.get('quotaDisplayName') or q.get('quotaId')} | {q.get('refreshInterval','')} | {vals}", flush=True)
    for m in j.get('metrics', []):
        for lim in m.get('consumerQuotaLimits', []):
            vals = [b.get('effectiveLimit') for b in lim.get('quotaBuckets', [])][:3]
            print(f"  {m.get('displayName')} | {lim.get('unit')} | {vals}", flush=True)

data = json.loads(Path('data/bible/bsb/ruth.json').read_text())
texts = [R.clean(v) for ch in data['c'] for v in ch]
shown_429 = False
lock = threading.Lock()

def one(text):
    global shown_429
    try:
        r = requests.post(R.URL, headers=tts.headers(), json=tts.body(text), timeout=(10, 60))
    except requests.RequestException:
        return 'timeout'
    if r.status_code == 429:
        with lock:
            if not shown_429:
                shown_429 = True
                print('  first 429 says: ' + r.text[:700].replace('\n', ' '), flush=True)
    return r.status_code

print('== requests per minute that get through ==', flush=True)
i = 0
for rpm in (10, 20, 40, 80):
    gap, t_end, futs = 60.0 / rpm, time.time() + 90, []
    with cf.ThreadPoolExecutor(32) as ex:
        while time.time() < t_end:
            futs.append(ex.submit(one, texts[i % len(texts)])); i += 1
            time.sleep(gap)
        c = collections.Counter(f.result() for f in futs)
    ok = c.get(200, 0)
    print(f'{rpm} rpm for 90s: {dict(c)}  -> {ok / 1.5:.0f} successful per minute', flush=True)
    if c.get(429, 0) > 0.3 * len(futs):
        print('  stopping: most requests throttled at this rate', flush=True); break
