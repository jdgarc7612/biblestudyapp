#!/usr/bin/env python3
"""Combine per-book reports (audio-bible/reports/*.json) into summary.md."""
import json, sys
from pathlib import Path

d = Path(sys.argv[1] if len(sys.argv) > 1 else 'audio-bible/reports')
order = [b['id'] for b in json.loads(Path('data/bible/books.json').read_text())]
reps = {p.stem: json.loads(p.read_text()) for p in d.glob('*.json')}
tr = sys.argv[2] if len(sys.argv) > 2 else 'BSB'
lines = [f'# {tr} audio Bible: recording report', '',
         '| Book | Audio (min) | Re-recordings | Still flagged | Est. cost |', '|---|---|---|---|---|']
tot = [0.0, 0, 0, 0.0]
for b in order:
    r = reps.get(b)
    if not r:
        continue
    lines.append(f"| {r['name']} | {r['audio_minutes']} | {r['retakes']} | {len(r['flagged'])} | ${r['estimated_cost_usd']:.2f} |")
    tot[0] += r['audio_minutes']; tot[1] += r['retakes']; tot[2] += len(r['flagged']); tot[3] += r['estimated_cost_usd']
lines.append(f'| **Total** | {tot[0]:.0f} | {tot[1]} | {tot[2]} | ${tot[3]:.2f} |')
unfinished = [b for b in order if (d / f'{b}.log').exists() and b not in reps]
if unfinished:
    lines += ['', '## Not finished (see the .log files)', '', ', '.join(unfinished)]
lines += ['', '## Verses to listen to', '']
for b in order:
    r = reps.get(b)
    if not r or not r['flagged']:
        continue
    lines.append(f"### {r['name']}")
    for f in r['flagged']:
        ref = f"{f['chapter']}:{f['verse']}" if f['verse'] else f"{f['chapter']} (heading)"
        lines.append(f"- **{ref}**: {'; '.join(f['reasons'])}. Heard: \"{f['heard']}\"")
    lines.append('')
(d / 'summary.md').write_text('\n'.join(lines) + '\n')
print('\n'.join(lines[:6 + len(reps)]))
