#!/usr/bin/env python3
"""Re-check a finished book: cut each verse out of its chapter MP3 by the timings,
transcribe it with Whisper small.en and medium.en and run the recorder's verse
check. Each model misses some repeats the other hears (BSB Hebrews 1:10 "And, and"
only small.en; 3:15 "As it has been said, as it has been said" only medium.en),
so a repeat heard by either is flagged; other faults only when both agree,
since small.en sometimes stops early on a quotation. Lists verses for fix.py.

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
    ap.add_argument('--chapters', default='', help='e.g. 1-50 (default all)')
    args = ap.parse_args()
    data = json.loads((R.ROOT / f'data/bible/{args.translation}/{args.book}.json').read_text())
    timings = json.loads((Path(args.audio) / 'timings.json').read_text())
    from faster_whisper import WhisperModel
    whisper = WhisperModel('small.en', device='cpu', compute_type='int8', cpu_threads=os.cpu_count() or 4)
    big = WhisperModel('medium.en', device='cpu', compute_type='int8', cpu_threads=os.cpu_count() or 4)
    lo, hi = (map(int, args.chapters.split('-')) if args.chapters else (1, 10 ** 6))
    work = Path(args.out) / 'clips'
    work.mkdir(parents=True, exist_ok=True)
    found = []
    for c in timings['chapters']:
        if not lo <= c['chapter'] <= hi:
            continue
        a = decode(Path(args.audio) / c['file'])
        for v, start, end in c['verses']:
            text = R.clean(data['c'][c['chapter'] - 1][v - 1])
            clip = a[int(start * R.RATE):int(end * R.RATE)]
            path = work / 'v.wav'
            R.write_wav(path, clip)
            res = []
            for m, beam in ((whisper, 1), (big, 5)):
                segs, _ = m.transcribe(str(path), language='en', beam_size=beam, temperature=0.0,
                                       condition_on_previous_text=False, without_timestamps=False)
                heard = ' '.join(s.text.strip() for s in segs)
                res.append((R.check(text, heard, len(clip) / R.RATE)[0], heard))
            reps = [(r, h) for rs, h in res for r in rs if r.startswith('repeated')]
            if reps:
                reasons, heard = [reps[0][0]], reps[0][1]
            elif res[0][0] and res[1][0]:
                reasons, heard = res[1]
            else:
                continue
            found.append({'book': args.book, 'chapter': c['chapter'], 'verse': v,
                          'reasons': reasons, 'heard': heard, 'text': text})
            print(f"{c['chapter']}:{v} {'; '.join(reasons)} | {heard}", flush=True)
    rd = Path(args.out) / 'scan'
    rd.mkdir(parents=True, exist_ok=True)
    name = args.book + (f'@{args.chapters}' if args.chapters else '')
    (rd / f'{name}.json').write_text(json.dumps(found, indent=1))
    print(f'{args.book}: {len(found)} verses flagged', flush=True)


if __name__ == '__main__':
    main()
