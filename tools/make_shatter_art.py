#!/usr/bin/env python3
"""The broken props of the boards (public/assets/toys/wreck_<board>_<prop>.webp), made out of the painting itself: the square round a prop is
cracked into stones that slide apart, its fire goes out, dust lies over it, and it fades into the unbroken board at the edge.

    python3 tools/make_shatter_art.py        reads the boxes from src/classic/stage/wreck.js (PROPS), stage units: picture x = stage x + 250"""
import json, os, subprocess
import cv2, numpy as np
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); A = R + '/apps/web-client/public/assets/'
P = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', "import {PROPS} from './apps/web-client/src/classic/stage/wreck.js'; console.log(JSON.stringify(PROPS))"], cwd=R)); K = 2
for board, props in P.items():
    img = cv2.imread(f'{A}board_{board}_pc.webp'); H, W = img.shape[:2]
    for name, p in props.items():
        x, y, w = p['box']; x += 250; rng = np.random.default_rng(abs(hash_ := sum(map(ord, board + name)) * 7919) % 2**32); S = w * K
        pad = cv2.copyMakeBorder(img, w, w, w, w, cv2.BORDER_REFLECT_101)[y + w:y + 2 * w, x + w:x + 2 * w]; src = cv2.resize(pad, (S, S), interpolation=cv2.INTER_CUBIC)
        hsv = cv2.cvtColor(src, cv2.COLOR_BGR2HSV).astype(np.float32); glow = np.clip((hsv[..., 1] / 255 - .35) * 2, 0, 1) * np.clip((hsv[..., 2] / 255 - .6) * 3, 0, 1); hsv[..., 1] *= 1 - .75 * glow; hsv[..., 2] *= 1 - .55 * glow; src = cv2.cvtColor(np.clip(hsv, 0, 255).astype(np.uint8), cv2.COLOR_HSV2BGR)
        c = np.array([(p['x'] + 250 - x) * K, (p['y'] - y) * K], float); n = 34; a = rng.uniform(0, 2 * np.pi, n); r = np.sqrt(rng.uniform(0, 1, n)) * S * .47; pts = c + np.stack([np.cos(a) * r, np.sin(a) * r * .9], 1)
        yy, xx = np.mgrid[0:S, 0:S]; wob = cv2.GaussianBlur(rng.normal(0, 1, (S, S)).astype(np.float32), (0, 0), 7); wob *= 9 / (wob.std() * 3); d = np.stack([(xx + wob - q[0]) ** 2 + (yy + wob - q[1]) ** 2 for q in pts]); cell = d.argmin(0)
        base = cv2.GaussianBlur(src, (0, 0), 6).astype(np.float32) * .30 + np.array([14, 12, 14]); out = base.copy(); power = np.clip(1 - np.hypot(*(pts - c).T) / (S * .5), 0, 1)
        for i in np.argsort(power):
            m = (cell == i).astype(np.uint8) * 255; m = cv2.erode(m, np.ones((3, 3), np.uint8), iterations=2 + int(3 * power[i]))
            if m.sum() < 255 * 200: continue
            v = pts[i] - c; v = v / (np.hypot(*v) + 1e-6); go = v * (6 + 26 * power[i]) * K / 2 + [0, 7 * power[i] * K]; M = cv2.getRotationMatrix2D(tuple(map(float, pts[i])), float(rng.uniform(-22, 22) * power[i]), float(1 - .10 * power[i])); M[:, 2] += go
            q = cv2.warpAffine(src, M, (S, S), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101).astype(np.float32); mm = cv2.warpAffine(m, M, (S, S), flags=cv2.INTER_LINEAR); mm = cv2.GaussianBlur(mm, (0, 0), .9).astype(np.float32) / 255
            sh = cv2.GaussianBlur(np.roll(mm, (9, 6), (0, 1)), (0, 0), 6)[..., None] * .62; out = out * (1 - sh)
            lit = (np.clip(mm - np.roll(mm, (4, 3), (0, 1)), 0, 1) * 70 - np.clip(mm - np.roll(mm, (-5, -4), (0, 1)), 0, 1) * 90)[..., None]; out = out * (1 - mm[..., None]) + np.clip(q * float(rng.uniform(.74, .96)) + lit, 0, 255) * mm[..., None]
        for _ in range(26): # small stones
            a, r = rng.uniform(0, 2 * np.pi), rng.uniform(.05, .42) * S; o = c + [np.cos(a) * r, np.sin(a) * r]; z = rng.uniform(5, 13) * K / 2; poly = (o + np.stack([np.cos(t := np.sort(rng.uniform(0, 2 * np.pi, 6))), np.sin(t) * .8], 1) * z * rng.uniform(.7, 1.1, (6, 1))).astype(np.int32); col = src[int(np.clip(o[1], 0, S - 1)), int(np.clip(o[0], 0, S - 1))].astype(float) * .8 + 22
            cv2.fillPoly(out, [poly + 4], (12, 12, 14), cv2.LINE_AA); cv2.fillPoly(out, [poly], tuple(map(float, col)), cv2.LINE_AA)
        dist = np.hypot((xx - c[0]), (yy - c[1])) / (S * .5); out *= (.80 + .20 * np.clip(dist * 1.3, 0, 1))[..., None]; edge = np.minimum.reduce([xx, S - 1 - xx, yy + (S if y <= 0 else 0), S - 1 - yy + (S if y + w >= H else 0)]) / (S * .10); al = np.clip((1.02 - dist) / .24, 0, 1) * np.clip(edge, 0, 1)
        cv2.imwrite(f'{A}toys/wreck_{name}.webp', np.dstack([np.clip(out, 0, 255), al * 255]).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 86]); print(name, S)
