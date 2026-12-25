# Reborn is drawn here, not from the kit: a thick rim of light with veins that run into the portrait. (Windfury is drawn live: classic/stage/wind.js)
#   python3 tools/make_state_rings.py OUT_DIR      (new look = new file name: tools/media_lock.mjs)
import sys, math, numpy as np, cv2
from PIL import Image
out = sys.argv[1]; rng = np.random.default_rng(11)
def save(rgb, a, name, size, q=90):
    pm = cv2.resize(np.dstack([rgb * a[..., None], a * 255]).astype(np.float32), size, interpolation=cv2.INTER_AREA); m = np.maximum(pm[..., 3:] / 255, 1e-3)
    Image.fromarray(np.dstack([pm[..., :3] / m, pm[..., 3:]]).clip(0, 255).astype(np.uint8)).save(f'{out}/{name}', quality=q, method=6)
# ---- Reborn: 288 x 336 units, centred on 144,168
S = 4; W, H = 288, 336; yy, xx = np.mgrid[0:H * S, 0:W * S].astype(np.float32); X, Y = xx / S - 144, yy / S - 168
def ell(a, b): f = np.sqrt((X / a) ** 2 + (Y / b) ** 2) + 1e-6; g = np.sqrt((X / a ** 2) ** 2 + (Y / b ** 2) ** 2) / f + 1e-6; return (f - 1) / g
D = ell(93, 129); th = np.arctan2(Y / 129, X / 93)
wob = 1.6 * np.sin(th * 5 + .6) + 1.1 * np.sin(th * 9 + 2)                      # the band is alive, not a hoop
half = 13.5 + wob; band = np.clip((half - np.abs(D)) / 4.5, 0, 1); band = band * band * (3 - 2 * band)
glow = .62 * np.exp(-np.clip(D - half, 0, None) / 6.5) * (D > 0) + .72 * np.exp(-np.clip(-D - half, 0, None) / 9) * (D <= 0)
veins = np.zeros((H * S, W * S), np.float32); core = veins.copy()
def pt(t, r): return np.array([144 + 93 * r * math.cos(t), 168 + 129 * r * math.sin(t)])
def jag(p, q, w0, w1, n=5, amp=6.):
    v = q - p; nn = np.array([-v[1], v[0]]); nn = nn / (np.linalg.norm(nn) + 1e-6); P = [p + v * (i / n) + nn * (rng.uniform(-amp, amp) if 0 < i < n else 0) for i in range(n + 1)]
    for i in range(n):
        w = w0 + (w1 - w0) * (i + .5) / n
        for im, k in ((veins, 1.), (core, .42)): cv2.line(im, tuple((P[i] * S * 16).astype(int)), tuple((P[i + 1] * S * 16).astype(int)), 1., max(1, round(w * k * S)), cv2.LINE_AA, 4)
n = 7; at = [2 * math.pi * i / n + rng.uniform(-.22, .22) - .5 for i in range(n)]; knot = [pt(t + rng.uniform(-.2, .2), rng.uniform(.36, .56)) for t in at]
for i in range(n):
    jag(pt(at[i], 1.0), knot[i], 6.8, 1.9, 4, 5)                                  # from the rim inwards
    if i not in (2, 5): jag(knot[i], knot[(i + 1) % n], 1.9, 1.5, 4, 5)            # a broken web round the heart
    jag(knot[i] + (pt(at[i], .93) - knot[i]) * .5, pt(at[i] + rng.choice([-1, 1]) * .34, rng.uniform(.6, .72)), 2., .9, 3, 4)
jag(knot[1], pt(at[4], .2), 1.5, .8, 4, 5); jag(knot[5], pt(at[0], .12), 1.5, .8, 4, 5)
vg = cv2.GaussianBlur(veins, (0, 0), 3.2 * S / 2); vb = cv2.GaussianBlur(veins, (0, 0), 1.1)
tint = np.where(D < 0, .16 + .30 * np.exp(D / 30), 0)
a = np.clip(np.maximum.reduce([band * .97, glow * .9, vb * .95, np.clip(vg * 1.1, 0, .75), tint]), 0, 1)
hot = np.clip(np.maximum(np.exp(-((D + 1.5) / 4.2) ** 2) * band * .85, cv2.GaussianBlur(core, (0, 0), 1.) * .95), 0, 1)[..., None]
c = np.array([10, 150, 226]) * np.ones((H * S, W * S, 1)); lum = np.clip(np.maximum(band, vb), 0, 1)[..., None]; c = c + (np.array([26, 232, 255]) - c) * lum; c = c + (np.array([226, 255, 255]) - c) * hot
save(c, a, 'reborn_veins.webp', (432, 504))
