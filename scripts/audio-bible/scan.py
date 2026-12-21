#!/usr/bin/env python3
"""Re-check a finished book: cut each verse out of its chapter MP3 by the timings,
transcribe it with Whisper and run the recorder's verse check (now including
doubled single words). Lists verses that fail, for fix.py.

Usage: scan.py --book hebrews --audio dl/hebrews --translation bsb --out out
"""
import argparse, json, os, sys, wave
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import record as R  # noqa: E402
from fix import decode  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--book', required=True)
    ap.add_argument('--audio', required=True)
    ap.add_argument('--translation', default='bsb')
    ap.add_argument('--out', default='out')
    args = ap.parse_args()
    data = json.loads((R.ROOT / f'data/bible/{args.translation}/{args.book}.json').read_text())
    timings = json.loads((Path(args.audio) / 'timings.json').read_text())
    from faster_whisper import WhisperModel
    whisper = WhisperModel('small.en', device='cpu', compute_type='int8', cpu_threads=os.cpu_count() or 4)
    work = Path(args.out) / 'clips'
    work.mkdir(parents=True, exist_ok=True)
    found = []
    for c in timings['chapters']:
        a = decode(Path(args.audio) / c['file'])
        for v, start, end in c['verses']:
            text = R.clean(data['c'][c['chapter'] - 1][v - 1])
            clip = a[int(start * R.RATE):int(end * R.RATE)]
            path = work / 'v.wav'
            R.write_wav(path, clip)
            segs, _ = whisper.transcribe(str(path), language='en', beam_size=1, temperature=0.0,
                                         condition_on_previous_text=False, without_timestamps=False)
            heard = ' '.join(s.text.strip() for s in segs)
            reasons, _ = R.check(text, heard, len(clip) / R.RATE)
            if reasons:
                found.append({'book': args.book, 'chapter': c['chapter'], 'verse': v,
                              'reasons': reasons, 'heard': heard, 'text': text})
                print(f"{c['chapter']}:{v} {'; '.join(reasons)} | {heard}", flush=True)
    rd = Path(args.out) / 'scan'
    rd.mkdir(parents=True, exist_ok=True)
    (rd / f'{args.book}.json').write_text(json.dumps(found, indent=1))
    print(f'{args.book}: {len(found)} verses flagged', flush=True)


if __name__ == '__main__':
    main()
