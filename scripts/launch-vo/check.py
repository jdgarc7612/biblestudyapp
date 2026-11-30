# Transcribes each line with word timings; prints indexes whose words don't match the script.
import json, re, sys, glob
from faster_whisper import WhisperModel
lines = json.load(open('scripts/launch-vo/lines.json'))
m = WhisperModel('small.en', device='cpu', compute_type='int8')
norm = lambda s: [w for w in re.sub(r"[^a-z' ]", ' ', s.lower()).split() if w not in ('omeora','oh','meh','ora')]
out, bad = {}, []
for i, text in enumerate(lines):
    segs, _ = m.transcribe(f'marketing-tmp/vo/line{i}.wav', word_timestamps=True, language='en')
    words = [dict(w=w.word.strip(), s=round(w.start, 3), e=round(w.end, 3)) for s in segs for w in s.words]
    heard = ' '.join(w['w'] for w in words)
    a, b = norm(text), norm(heard)
    # the name may be misheard as 1-2 other words; anything longer means repeats
    ok = len(b) <= len(a) + 2 and sum(1 for w in a if w in b) >= len(a) - 1
    out[i] = dict(text=text, heard=heard, ok=ok, words=words)
    if not ok: bad.append(i)
json.dump(out, open('marketing-tmp/vo/transcript.json', 'w'), indent=1)
print(' '.join(map(str, bad)))
