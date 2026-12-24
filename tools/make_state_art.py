#!/usr/bin/env python3
"""Draws what lies over a minion's portrait: ice (Frozen), smoke (Stealth), golden mist (Elusive), ribbons (Silence).
All of it is made here from noise and geometry, nothing is cut out of a picture.   python3 tools/make_state_art.py"""
from pathlib import Path
import cv2, numpy as np
OUT = Path(__file__).resolve().parents[1] / 'apps/web-client/public/assets/ui/state'; OUT.mkdir(parents=True, exist_ok=True)
W, H = 288, 336                              # 144 x 168 on the stage, the portrait (108 x 134) in the middle
CX, CY, RX, RY = W / 2, H / 2, 108, 134
rng = np.random.default_rng(7)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
R = np.sqrt(((xx - CX) / RX) ** 2 + ((yy - CY) / RY) ** 2)   # 1 on the frame
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def tile_noise(w, h, cells, seed):           # soft noise that repeats
    r = np.random.default_rng(seed); g = r.random((cells, cells), np.float32); g = np.pad(g, 2, mode='wrap')
    s = cv2.resize(g, None, fx=w / cells, fy=h / cells, interpolation=cv2.INTER_CUBIC); ox, oy = int(2 * w / cells), int(2 * h / cells); return s[oy:oy + h, ox:ox + w]
def fbm(w, h, cells, seed, octs=5):
    a, amp, s = np.zeros((h, w), np.float32), 1.0, 0.0
    for o in range(octs): a += amp * tile_noise(w, h, cells * 2 ** o, seed + o); s += amp; amp *= 0.52
    return a / s
