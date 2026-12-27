#!/usr/bin/env python3
"""Synthesises the sounds of the finisher films (public/assets/sfx/film/): nothing here is recorded or cut from another work.

    python3 tools/make_film_sfx.py      then: python3 tools/analyze_sfx.py

Each function returns a mono float array; render() levels it like the other packs (loud -11 dB, peak -1.5 dB) and writes the mp3.
"""
import pathlib, subprocess
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

OUT = pathlib.Path(__file__).resolve().parent.parent / 'apps/web-client/public/assets/sfx/film'
SR = 44100
rng = np.random.default_rng(7)
T = lambda s: np.arange(int(SR * s)) / SR
noise = lambda s: rng.standard_normal(int(SR * s))
def band(x, lo, hi, order=2): return sosfilt(butter(order, [lo / (SR / 2), min(hi, 20000) / (SR / 2)], 'band', output='sos'), x)
def low(x, f, order=2): return sosfilt(butter(order, f / (SR / 2), 'low', output='sos'), x)
def high(x, f, order=2): return sosfilt(butter(order, f / (SR / 2), 'high', output='sos'), x)
def sweep(t, f0, f1, tau): return np.sin(2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t / tau)) / SR)
def at(out, x, s, g=1.0): i = int(s * SR); n = min(len(x), len(out) - i); out[i:i + n] += x[:n] * g; return out
def drive(x, k): return np.tanh(x / (np.abs(x).max() + 1e-9) * k)
def hall(x, s=1.6, mix=.35, dark=5200):  # a stone hall: noise that dies away, darker with time
    n = noise(s) * np.exp(-T(s) / (s * .24)); ir = low(n, dark); ir[:int(.012 * SR)] *= .2; w = fftconvolve(x, ir)[:len(x)]; return x + w / (np.abs(w).max() + 1e-9) * np.abs(x).max() * mix
def moving(x, f, q=1.2, block=256):  # noise through a band whose centre moves: f(t) in Hz
    out = np.zeros_like(x); n = len(x); lp = bp = 0.0; fc = np.clip(f(np.arange(n) / SR), 30, 9000); g = 2 * np.sin(np.pi * fc / SR); d = 1 / q
    for i in range(n): lp += g[i] * bp; hp = x[i] - lp - d * bp; bp += g[i] * hp; out[i] = bp
    return out


def steel(s, f0, ratios=(1, 1.503, 2.274, 2.91, 3.77, 4.63, 5.71, 7.13), tau=.55, beat=1.4):  # a struck blade: inharmonic, slightly doubled partials
    t = T(s); y = sum(np.sin(2 * np.pi * f0 * r * t + i) * np.exp(-t / (tau / (1 + .55 * i))) * (.9 ** i) + .5 * np.sin(2 * np.pi * (f0 * r + beat * (i + 1)) * t) * np.exp(-t / (tau / (1 + .5 * i))) * (.85 ** i) for i, r in enumerate(ratios)); return y / 4
def boom(s, f0=150, f1=34, tau=.07, body=.6): t = T(s); return sweep(t, f0, f1, tau) * np.exp(-t / body) * (1 - np.exp(-t / .002))
def crack(s=.25, lo=900, hi=9000, tau=.03): return band(noise(s), lo, hi) * np.exp(-T(s) / tau)


def iai():  # the blade leaves the sheath: a scrape that climbs, then one long clean ring
    y = np.zeros(int(SR * 1.7)); s = .16; x = moving(noise(s), lambda t: 1800 + 5200 * (t / s) ** 2, 3) * (T(s) / s) ** 1.5; at(y, x / np.abs(x).max(), 0, .55); at(y, crack(.12, 2500, 14000, .012), .155, .35); at(y, steel(1.5, 1180, tau=.62), .155, .8); at(y, steel(1.5, 2960, tau=.4, beat=3), .157, .3); return hall(y, 1.6, .3, 9000)
def cut_wave():  # one cut through everything: a slap of air, steel, and the room falling
    y = np.zeros(int(SR * 2.0)); at(y, crack(.3, 700, 12000, .035), 0, .9); at(y, steel(1.4, 830, tau=.5), .004, .55); x = moving(noise(.7), lambda t: 6500 * np.exp(-t / .16) + 260, 1.4) * np.exp(-T(.7) / .2); at(y, x / np.abs(x).max(), 0, .8); at(y, drive(boom(1.6, 190, 38, .06, .42), 2.2), .012, .8); return hall(y, 1.8, .35, 4200)
