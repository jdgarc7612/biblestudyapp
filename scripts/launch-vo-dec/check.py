import json, glob, os
from faster_whisper import WhisperModel
m = WhisperModel('small.en', device='cpu', compute_type='int8')
out = {}
for f in sorted(glob.glob('marketing-tmp/vo-dec/*.wav')):
    segs, _ = m.transcribe(f, word_timestamps=True, language='en')
    words = [dict(w=w.word.strip(), s=round(w.start, 3), e=round(w.end, 3)) for s in segs for w in s.words]
    out[os.path.basename(f)[:-4]] = dict(heard=' '.join(w['w'] for w in words), words=words)
    print(os.path.basename(f), '|', out[os.path.basename(f)[:-4]]['heard'])
json.dump(out, open('marketing-tmp/vo-dec/transcript.json', 'w'), indent=1)
