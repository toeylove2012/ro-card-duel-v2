// How a Hero's portrait falls: thirteen ways (names and who uses which: classic/finishers.js). The portrait itself is drawn by gl.finishPortrait():
// `cut` splits its square into convex pieces, `act(t, piece, i)` moves one piece (t 0..1), `tone(t)` colours it, `eat` lets it dissolve from one side.
// Everything around it (flames, feathers, frost, dust) uses the ordinary particles. Each lasts under 1.5 s and leaves nothing on the screen.
import { K, MV, RO, SPR } from './gl.js';
const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = (t) => 1 - (1 - t) ** 3, seg = (t, a, b) => clamp((t - a) / (b - a));
export const SQUARE = [[0, 0], [100, 0], [100, 100], [0, 100]];
// ---------- cutting a square into pieces ----------
const side = (p, q, n) => (p[0] - q[0]) * n[0] + (p[1] - q[1]) * n[1];
export function halves(poly, q, n) { // one straight cut through q with the normal n: [the part in front, the part behind]
  const out = [[], []]; poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length], da = side(a, q, n), db = side(b, q, n); if (da >= 0) out[0].push(a); if (da <= 0) out[1].push(a); if (da * db < 0) { const t = da / (da - db), c = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; out[0].push(c); out[1].push(c); } });
  return out.map((p) => (p.length > 2 ? p : null));
}
const piece = (pts) => ({ pts, x: pts.reduce((s, p) => s + p[0], 0) / pts.length, y: pts.reduce((s, p) => s + p[1], 0) / pts.length });
export function sliced(cuts) { let list = [SQUARE]; for (const [q, n] of cuts) list = list.flatMap((p) => halves(p, q, n).filter(Boolean)); return list.map(piece); }
const shards = () => sliced([[[50, 46], [1, 0.25]], [[50, 46], [-0.35, 1]], [[50, 50], [1, -1.1]], [[46, 48], [1, 1.2]], [[22, 40], [1, 0.4]], [[78, 56], [1, -0.3]], [[50, 20], [0.3, 1]], [[50, 80], [-0.2, 1]]]);
const strips = (n, lean = 0.22) => sliced(Array.from({ length: n - 1 }, (_, i) => [[((i + 1) * 100) / n, 50], [1, lean]])).sort((a, b) => a.x - b.x);
const whole = () => [piece(SQUARE)];

const NONE = { mul: [1, 1, 1], gray: 0, glow: [0, 0, 0] }, T = (mul, gray, glow) => ({ mul, gray, glow }), blend = (a, b, u) => ({ mul: a.mul.map((v, i) => v + (b.mul[i] - v) * u), gray: a.gray + (b.gray - a.gray) * u, glow: a.glow.map((v, i) => v + (b.glow[i] - v) * u) });
const HOT = T([0.42, 0.24, 0.16], 0.8, [1.6, 0.7, 0.12]), ICE = T([0.95, 1.4, 1.75], 1, [0.75, 0.95, 1]), SICK = T([0.6, 0.95, 0.22], 0.8, [0.5, 1, 0.1]), GOLD = T([1.8, 1.6, 1.1], 0.4, [1.6, 1.3, 0.6]), DARK = T([0.42, 0.2, 0.62], 0.9, [0.7, 0.25, 1.1]), COAL = T([0.16, 0.16, 0.2], 1, [0.7, 0.9, 1.6]), WHITE = T([3.4, 3.4, 3.8], 1, [1, 1, 1]), EDGE = T([1, 0.98, 0.94], 0, [0.9, 0.85, 0.7]);

