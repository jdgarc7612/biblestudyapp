#!/usr/bin/env python3
"""Free/cheap diagnostics for the recorder: how fast Whisper runs on this machine,
which Whisper settings hear whole verses, and how fast (and how rate-limited)
Gemini TTS is. Uses the Ruth test MP3s in audio-bible/pilot."""
import concurrent.futures as cf, json, os, subprocess, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import record as R
import requests

pilot = Path('audio-bible/pilot/audio-bsb-ruth')
t = json.loads((pilot / 'timings.json').read_text())
data = json.loads(Path('data/bible/bsb/ruth.json').read_text())
Path('diag').mkdir(exist_ok=True)
clips = []
for c in t['chapters']:
    for v, s, e in c['verses']:
        f = f'diag/{c["chapter"]}-{v}.wav'
        subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-ss', str(s), '-to', str(e), '-i',
                        str(pilot / c['file']), '-ar', '24000', f], check=True)
        clips.append((c['chapter'], v, R.clean(data['c'][c['chapter'] - 1][v - 1]), f, e - s))

from faster_whisper import WhisperModel
m = WhisperModel('small.en', device='cpu', compute_type='int8', cpu_threads=os.cpu_count() or 4)
settings = {
    'A beam3 no-ts': dict(beam_size=3, without_timestamps=True),
    'B beam3 ts': dict(beam_size=3, without_timestamps=False),
    'C beam1 ts': dict(beam_size=1, without_timestamps=False),
}
for name, kw in settings.items():
    t0, audio, flagged = time.time(), 0.0, []
    for ch, v, text, f, dur in clips:
        segs, info = m.transcribe(f, language='en', temperature=0.0, condition_on_previous_text=False, **kw)
        heard = ' '.join(s.text.strip() for s in segs)
        reasons, _ = R.check(text, heard, dur)
        audio += dur
        if reasons:
            flagged.append(f'{ch}:{v} {reasons}')
    el = time.time() - t0
    print(f'{name}: {el:.0f}s for {audio/60:.1f} min audio ({audio/el:.1f}x realtime); flagged {len(flagged)}', flush=True)
    for x in flagged:
        print('   ', x, flush=True)

# TTS speed: 12 short requests, 4 at a time
tts = R.TTS(os.environ['GOOGLE_APPLICATION_CREDENTIALS'])
texts = [clean for _, _, clean, _, _ in clips[:12]]
log = []
def one(text):
    t0 = time.time()
    r = requests.post(R.URL, headers=tts.headers(), json=tts.body(text), timeout=180)
    return r.status_code, time.time() - t0, len(text), r.text[:200] if r.status_code != 200 else ''
t0 = time.time()
with cf.ThreadPoolExecutor(4) as ex:
    for code, lat, n, err in ex.map(one, texts):
        print(f'TTS {code} {lat:.1f}s for {n} chars {err}', flush=True)
print(f'TTS 12 requests, 4 at a time: {time.time()-t0:.0f}s total', flush=True)
