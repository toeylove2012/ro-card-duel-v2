# The war hammer of the Forge (apps/web-client/src/classic/stage/forgeSmash.js), painted by numbers: hot iron with cracks of light. Our own drawing.
#   python3 tools/make_forge_hammer.py out.webp
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
S, A = 840, 3; rng = np.random.default_rng(7)                      # picture size, antialiasing
def poly(pts):
    im = Image.new('L', (S * A, S * A), 0); ImageDraw.Draw(im).polygon([(x * 2 * A, y * 2 * A) for x, y in pts], fill=255); return np.asarray(im.resize((S, S), Image.LANCZOS)).astype(float) / 255
blur = lambda a, r: np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))).astype(float) / 255
def noise(n):                                                       # smooth noise, n cells across
    return np.asarray(Image.fromarray((rng.random((n, n)) * 255).astype('uint8')).resize((S, S), Image.BICUBIC)).astype(float) / 255
fbm = lambda n: (noise(n) * .5 + noise(n * 2) * .28 + noise(n * 4) * .14 + noise(n * 9) * .08)
def rot(pts, d, c):
    a = np.radians(d); return [(c[0] + (x - c[0]) * np.cos(a) - (y - c[1]) * np.sin(a), c[1] + (x - c[0]) * np.sin(a) + (y - c[1]) * np.cos(a)) for x, y in pts]
yy, xx = np.mgrid[0:S, 0:S] / 2.0; out = np.zeros((S, S, 3)); alpha = np.zeros((S, S))
def lay(col, m):
    global out, alpha; out = out * (1 - m[..., None]) + col * m[..., None]; alpha = alpha + (1 - alpha) * m
ramp = lambda t, stops: np.stack([np.interp(t, [s[0] for s in stops], [s[1][k] / 255 for s in stops]) for k in range(3)], -1)
IRON = [(0, (24, 8, 6)), (.22, (74, 18, 8)), (.42, (160, 38, 8)), (.62, (236, 96, 14)), (.8, (255, 176, 46)), (1, (255, 246, 200))]
WOOD = [(0, (22, 11, 6)), (.4, (74, 38, 18)), (.75, (132, 76, 36)), (1, (206, 142, 78))]; GOLD = [(0, (60, 28, 8)), (.45, (170, 104, 30)), (.75, (242, 190, 84)), (1, (255, 246, 196))]
outline = np.array([14, 5, 3]) / 255
# ---- handle, along a line turned by 38 degrees round (150,150)
c, ang = (150, 150), 38; ca, sa = np.cos(np.radians(ang)), np.sin(np.radians(ang)); u, v = c[0] + (xx - c[0]) * ca + (yy - c[1]) * sa, c[1] - (xx - c[0]) * sa + (yy - c[1]) * ca
def bar(x0, x1, h, stops, grain, wrap=0):
    m = poly(rot([(x0, 150 - h), (x1, 150 - h), (x1, 150 + h), (x0, 150 + h)], ang, c)); o = poly(rot([(x0 - 2.5, 147.5 - h), (x1 + 2.5, 147.5 - h), (x1 + 2.5, 152.5 + h), (x0 - 2.5, 152.5 + h)], ang, c)); q = (v - 150) / h
    t = .86 - .95 * np.abs(q + .35) ** 1.35 + grain * (fbm(14) - .5) + (.16 * np.sin((u + v * .9) / 3.4) if wrap else 0); lay(np.broadcast_to(outline, out.shape), o); lay(ramp(np.clip(t, 0, 1), stops), m)
bar(190, 408, 18, WOOD, .5); bar(238, 300, 20, [(0, (30, 8, 8)), (.5, (104, 24, 22)), (1, (190, 70, 50))], .3, 1)
for x0, x1, h in [(222, 238, 24), (300, 312, 24), (386, 410, 29)]: bar(x0, x1, h, GOLD, .25)
# ---- head: three planes of glowing iron, turned by -6 degrees
c2 = (140, 150); F = rot([(34, 80), (204, 80), (213, 222), (190, 237), (54, 237), (26, 221)], -6, c2); T = rot([(34, 80), (62, 44), (229, 44), (204, 80)], -6, c2); R = rot([(204, 80), (229, 44), (240, 170), (213, 222)], -6, c2)
o = np.maximum.reduce([poly(p) for p in (F, T, R)]); lay(np.broadcast_to(outline, out.shape), np.clip(blur(o, 5) * 5 - .4, 0, 1))
ridge = lambda n, w: np.clip(1 - np.abs(fbm(n) - .5) / w, 0, 1); crack = np.clip(ridge(5, .016) + .7 * ridge(9, .011), 0, 1); heat = fbm(6)
for P, base, tilt in [(R, .20, .10), (T, .74, .25), (F, .40, .34)]:
    m = poly(P); inner = blur(m, 7); edge = np.clip(1 - (inner - .5) * 2.1, 0, 1) * m; t = base + .52 * (heat - .5) * 1.5 + tilt * (.5 - (yy - 60) / 190) + .20 * (fbm(40) - .5)
    ck = crack * (1 if P is not T else .5); t = np.clip(t + edge * (.30 if P is not R else .12), 0, .93); col = ramp(t, IRON); g = blur(ck, 5); col = np.clip(col + g[..., None] * np.array([1, .42, .08]) * .75, 0, 1); col = col * (1 - ck[..., None]) + np.array([1, .95, .72]) * ck[..., None]; lay(col, m)
# ---- a ring and a four-pointed star, beaten into the front, full of light
cx, cy = rot([(120, 158)], -6, c2)[0]; dx, dy = xx - cx, yy - cy; d = np.hypot(dx, dy); an = np.arctan2(dy, dx) + np.radians(6); star = 40 / (np.abs(np.cos(an)) ** .62 + np.abs(np.sin(an)) ** .62) ** 1.9 * 1.55
soft = lambda q, w=1.1: np.clip(.5 - q / w, 0, 1); mark = np.maximum(soft(np.abs(d - 50) - 3.2), soft(d - star)); front = poly(F); rim = np.clip(blur(np.roll(mark, (5, 4), (0, 1)), 2) - mark, 0, 1)
out = np.clip(out - (rim * front)[..., None] * .55 + (blur(mark, 11) * front)[..., None] * np.array([1, .45, .1]) * .6, 0, 1); lay(np.broadcast_to(np.array([1, .96, .78]), out.shape), mark * front * .96)
lit = blur(front, 3); hl = np.clip(lit - np.roll(lit, (7, 7), (0, 1)), 0, 1) * front; out = np.clip(out + hl[..., None] * np.array([1, .8, .45]) * .5, 0, 1)
Image.fromarray((np.dstack([out, np.clip(alpha, 0, 1)]) * 255).round().astype('uint8')).resize((560, 560), Image.LANCZOS).save(sys.argv[1], quality=90, method=6)
