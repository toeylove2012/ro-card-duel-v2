#!/usr/bin/env python3
"""The landing a deck lies on (public/assets/ui/board/deck_rest_<board>.webp): four steps of the board's own stone, a brass tray with the stair in it on top.

    python3 tools/make_deck_rest.py        size on the stage: 176 x 172, drawn at 3 x"""
import os, sys
import cv2, numpy as np
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'apps/web-client/public/assets/'); K = 3; W, H = 176 * K, 172 * K
# where clean floor is on each board picture (x, y, side), how much it is lit, the colour of the tray's cloth (BGR)
SPEC = {'aldermere': ((640, 250, 150), 1.06, (96, 54, 30)), 'candlewick_court': ((560, 470, 150), 1.22, (92, 42, 48)), 'the_long_stair': ((640, 300, 150), 1.2, (78, 60, 22))}
def octo(cx, cy, w, h, c): return np.array([[cx - w / 2 + c, cy - h / 2], [cx + w / 2 - c, cy - h / 2], [cx + w / 2, cy - h / 2 + c], [cx + w / 2, cy + h / 2 - c], [cx + w / 2 - c, cy + h / 2], [cx - w / 2 + c, cy + h / 2], [cx - w / 2, cy + h / 2 - c], [cx - w / 2, cy - h / 2 + c]], float)
SH = 4
def mask(p): m = np.zeros((H, W), np.uint8); cv2.fillPoly(m, [np.round(p * 2**SH).astype(np.int32)], 255, cv2.LINE_AA, SH); return m.astype(np.float32)[..., None] / 255
def line(img, al, p, col, t, a=1.0, closed=True):
    m = np.zeros((H, W), np.uint8); cv2.polylines(m, [np.round(p * 2**SH).astype(np.int32)], closed, 255, t, cv2.LINE_AA, SH); m = m.astype(np.float32)[..., None] / 255 * a; img[:] = img * (1 - m) + np.array(col, float) * m; al[:] = np.maximum(al, m)
def brass(p, seed): # a brass plate: light from the top left, hammered
    yy, xx = np.mgrid[0:H, 0:W]; t = np.clip(((xx - p[:, 0].min()) / np.ptp(p[:, 0]) + (yy - p[:, 1].min()) / np.ptp(p[:, 1])) / 2, 0, 1); s = np.array([0, .2, .5, .72, 1]); c = np.array([[176, 238, 255], [92, 184, 232], [44, 116, 166], [78, 168, 216], [22, 72, 112]], float)
    g = np.dstack([np.interp(t, s, c[:, k]) for k in range(3)]); n = cv2.GaussianBlur(np.random.default_rng(seed).normal(0, 1, (H, W)), (0, 0), 5); return np.clip(g * (1 + (n / n.std() * .07)[..., None]), 0, 255)
