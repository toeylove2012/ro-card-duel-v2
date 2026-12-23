#!/usr/bin/env python3
"""Upscale small painted art for full-screen use (result screen, cut-ins, the Titan film).

    python3 tools/upscale_art.py in.webp out.webp [width]      default: 3x the source, 1536 at most
    python3 tools/upscale_art.py --all                         every file in the manifest's "HD" list, again

Self-example upscaling (Freedman & Fattal 2011): the picture grows in small steps, and each step borrows the missing fine detail
from the same picture one step smaller, where the same edge is still sharp. Shrunk again it must still equal the source. A trace
of grain at the end keeps large smooth areas from looking out of focus. It cannot invent detail: real high-resolution art is always
better. Needs opencv-python, numpy and gcc (tools/self_example.c)."""
import ctypes, json, pathlib, subprocess, sys, tempfile
import cv2
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
SO = pathlib.Path(tempfile.gettempdir()) / 'self_example.so'
subprocess.run(['gcc', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-shared', '-fPIC', str(ROOT / 'tools/self_example.c'), '-o', str(SO), '-lm'], check=True)
LIB, F = ctypes.CDLL(str(SO)), ctypes.POINTER(ctypes.c_float)
ptr = lambda a: a.ctypes.data_as(F)


def upscale(src, width, ratio=1.25, search=3, patch=2):
    im = cv2.fastNlMeansDenoisingColored(src, None, 1.6, 4, 5, 15).astype(np.float32) / 255  # compression blocks would be sharpened too
    first = im.copy(); h0, w0 = im.shape[:2]
    while width / im.shape[1] > 1.02:
        h, w = im.shape[:2]; r = min(ratio, width / w); w1, h1 = round(w * r), round(h * r)
        low = cv2.resize(cv2.resize(im, (round(w / r), round(h / r)), interpolation=cv2.INTER_AREA), (w, h), interpolation=cv2.INTER_CUBIC)
        high, big = np.ascontiguousarray(im - low), cv2.resize(im, (w1, h1), interpolation=cv2.INTER_CUBIC); out = np.empty_like(big)
        LIB.step(ptr(big), w1, h1, ptr(np.ascontiguousarray(low)), ptr(high), w, h, search, patch, ptr(out))
        for _ in range(2):  # keep faith with the source
            out += 0.7 * cv2.resize(first - cv2.resize(out, (w0, h0), interpolation=cv2.INTER_AREA), (w1, h1), interpolation=cv2.INTER_CUBIC)
        im = np.clip(out, 0, 1).astype(np.float32)
    return im


def finish(im, grain=0.008):
    im = im + 0.45 * (im - cv2.GaussianBlur(im, (0, 0), 1.1)); g = np.random.default_rng(3).normal(0, 1, im.shape[:2]).astype(np.float32)
    g = cv2.GaussianBlur(g - cv2.GaussianBlur(g, (0, 0), 1.6), (0, 0), 0.55); g /= g.std(); y = im.mean(2)
    return (np.clip(im + (grain * g * (0.45 + 1.1 * np.sqrt(np.clip(y * (1 - y) * 4, 0, 1))))[..., None], 0, 1) * 255 + 0.5).astype(np.uint8)


def convert(src, out, width=None):
    im = cv2.imread(str(src), cv2.IMREAD_COLOR); w = width or min(1536, im.shape[1] * 3)
    pathlib.Path(out).parent.mkdir(exist_ok=True); cv2.imwrite(str(out), finish(upscale(im, w)), [cv2.IMWRITE_WEBP_QUALITY, 70]); print(pathlib.Path(out).name, im.shape[1], '->', w)


if __name__ == '__main__':
    if sys.argv[1] == '--all':
        pub, names = ROOT / 'apps/web-client/public/assets', json.loads((ROOT / 'packages/shared-data/src/assets-manifest.json').read_text())['HD']
        for n in names:
            src = next(f for f in pub.rglob(n) if f.parent.name not in ('hd', 'motion')); convert(src, src.parent / 'hd' / n, 1920 if n.startswith('card_art_samurai') else None)
    else:
        convert(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else None)
