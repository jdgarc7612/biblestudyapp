#!/usr/bin/env python3
"""Re-record single verses of a finished audio Bible (BSB or WEB) and splice them into
their chapter MP3s, shifting the verse timings that follow.

Usage: fix.py --list audio-bible/fixes.json --audio out/audio/bsb --out out
fixes.json: {"translation": "bsb", "fixes": [["numbers", 29, 5], ["psalms", 117, 0], ...]}  (verse 0 = heading)
The chapter MP3s and timings.json for each book must already be in --audio/<book>/.
Writes the changed MP3s and timings.json in place, the new clips to out/fix-clips/,
and a report to out/report/fixes.md.
"""
import argparse, json, os, re, subprocess, sys, wave
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import record as R  # noqa: E402

ALT_PROMPT = 'Narrate this passage from the Bible like a modern audiobook narrator, at a natural pace.'
MAX_TAKES = 8
BASE_PROMPT = R.PROMPT


def simplify(text):
    # The model sometimes stops after "says:" when a nested quotation follows.
    t = re.sub(r'[“”‘’"]', '', text.replace("'", '’')).replace('’', "'")
    t = re.sub(r':\s+', ', ', t)
    return re.sub(r"(?<![A-Za-z])'|'(?![A-Za-z])", '', t)


def variants(text):
    # (prompt, text) combinations to try in turn
    s = simplify(text)
    return [(BASE_PROMPT, text), (ALT_PROMPT, text), (BASE_PROMPT, s), (ALT_PROMPT, s)]


def decode(mp3):
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', str(mp3), '-ac', '1', '-ar', str(R.RATE),
                          '-f', 's16le', '-'], check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype='<i2').copy()


def encode(a, mp3):
    wav = mp3.with_suffix('.tmp.wav')
    R.write_wav(wav, a)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', str(wav), '-ac', '1',
                    '-codec:a', 'libmp3lame', '-b:a', '96k', str(mp3)], check=True)
    wav.unlink()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--list', required=True)
    ap.add_argument('--audio', required=True)
    ap.add_argument('--out', default='out')
    ap.add_argument('--rpm', type=float, default=9)
    args = ap.parse_args()

    req = json.loads(Path(args.list).read_text())
    fixes, tr = req['fixes'], req.get('translation', 'bsb')
    audio = Path(args.audio)
    out = Path(args.out)
    clips = out / 'fix-clips'
    clips.mkdir(parents=True, exist_ok=True)
    (out / 'report').mkdir(parents=True, exist_ok=True)

    from faster_whisper import WhisperModel
    whisper = WhisperModel('small.en', device='cpu', compute_type='int8', cpu_threads=os.cpu_count() or 4)
    # medium.en hears repeated phrases that small.en smooths over (BSB Hebrews 3:15).
    big = WhisperModel('medium.en', device='cpu', compute_type='int8', cpu_threads=os.cpu_count() or 4)
    tts = R.TTS(os.environ['GOOGLE_APPLICATION_CREDENTIALS'])
    tts.gap = tts.min_gap = 60.0 / args.rpm
    tts.probe()

    books = json.loads((R.ROOT / 'data/bible/books.json').read_text())
    meta = {b['id']: b for b in books}
    lines = [f'# {tr.upper()} audio Bible: verse fixes', '', '| Verse | Result | Takes | Heard |', '|---|---|---|---|']
    changed, still = 0, 0
    by_book = {}
    for b, c, v in fixes:
        by_book.setdefault(b, []).append((c, v))

    for book, items in by_book.items():
        data = json.loads((R.ROOT / f'data/bible/{tr}/{book}.json').read_text())
        n_ch = len(data['c'])
        tfile = audio / book / 'timings.json'
        timings = json.loads(tfile.read_text())
        chap = {c['chapter']: c for c in timings['chapters']}
        for ch, v in sorted(items):
            if v == 0:
                text = R.heading(book, meta[book]['name'], n_ch, ch, data.get('t') or {})
            else:
                text = R.clean(data['c'][ch - 1][v - 1])
            best = None
            for take in range(1, MAX_TAKES + 1):
                prompt, said = variants(text)[(take - 1) % 4]
                R.PROMPT = prompt
                try:
                    a = tts.say(said)
                finally:
                    R.PROMPT = BASE_PROMPT
                path = clips / f'{book}-{ch:03d}-{v:03d}-take{take}.wav'
                R.write_wav(path, a)
                segs, _ = whisper.transcribe(str(path), language='en', beam_size=1, temperature=0.0,
                                             condition_on_previous_text=False, without_timestamps=False)
                heard = ' '.join(s.text.strip() for s in segs)
                reasons, score = R.check(text, heard, len(a) / R.RATE)
                if not reasons:
                    segs, _ = big.transcribe(str(path), language='en', beam_size=5, temperature=0.0,
                                             condition_on_previous_text=False, without_timestamps=False)
                    heard2 = ' '.join(s.text.strip() for s in segs)
                    reasons = [r for r in R.check(text, heard2, len(a) / R.RATE)[0] if r.startswith('repeated')]
                    if reasons:
                        heard, score = heard2, score + 10
                print(f'{book} {ch}:{v} take {take}: {"ok" if not reasons else "; ".join(reasons)}', flush=True)
                if best is None or score < best[0]:
                    best = (score, reasons, heard, a, take)
                if not reasons:
                    break
            score, reasons, heard, a, take = best
            name = f'{meta[book]["name"]} {ch}' + (f':{v}' if v else ' (heading)')
            if reasons:
                still += 1
                lines.append(f'| {name} | not fixed: {"; ".join(reasons)} | {take} | {heard} |')
                continue
            c = chap[ch]
            if v == 0:
                start, end = c['heading']
            else:
                start, end = next(x[1:] for x in c['verses'] if x[0] == v)
            mp3 = audio / book / c['file']
            pcm = decode(mp3)
            i0, i1 = int(round(start * R.RATE)), int(round(end * R.RATE))
            pcm = np.concatenate([pcm[:i0], a, pcm[i1:]])
            delta = len(a) / R.RATE - (i1 - i0) / R.RATE
            if v == 0:
                c['heading'] = [round(start, 2), round(start + len(a) / R.RATE, 2)]
            for x in c['verses']:
                if x[0] == v:
                    x[2] = round(start + len(a) / R.RATE, 2)
                elif x[1] >= end - 0.005:
                    x[1], x[2] = round(x[1] + delta, 2), round(x[2] + delta, 2)
            c['duration'] = round(c['duration'] + delta, 2)
            encode(pcm, mp3)
            changed += 1
            lines.append(f'| {name} | fixed | {take} | {heard} |')
        tfile.write_text(json.dumps(timings, separators=(',', ':')))

    lines += ['', f'{changed} fixed, {still} still flagged, about ${tts.cost():.2f}.']
    (out / 'report' / 'fixes.md').write_text('\n'.join(lines) + '\n')
    print(f'Fixes: {changed} fixed, {still} still flagged, about ${tts.cost():.2f}', flush=True)


if __name__ == '__main__':
    main()
