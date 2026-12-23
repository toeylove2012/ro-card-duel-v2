# Bakes the painted card frames: one per class from the blank frame (assets supplied by the owner). Usage: bake_frames.py <kit/frames dir> <out dir>
import sys, numpy as np
from PIL import Image
src, out = sys.argv[1:3]
CLASS = {'swordsman':(236,58,40),'magician':(70,132,255),'archer':(72,214,110),'acolyte':(255,236,176),'thief':(176,226,54),'merchant':(255,158,44),'novice':(255,128,206),
         'taekwon':(255,104,34),'ninja':(120,136,255),'gunslinger':(222,140,84),'returner':(164,96,255),'limitless':(92,214,255),'curseking':(214,16,62),'neutral':(206,214,226)}
im = np.asarray(Image.open(f'{src}/frame_normal.webp').convert('RGBA')).astype(np.float32); rgb, a = im[..., :3], im[..., 3:]
R, G, B = rgb[..., 0], rgb[..., 1], rgb[..., 2]; lum = (R * .3 + G * .59 + B * .11)
vein = np.clip((R - G - 52) / 80, 0, 1) * np.clip((R - 70) / 60, 0, 1)            # the glowing cracks
sat = rgb.max(-1) - rgb.min(-1); stone = np.clip((36 - sat) / 18, 0, 1) * np.clip((118 - lum) / 40, 0, 1) * (1 - vein)  # the dark stone, not the gold, ribbon or parchment
Y = np.arange(im.shape[0])[:, None] / im.shape[0]; X = np.arange(im.shape[1])[None, :] / im.shape[1]
stone *= 1 - ((Y > .665) & (Y < .955) & (X > .13) & (X < .87))                    # leave the text box alone
core = np.clip((R - 175) / 70, 0, 1) * vein
for k, c in CLASS.items():
    c = np.array(c, np.float32); hi = c + (255 - c) * .55; glow = np.clip(R / 235, 0, 1.1)[..., None]
    v = (c * (1 - core[..., None]) + hi * core[..., None]) * glow
    s = (c / max(c) * (lum[..., None] * (3.0 if k == 'acolyte' else 1.75) + 10)) * .62 + rgb * .38
    o = rgb * (1 - vein - stone)[..., None] + v * vein[..., None] + s * stone[..., None]
    Image.fromarray(np.concatenate([np.clip(o, 0, 255), a], -1).astype(np.uint8)).save(f'{out}/frame_{k}.webp', quality=82, method=6, alpha_quality=92)
for n in ('frame_golden', 'badge_mana', 'badge_atk', 'badge_hp'): Image.open(f'{src}/{n}.webp').save(f'{out}/{n}.webp', quality=88, method=6, alpha_quality=95)