def warp(img, dx, dy):
    h, w = img.shape[:2]; y, x = np.mgrid[0:h, 0:w].astype(np.float32); return cv2.remap(img, (x + dx) % w, (y + dy) % h, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
def save(name, rgb, a, q=82):
    im = np.dstack([np.clip(rgb[..., ::-1], 0, 255), np.clip(a, 0, 1) * 255]).round().astype(np.uint8); cv2.imwrite(str(OUT / name), im, [cv2.IMWRITE_WEBP_QUALITY, q]); print(name, (OUT / name).stat().st_size)
ramp = lambda t, stops: np.dstack([np.interp(t, [s[0] for s in stops], [s[1][k] for s in stops]) for k in range(3)])

# ---- smoke: a round picture, bigger than the frame, that turns slowly behind an oval window ----
def smoke(name, stops, seed, lo, hi, spark=0):
    S = 320; n = fbm(S, S, 5, seed); w1, w2 = fbm(S, S, 3, seed + 20) - .5, fbm(S, S, 3, seed + 40) - .5
    n = warp(n, w1 * 110, w2 * 110); n = warp(n, w2 * 60, w1 * 60); n = (n - n.min()) / (n.max() - n.min())
    n = np.clip((n - .18) / .64, 0, 1); gx = cv2.GaussianBlur(cv2.Sobel(n, cv2.CV_32F, 1, 1, ksize=5), (0, 0), 1.2); lit = np.clip(n + gx * .10, 0, 1)
    rgb = ramp(lit, stops); a = lo + (hi - lo) * smooth(.08, .72, n)
    for _ in range(spark):
        x, y, r = rng.integers(8, S - 8), rng.integers(8, S - 8), rng.uniform(1.0, 2.6); y0, x0 = np.mgrid[0:S, 0:S]; d = np.hypot(x0 - x, y0 - y); g = np.exp(-(d / r) ** 2) + .30 * np.exp(-(d / (r * 3.2)) ** 2)
        rgb += (g * 255)[..., None] * np.array([1, .98, .72]); a = np.clip(a + g, 0, 1)
    save(name, rgb, a, 80)
smoke('smoke_stealth.webp', [(0, (38, 42, 50)), (.45, (92, 98, 108)), (.8, (158, 164, 172)), (1, (206, 211, 216))], 3, .22, .68)
smoke('smoke_elusive.webp', [(0, (74, 58, 8)), (.4, (164, 128, 22)), (.72, (236, 204, 62)), (1, (255, 246, 168))], 11, .10, .80, 46)

# ---- ice: crystals that grow out of the frame, frost creeping in, the middle stays clear ----
SS = 4; big = np.zeros((H * SS, W * SS, 4), np.float32)
def poly(pts, col, a):
    m = np.zeros(big.shape[:2], np.uint8); cv2.fillPoly(m, [np.round(np.array(pts) * SS).astype(np.int32)], 255, cv2.LINE_AA); k = (m.astype(np.float32) / 255 * a)[..., None]
    big[..., :3] = big[..., :3] * (1 - k) + np.array(col, np.float32) * k; big[..., 3:] = big[..., 3:] * (1 - k) + k
N = 46
order = [(i, 0) for i in range(0, N, 2)] + [(i, 1) for i in range(1, N, 2)]
for i, front in order:
    t = i / N * 2 * np.pi + rng.uniform(-.05, .05); o = np.array([np.cos(t), np.sin(t)]); base = np.array([CX + RX * .99 * o[0], CY + RY * .99 * o[1]])
    n = np.array([o[0] / RX, o[1] / RY]); n /= np.hypot(*n); lean = rng.uniform(-.42, .42); d = np.array([n[0] * np.cos(lean) - n[1] * np.sin(lean), n[0] * np.sin(lean) + n[1] * np.cos(lean)]); s = np.array([-d[1], d[0]])
    L = rng.uniform(13, 25) if front else rng.uniform(18, 33); w = rng.uniform(7, 11.5); inn = base - d * rng.uniform(16, 26); tip = base + d * L; sh = base + d * L * .45
    A, B, C, D = inn - s * w * .5, sh - s * w * .8, sh + s * w * .8, inn + s * w * .5; mid = sh + s * w * rng.uniform(-.25, .25); lightside = (s @ np.array([-.6, -.8])) > 0
    c1, c2 = ((232, 250, 255), (92, 190, 240)); l, r = (c2, c1) if lightside else (c1, c2); al = .93 if front else .8
    poly([A, B, tip, mid, inn], l, al); poly([D, C, tip, mid, inn], r, al); poly([mid + s * 1.1, tip, mid - s * 1.1, inn], (255, 255, 255), .75)
ice = cv2.resize(big, (W, H), interpolation=cv2.INTER_AREA); rgb, a = ice[..., :3], ice[..., 3]
fr = fbm(W, H, 5, 60); veins = 1 - np.abs(fbm(W, H, 7, 70, 4) * 2 - 1) ; veins = smooth(.90, .995, veins)
inside = 1 - smooth(.985, 1.01, R); frost = inside * np.clip(.20 + .72 * smooth(.50, 1.0, R + (fr - .5) * .42) + veins * .38 * smooth(.2, .9, R), 0, .95)
frgb = ramp(np.clip(smooth(.4, 1.05, R) * .7 + veins * .5 + (fr - .5) * .4, 0, 1), [(0, (92, 186, 236)), (.5, (150, 222, 250)), (1, (240, 253, 255))])
keep = a[..., None]; rgb = rgb + frgb * frost[..., None] * (1 - keep); al = a + frost * (1 - a); rgb = rgb / np.maximum(al, 1e-3)[..., None]
glow = cv2.GaussianBlur((al > .5).astype(np.float32), (0, 0), 7) * .55; ga = al + glow * (1 - al); rgb = (rgb * al[..., None] + np.array([96, 208, 255]) * (glow * (1 - al))[..., None]) / np.maximum(ga, 1e-3)[..., None]
save('ice.webp', rgb, ga, 84)

# ---- silence: thin ribbons of light wound round the minion; the back half of each loop is faint ----
core, soft = np.zeros((H * 2, W * 2), np.float32), np.zeros((H * 2, W * 2), np.float32)
def ribbon(cy, rx, ry, tilt, start, turn, wide, drop):
    P = []
    for k in range(260):
        u = k / 259; t = start + turn * u; x, y = rx * np.cos(t), ry * np.sin(t); f = .5 + .5 * np.sin(t)
        P.append((CX + x * np.cos(tilt) - y * np.sin(tilt), cy + x * np.sin(tilt) + y * np.cos(tilt) + drop * (u - .5), np.sin(np.pi * u) ** .55, .16 + .84 * f))
    for off, br in ((-1, .55), (0, 1), (1, .55)):
        for (x0, y0, w0, f0), (x1, y1, w1, f1) in zip(P, P[1:]):
            g = off * wide * w0 * 1.5; v = float(br * w0 * f0); th = max(1, int(round(wide * w0 * (1.5 if off == 0 else .7))))
            layer = core; cv2.line(layer, (int(x0 * 2), int((y0 + g) * 2)), (int(x1 * 2), int((y1 + g * .96) * 2)), max(v, float(layer[min(H * 2 - 1, max(0, int(y0 * 2 + g * 2))), min(W * 2 - 1, max(0, int(x0 * 2)))])), th, cv2.LINE_AA)
ribbon(CY + 40, 128, 40, -.30, -.5, 5.9, 3.6, 18)
ribbon(CY - 4, 130, 46, .34, 2.6, 5.4, 3.2, -30)
ribbon(CY + 84, 100, 28, .10, -1.2, 5.2, 2.6, -30)
ribbon(CY - 62, 108, 36, -.44, .4, 4.6, 2.5, 26)
core = cv2.resize(core, (W, H), interpolation=cv2.INTER_AREA); g1, g2 = cv2.GaussianBlur(core, (0, 0), 3), cv2.GaussianBlur(core, (0, 0), 9)
al = np.clip(core * 1.15 + g1 * .85 + g2 * .7, 0, 1); hot = np.clip(core * 1.1 + g1 * .25, 0, 1)[..., None]
save('silence.webp', np.array([255, 38, 128]) * (1 - hot) + np.array([255, 226, 238]) * hot, al, 84)