export function createFinish({ G, kit, add, run, after, times, sfx, base, shake, camera, glow, light, smoke, sparks, stars, dust, chunks, crystals, fissure, blade, flame, arc, sprite, impact, iceBurst }) {
  const { rays, boltRing } = kit, cue = (n, o) => sfx('cue', n, { jitter: 0, gap: 0, ...o });
  // p: the middle of the portrait · w, h: its size on the stage · d: direction of the blow · draw(o): shows the portrait falling
  const F = {
    split({ p, w, h, d, draw }) { // one line of light, a breath, and the upper half slides off the lower
      const a = Math.cos(d) < 0 ? 0.62 : -0.62, c = Math.cos(a), s = Math.sin(a); cue('cut_heavy'); [0, 0.03].forEach((t, i) => blade(p.x, p.y, w * (3.4 - i), 'physical', a, t)); add(K.streak, p.x, p.y, { w: w * 1.5, h: 7, rot: a, pal: 'gold', life: 0.5, add: 0.7, env: [0, 0.4], layer: 3 }); sparks(p.x, p.y, 26, 'gold', { angle: a, spread: 0.5, speed: 900 });
      draw({ dur: 1.25, cut: () => sliced([[[50, 50], [-s * h, c * w]]]), tone: () => EDGE, act: (t, q) => { const u = seg(t, 0.2, 1), up = q.y < 50 ? -1 : 1, e = u * u * (3 - 2 * u); return { x: -up * c * 96 * e, y: -up * s * 96 * e + (up > 0 ? 40 : -10) * e + 260 * u ** 3, r: -up * 0.42 * u * u, a: 1 - seg(t, 0.8, 1) }; } });
      after(0.26, () => { cue('glass', { vol: 0.8 }); dust(p.x, p.y + h * 0.4, 14, 60, 260); shake(8, a); chunks(p.x, p.y, 12, 'stone', { size: 9 }); });
    },
    shatter({ p, w, h, draw }) { // it holds together for a blink, cracked all over, then there is nothing left to hold
      cue('slam'); fissure(p, 9, w * 0.9, 'gold', 0.3); after(0.16, () => { cue('quake'); cue('glass'); cue('boom', { vol: 0.8 }); glow(p.x, p.y, w * 1.6, 'gold', 0.2); chunks(p.x, p.y, 36, 'stone', { size: 14, speed: 640, up: 260, r: 60 }); dust(p.x, p.y + 20, 22, 90, 420); fissure({ x: p.x, y: p.y + h * 0.45 }, 9, 280, 'gold', 0.5); base.addDecal(p.x, p.y + h * 0.5, 'crack', 150); shake(15); });
      const R = Array.from({ length: 60 }, () => [rnd(0.75, 1.35), rnd(-3, 3), rnd(-5, 5)]);
      draw({ dur: 1.2, cut: shards, tone: () => EDGE, act: (t, q, i) => { const u = seg(t, 0.13, 1), [v, r, f] = R[i], ax = q.x - 50, ay = q.y - 50, l = Math.hypot(ax, ay) || 1, e = 1 - (1 - u) ** 2.4; return { x: u ? (ax / l) * 250 * v * e : (ax / l) * 3, y: u ? (ay / l) * 170 * v * e - 40 * e + 330 * u * u : (ay / l) * 3, r: r * u, sx: Math.cos(f * u), s: 1 - 0.35 * u, a: 1 - seg(t, 0.72, 1) }; } });
    },
    burn({ p, w, h, draw }) { // the fire eats it from below; ash goes up
      cue('fire'); cue('charge_up', { vol: 0.5 }); light(p.x, p.y, 620, 'fire', 1.3, 0.6);
      const at = (u) => p.y + h * (0.5 - 1.02 * u); run(1.2, (t) => { const u = seg(t, 0.06, 0.9), y = at(u), W = w * 0.5 * Math.sqrt(Math.max(0.05, 1 - (2 * u - 1) ** 2)); if (t < 0.92) times(3, () => flame(p.x + rnd(-W, W), y + rnd(-4, 16), rnd(14, 32), { vy: rnd(-190, -70), life: rnd(0.25, 0.5), layer: 3 })); times(1.4, () => add(K.rock, p.x + rnd(-W, W), y, { w: rnd(3, 7), pal: Math.random() < 0.3 ? 'fire' : 'smoke', vx: rnd(-70, 70), vy: rnd(-230, -90), grav: -40, drag: 0.97, vrot: rnd(-6, 6), life: rnd(0.7, 1.3), env: [0, 0.5], layer: 3 })); if (Math.random() < 0.5) smoke(p.x + rnd(-W, W), y - 20, 40, { alpha: 0.5, vy: -90 }); });
      draw({ dur: 1.2, cut: whole, tone: (t) => blend(NONE, HOT, seg(t, 0, 0.55)), eat: (t) => [seg(t, 0.06, 0.9), 0, -1], act: (t) => ({ x: Math.sin(t * 60) * 1.4, y: 0, r: 0 }) }); after(1.0, () => { base.addDecal(p.x, p.y + h * 0.42, 'scorch', 100); cue('whoosh', { vol: 0.6 }); });
    },
    frozen({ p, w, h, draw }) { // frost runs over it, everything is still, one tap
      cue('frost_gust'); const H = 0.5; iceBurst({ x: p.x, y: p.y + h * 0.12 }, 1.1); run(H, () => { rays(p.x, p.y, 1, 90, 190, -1, 'ice', 0.2); smoke(p.x + rnd(-60, 60), p.y + rnd(-60, 70), 34, { pal: 'ice', alpha: 0.35, life: 0.5, layer: 3 }); }); glow(p.x, p.y, w, 'ice', H, { alpha: 0.6 });
      const R = Array.from({ length: 60 }, () => [rnd(0.8, 1.5), rnd(-4, 4), rnd(-6, 6)]), K0 = H / 1.35;
      draw({ dur: 1.35, cut: shards, tone: (t) => blend(NONE, ICE, seg(t, 0, 0.2)), act: (t, q, i) => { const u = seg(t, K0, 1), [v, r, f] = R[i], ax = q.x - 50, ay = q.y - 50, l = Math.hypot(ax, ay) || 1, e = 1 - (1 - u) ** 3; return { x: (ax / l) * 290 * v * e, y: (ay / l) * 200 * v * e - 50 * e + 300 * u * u, r: r * u, sx: Math.cos(f * u), s: 1 - 0.4 * u, a: 1 - seg(t, 0.8, 1) }; } });
      after(H, () => { cue('glass'); cue('frost_hit'); crystals(p.x, p.y, 34, 'frost', { speed: 620, size: 17, up: 160 }); stars(p.x, p.y, 16, 'ice', { r: 60, speed: 320 }); add(K.ring, p.x, p.y, { w: 70, grow: 4, q: 0.06, pal: 'ice', life: 0.4, add: 0.5 }); base.addDecal(p.x, p.y + h * 0.4, 'frost', 130); shake(12); });
    },
    zap({ p, w, h, draw }) { // the bolt again and again: a white flash, a black shape, and it falls as cinders
      cue('lightning'); cue('shock'); const bolt = () => { arc({ x: p.x + rnd(-80, 80), y: Math.max(0, p.y - 420) }, p, { w: 32, life: 0.12, forks: 4, jag: 46, segs: 10 }); boltRing(p.x, p.y, w * 0.5, 'lightning', 5); glow(p.x, p.y, w * 1.3, 'lightning', 0.1); shake(7); }; [0, 0.13, 0.27, 0.42].forEach((t) => after(t, bolt)); after(0.27, () => cue('shock', { rate: 0.8 }));
      run(1.3, (t) => { if (t < 0.4) return; const u = seg(t, 0.42, 0.95), y = p.y - h * 0.5 + h * u, W = w * 0.5 * Math.sqrt(Math.max(0.05, 1 - (2 * u - 1) ** 2)); times(3, () => add(K.rock, p.x + rnd(-W, W), y, { w: rnd(3, 8), pal: Math.random() < 0.25 ? 'lightning' : 'smoke', vx: rnd(-40, 40), vy: rnd(0, 60), grav: 700, life: rnd(0.4, 0.8), env: [0, 0.6], layer: 3 })); if (Math.random() < 0.4) smoke(p.x + rnd(-W, W), y, 36, { alpha: 0.5, vy: -70 }); });
      draw({ dur: 1.3, cut: whole, tone: (t) => (t < 0.4 ? (Math.floor(t * 22) % 2 ? COAL : WHITE) : COAL), eat: (t) => [seg(t, 0.42, 0.95), 0, 1], act: (t) => ({ x: t < 0.4 ? rnd(-5, 5) : 0, y: t < 0.4 ? rnd(-4, 4) : 0, r: t < 0.4 ? rnd(-0.05, 0.05) : 0 }) });
    },
    melt({ p, w, h, draw }) { // it runs down like wax into a puddle
      cue('poison'); light(p.x, p.y, 460, 'poison', 1.3, 0.5); run(1.15, (t) => { const y = p.y - h * 0.5 + h * 0.95 * seg(t, 0.05, 1); times(1.6, () => flame(p.x + rnd(-w * 0.4, w * 0.4), rnd(y, p.y + h * 0.5), rnd(12, 24), { pal: 'poison', vy: rnd(60, 160), grav: 260, life: rnd(0.3, 0.5), layer: 3 })); if (Math.random() < 0.6) add(K.bubble, p.x + rnd(-w * 0.5, w * 0.5), p.y + h * 0.48, { w: rnd(5, 15), pal: 'poison', vy: rnd(-110, -40), life: rnd(0.4, 0.8), layer: 3 }); });
      after(0.3, () => base.addDecal(p.x, p.y + h * 0.5, 'poison', 130)); after(0.55, () => cue('poison', { rate: 0.75, vol: 0.7 }));
      draw({ dur: 1.25, cut: () => strips(7, 0), tone: (t) => blend(NONE, SICK, seg(t, 0, 0.35)), eat: (t) => [seg(t, 0.25, 1) * 0.9, 0, 1], act: (t, q, i) => { const u = seg(t, 0.05 + ((i * 3) % 7) * 0.035, 0.98), sy = 1 - 0.86 * u ** 1.6; return { x: (q.x - 50) * 0.5 * u, y: h * 0.5 * (1 - sy) + 18 * u, r: 0, sx: 1 + 0.55 * u, sy, a: 1 - seg(t, 0.88, 1) }; } });
    },
    light({ p, w, h, draw }) { // it is lifted out of the frame and becomes light and feathers
      cue('choir'); cue('bell'); base.stageDim(0.4, 1.1, 0.1, 0.4); add(K.pillar, p.x, p.y - 150, { w: w * 0.75, h: 340, pal: 'holy', life: 1.4, add: 0.5, alpha: 0.7, env: [0.15, 0.6], layer: 1 }); light(p.x, p.y, 620, 'holy', 1.3, 0.6); sprite(RO.grandCross, p.x, p.y + h * 0.4, w * 0.9, { life: 1, squash: 0.42, env: [0.1, 0.6], layer: 1, vrot: 0.6 });
      run(1.2, (t) => { if (Math.random() < 0.55) { const q = sprite(MV.feather, p.x + rnd(-w * 0.5, w * 0.5), p.y + rnd(-h * 0.4, h * 0.4) - 60 * t, rnd(14, 26), { rot: rnd(0, TAU), vrot: rnd(-2, 2), vx: rnd(-60, 60), vy: rnd(-170, -60), life: rnd(0.7, 1.2), layer: 3 }); if (!q) add(K.leaf, p.x + rnd(-60, 60), p.y, { w: 12, h: 9, pal: 'holy', vy: -120, life: 0.9, layer: 3 }); } stars(p.x + rnd(-w * 0.5, w * 0.5), p.y + rnd(-h * 0.5, h * 0.5) - 60 * t, 2, 'holy', { angle: -Math.PI / 2, spread: 0.8, speed: 260 }); });
      draw({ dur: 1.3, cut: whole, tone: (t) => blend(NONE, GOLD, seg(t, 0, 0.4)), eat: (t) => [seg(t, 0.3, 1), 0, -0.35], act: (t) => ({ x: 0, y: -70 * ease(t), r: 0, s: 1 + 0.08 * t }) });
    },
    void({ p, w, h, draw }) { // a hole opens behind it and pulls every piece in
      cue('dark_portal'); base.stageDim(0.55, 1.2, 0.1, 0.4); let a = 0; sprite(SPR.dark, p.x, p.y, w * 0.95, { life: 1.15, vrot: -9, env: [0.15, 0.85], layer: 1 }); run(1.05, (t, dt) => { a += dt * 9; times(2, () => { const b = a + rnd(0, TAU), r = rnd(110, 210) * (1 - 0.5 * t); smoke(p.x + Math.cos(b) * r, p.y + Math.sin(b) * r * 0.8, 34, { pal: Math.random() < 0.6 ? 'shadow' : 'smoke', alpha: 0.7, life: 0.4, grow: 0.5, layer: 3, vx: -Math.cos(b) * 260 - Math.sin(b) * 160, vy: -Math.sin(b) * 210 + Math.cos(b) * 130 }); }); rays(p.x, p.y, 1, 120, 260, -1, 'shadow', 0.24); });
      draw({ dur: 1.1, cut: shards, tone: (t) => blend(NONE, DARK, seg(t, 0, 0.4)), act: (t, q) => { const ax = ((q.x - 50) / 100) * w, ay = ((q.y - 50) / 100) * h, l = Math.hypot(ax, ay), u = seg(t, 0.12 + 0.22 * (1 - l / (w * 0.7)) * 0.6, 0.95) ** 1.7, g = 5.2 * u, c = Math.cos(g), s = Math.sin(g), k = 1 - u; return { x: (ax * c - ay * s) * k - ax, y: (ax * s + ay * c) * k - ay, r: g, s: 1 - 0.94 * u }; } });
      after(1.02, () => { cue('sub_drop'); cue('pop', { rate: 0.6 }); add(K.ring, p.x, p.y, { w: 40, grow: 5, q: 0.05, pal: 'shadow', life: 0.4, add: 0.5 }); glow(p.x, p.y, 90, 'shadow', 0.2); stars(p.x, p.y, 14, 'shadow', { r: 10, speed: 340 }); shake(6); });
    },
    rip({ p, w, h, draw }) { // claws from both sides; the strips are pulled their own ways
      cue('claw'); after(0.13, () => cue('claw', { rate: 0.85 })); [-1, 1].forEach((s, j) => after(j * 0.13, () => { for (let i = 0; i < 4; i++) add(K.slash, p.x + (i - 1.5) * w * 0.23, p.y, { w: h * 0.62, h: h * 0.24, rot: Math.PI / 2 + 0.3 * s, pal: 'physical', life: 0.3, q: 0.3, add: 0.25, layer: 3, delay: i * 0.012 }); sparks(p.x, p.y, 18, 'gold', { angle: Math.PI / 2 + 0.3 * s, spread: 0.8, speed: 640 }); shake(6); }));
      draw({ dur: 1.15, cut: () => strips(5, 0.28), tone: () => EDGE, act: (t, q, i) => { const u = seg(t, 0.2, 1), e = 1 - (1 - u) ** 2, s = i % 2 ? 1 : -1; return { x: (q.x - 50) * 1.7 * e, y: s * 120 * e + 210 * u * u, r: s * 0.55 * u, sx: 1 - 0.35 * u, a: 1 - seg(t, 0.74, 1) }; } }); after(0.24, () => { cue('swish'); dust(p.x, p.y + 20, 12, 60, 260); });
    },
    chomp({ p, w, h, draw }) { // enormous jaws; the middle is gone, the crumbs fall
      const D = 0.17, W = w * 0.78; const top = sprite(MV.fangs, p.x, p.y - h, W, { life: 1, env: [0.05, 0.8], layer: 3 }), low = sprite(MV.fangs, p.x, p.y + h, W, { h: -W, life: 1, env: [0.05, 0.8], layer: 3 }); cue('swish');
      const jaw = (e) => { if (top) top.y = p.y - h * (0.95 - 0.62 * e); if (low) low.y = p.y + h * (0.95 - 0.62 * e); }; jaw(0); run(D, (u) => jaw(u * u)).then(() => { cue('slam'); cue('claw', { rate: 0.7 }); shake(13); sparks(p.x, p.y, 26, 'gold', { speed: 640 }); chunks(p.x, p.y, 20, 'stone', { size: 10, speed: 420, up: 140 }); glow(p.x, p.y, w, 'physical', 0.12); run(0.6, (u) => { const m = Math.sin(u * 24) * 0.08 * (1 - u); jaw(1 - Math.abs(m)); }); [0.2, 0.38].forEach((t) => after(t, () => { cue('claw', { rate: 0.6, vol: 0.5 }); chunks(p.x, p.y + 20, 9, 'stone', { size: 7, up: 60 }); })); });
      draw({ dur: 1.0, cut: () => sliced([[[50, 36], [0.12, 1]], [[50, 66], [-0.1, 1]], [[34, 50], [1, 0.2]], [[67, 50], [1, -0.2]]]), tone: () => EDGE, act: (t, q) => { const u = seg(t, D, 1), mid = Math.abs(q.y - 50) < 20; return mid ? { x: 0, y: 0, r: 0, s: 1 - seg(t, D, D + 0.1) * 0.98 } : { x: (q.x - 50) * 2.2 * u, y: (q.y < 50 ? 1 : 0.4) * (90 * u + 360 * u * u) - 60 * Math.sin(u * Math.PI), r: (q.x - 50) * 0.06 * u, s: 1 - 0.45 * u, a: 1 - seg(t, 0.75, 1) }; } });
    },
    launch({ p, w, h, d, draw }) { // up, up and away: a last twinkle in the sky
      const s = Math.cos(d) < -0.05 ? -1 : 1, D = 0.95, to = { x: clamp(p.x + s * 560, 120, 1480), y: Math.min(80, p.y - 40) }; cue('boom'); cue('whoosh'); add(K.ring, p.x, p.y, { w: 80, grow: 4, q: 0.07, pal: 'gold', life: 0.36, add: 0.5 }); dust(p.x, p.y + h * 0.4, 20, 80, 420); rays(p.x, p.y, 18, 60, 300, 1, 'gold', 0.28); shake(14, -Math.PI / 2);
      const at = (u) => { const e = ease(u); return { x: (to.x - p.x) * e, y: (to.y - p.y) * e - 150 * Math.sin(Math.PI * u) * (p.y > 450 ? 1 : 0.25) }; }; run(D, (u) => { const q = at(u), k = 1 - 0.9 * u; if (u < 0.9) { smoke(p.x + q.x, p.y + q.y, 46 * k + 6, { pal: 'dust', alpha: 0.55, life: 0.5, layer: 2 }); add(K.streak, p.x + q.x, p.y + q.y, { w: 50 * k + 10, h: 6 * k + 2, rot: Math.atan2(to.y - p.y, to.x - p.x), pal: 'gold', life: 0.2, add: 0.6 }); } });
      draw({ dur: D, cut: whole, tone: () => NONE, act: (t) => { const q = at(t); return { x: q.x, y: q.y, r: s * 15 * t, s: Math.max(0.03, (1 + 0.35 * Math.sin(Math.min(1, t * 5) * Math.PI)) * (1 - 0.96 * ease(t))) }; } });
      after(D, () => { cue('ping'); add(K.star, to.x, to.y, { w: 74, pal: 'gold', life: 0.55, add: 0.9, vrot: 3, grow: 1.4, env: [0.15, 0.4], layer: 3 }); add(K.star, to.x, to.y, { w: 34, pal: 'lightning', life: 0.4, add: 0.9, vrot: -4, layer: 3 }); glow(to.x, to.y, 80, 'gold', 0.4); });
    },
    squash({ p, w, h, draw }) { // flat as a card, it springs back too far, and pops
      cue('slam'); shake(13, Math.PI / 2); dust(p.x, p.y + h * 0.45, 22, 90, 460); fissure({ x: p.x, y: p.y + h * 0.48 }, 7, 220, 'gold', 0.35); const POP = 0.62, D = 1.05;
      draw({ dur: D, cut: whole, tone: () => NONE, act: (t) => { const a = seg(t, 0, 0.1), b = seg(t, 0.42, POP); let sy = 1 - 0.84 * a + Math.sin(t * 70) * 0.02 * (1 - b), sx = 1 + 0.45 * a; if (b) { sy = 0.16 + 1.15 * ease(b); sx = 1.45 - 0.32 * b; } return { x: 0, y: h * 0.5 * (1 - sy) + h * 0.02, r: 0, sx, sy, a: t > POP ? 0 : 1 }; } });
      after(D * 0.42, () => cue('swish', { rate: 1.3 })); after(D * POP, () => { cue('pop'); cue('burst', { vol: 0.6 }); glow(p.x, p.y, w * 1.2, 'gold', 0.18); add(K.ring, p.x, p.y, { w: 60, grow: 4.4, q: 0.06, pal: 'gold', life: 0.36, add: 0.5 }); times(26, () => add(K.bubble, p.x + rnd(-30, 30), p.y + rnd(-40, 40), { w: rnd(6, 17), pal: ['heal', 'red', 'gold', 'ice'][Math.floor(Math.random() * 4)], vx: rnd(-420, 420), vy: rnd(-520, -60), grav: 900, life: rnd(0.5, 0.9), layer: 3 })); stars(p.x, p.y, 20, 'gold', { r: 40, speed: 420 }); });
    },
    pierce({ p, w, h, d, draw }) { // one after another they go in; it stands there full of holes, and topples
      const N = 6, S = 0.085, c = Math.cos(d), s = Math.sin(d), H = N * S; for (let i = 0; i < N; i++) { const q = { x: p.x + rnd(-w * 0.3, w * 0.3), y: p.y + rnd(-h * 0.32, h * 0.28) }; after(i * S, () => { cue('hit_light', { rate: 1 + i * 0.06 }); add(K.streak, q.x - c * 60, q.y - s * 60, { w: 210, h: 9, rot: d, pal: 'gold', life: 0.16, add: 0.7, layer: 3 }); glow(q.x, q.y, 56, 'gold', 0.1); sparks(q.x, q.y, 9, 'gold', { angle: d, spread: 0.7, speed: 640 }); add(K.ball, q.x, q.y, { w: 9, pal: 'smoke', life: H - i * S + 0.24, env: [0, 0.95], layer: 3 }); shake(3, d); }); }
      const D = 1.2, F0 = (H + 0.1) / D; draw({ dur: D, cut: whole, tone: () => NONE, act: (t) => { const u = seg(t, F0, 0.9) ** 2, k = Math.max(0.05, 1 - 0.95 * u); return { x: t < F0 ? rnd(-3, 3) : 0, y: h * 0.5 * (1 - k), r: 0, sx: 1 + 0.12 * u, sy: k, a: 1 - seg(t, 0.92, 1) }; } });
      after(H + 0.1 + (0.9 - F0) * D * 0.9, () => { cue('thud'); dust(p.x, p.y + h * 0.5, 20, 90, 380); chunks(p.x, p.y + h * 0.45, 16, 'stone', { size: 8, up: 180 }); shake(9, Math.PI / 2); });
    }
  };
  // img: the Hero's picture · box: { x, y, w, h } on the stage · d: direction of the blow. Returns false when the portrait cannot be drawn (then the old burst plays)
  function fall(kind, img, box, d = -Math.PI / 2) {
    const f = F[kind] || F.shatter, p = { x: box.x, y: box.y }; let ok = false;
    f({ p, w: box.w, h: box.h, d, draw: (o) => { ok = G.finishPortrait(img, { ...p, w: box.w, h: box.h, ...o, pieces: o.cut() }); base.start(); } }); camera(p, 1.2); return ok;
  }
  return { fall, kinds: Object.keys(F) };
}
