#!/usr/bin/env python3
"""Upscale small painted art for full-screen use (cut-ins, the Titan film): python3 tools/upscale_art.py in.webp out.webp [scale]
Lanczos, then a coherence-enhancing shock filter (edges are pulled tight along their own direction, so lines stay lines), then
back-projection (shrunk again it must still equal the source), then a little local contrast. It cannot invent detail: real
high-resolution art is always better. Needs opencv-python and numpy."""
import sys
import cv2
import numpy as np


def shock(img, sigma, st_sigma, blend, it):
    h, w = img.shape[:2]
    for _ in range(it):
        g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        e = cv2.cornerEigenValsAndVecs(g, st_sigma, 3).reshape(h, w, 3, 2)
        x, y = e[:, :, 1, 0], e[:, :, 1, 1]                      # across the edge
        gxx, gxy, gyy = (cv2.Sobel(g, cv2.CV_32F, a, b, ksize=sigma) for a, b in ((2, 0), (1, 1), (0, 2)))
        m = (x * x * gxx + 2 * x * y * gxy + y * y * gyy) < 0
        ero, dil = cv2.erode(img, None), cv2.dilate(img, None)
        ero[m] = dil[m]
        img = (img * (1 - blend) + ero * blend).astype(np.uint8)
    return img


def upscale(src, k):
    h, w = src.shape[:2]
    clean = cv2.fastNlMeansDenoisingColored(src, None, 2.2, 6, 5, 15)     # compression blocks would be sharpened too
    ss = k + 1                                                            # work larger than needed, shrink at the end: smooth, unstepped edges
    big = cv2.resize(clean, (w * ss, h * ss), interpolation=cv2.INTER_CUBIC)
    out = shock(big, 7, 11, 0.4, 5)
    f = cv2.addWeighted(cv2.GaussianBlur(out, (0, 0), 0.9), 0.8, big, 0.2, 0).astype(np.float32)
    for _ in range(2):  # keep faith with the source
        d = clean.astype(np.float32) - cv2.resize(f, (w, h), interpolation=cv2.INTER_AREA)
        f += 0.6 * cv2.resize(d, (w * ss, h * ss), interpolation=cv2.INTER_CUBIC)
    f = cv2.resize(f, (w * k, h * k), interpolation=cv2.INTER_AREA)
    f += 0.5 * (f - cv2.GaussianBlur(f, (0, 0), 1.6))
    y = cv2.cvtColor(np.clip(f, 0, 255).astype(np.uint8), cv2.COLOR_BGR2YCrCb)
    c = cv2.cvtColor(cv2.resize(src, (w * k, h * k), interpolation=cv2.INTER_CUBIC), cv2.COLOR_BGR2YCrCb)
    c[:, :, 0] = y[:, :, 0]                                               # colour comes from the source untouched
    return cv2.cvtColor(c, cv2.COLOR_YCrCb2BGR)


if __name__ == '__main__':
    im = cv2.imread(sys.argv[1], cv2.IMREAD_COLOR)
    cv2.imwrite(sys.argv[2], upscale(im, int(sys.argv[3]) if len(sys.argv) > 3 else 3), [cv2.IMWRITE_WEBP_QUALITY, 82])
