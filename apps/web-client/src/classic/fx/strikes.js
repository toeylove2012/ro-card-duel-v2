// Damage effects shared by every card, by KIND of damage (not by card): a storm of ice, a swung weapon (ball and chain, axe, club),
// flying cuts, thrown stars, a dragon's breath, meteors, crystals out of the ground, a beam. Which card uses which kind and in which
// colour is read off its ART (what does it hold, what is it doing): STRIKE in classic/helpers.js.
// Each one: a body with weight -> contact on the targets themselves -> what it leaves behind. The promise resolves AT contact,
// so the number, the knock-back and the sound land on the same frame.
import { SPR, K, WIPE } from './gl.js';
import { createMoves } from './moves.js';
import { createShadow } from './sl.js';

const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mid = (pts) => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length });

export function createStrikes({ tech, roSkills, add, run, after, times, safe, sfx, base, shake, camera, glow, light, smoke, sparks, stars, dust, chunks, crystals, fissure, cross, blade, flame, arc, sprite, fly, between, impact }) {
  let big = true; const zoom = (p, z) => { if (big) camera(p, z); }; // the camera only leans in for a heavy hit
  // ---------- ice ----------
  // one crystal that shoots up out of the ground, leaning by `rot`
  const spike = (x, y, h, rot, o = {}) => add(K.ice, x + Math.sin(rot) * h, y - Math.cos(rot) * h, { w: h * rnd(0.2, 0.27), h, rot, pal: 'frost', life: 0.72, env: [0, 0.9], layer: 2, ...o });
  function iceBurst(p, k = 1, delay = 0, pal = 'frost') {
    const cold = pal === 'frost', air = cold ? 'ice' : pal === 'stone' ? 'dust' : pal;
    const y = p.y + 62 * k, set = [[-50, -0.46, 74], [-27, -0.2, 96], [30, 0.23, 90], [54, 0.52, 68], [-72, -0.86, 40], [74, 0.9, 42], [-6, -0.05, 56], [13, 0.12, 44]];
    after(delay, () => {
      glow(p.x, p.y + 20, 150 * k, air, 0.2, { grow: 1.5 }); light(p.x, p.y + 40, 380 * k, air, 0.6, 0.5);
      set.forEach(([dx, r, h], i) => spike(p.x + dx * k * 0.86, y - (i > 3 ? -4 : 6), h * k * rnd(0.9, 1.12), r + rnd(-0.06, 0.06), { delay: (i % 4) * 0.018, pal }));
      times(9 * k, () => { const a = rnd(0, TAU); smoke(p.x + Math.cos(a) * 40, y + Math.sin(a) * 12, rnd(26, 44) * k, { pal: air, alpha: 0.55, vx: Math.cos(a) * 230, vy: Math.sin(a) * 60 - 20, drag: 0.9, life: rnd(0.5, 0.9), layer: 1 }); });
      crystals(p.x, y - 20, 12 * k, pal, { speed: 420, up: 210, size: 12 }); base.addDecal(p.x, p.y + 34, cold ? 'frost' : 'crack', 78 * k);
      after(0.60, () => { crystals(p.x, p.y + 6, 16 * k, pal, { speed: 300, size: 15, up: 60 }); stars(p.x, p.y, 7 * k, air, { r: 46 }); times(4, () => smoke(p.x + rnd(-40, 40), p.y + rnd(-20, 40), rnd(30, 44) * k, { pal: air, alpha: 0.35, life: 0.6 })); });
    });
  }
  // a blizzard winds up around the whole row, tightens, holds its breath, and every target is run through at once
  function iceStorm(pts, power = 1) {
    const c = mid(pts), half = Math.max(...pts.map((p) => Math.abs(p.x - c.x))), RX = clamp(half + 190, 330, 620), RY = 118, T = 0.86; let t = 0;
    sfx('cast', 'ice'); after(T - 0.42, () => sfx('aoe', 'ice', power));
    light(c.x, c.y, RX * 1.5, 'ice', T + 0.5, 0.42);
    const squeeze = () => { const u = t / T; return u < 0.72 ? 1.16 - 0.16 * Math.min(1, u / 0.3) : 1 - 0.5 * ((u - 0.72) / 0.28) ** 2; };
    // everything in the storm rides the same ring: behind the row it is small and pale, in front of it large
    const ride = (k, o, a, r, lift, sp, turn) => add(k, c.x, c.y, { pal: 'ice', vx: 0, vy: 0, ...o, follow: (p, dt) => {
      a += dt * sp * (2.4 + 5.6 * Math.min(1, t / T)); const s = Math.sin(a), q = squeeze(), f = 0.78 + 0.3 * s; p.x = c.x + Math.cos(a) * RX * r * q; p.y = c.y + 26 + s * RY * r * q - lift * (0.7 + 0.5 * t); p.layer = s > 0 ? o.front ?? 3 : 0;
      if (turn) p.rot = Math.atan2(Math.cos(a) * RY, -Math.sin(a) * RX) + (turn === 2 ? Math.PI / 2 : 0); p.alpha = (o.alpha ?? 1) * f; } });
    run(T * 0.72, () => {
      times(2, () => ride(K.streak, { w: rnd(70, 150), h: rnd(3, 6.5), life: rnd(0.3, 0.5), add: 0.35, alpha: 0.85, env: [0.25, 0.6] }, rnd(0, TAU), rnd(0.72, 1.2), rnd(-24, 120), 1, 1));
      times(1.5, () => ride(K.shard, { w: rnd(4, 8), h: rnd(12, 24), pal: 'frost', life: rnd(0.35, 0.6), env: [0.15, 0.8] }, rnd(0, TAU), rnd(0.6, 1.15), rnd(-20, 100), 1.15, 2));
      times(1.6, () => ride(K.smoke, { w: rnd(48, 92), h: rnd(26, 44), life: rnd(0.45, 0.75), alpha: 0.34, env: [0.3, 0.5], front: 1, seed: Math.random() }, rnd(0, TAU), rnd(0.7, 1.12), rnd(-10, 80), 0.9, 1));
      times(2, () => add(K.star, c.x + rnd(-RX, RX), c.y + rnd(-190, -20), { w: rnd(3, 9), pal: 'ice', vx: rnd(-420, -200), vy: rnd(120, 300), life: rnd(0.3, 0.55), add: 0.7 }));
    });
    run(T, (u, dt) => { t += dt; });
    // the painted vortex turns on the ground under the row: two discs at their own speed, drawn tight at the end
    [[0.86, -7, 0.9, 0], [0.55, -11, 0.75, 1.4]].forEach(([r, sp, al, rot]) => { let a = rot; sprite(SPR.storm, c.x, c.y + 40, RX * r, { life: T + 0.12, squash: 0.4, alpha: al, layer: 0, env: [0.25, 0.86], follow: (q, dt) => { a += dt * sp * (0.35 + 1.1 * (t / T)); q.rot = a; q.w = q.h = RX * r * squeeze(); } }); });
    pts.forEach((p, i) => after(T * (0.25 + 0.4 * (i / pts.length)), () => { base.addDecal(p.x, p.y + 34, 'frost', 54); times(3, () => add(K.shard, p.x + rnd(-44, 44), p.y + rnd(20, 62), { w: 5, h: rnd(12, 22), rot: rnd(-0.6, 0.6), pal: 'frost', life: 0.5, env: [0.2, 0.7], layer: 2 })); }));
    return safe(after(T, () => {
      const order = [...pts].sort((a, b) => Math.abs(a.x - c.x) - Math.abs(b.x - c.x)), k = pts.length > 5 ? 0.8 : 0.95; order.forEach((p, i) => iceBurst(p, k, i * 0.022));
      blade(c.x, c.y + 56, RX * 1.7, 'ice', 0); fissure({ x: c.x, y: c.y + 58 }, 8, RX * 0.72, 'ice', 0.4); times(16, (i, n) => { const a = (i / n) * TAU; smoke(c.x + Math.cos(a) * RX * 0.5, c.y + 50 + Math.sin(a) * 40, rnd(44, 70), { pal: 'ice', alpha: 0.45, vx: Math.cos(a) * 420, vy: Math.sin(a) * 120, drag: 0.9, life: rnd(0.6, 1.1) }); });
      shake(8 + 5 * power); zoom(c, 0.7);
      run(1.1, () => times(0.8, () => add(K.star, c.x + rnd(-RX, RX), c.y + rnd(-150, 0), { w: rnd(3, 8), pal: 'ice', vx: rnd(-40, 40), vy: rnd(40, 95), life: rnd(0.7, 1.2), add: 0.7, env: [0.2, 0.5] })));
    }), T);
  }

  // ---------- heavy steel: a spiked ball on a chain, or a war hammer ----------
  // blunt: a flash, a short ring, broken ground. No cut lines: those belong to blades
  function blunt(p, k = 1, pal = 'physical') {
    const { x, y } = p; glow(x, y, 84 * k, pal, 0.1, { grow: 1.5, alpha: 0.7 }); light(x, y, 360 * k, pal, 0.32, 0.45);
    add(K.ring, x, y + 6, { w: 40 * k, grow: 2.9, q: 0.2, pal, life: 0.24, add: 0.35, squash: 0.86, layer: 3 }); sparks(x, y, 15 * k, pal, { speed: 560, len: 9 });
    chunks(x, y + 26, 7 * k, 'stone', { size: 8, speed: 330, up: 230, r: 30 }); dust(x, y + 32, 8, 38 * k, 200 * k);
  }
  function heavyHit(p, k = 1, pal = 'physical') {
    const { x, y } = p; sfx('impact', 'physical', 1.2 * k); blunt(p, 1.35 * k, 'physical'); if (pal !== 'physical') { glow(x, y, 120 * k, pal, 0.3, { grow: 1.3, alpha: 0.45 }); sparks(x, y, 22 * k, pal, { speed: 640, len: 15 }); stars(x, y, 8 * k, pal, { r: 40, speed: 260 }); }
    base.addDecal(x, y + 30, 'crack', 74 * k); chunks(x, y + 34, 11 * k, 'stone', { size: 13, speed: 430, up: 340, r: 44 }); dust(x, y + 36, 9, 58 * k, 330 * k);
    shake(9 * k + 3); zoom(p, 0.9 * k);
  }
  function chainTo(from, S, life) { for (let i = 0; i < 11; i++) add(K.chain, from.x, from.y, { w: 10, h: 7.5, q: 2, pal: 'steel', life, layer: 2, follow: (p) => { const at = (u) => ({ x: from.x + (S.x - from.x) * u, y: from.y + (S.y - from.y) * u + Math.sin(u * Math.PI) * S.sag }), a = at(i / 11), b = at((i + 1) / 11); p.x = (a.x + b.x) / 2; p.y = (a.y + b.y) / 2; p.w = Math.hypot(b.x - a.x, b.y - a.y) / 2 + 2; p.rot = Math.atan2(b.y - a.y, b.x - a.x); p.q = Math.max(1, Math.round(p.w / 9)); p.alpha = S.a; } }); }
  // winds up in a circle over the thrower, flies, and stops dead in the target. `sweep`: the ball is dragged through all of them
  function heavy(from, pts, { shape = 'ball', pal = 'physical', sweep = false } = {}) {
    const chain = shape === 'ball', tint = pal === 'physical' ? 'steel' : pal, own = chain ? 'steel' : shape === 'axe' && pal !== 'physical' ? pal : 'steel';
    const R = chain ? 46 : 62, W = 0.40, L = sweep ? 0.36 : 0.15, hand = { x: from.x, y: from.y - 18 }, S = { x: hand.x, y: hand.y, sag: 0, spin: 0, a: 1 }, kind = chain ? K.mace : K.hammer, life = W + L + 0.62;
    const body = add(kind, S.x, S.y, { w: R, pal: own, q: shape === 'axe' ? 1 : shape === 'club' ? 2 : 0, life, layer: 2, follow: (p) => { p.x = S.x; p.y = S.y; p.alpha = S.a; if (chain) p.q = S.spin; else p.rot = S.spin; } }); if (chain) chainTo(hand, S, life); if (!body) return Promise.resolve();
    const list = [...pts].sort((a, b) => a.x - b.x), aim = sweep ? { x: list[0].x - 120, y: list[0].y + 10 } : list[0], dir = Math.sign(aim.x - from.x) || 1; let px = S.x, py = S.y, a = -Math.PI / 2;
    const trail = (w, al) => { const l = Math.hypot(S.x - px, S.y - py), r = Math.atan2(S.y - py, S.x - px); if (l > 5) { add(K.streak, (S.x + px) / 2, (S.y + py) / 2, { w: l * 0.75 + 16, h: w, rot: r, pal: tint, life: 0.24, alpha: al, add: 0.55, env: [0, 0.1], layer: 1 }); add(kind, S.x, S.y, { w: R * 0.97, pal: own, q: chain ? S.spin : body.q, rot: chain ? 0 : S.spin, life: 0.09, alpha: 0.28, layer: 0, env: [0, 0] }); } px = S.x; py = S.y; };
    sfx('throw', 'physical'); light(from.x, from.y, 260, pal, W, 0.34);
    const whirl = chain && sprite(SPR.flail, hand.x, hand.y - 8, 58, { life: W + 0.1, env: [0.15, 0.82], grow: 1, vrot: 0, layer: 3 }); let w1 = 0; if (whirl) whirl.follow = (q, dt) => { w1 += dt; const u = Math.min(1, w1 / W); q.rot += dir * dt * (8 + 26 * u * u); q.w = q.h = 56 + 74 * u; };
    return safe(run(W, (u, dt) => { // the wind-up: twice around, faster and wider
      a += dir * dt * (7 + 30 * u * u); const r = 26 + 74 * u; S.x = hand.x + Math.cos(a) * r; S.y = hand.y - 22 * u + Math.sin(a) * r * 0.62; S.spin += dt * (chain ? 6 : 16 + 14 * u) * dir; if (whirl) S.a = clamp((u - 0.8) * 6, 0, 1); trail(R * 0.8, 0.5 * u * S.a); if (u > 0.5) dust(from.x, from.y + 60, 0.5, 26, 130, { alpha: 0.5 });
    }), W).then(() => { const s0 = { x: S.x, y: S.y }; return safe(run(L, (u, dt) => {
      if (!sweep) { const e = u * u * 0.6 + u * 0.4; S.x = s0.x + (aim.x - s0.x) * e; S.y = s0.y + (aim.y - s0.y) * e - Math.sin(e * Math.PI) * 46; S.sag = 10 * (1 - e); }
      else if (u < 0.3) { const e = u / 0.3; S.x = s0.x + (aim.x - s0.x) * e; S.y = s0.y + (aim.y - s0.y) * e; }
      else { const e = (u - 0.3) / 0.7, end = list[list.length - 1].x + 110, was = S.x; S.x = aim.x + (end - aim.x) * e; S.y = aim.y + Math.sin(e * Math.PI) * 26; for (const p of list) if (was < p.x && S.x >= p.x) { blunt(p, 1.05); sparks(p.x, p.y, 16, pal, { speed: 700, angle: 0, spread: 1.1, len: 16 }); if (pal !== 'physical') glow(p.x, p.y, 130, pal, 0.28); base.addDecal(p.x, p.y + 30, 'crack', 58); } }
      S.spin += dt * (chain ? 13 : 30) * dir; trail(R, 0.75);
    }), L); }).then(() => {
      S.a = 1; if (chain) (sweep ? [mid(list)] : [list[0]]).forEach((p) => sprite(SPR.flail, p.x, p.y, sweep ? 190 : 110, { life: 0.4, vrot: 9 * dir, grow: 1.25, env: [0.05, 0.3], alpha: 0.8, layer: 1, squash: sweep ? 0.6 : 1 }));
      if (sweep) { sfx('impact', 'physical', 1.4); shake(13); zoom(mid(list), 0.8); } else heavyHit(list[0], 1.05, pal);
      const s1 = { x: S.x, y: S.y }; run(0.42, (u) => { if (u < 0.24) return; const e = (u - 0.24) / 0.76; if (chain) { const q = e * e; S.x = s1.x + (hand.x - s1.x) * q; S.y = s1.y + (hand.y - s1.y) * q - Math.sin(q * Math.PI) * 40; S.sag = 34 * (1 - q); S.spin -= 0.25 * dir; } else { S.y = s1.y - 60 * e; S.spin += 0.2 * dir; } S.a = clamp((1 - e) * 3, 0, 1); }).then(() => { S.a = 0; if (body) body.life = 0; });
    });
  }

  // ---------- flying cuts: wind, or the wave a burning / frozen blade throws ----------
  const gust = (x, y, dir, n, r, pal) => times(n, () => { const o = rnd(-r, r); add(K.streak, x - Math.sin(dir) * o, y + Math.cos(dir) * o, { w: rnd(26, 74), h: rnd(2, 4), rot: dir, vx: Math.cos(dir) * 700, vy: Math.sin(dir) * 700, pal, life: rnd(0.14, 0.26), add: 0.4, alpha: 0.7, env: [0.2, 0.5] }); });
  function windCut(p, k = 1, pal = 'wind') {
    const { x, y } = p, air = pal === 'wind'; sfx('impact', air ? 'wind' : pal === 'ice' || pal === 'fire' ? pal : 'physical', k); glow(x, y, 100 * k, pal, 0.15); light(x, y, 320 * k, pal, 0.35, 0.36);
    if (air) sprite(SPR.wind + WIPE, x, y, 116 * k, { rot: rnd(2.2, 2.9), life: 0.42, grow: 1.12 }); else if (pal === 'red' || pal === 'shadow') sprite(SPR.dark + WIPE, x, y, 124 * k, { rot: rnd(-0.3, 0.3), life: 0.46, grow: 1.1 });
    [-0.75, 0.55, -0.15].forEach((r, i) => blade(x, y, (200 - i * 26) * k, pal, r + rnd(-0.1, 0.1), i * 0.045)); base.addDecal(x, y + 26, pal === 'fire' ? 'scorch' : pal === 'ice' ? 'frost' : 'crack', 48 * k);
    if (pal === 'fire' || pal === 'red') times(12 * k, () => { const a = rnd(0, TAU), v = rnd(60, 300) * k; flame(x, y, rnd(26, 46) * k, { h: rnd(18, 28) * k, rot: a, pal: pal === 'fire' ? 'fire' : 'red', vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, drag: 0.88, grav: -140, life: rnd(0.3, 0.6) }); });
    if (pal === 'ice') crystals(x, y, 12 * k, 'frost');
    if (air) { times(14 * k, (i, n) => { let a = (i / n) * TAU, t = 0; const r0 = rnd(30, 74) * k, lift = rnd(20, 110); add(K.streak, x, y, { w: rnd(18, 40), h: rnd(2, 3.6), pal, life: rnd(0.4, 0.62), add: 0.35, alpha: 0.85, env: [0.15, 0.5], follow: (q, dt) => { t += dt; a += dt * 9; const r = r0 * (1 + t); q.x = x + Math.cos(a) * r; q.y = y + 40 + Math.sin(a) * r * 0.36 - lift * t * 2; q.rot = Math.atan2(Math.cos(a) * 0.36, -Math.sin(a)); } }); }); // a small whirl is left spinning
      times(6 * k, () => add(K.leaf, x + rnd(-30, 30), y + rnd(-20, 30), { w: rnd(7, 12), pal, vx: rnd(-220, 220), vy: rnd(-260, -80), grav: 260, drag: 0.96, vrot: rnd(-8, 8), rot: rnd(0, TAU), life: rnd(0.6, 1), layer: 2 })); }
    else sparks(x, y, 16 * k, pal, { speed: 560 });
  }
  function cuts(from, pts, { pal = 'wind', pal2 = pal, sweep = false, k = 1 } = {}) {
    const D = sweep ? 0.34 : k < 0.8 ? 0.14 : 0.22, c = mid(pts), jobs = sweep ? pts : [pts[0]]; sfx('throw', pal === 'wind' ? 'wind' : 'physical'); glow(from.x, from.y, 90, pal, 0.2); gust(from.x, from.y, Math.atan2(c.y - from.y, c.x - from.x), 12 * k, 60, pal);
    const send = (p, off, lag, size, q) => { const o = { x: from.x + off, y: from.y }, dir = Math.atan2(p.y - o.y, p.x - o.x), pic = q === 'wind' ? SPR.wind : q === 'red' || q === 'shadow' ? SPR.dark : -1, art = pic >= 0 && sprite(pic, o.x, o.y, size, { rot: dir + Math.PI, life: D + lag + 0.02, alpha: 0, env: null }), b = art || add(K.moon, o.x, o.y, { w: size, h: size * 1.2, rot: dir, pal: q, life: D + lag + 0.02, add: 0.2, layer: 2, alpha: 0 }); return run(D, (u) => { if (!b) return; const e = u * u * 0.5 + u * 0.5, bow = Math.sin(e * Math.PI) * off * 1.1; b.alpha = Math.min(1, u * 6); b.w = size * (0.6 + 0.4 * u) * (art ? 1.5 : 1); b.h = b.w * (art ? 1 : 1.2); b.x = o.x + (p.x - o.x) * e + bow; b.y = o.y + (p.y - o.y) * e; gust(b.x, b.y, dir, 1.4, size * 0.7, q); if (q === 'fire' || q === 'red') flame(b.x + rnd(-size, size) * 0.5, b.y + rnd(-size, size) * 0.4, rnd(22, 36), { pal: q, life: rnd(0.18, 0.34) }); add(b.k, b.x, b.y, { w: b.w, h: b.h, rot: b.rot, pal: q, q: b.q, life: 0.12, alpha: 0.3, add: 0.6, layer: 1, env: [0, 0] }); }, lag).then(() => { if (b) b.life = 0; }); };
    let last; jobs.forEach((p, i) => { const q = i % 2 ? pal2 : pal; if (sweep) last = send(p, (p.x - from.x) * 0.12, i * 0.03, 66, q); else if (k < 0.8) last = send(p, rnd(-70, 70), 0, 46, q); else { send(p, -58, 0, 44, pal2); send(p, 58, 0.03, 44, pal); last = send(p, 0, 0.05, 66, pal); } });
    return safe(last, D + 0.3).then(() => { jobs.forEach((p, i) => windCut(p, sweep ? 0.8 : k, i % 2 ? pal2 : pal)); shake(sweep ? 9 : 6 * k); });
  }

  // ---------- a dragon's breath ----------
  // fire (or frost) poured out of the caster; for a whole row the jet is swept across it
  function breath(from, pts, { pal = 'fire', sweep = false } = {}) {
    const list = [...pts].sort((a, b) => a.x - b.x), D = sweep ? 0.62 : 0.40, o = { x: from.x, y: from.y - 30 }, hit = new Set(), a0 = sweep ? { x: list[0].x - 90, y: list[0].y } : list[0], a1 = sweep ? { x: list[list.length - 1].x + 70, y: list[list.length - 1].y } : list[0]; sfx('throw', pal); light(from.x, from.y, 420, pal, D + 0.2, 0.5); shake(4);
    return safe(run(D, (u) => {
      const aim = { x: a0.x + (a1.x - a0.x) * u, y: a0.y + (a1.y - a0.y) * u }, d = Math.hypot(aim.x - o.x, aim.y - o.y), dir = Math.atan2(aim.y - o.y, aim.x - o.x), v = d / 0.2; glow(o.x, o.y, rnd(48, 66), pal, 0.09); light(aim.x, aim.y, 300, pal, 0.2, 0.3);
      times(5.5, () => { const j = rnd(-0.11, 0.11), sp = v * rnd(0.86, 1.1); flame(o.x + Math.cos(dir) * 14, o.y + Math.sin(dir) * 14, rnd(20, 28), { h: rnd(13, 18), rot: dir + j, vrot: rnd(-1, 1), vx: Math.cos(dir + j) * sp, vy: Math.sin(dir + j) * sp, pal, life: rnd(0.2, 0.27), grow: 3.1, env: [0, 0.7] }); });
      sparks(o.x, o.y, 1.2, pal, { angle: dir, spread: 0.5, speed: v * 0.9, grav: 60 }); if (u > 0.2) { times(1.4, () => flame(aim.x + rnd(-44, 44), aim.y + rnd(-10, 54), rnd(38, 60), { h: rnd(26, 40), pal, vy: rnd(-180, -70), life: rnd(0.35, 0.65), grav: -110 })); if (Math.random() < 0.35) smoke(aim.x + rnd(-30, 30), aim.y - 20, rnd(34, 52), { delay: 0.2, vy: -80, alpha: 0.45 }); }
      if (sweep) for (const p of list) if (!hit.has(p) && aim.x >= p.x - 10) { hit.add(p); after(0.12, () => impact(p, pal, 0.62)); }
    }), D).then(() => { if (!sweep) impact(list[0], pal, 1.15); else { shake(10); zoom(mid(list), 0.7); } });
  }

  // ---------- meteors: one for each target, out of the sky ----------
  function meteors(pts, { pal = 'fire' } = {}) {
    const c = mid(pts), D = 0.46; sfx('throw', pal); after(D - 0.16, () => sfx('aoe', pal, 0.8)); light(c.x, c.y - 120, 900, pal, D + 0.4, 0.4);
    const falls = pts.map((p, i) => { const a = { x: p.x + 330 + rnd(-30, 30), y: p.y - 560 }, R = pts.length > 4 ? 40 : 50, h = add(K.ball, a.x, a.y, { w: R, pal, life: D + i * 0.05 + 0.03, layer: 2 }); add(K.ring, p.x, p.y + 40, { w: 74, grow: 0.45, q: 0.1, pal, life: D + i * 0.05, squash: 0.42, alpha: 0.7, layer: 0, env: [0.3, 1] });
      return run(D, (u, dt) => { const e = u * u * 0.45 + u * 0.55, x = a.x + (p.x - a.x) * e, y = a.y + (p.y + 12 - a.y) * e; if (h) { h.x = x; h.y = y; h.rot += dt * 6; } const dir = Math.atan2(p.y - a.y, p.x - a.x); times(3.4, () => flame(x - Math.cos(dir) * rnd(0, 70) + rnd(-18, 18), y - Math.sin(dir) * rnd(0, 70) + rnd(-18, 18), rnd(40, 64), { h: rnd(24, 36), rot: dir, vx: -Math.cos(dir) * 190, vy: -Math.sin(dir) * 190, pal, life: rnd(0.18, 0.4) })); if (Math.random() < 0.4) smoke(x, y, rnd(26, 40), { alpha: 0.5, vy: -30 }); }, i * 0.05).then(() => { impact(p, pal, pts.length > 4 ? 0.75 : 0.95); chunks(p.x, p.y + 30, 9, 'stone', { size: 11, speed: 420, up: 320 }); fissure({ x: p.x, y: p.y + 44 }, 5, 110, pal, 0.3); base.addDecal(p.x, p.y + 30, 'crack', 62); shake(7); }); });
    return safe(Promise.all(falls), D + 0.4).then(() => { zoom(c, 0.7); });
  }

  // ---------- crystals / stone teeth: a crack runs to the target, then the ground bites ----------
  function eruption(from, pts, { pal = 'arcane' } = {}) {
    const far = Math.max(...pts.map((p) => Math.hypot(p.x - from.x, p.y - from.y))) || 1, D = 0.3, air = pal === 'stone' ? 'dust' : pal; sfx('cast', pal === 'stone' ? 'physical' : pal); shake(4); dust(from.x, from.y + 50, 8, 40, 200);
    const all = pts.map((p) => { const o = { x: from.x, y: from.y + 30 }, g = { x: p.x, y: p.y + 48 }, d = Math.hypot(p.x - from.x, p.y - from.y) / far; let n = 0; return run(D * (0.55 + 0.45 * d), (u) => { while (n < 7 && u >= n / 7) { const t = ++n / 8, x = o.x + (g.x - o.x) * t + rnd(-9, 9), y = o.y + (g.y - o.y) * t; spike(x, y, rnd(15, 26) * (0.7 + t * 0.6), rnd(-0.4, 0.4), { pal, life: 0.4 }); glow(x, y, 34, air, 0.16); if (pal === 'stone') dust(x, y, 2, 20, 80); } }); });
    return safe(Promise.all(all), D).then(() => { sfx('impact', pal === 'stone' ? 'physical' : pal === 'frost' ? 'ice' : pal, 1.2); pts.forEach((p, i) => { iceBurst(p, pts.length > 4 ? 0.8 : 0.95, i * 0.015, pal); if (pal === 'stone') chunks(p.x, p.y + 30, 8, 'stone', { size: 12, up: 320 }); }); shake(11); zoom(mid(pts), 0.7); });
  }

  // ---------- a beam: charge, one blinding line ----------
  function beam(from, p, { pal = 'lightning', k = 1 } = {}) {
    const o = { x: from.x, y: from.y - 14 }, d = Math.hypot(p.x - o.x, p.y - o.y), dir = Math.atan2(p.y - o.y, p.x - o.x), C = k < 0.8 ? 0.05 : 0.18, m = { x: (o.x + p.x) / 2, y: (o.y + p.y) / 2 }; glow(o.x, o.y, 34, pal, C + 0.05, { grow: 2.4, env: [0.6, 0.95] }); sfx('throw', pal);
    return safe(run(C, () => times(1.5, () => { const a = rnd(0, TAU); add(K.streak, o.x + Math.cos(a) * 80, o.y + Math.sin(a) * 80, { w: 16, h: 2.4, vx: -Math.cos(a) * 420, vy: -Math.sin(a) * 420, face: true, pal, life: 0.16, add: 0.4 }); })), C).then(() => {
      [[46, 0.5, 0.26], [22, 1, 0.22]].forEach(([h, al, life]) => add(K.bolt, m.x, m.y, { w: d / 2 + 16, h: h * (0.7 + 0.4 * k), growY: 0.15, rot: dir, pal, life, alpha: al, add: 0.5, env: [0, 0.3] })); glow(o.x, o.y, 100 * k, pal, 0.18); times(9 * k, () => { const u = Math.random(), s = rnd(-1, 1); add(K.star, o.x + (p.x - o.x) * u, o.y + (p.y - o.y) * u, { w: rnd(6, 14), pal, vx: -Math.sin(dir) * s * 160, vy: Math.cos(dir) * s * 160, life: rnd(0.25, 0.5), add: 0.9 }); });
      impact(p, pal, k); shake(7 * k);
    });
  }

  // ---------- thrown stars ----------
  function shuriken(from, p, k = 1) {
    const d = Math.hypot(p.x - from.x, p.y - from.y), D = k < 0.8 ? 0.14 : Math.min(0.24, 0.1 + d / 5200), dir = Math.atan2(p.y - from.y, p.x - from.x), bow = rnd(-70, 70), b = add(K.shuriken, from.x, from.y, { w: 27 + 9 * k, pal: 'steel', life: D + 0.02, vrot: 40, layer: 2 }); sfx('throw', 'shuriken');
    return safe(run(D, (u) => { if (!b) return; b.x = from.x + (p.x - from.x) * u - Math.sin(dir) * bow * Math.sin(u * Math.PI); b.y = from.y + (p.y - from.y) * u + Math.cos(dir) * bow * Math.sin(u * Math.PI); add(K.ring, b.x, b.y, { w: b.w * 1.05, q: 0.16, pal: 'steel', life: 0.13, alpha: 0.5, layer: 1 }); add(K.streak, b.x, b.y, { w: 44, h: 5, rot: dir, pal: 'shadow', life: 0.16, alpha: 0.6, add: 0.5, env: [0, 0.1] }); }), D).then(() => {
      sfx('impact', 'shuriken', k); const r = rnd(-0.9, 0.9); glow(p.x, p.y, 70 * k, 'physical', 0.1); blade(p.x, p.y, 150 * k, 'steel', r); sparks(p.x, p.y, 13 * k, 'physical', { speed: 520, angle: dir, spread: 2.4 }); add(K.shuriken, p.x + rnd(-14, 14), p.y + rnd(-18, 18), { w: 20 + 6 * k, rot: rnd(0, TAU), pal: 'steel', life: 0.55, env: [0, 0.6], layer: 2 }); // it sticks
    });
  }

  // ---------- a minion about to use its Arrival: power runs into it ----------
  function charge(p, pal) {
    glow(p.x, p.y, 40, pal, 0.3, { grow: 2.6, alpha: 0.8, env: [0.5, 0.85] }); light(p.x, p.y, 300, pal, 0.36, 0.36);
    return safe(run(0.26, () => times(2, () => { const a = rnd(0, TAU), r = rnd(86, 140); add(K.streak, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, { w: 20, h: 2.6, vx: -Math.cos(a) * r * 4.6, vy: -Math.sin(a) * r * 4.6, face: true, pal, life: 0.18, add: 0.35, env: [0.3, 0.8] }); })), 0.26);
  }
  // one door for all of them. pts: the struck units (one, or a whole row) · k < 0.8: one shot of a volley
  const moves = createMoves({ kit: tech.kit, add, run, after, times, safe, sfx, base, shake, camera, glow, light, smoke, sparks, stars, dust, chunks, crystals, fissure, blade, flame, arc, sprite, fly, between, impact, iceBurst, blunt });
  const shadow = createShadow({ kit: tech.kit, add, run, after, times, safe, sfx, base, shake, camera, glow, light, smoke, sparks, stars, dust, chunks, fissure, blade, flame, arc, sprite, impact, iceBurst });
  function strike([, kind, pal, pal2], from, pts, k = 1, power = 1) {
    big = power >= 0.5;
    const sweep = pts.length > 1;
    if (kind === 'ball' || kind === 'axe' || kind === 'club') return heavy(from, pts, { shape: kind, pal, sweep });
    if (kind === 'slash') return cuts(from, pts, { pal, pal2, sweep, k });
    if (kind === 'breath') return breath(from, pts, { pal, sweep });
    if (kind === 'meteor') return meteors(pts, { pal });
    if (kind === 'crystal') return eruption(from, pts, { pal });
    if (kind === 'beam') return Promise.all(pts.map((p) => beam(from, p, { pal, k: sweep ? 0.85 : k })));
    if (kind === 'shuriken') return Promise.all(pts.map((p) => shuriken(from, p, k)));
    { const j = shadow.play(kind, from, pts, { pal, k, power }); if (j) return j; }
    { const j = moves.play(kind, from, pts, { pal, k, power }); if (j) return j; } // the way this card strikes: moves.js
    return (tech && tech.play(kind, from, pts, { pal, k, power })) || (roSkills && roSkills.play(kind, from, pts, { pal, k, power })) || null; // painted RO skills: ro.js · the painted techniques of Gojo and Sukuna
  }
  return { iceStorm, iceBurst, strike, blunt, windCut, charge, melee: moves.melee, pointBlank: moves.pointBlank, loosen: moves.loosen, shadow, kit: tech.kit };
}
