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
    ap.add_argument('--debug', default='', help='e.g. "3:15,10:8": print what several Whisper settings hear')
    args = ap.parse_args()
    data = json.loads((R.ROOT / f'data/bible/{args.translation}/{args.book}.json').read_text())
    timings = json.loads((Path(args.audio) / 'timings.json').read_text())
    from faster_whisper import WhisperModel
    whisper = WhisperModel('small.en', device='cpu', compute_type='int8', cpu_threads=os.cpu_count() or 4)
    work = Path(args.out) / 'clips'
    work.mkdir(parents=True, exist_ok=True)
    found = []
    if args.debug:
        want = {tuple(map(int, x.split(':'))) for x in args.debug.split(',')}
        big = WhisperModel('medium.en', device='cpu', compute_type='int8', cpu_threads=os.cpu_count() or 4)
        for c in timings['chapters']:
            if not any(w[0] == c['chapter'] for w in want):
                continue
            a = decode(Path(args.audio) / c['file'])
            print(f"chapter {c['chapter']}: mp3 {len(a) / R.RATE:.2f}s, timings say {c['duration']}s", flush=True)
            for v, start, end in c['verses']:
                if (c['chapter'], v) not in want:
                    continue
                path = work / 'v.wav'
                R.write_wav(path, a[int(start * R.RATE):int(end * R.RATE)])
                print(f"{c['chapter']}:{v} {start}-{end}", flush=True)
                for name, m, kw in [('small beam1', whisper, dict(beam_size=1)), ('small beam5', whisper, dict(beam_size=5)),
                                    ('small words', whisper, dict(beam_size=1, word_timestamps=True)),
                                    ('medium beam5', big, dict(beam_size=5))]:
                    segs, _ = m.transcribe(str(path), language='en', temperature=0.0,
                                           condition_on_previous_text=False, without_timestamps=False, **kw)
                    print(f'  {name}: ' + ' '.join(s.text.strip() for s in segs), flush=True)
                R.write_wav(path, a[max(0, int((start - 3) * R.RATE)):int((end + 8) * R.RATE)])
                segs, _ = whisper.transcribe(str(path), language='en', beam_size=1, temperature=0.0)
                print('  wider window: ' + ' '.join(s.text.strip() for s in segs), flush=True)
        return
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
