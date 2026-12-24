#!/usr/bin/env python3
"""The things that fly, bite and ram in classic/fx/moves.js: public/assets/vfx/vfx_moves_atlas.webp (4 x 4 cells, order = MV in gl.js).

    python3 tools/make_move_sheet.py

Six are cut out of our own card art (GrabCut inside a hand-set outline), the others are drawn here. Everything points to the right (+x).
"""
import pathlib
import cv2
import numpy as np

A = pathlib.Path(__file__).resolve().parent.parent / 'apps/web-client/public/assets'
C = 320; S = 4; rng = np.random.default_rng(3); cv2.setRNGSeed(3)
cells = []


def fit(rgba, pad=0.94, rot=0.0, flip=False):  # crop to the picture, turn it, centre it in its cell
    if flip: rgba = rgba[:, ::-1]
    if rot:
        h, w = rgba.shape[:2]; r = int(np.hypot(h, w)) + 4; big = np.zeros((r, r, 4), np.uint8); y, x = (r - h) // 2, (r - w) // 2; big[y:y + h, x:x + w] = rgba
        rgba = cv2.warpAffine(big, cv2.getRotationMatrix2D((r / 2, r / 2), rot, 1), (r, r), flags=cv2.INTER_CUBIC)
    ys, xs = np.where(rgba[..., 3] > 20); rgba = rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    k = C * pad / max(rgba.shape[:2]); f = rgba.astype(np.float32); f[..., :3] *= f[..., 3:] / 255
    f = cv2.resize(f, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC); f = np.clip(f, 0, 255); a = np.maximum(f[..., 3:], 1) / 255; f[..., :3] = np.clip(f[..., :3] / a, 0, 255)
    out = np.zeros((C, C, 4), np.uint8); h, w = f.shape[:2]; y, x = (C - h) // 2, (C - w) // 2; out[y:y + h, x:x + w] = f.astype(np.uint8); return out


def cut(path, poly, sure=None, soft=(), light=1.0, **o):  # poly: outline (0..1) around the thing; sure: lines that are certainly inside; soft: edges where the art ends
    m = cv2.imread(str(A / path)); k = 900 / m.shape[1]; m = cv2.resize(m, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC if k > 1 else cv2.INTER_AREA); h, w = m.shape[:2]
    P = lambda l: (np.array(l) * [w, h]).astype(np.int32)
    mask = np.zeros((h, w), np.uint8); cv2.fillPoly(mask, [P(poly)], cv2.GC_PR_FGD)
    for l in sure or []: cv2.polylines(mask, [P(l)], False, cv2.GC_FGD, 14)
    b, f = np.zeros((1, 65)), np.zeros((1, 65)); cv2.grabCut(m, mask, None, b, f, 7, cv2.GC_INIT_WITH_MASK)
    a = np.where((mask == 1) | (mask == 3), 255, 0).astype(np.uint8); n, lab, st, _ = cv2.connectedComponentsWithStats(a)
    a = np.where(np.isin(lab, [i for i in range(1, n) if st[i, 4] > 900]), 255, 0).astype(np.uint8); a = cv2.morphologyEx(a, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)); a = cv2.GaussianBlur(cv2.erode(a, np.ones((3, 3), np.uint8)), (0, 0), 1.3).astype(np.float32)
    X, Y = np.meshgrid(np.arange(w) / w, np.arange(h) / h)
    for s, r in soft: a *= np.clip({'l': X, 'r': 1 - X, 't': Y, 'b': 1 - Y}[s] / r, 0, 1)
    m = np.clip(m.astype(np.float32) * light, 0, 255); return fit(np.dstack([m, a]).astype(np.uint8), **o)


