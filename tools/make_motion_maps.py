#!/usr/bin/env python3
"""Motion maps for golden cards without a clip: what in the painting is near, what flows and which way.

    python3 tools/make_motion_maps.py            every card art and portrait that has no map yet
    python3 tools/make_motion_maps.py --all      all of them again        python3 tools/make_motion_maps.py a.webp b.webp   just these

One small picture per art in public/assets/motion/<name>.webp, two halves side by side (W x H each):
  left   R,G = direction the paint streams along (0.5 = still; follows the brush strokes)   B = how much it streams
  right  R   = nearness (the figure is near, the sky is far)   G = light source (fire, magic, lamps)   B = unused
The shader (src/shaders/goldenCardShader.js) reads them. The effect itself (snow, embers, ...) comes from KIND below.
"""
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
import cv2
import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); PUB = os.path.join(ROOT, 'apps/web-client/public')
SHARED = os.path.join(ROOT, 'packages/shared-data/src'); OUT = os.path.join(PUB, 'assets/motion'); LONG = 112  # px of the long side of one half

def smooth(x, lo, hi):
    t = np.clip((x - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t)

def figure(bgr):
    """soft mask of the subject: colour segmentation seeded by the middle of the picture"""
    h, w = bgr.shape[:2]; yy, xx = np.mgrid[0:h, 0:w]; dx = (xx / w - .5) / .5; dy = (yy / h - .52) / .5
    prior = np.exp(-(dx ** 2 * 1.9 + dy ** 2 * 1.15)); m = np.full((h, w), cv2.GC_PR_BGD, np.uint8)
    m[prior > .5] = cv2.GC_PR_FGD; b = max(2, w // 26); m[:b] = cv2.GC_BGD; m[:, :b] = cv2.GC_BGD; m[:, -b:] = cv2.GC_BGD; m[(np.abs(dx) < .13) & (dy > -.35) & (dy < .45)] = cv2.GC_FGD
    try: cv2.grabCut(bgr, m, None, np.zeros((1, 65)), np.zeros((1, 65)), 5, cv2.GC_INIT_WITH_MASK)
    except cv2.error: pass
    fg = ((m == 1) | (m == 3)).astype(np.float32); area = fg.mean()
    if area < .06 or area > .8: fg = prior.astype(np.float32)  # no clear figure: a gentle bulge in the middle
    fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, np.ones((7, 7))); guide = bgr.astype(np.float32) / 255
    if hasattr(cv2, 'ximgproc'): fg = cv2.ximgproc.guidedFilter(guide, fg, max(4, w // 24), 1e-3)
    return np.clip(fg, 0, 1), prior

def motion_map(path, kind):
    im = cv2.imread(path, cv2.IMREAD_COLOR)
    if im is None: return None
    s = 320 / max(im.shape[:2]); im = cv2.resize(im, None, fx=s, fy=s, interpolation=cv2.INTER_AREA); h, w = im.shape[:2]
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV).astype(np.float32); H, S, V = hsv[..., 0] * 2, hsv[..., 1] / 255, hsv[..., 2] / 255
    fg, prior = figure(im)
    # light: bright and colourful, but not skin, parchment or a pale daytime sky
    warm = (H < 55) | (H > 340); need = np.where(warm, .56, .26); light = smooth(V, .52, .85) * smooth(S, need, need + .28)
    core = smooth(V, .86, .98) * cv2.GaussianBlur(light, (0, 0), w / 40); light = np.clip(light + core * 1.4, 0, 1)
    if kind == 'ice': light = np.maximum(light, smooth(V, .55, .9) * ((H > 165) & (H < 260)) * smooth(S, .1, .3))
    light = cv2.GaussianBlur(light, (0, 0), 1.6)
    # what streams: the light itself, and brushwork behind the figure
    g = cv2.GaussianBlur(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255, (0, 0), 1.2)
    gx, gy = cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1); k = (0, 0); q = w / 34
    a, b, c = cv2.GaussianBlur(gx * gx, k, q), cv2.GaussianBlur(gx * gy, k, q), cv2.GaussianBlur(gy * gy, k, q)
    th = .5 * np.arctan2(2 * b, a - c) + np.pi / 2; coh = np.sqrt((a - c) ** 2 + 4 * b * b) / (a + c + 1e-5)  # along the strokes, and how clear they are
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); lw = light + 1e-3; cx, cy = (xx * lw).sum() / lw.sum(), (yy * lw).sum() / lw.sum(); rx, ry = xx - cx, yy - cy; rr = np.sqrt(rx * rx + ry * ry) + w * .06
    ref = {'fire': (0 * rx, 0 * rx - 1), 'holy': (0 * rx, 0 * rx - 1), 'dust': (0 * rx + .35, 0 * rx - .94), 'mist': (0 * rx + .9, 0 * rx - .4), 'venom': (0 * rx + .3, 0 * rx - .95), 'wind': (0 * rx + .96, 0 * rx - .28), 'petal': (0 * rx + .96, 0 * rx - .28), 'blood': (0 * rx + .2, 0 * rx - .98)}.get(kind, (-ry / rr, rx / rr) if kind in ('ice', 'star') else (rx / rr, ry / rr))
    dx, dy = np.cos(th), np.sin(th); sg = np.where(dx * ref[0] + dy * ref[1] < 0, -1, 1); mix = np.clip(coh * 1.25, 0, .92); dx, dy = dx * sg * mix + ref[0] * (1 - mix), dy * sg * mix + ref[1] * (1 - mix)
    dx, dy = cv2.GaussianBlur(dx, k, w / 70), cv2.GaussianBlur(dy, k, w / 70)  # no seams where the sign flips: the stream simply slows down there
    texture = smooth(cv2.GaussianBlur(np.abs(g - cv2.GaussianBlur(g, k, 5)), k, 5), .006, .03)
    amount = np.clip(light * 1.0 + (1 - fg) * texture * {'fire': .35, 'ice': .55, 'mist': .6, 'wind': .5, 'venom': .5, 'bolt': .3, 'thunder': .3, 'blood': .5, 'star': .42, 'petal': .35}.get(kind, .28), 0, 1)
    edge = np.minimum(np.minimum(xx, w - xx) / (w * .03), np.minimum(yy, h - yy) / (h * .03)).clip(0, 1); amount = cv2.GaussianBlur(amount, k, 2.2) * edge
    near = np.clip(fg * .72 + prior * .12 + smooth(yy / h, .72, 1.05) * .3, 0, 1); near = cv2.GaussianBlur(near.astype(np.float32), k, w / 46)
    W2, H2 = (LONG, max(1, round(LONG * h / w))) if w >= h else (max(1, round(LONG * w / h)), LONG)
    left = np.dstack([amount, dy * .5 + .5, dx * .5 + .5]); right = np.dstack([near * 0, light, near])  # BGR
    return np.hstack([cv2.resize(np.clip(p * 255, 0, 255).astype(np.uint8), (W2, H2), interpolation=cv2.INTER_AREA) for p in (left, right)])

def arts():
    m = json.load(open(os.path.join(SHARED, 'assets-manifest.json'), encoding='utf8')); return sorted({p for g in ('CARD_ARTS', 'PORTRAITS') for p in m[g].values()})

if __name__ == '__main__':
    kinds = json.load(open(os.path.join(SHARED, 'golden-kinds.json'), encoding='utf8')); names = [a for a in sys.argv[1:] if not a.startswith('--')]; os.makedirs(OUT, exist_ok=True); n = 0
    todo = [p for p in arts() if (os.path.basename(p) in names if names else '--all' in sys.argv or not os.path.exists(os.path.join(OUT, os.path.basename(p))))]
    def one(p):
        f = os.path.basename(p); r = motion_map(PUB + p, kinds.get(f, 'dust'))
        if r is None: print('no picture:', p); return 0
        cv2.imwrite(os.path.join(OUT, f), r, [cv2.IMWRITE_WEBP_QUALITY, 88]); return 1
    cv2.setNumThreads(1)
    with ThreadPoolExecutor(os.cpu_count()) as ex: n = sum(ex.map(one, todo))
    print(n, 'maps')