for board, (q, lit, cloth) in SPEC.items():
    src = cv2.imread(f'{A}board_{board}_pc.webp'); x, y, s = q; patch = src[y:y + s, x:x + s]; g = cv2.GaussianBlur(patch, (0, 0), 1.2).astype(np.float32); tone = g.reshape(-1, 3).mean(0); g = tone + (g - tone) * .75; tex = np.clip(cv2.resize(g, (W, H), interpolation=cv2.INTER_CUBIC) * lit, 0, 255)
    img = np.zeros((H, W, 3), float); al = np.zeros((H, W, 1), float); cx = W / 2; cy = H / 2 - 4 * K
    shadow = cv2.GaussianBlur(np.roll(mask(octo(cx, cy + 6 * K, 166 * K, 148 * K, 26 * K))[..., 0], 4 * K, 0), (0, 0), 5 * K)[..., None] * .62; al = np.maximum(al, shadow)
    for i in range(4): # step by step upward: the riser (its front), then the tread
        w, h, c, up = (166 - i * 13) * K, (146 - i * 12) * K, (26 - i * 2.2) * K, i * 3.2 * K; top = octo(cx, cy + 4 * K - up, w, h, c); front = top + [0, 6.5 * K]
        m = mask(cv2.convexHull(np.vstack([top, front]).astype(np.float32))[:, 0].astype(float)); img = img * (1 - m) + tex * (.36 + .03 * i) * m; al = np.maximum(al, m)
        # joints of the riser
        for xq in np.linspace(cx - w / 2 + c, cx + w / 2 - c, 8): line(img, al, np.array([[xq, top[:, 1].max()], [xq, front[:, 1].max()]]), tone * .16, K, .8, False)
        m = mask(top); yy, xx = np.mgrid[0:H, 0:W]; sh = 1.10 - .22 * ((xx - cx) / W + (yy - cy) / H); img = img * (1 - m) + np.clip(np.roll(tex, 37 * i, 1) * (sh * (.86 + .05 * i))[..., None], 0, 255) * m
        line(img, al, top, tone * .16, 2 * K // 2 + 1, .85); e = top.copy(); line(img, al, (e - [cx, cy]) * .985 + [cx, cy] - [0, .3 * K], np.clip(tone * 1.5 + 30, 0, 255), K, .5)
        for a, b in ((0, 7), (2, 1), (4, 3), (6, 5)): # a cut across every corner: the stones of the step
            v = (top[a] + top[b]) / 2; line(img, al, np.array([v, v + ([cx, cy] - v) * .16]), tone * .2, K, .6, False)
    up = 3 * 3.2 * K; tray = octo(cx, cy + 4 * K - up, 116 * K, 100 * K, 15 * K); out = octo(cx, cy + 4 * K - up, 122 * K, 106 * K, 17 * K)
    d = cv2.GaussianBlur(mask(out + [0, 2 * K])[..., 0], (0, 0), 2 * K)[..., None] * .6; img *= 1 - d; m = mask(out); img = img * (1 - m) + brass(out, 5) * m; line(img, al, out, (6, 14, 28), K + 1, .95); line(img, al, (out - out.mean(0)) * .982 + out.mean(0), (190, 240, 255), K, .55)
    m = mask(tray); yy, xx = np.mgrid[0:H, 0:W]; c0 = tray.mean(0); r = np.hypot((xx - c0[0]) / (58 * K), (yy - c0[1]) / (50 * K)); n = cv2.GaussianBlur(np.random.default_rng(9).normal(0, 1, (H, W)), (0, 0), 3); vel = np.array(cloth, float) * (1.55 - .75 * np.clip(r, 0, 1.2) + n / n.std() * .05)[..., None]; img = img * (1 - m) + vel * m
    inner = cv2.GaussianBlur((1 - mask(tray))[..., 0], (0, 0), 3 * K)[..., None] * m; img = img * (1 - inner * .85); line(img, al, tray, (8, 18, 34), K + 1, .95)
    for k in range(6): # the stair in the cloth: what is left when the last card is gone
        w = (15 + k * 8) * K; h = 6.5 * K; x0 = c0[0] - 32 * K; y0 = c0[1] - 20 * K + k * h; b = np.array([[x0, y0], [x0 + w + 9 * K, y0], [x0 + w + 9 * K, y0 + h - K], [x0, y0 + h - K]]); mm = mask(b); img = img * (1 - mm * .8) + np.array([70, 164, 214]) * (1.12 - k * .07) * mm * .8
    for a in (0, 2, 4, 6): # studs
        v = (out[a] + out[a - 1]) / 2; v = v + (c0 - v) * .045; cv2.circle(img, tuple(int(t) for t in v), 3 * K, (10, 26, 46), -1, cv2.LINE_AA); cv2.circle(img, tuple(int(t) for t in v), int(2.2 * K), (120, 208, 246), -1, cv2.LINE_AA); cv2.circle(img, tuple(int(t - .7 * K) for t in v), K // 2 + 1, (232, 252, 255), -1, cv2.LINE_AA)
    os.makedirs(A + 'ui/board', exist_ok=True); cv2.imwrite(f'{A}ui/board/deck_rest_{board}.webp', np.dstack([np.clip(img, 0, 255), np.clip(al, 0, 1) * 255]).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 88]); print(board)
