#!/usr/bin/env python3
"""Synthesises every one-shot sound of the duel (public/assets/sfx/own/): nothing here is recorded or cut from another work.

    python3 tools/make_own_sfx.py [name ...]      then: python3 tools/analyze_sfx.py

A blow is heard at the very start of its clip. A swish crests about 90 ms in. The slow ones: sweep 0.28 s, frost_wave 0.45 s, gale 0.5 s, rise 0.6 s, charge 0.95 s.
A changed sound needs a new name (public/sw.js keeps files by name). render() levels all of them alike.
"""
import pathlib, sys
import numpy as np
from make_film_sfx import SR, T, noise, band, low, high, sweep, at, drive, hall, moving, steel, boom, crack, render, rng

OUT = pathlib.Path(__file__).resolve().parent.parent / 'apps/web-client/public/assets/sfx/own'
def mix(s, *parts):  # (sound, start s, level): every part is brought to the same peak first
    y = np.zeros(int(SR * s))
    for x, t, g in parts: at(y, x / (np.abs(x).max() + 1e-9), t, g)
    return y
def air(s, f0, f1, crest, q=1.6): t = T(s); return moving(noise(s), lambda u: f0 * (f1 / f0) ** (u / s), q) * np.where(t < crest, (t / crest) ** 2, np.exp(-(t - crest) / ((s - crest) * .3)))
def tone(f, s, d, slide=0): t = T(s); return np.sin(2 * np.pi * (f * t + slide * t * t / 2)) * np.exp(-t / d) * np.minimum(1, t / .003)
def bell(f, s, d): return tone(f, s, d) + .35 * tone(f * 2.76, s, d * .4) + .15 * tone(f * 5.4, s, d * .18)
def pluck(f, s=.9, d=.28): return sum(tone(f * k, s, d / k ** .7) / k ** 1.3 for k in range(1, 7))
def run(s, fs, gap, make, d=0.0, g=1.0): return mix(s, *[(make(f), d + i * gap, g) for i, f in enumerate(fs)])
def grains(s, n, lo, hi, size=.02, spread=.3): return mix(s, *[(crack(size * 2.5, lo, hi, size / 3), min(rng.exponential(spread), s - .06), rng.uniform(.2, 1)) for _ in range(n)])
def shards(s, n, lo, hi, spread=.2): return mix(s, *[(tone(rng.uniform(lo, hi), .3, rng.uniform(.02, .07)), min(rng.exponential(spread), s - .31), rng.uniform(.2, 1)) for _ in range(n)])
def swell(s, f0, f1, p=2.2): u = T(s) / s; return np.sin(2 * np.pi * np.cumsum(f0 * (f1 / f0) ** u) / SR) * u ** p
def hiss(s, lo, hi, tau, rise=.004): t = T(s); return band(noise(s), lo, hi) * np.exp(-t / tau) * (1 - np.exp(-t / rise))
def voice(f, s, forms=((600, 1), (1040, .6), (2500, .25))): t = T(s); x = sum(np.sin(2 * np.pi * f * k * t * (1 + .002 * np.sin(2 * np.pi * 5 * t)) + k) / k for k in range(1, 22)); return sum(band(x, a * .85, a * 1.15) * g for a, g in forms) * np.sin(np.pi * np.minimum(t / s, 1)) ** .7

