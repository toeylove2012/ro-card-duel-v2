#!/usr/bin/env python3
"""Measures every recorded sound, so that layered recipes (apps/web-client/src/match/recipes.js) are designed from numbers.

    python3 tools/analyze_sfx.py            writes tools/sfx-catalog.json
    python3 tools/analyze_sfx.py --table    also prints it, sorted by role

Scans public/assets/sfx (the layer packs) and public/assets/audio (the older one-shot sounds).
attack_ms    from the first audible moment (30 dB under the peak) to the peak: < 40 a sharp transient, > 120 a swell or whoosh
peak_at_ms   from the start of the FILE to the peak: what a recipe's delayMs has to add up with
lead_ms      silence before the first audible moment
centroid_hz  spectral brightness: < 900 dark, 900-2500 mid, > 2500 crisp or metallic
sub_ratio    share of the energy under 180 Hz
loud_db      loudest 50 ms (RMS, dBFS): how loud it feels, which the peak does not say
tail_ms      from the peak until it has fallen 30 dB
width        side / mid energy: what a phone speaker (mono) would lose
"""
import json, pathlib, subprocess, sys
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
PUB = ROOT / 'apps/web-client/public/assets'
SR = 44100
db = lambda x: float(20 * np.log10(max(float(x), 1e-7)))


def read(f):
    n = int(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=channels', '-of', 'csv=p=0', str(f)], capture_output=True, check=True, text=True).stdout.split()[0])
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(f), '-f', 'f32le', '-ar', str(SR), '-'], capture_output=True, check=True).stdout  # its own channels: an upmix would cost 3 dB
    x = np.frombuffer(raw, np.float32).reshape(-1, n); return x if n == 2 else np.repeat(x, 2, 1)


def env(x, ms):
    n = max(1, int(SR * ms / 1000)); p = np.concatenate([[0], np.cumsum(x.astype(np.float64) ** 2)])
    return np.sqrt(np.maximum(p[n:] - p[:-n], 0) / n)


def role(name, m):
    """The measured shape decides; the name only settles what a spectrum cannot (a gun from a punch, a bell from a blade)."""
    has = lambda *w: any(k in name for k in w)
    if has('gun_', 'sfx_gun'): return 'gun'
    if has('ui_', 'click', 'hover', 'mana_tick', 'end_turn', 'card_', '_pop', '_ping', 'coin'): return 'ui_click'
    if has('blade', 'sword', 'cut_', 'dagger', 'shuriken', 'lance', 'claw', 'chain') and not has('whoosh'): return 'metallic_blade'
    if has('whoosh', 'swish', 'gust', 'sweep', 'rise', 'charge_up'): return 'whoosh'
    if m['sub_ratio'] >= 0.45: return 'sub_impact'
    if m['attack_ms'] < 60 and m['tail_ms'] < 900: return 'transient_hit'
    return 'magic_tail'


def measure(f):
    st = read(f); x = st.mean(1); side = (st[:, 0] - st[:, 1]) / 2
    e = env(x, 5); top = e.max(); on = int(np.argmax(e > top * 10 ** (-30 / 20))); pk = int(np.argmax(e))
    low = np.nonzero(env(x, 30)[pk:] < top * 10 ** (-30 / 20))[0]
    P = np.abs(np.fft.rfft(x * 1.0)) ** 2; F = np.fft.rfftfreq(len(x), 1 / SR); tot = P.sum() or 1
    A = np.sqrt(P)
    m = {
        'duration_s': round(len(x) / SR, 2), 'peak_db': round(db(np.abs(st).max()), 1), 'loud_db': round(db(env(x, 50).max()), 1),
        'attack_ms': round((pk - on) * 1000 / SR), 'lead_ms': round(on * 1000 / SR), 'peak_at_ms': round(pk * 1000 / SR),
        'tail_ms': round((low[0] if len(low) else len(x) - pk) * 1000 / SR),
        'centroid_hz': round(float((F * A).sum() / (A.sum() or 1))), 'sub_ratio': round(float(P[F < 180].sum() / tot), 2),
        'width': round(float((side.astype(np.float64) ** 2).mean() / ((x.astype(np.float64) ** 2).mean() + 1e-12)), 2),
    }
    return {'file': str(f.relative_to(PUB)), **m, 'role': role(f.stem, m)}


rows = [measure(f) for f in sorted([*(PUB / 'sfx').rglob('*.mp3'), *(f for f in (PUB / 'audio').rglob('*.mp3') if f.parent.name != 'bgm')])]
out = ROOT / 'tools/sfx-catalog.json'
out.write_text('[\n' + ',\n'.join('  ' + json.dumps(r) for r in rows) + '\n]\n')
print(len(rows), 'sounds ->', out.relative_to(ROOT))
if '--table' in sys.argv:
    for r in sorted(rows, key=lambda r: (r['role'], r['file'])):
        print(f"{r['role']:15}{r['file'].replace('sfx_', ''):38} dur {r['duration_s']:5} pk {r['peak_db']:6} loud {r['loud_db']:6} lead {r['lead_ms']:4} atk {r['attack_ms']:4} @{r['peak_at_ms']:4} tail {r['tail_ms']:4} Hz {r['centroid_hz']:5} sub {r['sub_ratio']:4} w {r['width']}")