def glass_world():  # a world of glass gives way: a hundred shards, each with its own note
    y = np.zeros(int(SR * 2.0)); at(y, crack(.2, 1500, 15000, .02), 0, 1.0)
    for i in range(110): d = abs(rng.exponential(.28)); f = rng.uniform(2100, 9800); s = rng.uniform(.05, .32); t = T(s); at(y, np.sin(2 * np.pi * f * t) * np.exp(-t / (s * .22)) + .4 * np.sin(2 * np.pi * f * 1.62 * t) * np.exp(-t / (s * .12)), min(d, 1.6), rng.uniform(.05, .22) * np.exp(-d * .9))
    at(y, drive(boom(1.3, 120, 40, .05, .3), 1.6), 0, .45); return hall(y, 1.7, .4, 9500)
def time_stops():  # everything slows, one tick, nothing
    y = np.zeros(int(SR * 1.9)); t = T(.75); ph = 2 * np.pi * np.cumsum(420 * np.exp(-t * 3.4) + 30) / SR; w = (np.sin(ph) + .5 * np.sin(2.01 * ph) + .3 * np.sin(3.98 * ph)) * np.linspace(1, .5, len(t)); wob = 1 + .5 * np.sin(2 * np.pi * np.cumsum(26 * np.exp(-t * 2.8) + 1) / SR); at(y, w * wob * np.minimum(1, t / .01) * np.minimum(1, (.75 - t) / .05), 0, .5); x = moving(noise(.75), lambda t: 5200 * np.exp(-t * 3.6) + 120, 2) * np.linspace(.9, .1, int(SR * .75)); at(y, x / np.abs(x).max(), 0, .45)
    for k, g in ((.86, 1.0), (1.22, .55)): at(y, crack(.05, 2200, 9000, .006), k, .55 * g); at(y, steel(.5, 2350, tau=.12), k, .4 * g)
    at(y, drive(boom(1.0, 90, 32, .05, .45), 1.5), .86, .9); return hall(y, 1.5, .4, 6500)
def singularity():  # a slow inhale into something with no bottom; the blow is at the end of the rise (0.9 s)
    s, k = 2.4, .9; y = np.zeros(int(SR * s)); t = T(k); u = t / k; x = moving(noise(k), lambda q: 140 + 5200 * (q / k) ** 2.6, 1.6) * u ** 2.2; at(y, x / np.abs(x).max(), 0, .5); ph = 2 * np.pi * np.cumsum(46 + 210 * u ** 2.4) / SR; at(y, (np.sin(ph) + .45 * np.sin(2.02 * ph) + .3 * np.sin(3.01 * ph)) * u ** 1.4 * (1 + .4 * np.sin(2 * np.pi * np.cumsum(7 + 30 * u) / SR)), 0, .35)
    at(y, crack(.4, 400, 9000, .05), k, .8); at(y, drive(boom(1.5, 170, 29, .09, .62), 2.6), k, 1.0); x = low(noise(1.4), 900) * np.exp(-T(1.4) / .35); at(y, x / np.abs(x).max(), k, .5); return hall(y, 1.9, .3, 3600)
def furnace_roar():  # a pillar of fire: the thump of the air catching, then a roar that breathes and spits
    s = 2.3; t = T(s); n = noise(s); lfo = low(noise(s), 9); lfo = 1 + 2.2 * lfo / np.abs(lfo).max(); y = band(n, 90, 900) * lfo * np.exp(-t / .85) * (1 - np.exp(-t / .03)); y = y / np.abs(y).max() * .8; h = band(noise(s), 1500, 7000) * lfo ** 2 * np.exp(-t / .5); y += h / np.abs(h).max() * .32
    for _ in range(60): at(y, crack(.03, 1800, 9000, .004), rng.uniform(.05, 1.6), rng.uniform(.05, .28))
    at(y, drive(boom(1.4, 140, 36, .08, .5), 2.2), 0, .95); return hall(y, 1.5, .2, 3800)
def shrine_bell():  # a temple bell the size of a house, with the ground under it
    y = np.zeros(int(SR * 2.8)); t = T(2.7); f = 98; b = sum(np.sin(2 * np.pi * f * r * t + i) * np.exp(-t / d) * g + .6 * np.sin(2 * np.pi * (f * r + .9 + .5 * i) * t) * np.exp(-t / d) * g for i, (r, d, g) in enumerate(((1, 1.5, 1), (2.0, 1.1, .7), (2.41, .8, .55), (3.02, .7, .5), (4.13, .45, .42), (5.43, .3, .35), (6.79, .2, .3), (8.2, .14, .25)))); at(y, b / 3, .002, .9); at(y, crack(.12, 500, 6000, .015), 0, .6); at(y, drive(boom(1.8, 110, 33, .07, .55), 1.8), 0, .7); return hall(y, 2.4, .4, 3000)
def awaken():  # eyes open: two heartbeats and a glint
    y = np.zeros(int(SR * 1.3))
    for k, g in ((0, 1.0), (.17, .7)): at(y, drive(boom(.5, 95, 44, .03, .12), 1.6), k, g)
    x = moving(noise(.55), lambda t: 700 + 7600 * (t / .55) ** 2, 3) * (T(.55) / .55) ** 2; at(y, x / np.abs(x).max(), .0, .3); at(y, steel(.75, 3130, tau=.3, beat=4), .50, .42); at(y, crack(.05, 4000, 15000, .006), .50, .3); return hall(y, 1.3, .35, 9000)


