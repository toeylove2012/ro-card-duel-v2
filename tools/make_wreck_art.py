#!/usr/bin/env python3
"""Cuts the breakable props of the Prontera board.   python3 tools/make_wreck_art.py <lantern.jpg> <fountain.jpg> <poring.jpg>
lantern: on magenta, same frame as toys/toy_lantern · fountain: the board's own corner (380 x 380 at 1204,0 on the stage), repainted · poring and hammer: on green"""
import sys
from pathlib import Path
import cv2, numpy as np
A = Path(__file__).resolve().parents[1] / 'apps/web-client/public/assets'; T = A / 'toys'
def save(n, bgr, a, q=88): im = np.dstack([np.clip(bgr, 0, 255), np.clip(a, 0, 1) * 255]).round().astype(np.uint8); cv2.imwrite(str(T / n), im, [cv2.IMWRITE_WEBP_QUALITY, q]); print(n, im.shape, (T / n).stat().st_size)
def key(path, kind):  # how much of the backdrop is in each pixel, and that part taken out again (glass and smoke stay see-through)
    f = cv2.imread(path).astype(np.float32); b, g, r = f[..., 0], f[..., 1], f[..., 2]
    if kind == 'magenta': spill = np.minimum(r, b) - g; back = np.array([255, 0, 255], np.float32)
    else: spill = g - np.maximum(r, b); back = np.array([0, 255, 0], np.float32)
    k = np.clip((spill - 14) / (232 - 14), 0, 1); a = 1 - k; c = (f - back * k[..., None]) / np.maximum(a, .06)[..., None]
    if kind == 'magenta': m = np.minimum(c[..., 0], c[..., 2]) - c[..., 1]; m = np.clip(m, 0, None); c[..., 0] -= m * .9; c[..., 2] -= m * .9
    else: c[..., 1] = np.minimum(c[..., 1], np.maximum(c[..., 0], c[..., 2]))
    a[a < .05] = 0; return np.clip(c, 0, 255), a
def small(c, a, w, h): p = cv2.resize(np.dstack([c * a[..., None], a]), (w, h), interpolation=cv2.INTER_AREA); return p[..., :3] / np.maximum(p[..., 3:], 1e-3), p[..., 3]
lan, fou, por = sys.argv[1:4]
c, a = small(*key(lan, 'magenta'), 512, 512); save('toy_lantern_broken.webp', c, a)
S = 760; ref = cv2.resize(cv2.imread(str(A / 'board_prontera_pc.webp'))[0:380, 1454:1834], (S, S), interpolation=cv2.INTER_CUBIC); n = cv2.resize(cv2.imread(fou), (S, S), interpolation=cv2.INTER_AREA)
d = cv2.GaussianBlur(np.abs(n.astype(int) - ref).max(2).astype(np.uint8), (0, 0), 3); m = (d > 42).astype(np.uint8); m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(2, (61, 61)))
num, lab, st, _ = cv2.connectedComponentsWithStats(m); keep = np.zeros_like(m); big = 1 + st[1:, 4].argmax(); cx, cy = st[big, 0] + st[big, 2] / 2, st[big, 1] + st[big, 3] / 2
for i in range(1, num):
    if i == big or (st[i, 4] > 60 and abs(st[i, 0] + st[i, 2] / 2 - cx) < 330 and st[i, 1] < 520 and st[i, 1] > 40): keep[lab == i] = 1
keep = cv2.dilate(keep, cv2.getStructuringElement(2, (15, 15))); al = cv2.GaussianBlur(keep.astype(np.float32), (0, 0), 5); save('wreck_fountain.webp', n.astype(np.float32), al, 86)
c, a = key(por, 'green'); num, lab, st, _ = cv2.connectedComponentsWithStats((a > .3).astype(np.uint8)); order = sorted(range(1, num), key=lambda i: -st[i, 4])[:2]; order.sort(key=lambda i: st[i, 0])
for name, i, h in (('crew_poring.webp', order[0], 300), ('crew_hammer.webp', order[1], 220)):
    x, y, w, hh = st[i, 0] - 8, st[i, 1] - 8, st[i, 2] + 16, st[i, 3] + 16; s = h / hh; save(name, *small(c[y:y + hh, x:x + w], a[y:y + hh, x:x + w], round(w * s), h))
