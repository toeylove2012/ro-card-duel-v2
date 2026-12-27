#!/usr/bin/env python3
"""Puts a batch of new pictures (ow_*.png, names from tools/new_art.json) into the game and takes the old ones out.

    python3 tools/take_new_art.py <folder>        then: python3 tools/make_motion_maps.py && node tools/media_lock.mjs

new_art.json "to": new picture -> the old picture it stands for. Every card, Hero Power and portrait that used the old one gets the new one
(public/assets/ow/, sharp copy in ow/hd/). The old picture goes with its sharp copy, its motion map and its golden clip.
A second try of a picture that is in already gets the next name (_v2, _v3): browsers keep pictures by name for good."""
import glob, json, os, re, subprocess, sys
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); PUB = os.path.join(ROOT, 'apps/web-client/public'); OW = PUB + '/assets/ow'
S = os.path.join(ROOT, 'packages/shared-data/src'); MAP = os.path.join(ROOT, 'tools/new_art.json')
load = lambda f: json.load(open(f)); man, kinds, art = load(S + '/assets-manifest.json'), load(S + '/golden-kinds.json'), load(MAP)
K = kinds if any(k.endswith('.webp') for k in kinds) else next(v for v in kinds.values() if isinstance(v, dict) and any(k.endswith('.webp') for k in v))
def save(f, o, n): open(f, 'w').write(json.dumps(o, ensure_ascii=False, indent=n) + '\n')
def tracked(p): return subprocess.run(['git', 'cat-file', '-e', 'origin/main:' + os.path.relpath(p, ROOT)], cwd=ROOT, capture_output=True).returncode == 0
os.makedirs(OW + '/hd', exist_ok=True)
for src in sorted(glob.glob(sys.argv[1] + '/ow_*.png')):
    f = os.path.basename(src); old = art['to'].get(f)
    if not old: print('SKIP, not in new_art.json:', f); continue
    name = f[3:-4]
    if old.startswith('/assets/ow/') and tracked(PUB + old): v = int((re.search(r'_v(\d+)\.webp$', old) or [0, 1])[1]) + 1; name += f'_v{v}'
    new = f'/assets/ow/{name}.webp'; im = Image.open(src).convert('RGB'); w, h = im.size
    q = min(w / 4, h / 3); cw, ch = round(q * 4), round(q * 3); im = im.crop(((w - cw) // 2, (h - ch) // 2, (w + cw) // 2, (h + ch) // 2)); im.thumbnail((1920, 1440), Image.LANCZOS)
    im.resize((640, 480), Image.LANCZOS).save(f'{OW}/{name}.webp', quality=86, method=6); im.save(f'{OW}/hd/{name}.webp', quality=86, method=6)
    keep = art.get('keepOld', {}).get(f, []); users = []  # users that get a picture of their own from another file
    for part in ('CARD_ARTS', 'PORTRAITS'):
        for k, u in man[part].items():
            if u == old and k not in keep: man[part][k] = new; users.append(k)
    b, n = os.path.basename(old), name + '.webp'
    for l in ('HD', 'HD_NATIVE'): man[l] = sorted(set([x for x in man[l] if x != b or keep] + [n]))
    K[n] = K.get(b, 'dust'); art['to'][f] = new
    if new != old and not any(u == old for p in ('CARD_ARTS', 'PORTRAITS') for u in man[p].values()):
        K.pop(b, None); d, s = os.path.split(PUB + old)
        for p in [PUB + old, f'{d}/hd/{s}', f'{PUB}/assets/motion/{s}', *glob.glob(f'{PUB}/assets/anim/{s[:-5]}.*')]:
            if os.path.exists(p): os.remove(p)
        for x in (n,): 
            p = f'{PUB}/assets/motion/{x}'
            if os.path.exists(p): os.remove(p)
    print(f'{n:34} {",".join(users) or "NO USER"}   (was {b})')
save(S + '/assets-manifest.json', man, 2); save(S + '/golden-kinds.json', kinds, 1); save(MAP, art, 1)
