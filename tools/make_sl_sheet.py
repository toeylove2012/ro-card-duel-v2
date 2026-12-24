#!/usr/bin/env python3
"""Bakes the Shadow Monarch's painted effects into one sheet: assets/vfx/vfx_sl_atlas.webp (4 x 5 cells of 384 px, order = SL in gl.js).

    python3 tools/make_sl_sheet.py <folder with vfx_sl_*.webp>

One texture instead of nineteen: phones have few texture units. The film loads its two pictures (arise, monarchs_domain) on its own, full size.
"""
import pathlib, sys
import cv2, numpy as np
ORDER = 'arise daily_quest kasaka_fang shadow_infantry stealth shadow_exchange vital_strike knight_killer tank iron mutilate rulers_authority tusk igris kaisel beru kamish_wrath bellion monarchs_domain'.split()
C = 384; src = pathlib.Path(sys.argv[1]); out = pathlib.Path(__file__).resolve().parent.parent / 'apps/web-client/public/assets/vfx/vfx_sl_atlas.webp'; cells = []
for n in ORDER:
    m = cv2.imread(str(src / f'vfx_sl_{n}.webp'), cv2.IMREAD_UNCHANGED).astype(np.float32); a = m[..., 3:] / 255; m[..., :3] *= a; m = cv2.resize(m, (C, C), interpolation=cv2.INTER_AREA); a = np.maximum(m[..., 3:], 1) / 255; m[..., :3] = np.clip(m[..., :3] / a, 0, 255); cells.append(m.astype(np.uint8))
cells += [np.zeros((C, C, 4), np.uint8)] * (20 - len(cells)); sheet = np.vstack([np.hstack(cells[i:i + 4]) for i in range(0, 20, 4)]); cv2.imwrite(str(out), sheet, [cv2.IMWRITE_WEBP_QUALITY, 86]); print(sheet.shape, out.stat().st_size // 1024, 'KB')