# air
swish_quick = lambda: air(.36, 1200, 5200, .09)
swish_heavy = lambda: mix(.55, (air(.55, 500, 2600, .10, 1.2), 0, 1), (low(air(.55, 200, 420, .11, 1), 600), 0, .5))
swish_burst = lambda: mix(.5, (air(.5, 700, 6200, .10, 1.1), 0, 1), (crack(.1, 1500, 9000, .015), .09, .25))
sweep_wide = lambda: mix(.95, (air(.95, 320, 3600, .28, 1.1), 0, 1), (low(air(.95, 120, 300, .30, 1), 500), 0, .55))
gale = lambda: hall(mix(1.3, (air(1.3, 260, 2400, .5, 1.3), 0, 1), (air(1.2, 900, 5200, .5, 3), .02, .35)), 1.2, .25)
wind_cut = lambda: mix(.8, (air(.7, 5200, 900, .02, 1.6), 0, 1), (air(.6, 2400, 6800, .05, 3), .05, .5), (steel(.6, 2100, tau=.12), 0, .18))
# blades
cut_light = lambda: mix(.45, (crack(.12, 2600, 13000, .012), 0, 1), (steel(.42, 2380, tau=.10), .002, .5), (air(.3, 6500, 1800, .01), 0, .5))
cut_snap = lambda: mix(.36, (crack(.1, 1800, 12000, .008), 0, 1), (tone(310, .2, .03, -900), 0, .5), (steel(.32, 3050, tau=.06), .002, .35))
cut_ring = lambda: hall(mix(1.1, (crack(.1, 2500, 13000, .010), 0, .8), (steel(1.1, 1560, tau=.42), .002, .9)), 1.0, .2, 9000)
cut_heavy = lambda: mix(.95, (crack(.2, 900, 11000, .028), 0, 1), (steel(.9, 940, tau=.28), .002, .6), (boom(.6, 170, 60, .04, .14), .003, .7), (air(.45, 5200, 700, .02), 0, .5))
cut_many = lambda: mix(1.0, *[(cut_light(), i * .062, .7 + .06 * (i % 3)) for i in range(7)], (cut_heavy(), .45, .8))
glint = lambda: mix(.5, (steel(.5, 3300, tau=.16, beat=5), 0, .8), (air(.3, 3200, 9000, .05, 4), 0, .4))
sheath = lambda: mix(.8, (air(.34, 1800, 6800, .24, 4), 0, .7), (crack(.05, 1200, 6000, .006), .30, .8), (steel(.45, 2480, tau=.12), .30, .4))
clash = lambda: hall(mix(.9, (crack(.1, 1600, 12000, .012), 0, 1), (steel(.9, 1180, tau=.26, beat=6), 0, .8), (steel(.9, 1795, tau=.2, beat=9), .004, .6)), .9, .18, 8000)
claws = lambda: mix(.5, *[(hiss(.16, 900 + 500 * i, 8000, .03), i * .028, 1 - .12 * i) for i in range(4)], (boom(.3, 150, 70, .03, .06), 0, .4))
lance = lambda: mix(.6, (crack(.12, 1200, 9000, .014), 0, 1), (tone(520, .3, .05, -1200), 0, .5), (steel(.5, 1720, tau=.14), .004, .45), (boom(.4, 140, 60, .03, .09), 0, .5))
# blunt
punch = lambda: mix(.5, (crack(.1, 700, 6500, .012), 0, 1), (crack(.2, 180, 900, .035), .002, .9), (boom(.45, 190, 58, .035, .11), .002, .95))
slap = lambda: mix(.26, (crack(.08, 1300, 9000, .009), 0, 1), (crack(.14, 250, 1200, .02), .001, .7))
crunch = lambda: mix(.42, (crack(.1, 900, 8000, .010), 0, 1), (grains(.3, 14, 500, 5000, .012, .05), .008, .7), (boom(.35, 160, 62, .03, .08), 0, .7))
thud = lambda: mix(.5, (crack(.1, 260, 2600, .016), 0, .7), (boom(.5, 135, 52, .04, .13), 0, 1))
slam = lambda: hall(mix(1.2, (crack(.18, 400, 8000, .02), 0, .9), (drive(boom(1.1, 165, 42, .05, .26), 2), .002, 1), (grains(.8, 26, 700, 6000, .02, .16), .02, .35)), 1.1, .22, 4200)
bass_hit = lambda: mix(1.0, (crack(.05, 600, 5000, .008), 0, .3), (drive(boom(1.0, 150, 40, .05, .28), 2.4), 0, 1))
sub_drop = lambda: mix(1.5, (drive(boom(1.5, 120, 30, .16, .5), 1.8), 0, 1), (hiss(.5, 200, 1600, .08), 0, .25))
shockwave = lambda: hall(mix(1.8, (crack(.25, 350, 9000, .03), 0, 1), (drive(boom(1.6, 180, 34, .07, .42), 2.6), .002, 1), (low(air(1.3, 1800, 120, .03, 1), 2400), .01, .7)), 1.6, .3, 3600)
quake = lambda: hall(mix(1.9, (crack(.2, 300, 5000, .025), 0, .7), (low(noise(1.8), 90) * np.exp(-T(1.8) / .5), 0, 1), (grains(1.5, 60, 300, 3800, .03, .32), .02, .6)), 1.4, .25, 2600)
minion_fall = lambda: mix(.7, (grains(.6, 34, 400, 4200, .025, .13), 0, 1), (boom(.5, 120, 46, .06, .12), .02, .8), (air(.6, 1600, 260, .05), 0, .4))
hammer_blow = lambda: hall(mix(.9, (crack(.09, 900, 9000, .010), 0, 1), (steel(.8, 620, tau=.16, beat=3), 0, .7), (boom(.5, 170, 56, .04, .13), 0, .9)), .8, .15)
# shots
gun_blast = lambda: hall(mix(1.1, (crack(.2, 500, 12000, .018), 0, 1), (drive(boom(.6, 210, 55, .03, .10), 2.4), 0, .9), (hiss(.7, 300, 3000, .12), .01, .5)), 1.1, .3, 4500)
gun_cock = lambda: mix(.34, (crack(.04, 1800, 9000, .005), 0, .8), (steel(.12, 2900, tau=.03), 0, .4), (crack(.05, 1100, 8000, .007), .13, 1), (steel(.14, 1900, tau=.03), .13, .5))
reload = lambda: mix(.56, (hiss(.14, 1500, 6000, .05, .03), 0, .4), (crack(.04, 1500, 9000, .006), .15, .8), (gun_cock(), .24, 1))
click = lambda: mix(.14, (crack(.04, 2400, 11000, .003), 0, 1), (tone(2100, .1, .012), 0, .5))
bow_shot = lambda: mix(.5, (pluck(196, .4, .05), 0, .8), (crack(.05, 1400, 8000, .006), 0, .8), (air(.4, 5200, 1500, .03, 2.5), .012, .7))
star_throw = lambda: mix(.5, *[(steel(.12, 3400 + 160 * i, tau=.025), i * .05, .7 - .09 * i) for i in range(6)], (air(.42, 3400, 7000, .04, 3), 0, .9))
chain_hit = lambda: mix(.7, *[(steel(.16, rng.uniform(1900, 3900), tau=.03, beat=7), .012 * i + rng.uniform(0, .02), rng.uniform(.3, .8)) for i in range(18)], (thud(), 0, .7))
# elements
fire_burst = lambda: hall(mix(1.2, (hiss(1.1, 140, 1400, .26, .008), 0, 1), (hiss(.8, 1500, 7000, .12, .01), 0, .5), (grains(1.0, 34, 1800, 9000, .008, .25), .03, .5), (boom(.6, 130, 48, .05, .14), 0, .8)), 1.0, .15, 4000)
ice_hit = lambda: mix(.75, (crack(.08, 2400, 14000, .008), 0, 1), (shards(.7, 26, 2600, 8200, .07), .004, .7), (thud(), 0, .35))
ice_break = lambda: hall(mix(1.3, (crack(.14, 1400, 14000, .015), 0, 1), (shards(1.2, 80, 1900, 9000, .17), 0, .8), (boom(.6, 140, 55, .04, .14), 0, .6)), 1.1, .25, 9500)
frost_wave = lambda: hall(mix(1.6, (air(1.4, 1500, 6500, .45, 1.8), 0, .8), (shards(1.0, 60, 2600, 9500, .22), .42, .8), (boom(.7, 120, 50, .05, .16), .45, .6)), 1.3, .3, 9000)
frost_breath = lambda: mix(.9, (air(.9, 2200, 7200, .3, 2.4), 0, 1), (shards(.8, 24, 3600, 9800, .3), .08, .35))
freeze = lambda: mix(.9, *[(crack(.05, 1800 + 300 * i, 12000, .006), .05 * i ** .8, .5 + .05 * i) for i in range(9)], (tone(1700, .8, .2, 1900), 0, .35), (shards(.8, 20, 3000, 8000, .2), .1, .4))
lightning = lambda: hall(mix(1.0, (crack(.12, 1200, 14000, .010), 0, 1), (crack(.1, 900, 12000, .012), .055, .7), (hiss(.6, 300, 5000, .09), .01, .7), (boom(.6, 160, 48, .04, .13), 0, .6)), 1.0, .22, 6000)
thunder = lambda: hall(mix(1.9, (crack(.2, 700, 12000, .02), 0, 1), (low(noise(1.8), 420) * np.exp(-T(1.8) / .4) * (1 + .8 * np.sin(2 * np.pi * 7 * T(1.8))), .02, .9), (crack(.15, 500, 9000, .02), .11, .6)), 1.7, .3, 3200)
zap = lambda: mix(.6, (np.sign(np.sin(2 * np.pi * np.cumsum(180 + 900 * rng.random(int(SR * .5)).repeat(1) * (np.sin(2 * np.pi * 34 * T(.5)) > 0)) / SR)) * np.exp(-T(.5) / .12), 0, .6), (hiss(.5, 1800, 9000, .09), 0, .8))
shock = lambda: hall(mix(1.2, (crack(.15, 700, 9000, .018), 0, 1), (drive(boom(.9, 190, 46, .05, .2), 2.2), 0, 1), (air(.7, 4200, 400, .02, 1.1), 0, .5)), 1.0, .25, 4200)
holy_light = lambda: hall(mix(1.4, *[(bell(f, 1.3, .4), i * .018, .8) for i, f in enumerate((784, 988, 1175, 1568))], (crack(.06, 3000, 13000, .006), 0, .35)), 1.4, .35, 9000)
bell_toll = lambda: hall(mix(1.7, (sum(tone(392 * r, 1.6, d) * g for r, d, g in ((.5, .8, .5), (1, .6, 1), (1.19, .4, .5), (1.5, .35, .4), (2, .3, .5), (2.74, .2, .35), (4.1, .1, .3))), 0, 1), (crack(.05, 1800, 9000, .006), 0, .3)), 1.6, .3, 7000)
venom = lambda: mix(.8, (hiss(.7, 2600, 9000, .16, .02), 0, .6), *[(tone(rng.uniform(260, 620), .12, .03, rng.uniform(1500, 3500)), .05 * i + rng.uniform(0, .03), rng.uniform(.4, 1)) for i in range(11)])
dark_hit = lambda: hall(mix(1.2, (drive(tone(98, 1.0, .25, -40) + .6 * tone(147, 1.0, .2, -60), 3), 0, 1), (air(.8, 2600, 220, .03, 1.4), 0, .8), (crack(.1, 700, 6000, .015), 0, .5)), 1.2, .3, 3600)
dark_rise = lambda: hall(mix(1.2, (drive(swell(.42, 60, 190, 1.4), 2), 0, .7), (air(1.0, 240, 2600, .42, 1.5), 0, 1), (voice(110, .9), .1, .4)), 1.1, .3, 3600)
wail = lambda: hall(mix(1.4, *[(voice(f, 1.2, ((760, 1), (1300, .7), (2900, .4))), .03 * i, .7) for i, f in enumerate((311, 329, 466))], (air(1.1, 1500, 3800, .4, 5), 0, .5)), 1.4, .4, 5200)
gate = lambda: hall(mix(1.3, (air(1.2, 420, 3400, .4, 2.6), 0, .9), (tone(220, 1.2, .4, 160) + tone(331, 1.2, .4, 200), 0, .5), (shards(1.0, 16, 1800, 5200, .35), .1, .3)), 1.2, .35, 7000)
seal_stamp = lambda: hall(mix(1.0, (crack(.1, 700, 8000, .012), 0, 1), (steel(.9, 740, tau=.3, beat=3), .003, .6), (boom(.5, 150, 56, .04, .13), 0, .8)), 1.0, .25, 6500)
# risers
rise = lambda: mix(1.1, (air(.95, 300, 5200, .6, 1.6), 0, 1), (swell(.6, 90, 420), 0, .6), (glint(), .58, .35))
charge = lambda: mix(1.25, (air(1.2, 260, 6200, .95, 1.8), 0, .9), (swell(.95, 70, 640, 1.8), 0, .7), *[(tone(1400 + 260 * i, .1, .02), .95 * (1 - .82 ** (i + 1)), .16 + .03 * i) for i in range(10)])
stars = lambda: hall(mix(2.2, (air(2.0, 200, 2600, .9, 1.3), 0, .8), *[(bell(f, 1.6, .5), .12 * i, .35) for i, f in enumerate((440, 660, 880, 1320, 1760))], (boom(1.6, 80, 34, .2, .6), .1, .7)), 2.0, .45, 6000)
burst_light = lambda: hall(mix(1.3, (crack(.2, 1200, 13000, .02), 0, 1), (air(1.0, 7000, 700, .02, 1.2), 0, .7), (drive(boom(.9, 160, 44, .06, .22), 2), 0, .8), (shards(1.0, 30, 2400, 8000, .22), .02, .3)), 1.2, .3, 8000)
# chimes and helps
harp_up = lambda: hall(run(1.6, (523, 659, 784, 1047, 1319), .055, lambda f: pluck(f, 1.0, .3)), 1.4, .3, 8000)
harp_win = lambda: hall(run(2.4, (392, 523, 659, 784, 1047, 1319, 1568, 2093), .075, lambda f: pluck(f, 1.5, .45)), 2.0, .35, 8000)
bless = lambda: hall(run(1.0, (659, 880, 1319), .05, lambda f: bell(f, .8, .24)), 1.0, .28, 9000)
ward_up = lambda: hall(mix(1.0, (air(.6, 1200, 5200, .12, 3), 0, .5), (run(.95, (988, 1480, 1976), .03, lambda f: bell(f, .8, .22)), .03, 1)), 1.0, .3, 9000)
ping = lambda: bell(1760, .7, .18)
pop = lambda: mix(.18, (tone(360, .16, .03, 5200), 0, 1), (crack(.03, 1500, 8000, .003), 0, .35))
sparkle = lambda: hall(run(1.2, (2093, 2637, 3136, 3951, 4186), .055, lambda f: bell(f, .6, .13)), 1.2, .35, 11000)
glitter = lambda: hall(mix(1.5, *[(bell(rng.choice((1568, 1760, 2093, 2349, 2637, 3136, 3520)), .5, .1), i * .06 + rng.uniform(0, .02), rng.uniform(.4, 1)) for i in range(16)]), 1.3, .35, 11000)
quest_chime = lambda: hall(mix(1.8, *[(bell(f, 1.4, .38) + .5 * pluck(f / 2, 1.4, .3), t, 1) for f, t in ((587, 0), (880, .13), (1175, .26), (1480, .39))]), 1.6, .32, 9000)
cast_hum = lambda: hall(mix(.95, (air(.9, 700, 3400, .3, 2.6), 0, .9), (bell(740, .8, .25), .02, .4), (bell(1110, .8, .22), .06, .3)), 1.0, .3, 8000)
choir = lambda: hall(mix(1.9, *[(voice(f, 1.7), 0, .8) for f in (262, 330, 392, 523)]), 1.8, .45, 5600)
hush = lambda: mix(.7, (air(.6, 5200, 260, .03, 2), 0, 1), (tone(520, .5, .12, -900), 0, .6))
# table, cards, coins, armour
card_slide = lambda: mix(.24, (hiss(.22, 1600, 9000, .05, .02), 0, 1), (crack(.03, 1200, 6000, .004), .10, .3))
card_down = lambda: mix(.3, (hiss(.1, 1500, 8000, .025, .01), 0, .5), (crack(.06, 500, 5000, .010), .045, 1), (tone(170, .2, .035), .045, .7))
card_brush = lambda: hiss(.09, 2600, 10000, .018, .006)
card_riffle = lambda: mix(.62, *[(crack(.03, 1300, 8000, .004), .5 * (i / 17) ** .85, .5 + .3 * np.sin(np.pi * i / 17)) for i in range(18)], (hiss(.5, 1800, 7000, .2, .08), 0, .25))
coin_ring = lambda: mix(.6, (steel(.55, 3150, tau=.16, beat=8), 0, 1), (steel(.5, 4210, tau=.10, beat=11), .055, .7), (click(), 0, .4))
crystal_tick = lambda: mix(.4, (bell(1397, .38, .09), 0, 1), (click(), 0, .4))
knock = lambda: mix(.42, (crack(.06, 500, 4200, .009), 0, 1), (tone(215, .3, .05, -160), 0, .9), (tone(640, .2, .025), 0, .4), (steel(.35, 1450, tau=.08), .03, .2))
latch = lambda: mix(.42, (hiss(.16, 1200, 6000, .05, .04), 0, .5), (crack(.05, 900, 7000, .007), .15, 1), (bell(660, .26, .07), .16, .4))
plate_on = lambda: mix(.6, (steel(.55, 780, tau=.12, beat=4), 0, .8), (crack(.07, 1100, 8000, .010), 0, .9), (steel(.4, 1230, tau=.08, beat=5), .09, .6), (crack(.06, 1300, 8000, .008), .09, .6))
plate_hit = lambda: mix(.55, (crack(.09, 900, 9000, .010), 0, 1), (steel(.5, 560, tau=.14, beat=5), 0, .9), (thud(), 0, .6))
metal_break = lambda: hall(mix(1.0, (crack(.12, 900, 11000, .014), 0, 1), *[(steel(.5, rng.uniform(900, 3000), tau=.09, beat=6), abs(rng.normal(0, .12)), rng.uniform(.3, .7)) for _ in range(9)], (thud(), 0, .6)), .9, .18)
rip = lambda: mix(.62, (grains(.55, 90, 1200, 9000, .006, .16), 0, 1), (air(.55, 1800, 6200, .25, 1.4), 0, .8), (burst_light()[:int(SR * .3)], .30, .4))
# horns: brass from saws, opening up as they swell
def horn(f, s): t = T(s); x = sum(np.sin(2 * np.pi * f * k * t * (1 + .0015 * np.sin(2 * np.pi * 5.2 * t)) + k * .7) / k * np.exp(-k * .18 * np.exp(-t / .06)) for k in range(1, 16)); return low(x, 4200) * np.minimum(1, t / .025) * np.minimum(1, (s - t) / .12)
def chords(s, *beats): return mix(s, *[(sum(horn(f, d) for f in fs), t, g) for t, d, g, fs in beats])
fanfare_rare = lambda: hall(mix(1.9, (chords(1.8, (0, .16, .7, (294, 440)), (.17, .16, .8, (370, 554)), (.34, 1.1, 1, (294, 440, 587, 740))), 0, 1), (slam(), .34, .6), (sparkle(), .40, .3)), 1.8, .35, 6500)
fanfare_win = lambda: hall(mix(3.6, (chords(3.5, (0, .22, .7, (262, 392)), (.24, .22, .75, (330, 494)), (.48, .22, .8, (392, 587)), (.72, .55, .95, (349, 523, 698)), (1.32, 1.9, 1, (262, 392, 523, 659, 784))), 0, 1), (slam(), 1.32, .6), (glitter(), 1.45, .3)), 2.4, .38, 6000)
fall_lose = lambda: hall(mix(3.0, (chords(2.9, (0, .5, .8, (311, 233)), (.55, .5, .8, (262, 208)), (1.1, 1.5, .9, (196, 155, 98))), 0, 1), (bell_toll(), 0, .5), (sub_drop(), 1.1, .7)), 2.4, .4, 3200)

if __name__ == '__main__':
    names = [n for n, f in list(globals().items()) if callable(f) and getattr(f, '__name__', '') == '<lambda>' and n not in ('T', 'noise')]
    OUT.mkdir(parents=True, exist_ok=True)
    for n in sys.argv[1:] or names: rng.bit_generator.state = np.random.default_rng(sum(n.encode())).bit_generator.state; render(n, globals()[n](), OUT / f'{n}.mp3')  # each clip has its own seed
