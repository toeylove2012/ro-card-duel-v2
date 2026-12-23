#!/usr/bin/env python3
"""Upscale small painted art three times for full-screen use (result screen, cut-ins, films).

    python3 tools/upscale_art.py in.webp out.webp                 one picture
    python3 tools/upscale_art.py --all                            every file in the manifest's "HD" list, again (not "HD_NATIVE")
    python3 tools/upscale_art.py --native original.png name.webp  a real large original: becomes hd/name.webp and the small file

A small network (upscale_weights.npz, made by train_upscale.py from the game's own art) looks at 9 x 9 pixels and predicts what bicubic
scaling lost, averaged over the 8 turns and flips. Measured against the real 1536 px Acolyte, as the PC Victory screen draws it:
SSIM 0.93, bicubic 0.91, the self-example method before it 0.81 (it broke edges into teeth). It cannot invent detail: a real original
is always better, so files named in "HD_NATIVE" are never overwritten. Needs opencv-python and numpy."""
import json, pathlib, sys
import cv2
import numpy as np
from numpy.lib.stride_tricks import sliding_window_view

ROOT = pathlib.Path(__file__).resolve().parent.parent
PUB, MAN = ROOT / 'apps/web-client/public/assets', ROOT / 'packages/shared-data/src/assets-manifest.json'
R, S = 4, 3


def net(y, w):
    h, n = y.shape; P = sliding_window_view(np.pad(y, R, mode='reflect'), (2 * R + 1, 2 * R + 1)); out = np.empty((h, n, S * S), np.float32)
    for r in range(0, h, 64):
        g = P[r:r + 64].reshape(-1, (2 * R + 1) ** 2) - y[r:r + 64].reshape(-1, 1); k = np.abs(g).max(1, keepdims=True) + .03; a = g / k
        for l in range(3): a = a @ w[l] + w[3 + l]; a = np.where(a > 0, a, .1 * a) if l < 2 else a
        out[r:r + 64] = (a * k).reshape(-1, n, S * S)
    return out.reshape(h, n, S, S).transpose(0, 2, 1, 3).reshape(h * S, n * S)


def upscale(im, w):  # BGR uint8 -> BGR float 0..1, three times as large
    c = cv2.cvtColor(im, cv2.COLOR_BGR2YCrCb).astype(np.float32) / 255; big = cv2.resize(c, None, fx=S, fy=S, interpolation=cv2.INTER_CUBIC); y, add = c[..., 0], 0
    for a in range(8):
        q = np.rot90(y, a % 4); q = q[:, ::-1] if a > 3 else q; o = net(np.ascontiguousarray(q), w); o = o[:, ::-1] if a > 3 else o; add = add + np.rot90(o, -(a % 4))
    big[..., 0] += add / 8; out = cv2.cvtColor(np.clip(big, 0, 1), cv2.COLOR_YCrCb2BGR); return out + .35 * (out - cv2.GaussianBlur(out, (0, 0), 1.3))


def convert(src, out):
    f = np.load(ROOT / 'tools/upscale_weights.npz'); w = [f[k].astype(np.float32) for k in f.files]; im = cv2.imread(str(src), cv2.IMREAD_COLOR)
    big = (np.clip(upscale(im, w), 0, 1) * 255 + .5).astype(np.uint8); pathlib.Path(out).parent.mkdir(exist_ok=True); cv2.imwrite(str(out), big, [cv2.IMWRITE_WEBP_QUALITY, 80]); print(pathlib.Path(out).name, im.shape[1], '->', big.shape[1])


if __name__ == '__main__':
    small = lambda n: next(f for f in PUB.rglob(n) if f.parent.name not in ('hd', 'motion'))
    if sys.argv[1] == '--all':
        man = json.loads(MAN.read_text())
        for n in man['HD']:
            if n not in man['HD_NATIVE']: src = small(n); convert(src, src.parent / 'hd' / n)
    elif sys.argv[1] == '--native':
        im, dst = cv2.imread(sys.argv[2], cv2.IMREAD_COLOR), small(sys.argv[3]); h, n = cv2.imread(str(dst)).shape[:2]; assert abs(im.shape[1] / im.shape[0] - n / h) < .01, 'another shape than the small file'
        big = im if im.shape[1] <= 1536 else cv2.resize(im, (1536, round(1536 * h / n)), interpolation=cv2.INTER_AREA); (dst.parent / 'hd').mkdir(exist_ok=True)
        cv2.imwrite(str(dst.parent / 'hd' / dst.name), big, [cv2.IMWRITE_WEBP_QUALITY, 88]); cv2.imwrite(str(dst), cv2.resize(im, (n, h), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 88])
        text = MAN.read_text(); print('done; HD_NATIVE', 'has it' if f'"{dst.name}"' in text.split('"HD_NATIVE"')[1].split(']')[0] else 'MUST get this name in assets-manifest.json')
    else:
        convert(sys.argv[1], sys.argv[2])
