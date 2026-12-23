#!/usr/bin/env python3
"""PC boards: python3 tools/make_pc_boards.py   (board_X.webp -> board_X_pc.webp)

On large screens the hand stands at the bottom centre, as in Hearthstone, so your Hero and the arch it stands in sit higher there.
The painting is bent for that, not cut: columns around the arch move up by 84 of 900 units, the outer sides by 28 at most, everything
between slides smoothly. The row map of a column is a monotone curve through the knots below (row on screen : row in the painting)."""
import pathlib
import cv2
import numpy as np
from scipy.interpolate import PchipInterpolator

A = pathlib.Path(__file__).resolve().parent.parent / 'apps/web-client/public/assets'
SIDE, MID = [(0, 0), (250, 250), (430, 458), (612, 640), (900, 900)], [(0, 0), (250, 250), (430, 458), (556, 640), (766, 850), (900, 899)]
for name in ('prontera', 'endless_tower', 'lugunica'):
    im = cv2.imread(str(A / f'board_{name}.webp')); h, w = im.shape[:2]; k = h / 900; y = np.arange(h) / k
    side, mid = (PchipInterpolator(*zip(*n))(y) * k for n in (SIDE, MID))
    d = np.abs(np.arange(w) / k - w / k / 2); t = np.clip((620 - d) / (620 - 330), 0, 1); t = t * t * (3 - 2 * t)  # 1 around the arch, 0 at the sides
    rows = (side[:, None] * (1 - t) + mid[:, None] * t).astype(np.float32); cols = np.tile(np.arange(w, dtype=np.float32), (h, 1))
    out = cv2.remap(im, cols, rows, cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE)
    cv2.imwrite(str(A / f'board_{name}_pc.webp'), out, [cv2.IMWRITE_WEBP_QUALITY, 88]); print(name, w, h)