# ---------- drawn: flat shapes with a lit and a dark side, an outline and a little grain, like the painted ones ----------
class Pen:
    def __init__(s): s.n = C * S; s.im = np.zeros((s.n, s.n, 4), np.uint8)
    def P(s, l): return (np.array(l, float) * s.n).astype(np.int32)
    def poly(s, l, c, edge=None, w=5):
        q = [s.P(l)]; cv2.fillPoly(s.im, q, (*c[::-1], 255), cv2.LINE_AA)
        if edge: cv2.polylines(s.im, q, True, (*edge[::-1], 255), w, cv2.LINE_AA)
        return s
    def line(s, l, c, w): cv2.polylines(s.im, [s.P(l)], False, (*c[::-1], 255), int(w * s.n), cv2.LINE_AA); return s
    def dot(s, p, r, c, w=-1): cv2.circle(s.im, tuple(s.P([p])[0]), int(r * s.n), (*c[::-1], 255), w if w < 0 else int(w * s.n), cv2.LINE_AA); return s
    def done(s, glow=None, **o):
        im = s.im; g = cv2.resize(cv2.GaussianBlur(rng.normal(0, 1, (s.n // 8, s.n // 8)).astype(np.float32), (0, 0), 2), (s.n, s.n)); f = im.astype(np.float32); f[..., :3] *= (1 + 0.16 * g)[..., None]; im = np.clip(f, 0, 255).astype(np.uint8)
        im = cv2.resize(im, (C * 2, C * 2), interpolation=cv2.INTER_AREA)
        if glow:
            a = cv2.GaussianBlur(im[..., 3], (0, 0), 13).astype(np.float32) * 0.9; base = np.dstack([np.full_like(a, v) for v in glow[::-1]] + [a]); k = im[..., 3:].astype(np.float32) / 255; ao = im[..., 3:] + a[..., None] * (1 - k)
            rgb = (im[..., :3] * k * 255 + base[..., :3] * a[..., None] * (1 - k)) / np.maximum(ao, 1); im = np.dstack([np.clip(rgb, 0, 255), ao]).astype(np.uint8)
        return fit(im, **o)


def blade(pen, x0, x1, y, h, lit, dark, edge):  # a double-edged blade from x0 to its point at x1
    n = x1 - (x1 - x0) * 0.24; pen.poly([(x0, y - h), (n, y - h * 0.9), (x1, y), (x0, y)], lit); pen.poly([(x0, y), (x1, y), (n, y + h * 0.9), (x0, y + h)], dark)
    cv2.polylines(pen.im, [pen.P([(x0, y - h), (n, y - h * 0.9), (x1, y), (n, y + h * 0.9), (x0, y + h)])], True, (*edge[::-1], 255), 5, cv2.LINE_AA); pen.line([(x0, y), (x1 - 0.02, y)], (250, 252, 255), 0.004); return pen


def kunai():
    p = Pen(); p.poly([(.42, .5), (.62, .40), (.97, .5)], (205, 214, 228), (30, 26, 34)).poly([(.42, .5), (.62, .60), (.97, .5)], (96, 104, 124), (30, 26, 34)).line([(.2, .5), (.43, .5)], (60, 30, 34), .052)
    for x in np.arange(.22, .42, .035): p.line([(x, .476), (x + .02, .524)], (150, 46, 40), .012)
    return p.dot((.145, .5), .05, (118, 126, 146), .022).done()
def arrow():
    p = Pen(); p.line([(.16, .5), (.84, .5)], (150, 100, 52), .02).line([(.16, .494), (.84, .494)], (226, 176, 104), .006).poly([(.80, .5), (.84, .452), (.985, .5)], (255, 246, 206), (70, 46, 20), 4).poly([(.80, .5), (.84, .548), (.985, .5)], (214, 164, 80), (70, 46, 20), 4)
    for k in (-1, 1): p.poly([(.20, .5), (.12, .5 + .075 * k), (.02, .5 + .075 * k), (.10, .5)], (96, 214, 128) if k < 0 else (44, 140, 84), (18, 52, 34), 4)
    return p.done(glow=(255, 206, 96))
def spear():
    p = Pen(); p.line([(.02, .5), (.70, .5)], (92, 40, 40), .03).line([(.02, .491), (.70, .491)], (190, 92, 70), .008)
    for x in (.1, .3, .5): p.line([(x, .5), (x + .02, .5)], (232, 184, 84), .036)
    p.poly([(.66, .5), (.62, .43), (.72, .465)], (206, 150, 60), (60, 34, 14), 4).poly([(.66, .5), (.62, .57), (.72, .535)], (160, 104, 40), (60, 34, 14), 4); return blade(p, .70, .985, .5, .042, (232, 240, 250), (128, 142, 166), (34, 36, 48)).done(glow=(255, 150, 70))
def holysword():
    p = Pen(); blade(p, .30, .985, .5, .05, (255, 252, 232), (246, 214, 130), (170, 116, 36)); p.line([(.10, .5), (.28, .5)], (150, 90, 40), .032).poly([(.26, .5), (.24, .33), (.29, .30), (.325, .5), (.29, .70), (.24, .67)], (248, 206, 96), (112, 70, 20)).dot((.08, .5), .035, (250, 210, 110)).dot((.285, .5), .024, (120, 214, 255))
    return p.done(glow=(255, 226, 130))
def jaw():  # half of an iron trap: a bow of steel with teeth on its inner side (turned round for the other half)
    p = Pen(); t = np.linspace(np.pi * 1.02, np.pi * 1.98, 60); arc = lambda r: [(.5 + r * np.cos(a), .72 + r * .92 * np.sin(a)) for a in t]
    for a in np.linspace(np.pi * 1.08, np.pi * 1.92, 11): c, s = np.cos(a), np.sin(a) * .92; p.poly([(.5 + .40 * np.cos(a - .075), .72 + .40 * .92 * np.sin(a - .075)), (.5 + .27 * c, .72 + .27 * s), (.5 + .40 * np.cos(a + .075), .72 + .40 * .92 * np.sin(a + .075))], (214, 222, 232), (34, 36, 44), 4)
    p.line(arc(.43), (38, 40, 50), .075).line(arc(.43), (110, 118, 134), .054).line(arc(.445), (196, 204, 218), .012)
    for x in (.07, .93): p.dot((x, .72), .045, (70, 74, 88)).dot((x, .72), .02, (180, 188, 202))
    return p.done()
def vine():  # a thorned root that rears up from the left edge to a hooked point
    p = Pen(); u = np.linspace(0, 1, 90); x = .03 + .90 * u; y = .62 - .20 * np.sin(u * 2.6) + .10 * u ** 3 * 2.4; w = .075 * (1 - u) ** .75 + .008; up = [(a, b - c) for a, b, c in zip(x, y, w)]; dn = [(a, b + c) for a, b, c in zip(x, y, w)]
    for i in range(6, 84, 9): k = -1 if (i // 9) % 2 else 1; p.poly([(x[i - 3], y[i - 3] + k * w[i] * .8), (x[i] + .035, y[i] + k * (w[i] + .065 * (1 - u[i] * .5))), (x[i + 3], y[i + 3] + k * w[i] * .8)], (124, 112, 128), (18, 12, 24), 5)
    p.poly(up + dn[::-1], (62, 48, 74), (16, 10, 22), 8).poly(up + list(zip(x, y))[::-1], (98, 82, 112))
    for i in range(8, 80, 11): p.line([(x[i], y[i] + .012), (x[i] + .02, y[i] - .012), (x[i] + .035, y[i] + .010)], (110, 255, 170), .008)
    return p.done(glow=(60, 220, 130))
def fangs():  # an upper row of teeth, points down
    p = Pen(); t = np.linspace(np.pi * 1.04, np.pi * 1.96, 40); arc = [(.5 + .46 * np.cos(a), .62 + .34 * np.sin(a)) for a in t]
    for i, a in enumerate(np.linspace(np.pi * 1.10, np.pi * 1.90, 9)): L = (.12, .30, .15, .13, .12, .13, .15, .30, .12)[i]; c, y0 = .5 + .46 * np.cos(a), .62 + .34 * np.sin(a); p.poly([(c - .042, y0), (c + (.5 - c) * .14, y0 + L), (c + .042, y0)], (255, 252, 238), (60, 40, 40), 5).poly([(c, y0), (c + (.5 - c) * .14, y0 + L), (c + .042, y0)], (222, 206, 184))
    return p.line(arc, (70, 14, 24), .05).line(arc, (170, 48, 60), .028).done()
def note():
    p = Pen(); g, d = (255, 226, 140), (120, 70, 20)
    for c, k in ((d, .02), (g, 0)): p.line([(.34, .72), (.34, .24)], c, .045 + k).line([(.74, .64), (.74, .16)], c, .045 + k).line([(.34, .24), (.74, .16)], c, .10 + k).dot((.265, .72), .10 + k / 2, c).dot((.665, .64), .10 + k / 2, c)
    return p.done(glow=(200, 140, 255))
def feather():
    p = Pen(); u = np.linspace(0, 1, 50); w = .13 * np.sin(np.pi * np.clip(u * 1.05, 0, 1)) ** .7; x = .10 + .85 * u; y = .5 + .06 * np.sin(u * 3); p.poly([(a, b - c) for a, b, c in zip(x, y, w)] + list(zip(x, y))[::-1], (255, 255, 250), (206, 170, 96), 4).poly([(a, b + c) for a, b, c in zip(x, y, w)] + list(zip(x, y))[::-1], (240, 224, 184), (206, 170, 96), 4)
    return p.line([(.02, .5)] + list(zip(x[:46], y[:46])), (196, 150, 74), .012).done(glow=(255, 230, 150))
def scope():
    p = Pen(); r = (255, 74, 66)
    for q, w in ((.42, .018), (.27, .012)): p.dot((.5, .5), q, r, w)
    for a in range(4): c, s = np.cos(a * np.pi / 2), np.sin(a * np.pi / 2); p.line([(.5 + .12 * c, .5 + .12 * s), (.5 + .48 * c, .5 + .48 * s)], r, .014)
    for a in range(24): c, s = np.cos(a * np.pi / 12), np.sin(a * np.pi / 12); p.line([(.5 + .385 * c, .5 + .385 * s), (.5 + .42 * c, .5 + .42 * s)], r, .008)
    return p.dot((.5, .5), .018, (255, 230, 220)).done(glow=(255, 60, 50))
def tatami():  # one mat, seen straight on: woven straw between two bands of dark blue cloth
    W, H = 620, 400; f = np.zeros((H, W, 3), np.float32); x = np.arange(W); base = np.array([96, 176, 214], np.float32)
    f[:] = base * (0.92 + 0.10 * np.sin(x * 2 * np.pi / 9) + 0.05 * np.sin(x * 2 * np.pi / 62))[None, :, None]; f *= (1.10 - 0.28 * np.arange(H) / H)[:, None, None]
    f *= 1 + 0.10 * cv2.resize(rng.normal(0, 1, (H // 3, W // 40)).astype(np.float32), (W, H))[..., None]
    for y in (0, H - 58):
        f[y:y + 58] = np.array([96, 52, 30]); f[y + 6:y + 10] = f[y + 48:y + 52] = np.array([170, 118, 84])
        for c in range(24, W, 48): cv2.circle(f, (c, y + 29), 13, (178, 128, 92), 3, cv2.LINE_AA); cv2.circle(f, (c, y + 29), 4, (178, 128, 92), -1, cv2.LINE_AA)
    cv2.rectangle(f, (0, 0), (W - 1, H - 1), (22, 14, 10), 8); return fit(np.dstack([np.clip(f, 0, 255), np.full((H, W), 255)]).astype(np.uint8))


CELLS = [
    cut('card_art_condor_blitz.webp', [(0, 0), (.24, .01), (.42, .2), (.5, .4), (.56, .36), (.72, .2), (.93, .02), (.97, .08), (.9, .3), (.72, .42), (.66, .5), (.69, .6), (.66, .66), (.72, .78), (.66, .85), (.5, .87), (.42, .8), (.4, .68), (.24, .62), (.28, .5), (.1, .36), (0, .2)], [[(.08, .1), (.3, .32), (.45, .5), (.6, .52)], [(.55, .45), (.75, .28), (.9, .1)], [(.45, .6), (.47, .74)], [(.57, .62), (.62, .72)]], [('l', .05), ('t', .05)]),
    cut('sk/card_sk_nue.webp', [(0, 0), (.16, .02), (.36, .24), (.5, .3), (.62, .26), (.86, .02), (1, .02), (1, .3), (.84, .46), (.8, .62), (.82, .8), (.66, .74), (.64, .84), (.54, .84), (.5, .7), (.44, .78), (.34, .72), (.34, .56), (.2, .44), (0, .3)], [[(.1, .12), (.3, .32), (.44, .44), (.5, .6)], [(.55, .4), (.75, .24), (.94, .1)], [(.56, .66), (.58, .78)]], [('l', .06), ('t', .05), ('r', .06)], light=1.35),
    cut('card_art_sidewinder.webp', [(.36, .36), (.45, .36), (.52, .40), (.55, .31), (.60, .37), (.64, .41), (.68, .52), (.67, .6), (.62, .7), (.6, .8), (.53, .8), (.47, .7), (.43, .74), (.33, .86), (.2, .8), (.2, .66), (.34, .62), (.40, .5)], [[(.42, .46), (.55, .48), (.64, .5)], [(.52, .68), (.57, .77)], [(.38, .66), (.3, .76)]]),
    cut('card_art_cart_revolution.webp', [(.11, .30), (.2, .2), (.24, .11), (.34, .12), (.44, .14), (.5, .2), (.53, .24), (.52, .40), (.6, .48), (.58, .5), (.43, .48), (.34, .5), (.33, .62), (.27, .65), (.2, .6), (.18, .46), (.13, .4)], [[(.16, .34), (.48, .36)], [(.26, .18), (.42, .2)], [(.22, .46), (.28, .6)], [(.2, .3), (.48, .28)]]),
    tatami(),
    cut('card_art_throw_venom_knife.webp', [(.07, .515), (.13, .5), (.24, .52), (.34, .46), (.40, .44), (.46, .45), (.56, .43), (.58, .48), (.55, .52), (.47, .54), (.42, .57), (.35, .6), (.26, .61), (.15, .58)], [[(.1, .525), (.2, .555), (.36, .55)], [(.44, .5), (.55, .475)]], light=1.25, flip=True, rot=0),
    kunai(), arrow(), spear(), holysword(), jaw(), vine(), fangs(), note(), feather(), scope()]
sheet = np.vstack([np.hstack(CELLS[i:i + 4]) for i in range(0, 16, 4)]); out = A / 'vfx/vfx_moves_atlas.webp'; cv2.imwrite(str(out), sheet, [cv2.IMWRITE_WEBP_QUALITY, 88]); print(sheet.shape, out.stat().st_size // 1024, 'KB')