def crest():  # the crest opens: a low chord that blooms, with a bright edge
    y = np.zeros(int(SR * 1.5)); t = T(1.4); b = sum(np.sin(2 * np.pi * 73.4 * r * t + i) * g for i, (r, g) in enumerate(((1, 1), (1.5, .7), (2, .6), (3, .35), (4.02, .2)))) * (1 - np.exp(-t / .03)) * np.exp(-t / .38); at(y, drive(b, 1.5), 0, .8); at(y, steel(1.2, 1760, tau=.34, beat=3), .02, .4); x = moving(noise(.5), lambda q: 500 + 6000 * q / .5, 2) * np.sin(np.pi * T(.5) / .5) ** 2; at(y, x / np.abs(x).max(), 0, .35); return hall(y, 1.4, .4, 7000)
def breath():  # all the air leaves the room in a fifth of a second, a tick, and then nothing at all
    y = np.zeros(int(SR * .62)); s = .21; u = T(s) / s; x = moving(noise(s), lambda q: 300 + 7000 * (q / s) ** 2, 1.5) * u ** 2.6; at(y, x / np.abs(x).max(), 0, .9); at(y, np.sin(2 * np.pi * np.cumsum(60 + 340 * u ** 2) / SR) * u ** 3, 0, .5); at(y, crack(.04, 2600, 12000, .004), s, .55); at(y, steel(.3, 2640, tau=.07), s, .3); return y
def skyfall():  # something very big, coming down: 0.30 s to the ground
    s = .34; y = np.zeros(int(SR * .5)); u = np.minimum(T(s) / .30, 1); x = moving(noise(s), lambda q: 2600 - 2100 * np.minimum(q / .3, 1), 1.1) * u ** 2; at(y, x / np.abs(x).max(), 0, .9); at(y, drive(np.sin(2 * np.pi * np.cumsum(150 - 70 * u) / SR) + .6 * band(noise(s), 60, 400), 2) * u ** 2, 0, .8); return y
def chi_fist():  # one blow with everything in it: skin, wood, ground, and gold ringing after
    y = np.zeros(int(SR * 2.1)); at(y, crack(.2, 500, 9000, .018), 0, 1.0); at(y, crack(.25, 180, 1400, .05), .003, .9); at(y, drive(boom(1.4, 210, 38, .045, .42), 3.0), .002, 1.15)
    for i, f in enumerate((196, 293.7, 392, 587.3)): at(y, steel(1.8, f, tau=.8 - .1 * i, beat=1.1), .012 + i * .012, .30 - .04 * i)
    for _ in range(46): d = rng.exponential(.16); at(y, crack(.03, 1500, 8000, .005), .05 + min(d, .9), rng.uniform(.06, .3) * np.exp(-d * 2))
    return hall(y, 1.7, .34, 5200)
def ribbons():  # the cuts are remembered: a drop of the floor, sheets of air sliding off, steel far away
    y = np.zeros(int(SR * 1.8)); at(y, crack(.15, 1800, 13000, .010), 0, .7); at(y, drive(boom(1.3, 130, 31, .07, .4), 2.0), 0, 1.0)
    for i in range(7): s = .30; x = moving(noise(s), lambda q: 5200 - 3800 * q / s - 260 * i, 1.8) * np.sin(np.pi * T(s) / s) ** 1.5; at(y, x / np.abs(x).max(), .01 + i * .036, .34); at(y, steel(.8, 1320 + 170 * i, tau=.22), .008 + i * .036, .16)
    return hall(y, 1.6, .4, 8000)


def rms_top(x, ms=50):
    n = int(SR * ms / 1000); p = np.concatenate([[0], np.cumsum(x ** 2)]); return 10 * np.log10(max(((p[n:] - p[:-n]) / n).max(), 1e-14))
def render(name, y, out=None):
    y = high(y, 24); g = min(-11 - rms_top(y), -1.5 + 5 - 20 * np.log10(np.abs(y).max())); y = y * 10 ** (g / 20); z = int(len(y) * .3); y[-z:] *= np.cos(np.linspace(0, np.pi / 2, z)) ** 2
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-i', '-', '-af', 'alimiter=limit=0.841:attack=1:release=40:level=0:latency=1', '-c:a', 'libmp3lame', '-b:a', '112k', '-write_xing', '1', str(out or OUT / f'film_{name}.mp3')], input=y.astype(np.float32).tobytes(), check=True); print(name, round(len(y) / SR, 2), 's')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for f in (iai, cut_wave, glass_world, time_stops, singularity, furnace_roar, shrine_bell, awaken, crest, breath, skyfall, chi_fist, ribbons): render(f.__name__, f())
