// How each card really strikes: one choreography per WAY of attacking, read off the card's own art (what flies, what bites, what falls)
// and the skill it is named after. Same rule as strikes.js, ro.js and jjk.js: gather, one clear contact, what stays behind; the promise
// resolves AT contact. The pictures are assets/vfx/vfx_moves_atlas.webp (tools/make_move_sheet.py, cells MV.* of gl.js); without
// them every motion still plays with the drawn particles. Which card uses which: STRIKE (helpers.js) and MELEE (melee.js).
import { K, MV, SPR } from './gl.js';
const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mid = (pts) => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length });
const ang = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);

export function createMoves({ kit, add, run, after, times, safe, sfx, base, shake, camera, glow, light, smoke, sparks, stars, dust, chunks, crystals, fissure, blade, flame, arc, sprite, fly, between, impact: mark, iceBurst, blunt }) {
  let loose = false; const impact = (...a) => { if (!loose) mark(...a); }; // loose: the shot is about to be parried, so it neither bites nor stays stuck
  const { rays, boltRing } = kit, ring = (x, y, w, pal, life, o = {}) => add(K.ring, x, y, { w: w * 0.4, grow: 2.6, q: 0.07, pal, life, add: 0.35, env: [0, 0.4], ...o });
  const reach = (pts, pad, lo, hi) => clamp(Math.max(...pts.map((p) => Math.abs(p.x - mid(pts).x))) + pad, lo, hi);
  const all = (pts, gap, fn) => Promise.all(pts.map((p, i) => (i ? after(i * gap, () => fn(p, i)) : fn(p, i)))); // everyone in the row, a hair apart
  const leaf = (x, y, n, pal, o = {}) => times(n, () => { const a = rnd(0, TAU), v = rnd(60, 260); add(K.leaf, x, y, { w: rnd(8, 15), h: rnd(6, 10), pal, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, rot: a, vrot: rnd(-7, 7), grav: 150, drag: 0.94, life: rnd(0.7, 1.2), env: [0, 0.6], layer: 3, ...o }); });
  // a barrage calls once per shot; its one big gesture (a circle, a drawn bow) belongs to the first shot only
  let volleyKind = '', volleyAt = 0, volleyN = 0; const volley = (kind) => { const t = Date.now(); if (kind !== volleyKind || t - volleyAt > 700) volleyN = 0; volleyKind = kind; volleyAt = t; return volleyN++; };

  // a painted thing flies from a to b with its point first (or spinning) and, if it is that kind of thing, stays stuck in the target
  function toss(cell, a, b, D, w, { bend = 0, spin = 0, stick = 0, tail = null, pal = 'physical', step = 16, late = 0 } = {}) {
    if (loose) stick = 0;
    const end = { x: b.x - Math.cos(ang(a, b)) * w * (stick ? 0.5 : 0.2), y: b.y - Math.sin(ang(a, b)) * w * (stick ? 0.5 : 0.2) }, o = { life: D + stick + 0.05, env: [0, stick ? 0.8 : 1], layer: 3, delay: 0, rot: ang(a, b), pal };
    const q = sprite(cell, a.x, a.y, w, o) || add(K.streak, a.x, a.y, { ...o, w: w * 0.8, h: 7, add: 0.4 }); if (q && late) q.t = 0;
    return fly(a, end, D, bend, (x, y, dir, u, dt, px, py) => { if (q) { q.x = x; q.y = y; if (spin) q.rot += spin * dt; else q.rot = dir; } if (tail) between(px, py, x, y, step, (qx, qy) => tail(qx, qy, dir, u)); }).then(() => { if (!q) return; q.rot = ang(a, b); if (!stick) { q.life = 0; return; } const r = q.rot; run(0.22, (u) => { q.rot = r + Math.sin(u * 34) * 0.10 * (1 - u); }); });
  }
  // a bird comes out of the sky from one side, strikes with its claws and climbs away on the other
  function swoop(cell, p, side, D, w, tail, still = 0) {
    const a = { x: p.x - side * 320, y: Math.max(70, p.y - 230) }, hit = { x: p.x - side * w * 0.10, y: p.y - w * 0.42 }, up = { x: p.x + side * 420, y: p.y - 330 }, q = sprite(cell, a.x, a.y, w, { h: w, life: still + D + 0.62, env: [0.06, 0.8], layer: 3 });
    const put = (x, y, r, k) => { if (!q) return; q.x = x; q.y = y; q.rot = side < 0 ? Math.PI + r : r; q.w = w * k; q.h = (side < 0 ? -w : w) * k; }; put(a.x, a.y, 0.5 * side, 1.25);
    if (still) run(still, (u) => put(a.x + side * 26 * u, a.y - 16 * Math.sin(u * Math.PI), side * (0.1 + 0.4 * u), 1.25 + 0.07 * Math.sin(u * 14)));
    const go = () => run(D, (u) => { const e = u * u * 0.7 + u * 0.3, x = a.x + 26 * side * (still ? 1 : 0) + (hit.x - a.x) * e, y = a.y + (hit.y - a.y) * e; put(x, y, side * (0.62 - 0.72 * u * u), 1.25 - 0.25 * e); if (tail) tail(x, y); });
    return (still ? after(still, go) : go()).then(() => { run(0.55, (u) => { const e = u * u; put(hit.x + (up.x - hit.x) * e, hit.y + (up.y - hit.y) * e + 12 * Math.sin(u * Math.PI), -side * 0.32 * u, 1); if (tail && u < 0.7) tail(q ? q.x : hit.x, q ? q.y : hit.y); }); });
  }
  const rake = (p, k = 1, pal = 'red', dir = 1, n = 3) => { for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 27 * k; add(K.slash, p.x + o, p.y + o * 0.22 * dir, { w: 78 * k, h: 34 * k, rot: (Math.PI / 2 + 0.42 * dir), pal: 'physical', life: 0.26, q: 0.3, add: 0.2, layer: 3, delay: i * 0.016 }); add(K.streak, p.x + o, p.y, { w: 84 * k, h: 7 * k, rot: Math.PI / 2 + 0.42 * dir, pal, life: 0.42, add: 0.25, env: [0, 0.3], layer: 2, delay: 0.02 + i * 0.016 }); } sparks(p.x, p.y, 14 * k, pal, { angle: Math.PI / 2 + 0.42 * dir, spread: 1.1, speed: 520 }); };
  // two rows of teeth close on the target
  function chomp(p, k = 1, D = 0.07, hold = 0.2) {
    const w = 78 * k, life = D + hold + 0.16; let t = 0; const top = sprite(MV.fangs, p.x, p.y - 80 * k, w, { life, env: [0.1, 0.75], layer: 3 }), low = sprite(MV.fangs, p.x, p.y + 80 * k, w, { h: -w, life, env: [0.1, 0.75], layer: 3 });
    return run(D, (u, dt) => { t += dt; const e = u * u; if (top) top.y = p.y - (92 - 54 * e) * k; if (low) low.y = p.y + (92 - 54 * e) * k; }).then(() => { sparks(p.x, p.y, 14 * k, 'red', { speed: 460 }); blade(p.x, p.y, 130 * k, 'physical', 0); if (!top) rake(p, k); });
  }
  const spearIn = (p, from, w, D, o = {}) => toss(MV.spear, from, p, D, w, { tail: (x, y, d) => add(K.streak, x, y, { w: 40, h: 5, rot: d, pal: 'fire', life: 0.16, add: 0.7, alpha: 0.6, env: [0, 0.1] }), step: 34, ...o });
  // where something that falls on p comes from: high above, a little to the side
  const above = (p, dx = 0, h = 340) => ({ x: p.x + dx, y: Math.max(52, p.y - h) }); // never above the stage

  const T = {
    // ---------- thrown steel ----------
    mvVenomKnife(from, pts, { k }) { // the knives turn over in the air, bite and stay: the venom does the rest
      const n = pts.length === 1 && k > 0.93 ? 3 : 1, D = k < 0.7 ? 0.13 : 0.25; sfx('throw', 'physical');
      return safe(all(pts, 0.03, (p) => { for (let i = n - 1; i > 0; i--) after(i * 0.07, () => toss(MV.vknife, { x: from.x + (i % 2 ? 46 : -46), y: from.y }, { x: p.x + (i % 2 ? 34 : -36), y: p.y + 16 }, D, 60, { spin: 22, stick: 0.55, tail: drip })).then(() => { sfx('impact', 'physical', 0.6); sparks(p.x, p.y, 8, 'poison', { speed: 380 }); });
        return toss(MV.vknife, from, p, D, 74, { spin: 24, stick: 0.62, tail: drip }).then(() => { impact(p, 'poison', k); run(0.5, () => { if (Math.random() < 0.4) add(K.bubble, p.x + rnd(-26, 26), p.y + rnd(-10, 30), { w: rnd(4, 10), pal: 'poison', vy: -60, life: 0.5, layer: 3 }); }); }); }), D + 0.1);
    },
    mvKunai(from, pts, { k }) { // a red-hot kunai with its paper tag: it sticks, the tag goes off
      const D = k < 0.7 ? 0.13 : 0.2; sfx('throw', 'physical'); glow(from.x, from.y, 60, 'fire', 0.14);
      return safe(all(pts, 0.03, (p) => toss(MV.kunai, from, p, D, 72, { stick: 0.3, step: 13, tail: (x, y, d) => flame(x - Math.cos(d) * 26, y - Math.sin(d) * 26, rnd(16, 28), { life: rnd(0.16, 0.34), vx: -Math.cos(d) * 90, vy: -Math.sin(d) * 90 }) }).then(() => { sparks(p.x, p.y, 10, 'physical', { speed: 480 }); impact(p, 'fire', k * 0.85); })), D);
    },
    // ---------- bows ----------
    mvArrow(from, pts, { k, pal = 'arrow' }) { // a real arrow: shaft, feathers, and it stays in the wound
      const small = k < 0.7, D = small ? 0.13 : 0.17; sfx('throw', 'arrow'); glow(from.x, from.y, 44, 'gold', 0.12);
      if (volley('arrow') === 0 && (small || pts.length > 1)) { const c = { x: from.x, y: from.y - 6 }, r = 62, v = [0, 1, 2].map((i) => ({ x: c.x + Math.cos(-Math.PI / 2 + i * TAU / 3) * r, y: c.y + Math.sin(-Math.PI / 2 + i * TAU / 3) * r })); v.forEach((a, i) => { const b = v[(i + 1) % 3]; add(K.streak, (a.x + b.x) / 2, (a.y + b.y) / 2, { w: r * 0.92, h: 5, rot: ang(a, b), pal: 'gold', life: 0.42, add: 0.6, env: [0.1, 0.4] }); }); }
      return safe(all(pts, 0.035, (p) => { const q = { x: p.x + rnd(-12, 12), y: p.y + rnd(-12, 12) }; return toss(MV.arrow, from, q, D, small ? 78 : 96, { bend: rnd(-0.05, 0.05), stick: 0.5, step: 40, tail: trailOf(pal) }).then(() => impact(q, 'arrow', k)); }), D + 0.2);
    },
    mvFocus(from, pts, { k }) { // Focused Volley: the string is drawn through rings of light; the first arrow carries all of it
      const first = volley('focus') === 0; if (!first) return T.mvArrow(from, pts, { k });
      const p = pts[0], d = ang(from, p), W = 0.24, D = 0.12, at = (r) => ({ x: from.x + Math.cos(d) * r, y: from.y + Math.sin(d) * r }); sfx('cast', 'arrow'); light(from.x, from.y, 300, 'gold', W, 0.4);
      const bow = sprite(MV.arrow, from.x, from.y, 104, { rot: d, life: W + 0.02, env: [0.2, 1], layer: 3 }); run(W, (u) => { if (bow) { const b = at(-26 * u); bow.x = b.x; bow.y = b.y; } rays(at(30).x, at(30).y, 1, 60, 150, -1, 'gold', 0.16); });
      [60, 100, 140].forEach((r, i) => { const q = at(r); add(K.ring, q.x, q.y, { w: 44 - i * 9, h: (44 - i * 9) * 0.42, rot: d + Math.PI / 2, grow: 1.25, q: 0.12, pal: 'gold', life: W + 0.18, delay: i * 0.05, add: 0.6, env: [0.2, 0.5], layer: 3 }); });
      return safe(after(W, () => 0).then(() => { sfx('throw', 'arrow'); return toss(MV.arrow, at(-26), p, D, 132, { stick: 0.5, step: 18, tail: (x, y, a) => { add(K.streak, x, y, { w: 52, h: 9, rot: a, pal: 'gold', life: 0.24, add: 0.7, alpha: 0.7, env: [0, 0.1] }); if (Math.random() < 0.5) stars(x, y, 1, 'gold', { r: 14, speed: 90 }); } }); }).then(() => { impact(p, 'arrow', 1.25); ring(p.x, p.y, 130, 'gold', 0.34); camera(p, 0.8); all(pts.slice(1), 0.05, (q) => T.mvArrow(from, [q], { k: 0.62 })); }), W + D);
    },
    mvFeatherShot(from, pts, o) { // Unlimit: wings of wind open once, then the arrows leave between falling feathers
      if (volley('unlimit') === 0) { [-1, 1].forEach((s) => { for (let i = 0; i < 4; i++) { const r = -Math.PI / 2 + s * (0.5 + i * 0.32); sprite(MV.feather, from.x + Math.cos(r) * 74, from.y + Math.sin(r) * 60, 58 - i * 6, { rot: r, life: 0.6, grow: 1.3, env: [0.15, 0.5], delay: i * 0.02 }); } }); light(from.x, from.y, 340, 'wind', 0.5, 0.5); leaf(from.x, from.y, 8, 'wind'); volleyKind = 'arrow'; }
      return T.mvArrow(from, pts, { ...o, pal: 'wind' }).then(() => pts.forEach((p) => leaf(p.x, p.y, 3, 'wind')));
    },
    mvCondor(from, pts, { k }) { // the condor itself: down out of the sky, claws first, away on the other side
      const n = volley('condor'), side = (s) => (s % 2 ? -1 : 1); if (!n) sfx('cue', 'claw', { rate: 0.8, vol: 0.5 });
      return safe(all(pts, 0.06, (p, i) => swoop(MV.condor, p, side(n + i), k < 0.7 && !(n + i) ? 0.24 : 0.15, 104 * Math.max(1, k), (x, y) => { if (Math.random() < 0.25) leaf(x, y, 1, 'dust', { vy: 20 }); }).then(() => { sfx('cue', 'claw', { vol: 0.8 }); rake(p, 0.9, 'arrow', side(n + i)); leaf(p.x, p.y - 20, 4, 'dust'); dust(p.x, p.y + 26, 5, 34, 180); impact(p, 'physical', k * 0.8); })), 0.34);
    },
    mvNue(from, pts, { k }) { // the thunder bird hangs in the dark for a breath, dives, and the bolt lands with it
      const p = pts[0], W = 0.22, D = 0.17, s = p.x > 800 ? -1 : 1; base.stageDim(0.5, W + D + 0.4, 0.1, 0.4); if (base.shadeAt) base.shadeAt(p.x, p.y + 26, 230, W + D); sfx('cast', 'lightning'); light(p.x - s * 300, p.y - 280, 420, 'lightning', W, 0.5);
      return safe(swoop(MV.nue, p, s, D, 168, (x, y) => { if (Math.random() < 0.6) boltRing(x, y, 60, 'lightning', 1); smoke(x, y, 34, { pal: 'shadow', alpha: 0.5, life: 0.4 }); }, W).then(() => { for (let i = 0; i < 2; i++) after(i * 0.07, () => arc(above(p, rnd(-50, 50), 420), p, { w: 24 - i * 6, life: 0.14, forks: 4, jag: 44, segs: 11 })); rake(p, 1.1, 'lightning', s); impact(p, 'lightning', Math.max(1, k)); camera(p, 0.8); }), W + D);
    },
    // ---------- sound, sky, ice, light ----------
    mvSound(from, pts, { k }) { // Metallic Sound: rings of sound cross the board and carry the notes with them
      const D = 0.34, d = ang(from, pts[0]); sfx('cue', 'bell', { rate: 1.5, vol: 0.9 }); base.stageDim(0.3, D + 0.3, 0.1, 0.4);
      for (let i = 0; i < 5; i++) { const p = pts[0]; after(i * 0.045, () => { const w = 26 + i * 4, r = add(K.ring, from.x, from.y, { w, h: w * 0.5, rot: d + Math.PI / 2, q: 0.13, pal: i % 2 ? 'arcane' : 'lightning', life: D + 0.1, grow: 2.5, growY: 2.5, add: 0.6, env: [0.1, 0.7], layer: 3 }); run(D * 0.8, (u) => { if (r) { r.x = from.x + (p.x - from.x) * u; r.y = from.y + (p.y - from.y) * u; } }); }); }
      const nx = -Math.sin(d), ny = Math.cos(d); for (let i = 0; i < 4; i++) { const p = pts[0], q = sprite(MV.note, from.x, from.y, 30, { life: D + 0.05, env: [0.1, 0.95], layer: 3, delay: i * 0.03 }); if (q) run(D, (u) => { const s = Math.sin(u * 9 + i * 1.7) * 44 * Math.sin(u * Math.PI); q.x = from.x + (p.x - from.x) * u + nx * s; q.y = from.y + (p.y - from.y) * u + ny * s; q.rot = Math.sin(u * 12 + i) * 0.4; }, i * 0.03); }
      return safe(after(D, () => pts.forEach((p) => { sfx('cue', 'bell', { rate: 0.8, vol: 0.8, gap: 0 }); impact(p, 'lightning', k); [0, 0.06, 0.12].forEach((t, i) => ring(p.x, p.y, 110 + i * 46, i % 2 ? 'arcane' : 'lightning', 0.42, { delay: t })); times(5, (i, n) => { const a = (i / n) * TAU - 0.4; sprite(MV.note, p.x + Math.cos(a) * 30, p.y + Math.sin(a) * 30, 24, { vx: Math.cos(a) * 240, vy: Math.sin(a) * 200 - 60, drag: 0.93, grav: 120, vrot: rnd(-4, 4), life: 0.75, layer: 3 }); }); })), D);
    },
    mvSkyBolt(from, pts, { k }) { // Lightning Bolt: a circle opens above the target and the bolts fall one after another
      const C = 0.26, n = 3; sfx('cast', 'lightning'); pts.forEach((p) => { const t = above(p, 0, 190); add(K.sigil, t.x, t.y, { w: 92, pal: 'lightning', life: C + 0.55, q: 4, add: 0.4, squash: 0.36, vrot: 3, env: [0.2, 0.7], layer: 3 }); light(p.x, p.y, 260, 'lightning', C + 0.4, 0.4); });
      const fall = (p, i, last) => { const t = above(p, rnd(-40, 40), 190), q = { x: p.x + (last ? 0 : rnd(-28, 28)), y: p.y + (last ? 0 : rnd(-6, 26)) }; arc(t, q, { w: last ? 30 : 20, life: last ? 0.17 : 0.11, forks: last ? 4 : 2, jag: 26, segs: 8 }); if (last) impact(q, 'lightning', k); else { glow(q.x, q.y, 80, 'lightning', 0.12); sparks(q.x, q.y, 10, 'lightning', { speed: 480 }); sfx('cue', 'shock', { vol: 0.5, rate: 1.2, gap: 0 }); } };
      return safe(after(C, () => { for (let i = 0; i < n; i++) after(i * 0.075, () => pts.forEach((p) => fall(p, i, i === n - 1))); }).then(() => after((n - 1) * 0.075, () => { shake(4); })), C + n * 0.08);
    },
    mvColdBolt(from, pts, { k }) { // Cold Bolt: spears of ice condense high up, point down, and drop
      const C = 0.24, D = 0.12; sfx('cast', 'ice');
      return safe(all(pts, 0.02, (p) => { const set = [[0, 1], [-44, 0.72], [40, 0.78]]; light(p.x, p.y - 200, 240, 'ice', C + D, 0.4); if (base.shadeAt) base.shadeAt(p.x, p.y + 32, 190, C + D); set.forEach(([dx, s], i) => { const top = { x: p.x + dx * 1.7, y: Math.max(60, p.y - 200 - i * 10) }, end = { x: p.x + dx * 0.6, y: p.y - 34 * s }, late = i * 0.06, q = add(K.ice, top.x, top.y, { w: 17 * s, h: 66 * s, rot: Math.PI + dx * 0.004, pal: 'frost', life: C + D + late + 0.34, env: [0.22, 0.86], layer: 3 });
        run(C + late, (u) => { if (q) { q.y = top.y - 16 * u; q.h = 66 * s * (0.4 + 0.6 * u); } }); run(C * 0.8, () => rays(top.x, top.y, 1, 40, 90, -1, 'ice', 0.16)); after(C + late, () => run(D, (u) => { if (q) { const e = u * u; q.x = top.x + (end.x - top.x) * e; q.y = top.y - 16 + (end.y - top.y + 16) * e; } if (u < 0.9) smoke(q ? q.x : top.x, (q ? q.y : top.y) - 40, 18, { pal: 'ice', alpha: 0.5, life: 0.3 }); })).then(() => { if (i) { crystals(end.x, p.y + 6, 5, 'frost', { speed: 260 }); sfx('cue', 'ice', { vol: 0.4, rate: 1.3, gap: 0 }); } }); });
        return after(C + D, () => { sfx('impact', 'ice', k); iceBurst(p, 0.72 * Math.max(0.9, k)); shake(3); }); }), C + D);
    },
    mvSpearRain(from, pts, { k }) { // Emilia: a crown of ice spears turns around her, then every one of them finds a frozen enemy
      const C = 0.34, D = 0.18, n = clamp(pts.length * 2, 5, 9); sfx('cast', 'ice'); base.stageDim(0.35, C + D, 0.1, 0.4); light(from.x, from.y, 380, 'ice', C, 0.5);
      const S = Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; return { a, p: pts[i % pts.length], q: add(K.ice, from.x, from.y, { w: 11, h: 44, pal: 'frost', life: C + D + 0.3, env: [0.18, 0.84], layer: 3 }) }; });
      run(C, (u, dt) => S.forEach((s) => { s.a += dt * (3 + 9 * u); const R = 40 + 62 * Math.min(1, u * 1.6); s.x = from.x + Math.cos(s.a) * R; s.y = from.y - 20 + Math.sin(s.a) * R * 0.6; if (s.q) { s.q.x = s.x; s.q.y = s.y; s.q.rot = s.a + Math.PI / 2 + (ang(s, s.p) + Math.PI / 2 - s.a - Math.PI / 2) * (u > 0.7 ? (u - 0.7) / 0.3 : 0); } }));
      return safe(after(C, () => 0).then(() => { sfx('throw', 'ice'); S.forEach((s) => { const a = { x: s.x, y: s.y }, r = ang(a, s.p); run(D, (u) => { const e = u * u, x = a.x + (s.p.x - a.x) * e, y = a.y + (s.p.y - a.y) * e; if (s.q) { s.q.x = x; s.q.y = y; s.q.rot = r + Math.PI / 2; } add(K.streak, x, y, { w: 30, h: 4, rot: r, pal: 'ice', life: 0.2, add: 0.6, alpha: 0.6 }); }).then(() => { if (s.q) s.q.life = 0; }); }); return after(D, () => 0); }).then(() => { sfx('impact', 'ice', 1.2); pts.forEach((p, i) => iceBurst(p, pts.length > 4 ? 0.7 : 0.82, i * 0.02)); shake(8); }), C + D);
    },
    mvLex(from, pts, { k }) { // Lex Aeterna: the light opens, a sword of light hangs over the target, then the sentence falls
      const p = pts[0], C = 0.36, D = 0.1, t = above(p, 0, 200); sfx('cast', 'holy'); base.stageDim(0.4, C + D + 0.4, 0.12, 0.4); add(K.pillar, p.x, p.y - 190, { w: 74, h: 260, pal: 'holy', life: C + 0.7, add: 0.5, alpha: 0.55, env: [0.25, 0.5], layer: 1 }); light(p.x, p.y, 300, 'holy', C + 0.4, 0.5);
      add(K.sigil, p.x, p.y + 44, { w: 86, pal: 'gold', life: C + 0.6, q: 4, squash: 0.4, vrot: 1.6, add: 0.4, env: [0.2, 0.7], layer: 1 }); [-1, 1].forEach((s) => { for (let i = 0; i < 3; i++) sprite(MV.feather, t.x + s * (34 + i * 13), t.y - 8 - i * 9, 44 - i * 4, { rot: s > 0 ? -0.35 - i * 0.3 : Math.PI + 0.35 + i * 0.3, life: C + 0.12, grow: 1.12, env: [0.3, 0.8], delay: i * 0.03, layer: 3 }); });
      const q = sprite(MV.holysword, t.x, t.y, 96, { rot: Math.PI / 2, life: C + D + 0.5, env: [0.12, 0.8], layer: 3 }) || add(K.streak, t.x, t.y, { w: 90, h: 14, rot: Math.PI / 2, pal: 'holy', life: C + D + 0.4, add: 0.6 }); if (base.shadeAt) after(C * 0.4, () => base.shadeAt(p.x, p.y + 30, 150, C * 0.6 + D)); run(C, (u) => { if (q) q.y = t.y - 26 * u; if (Math.random() < 0.6) rays(t.x, t.y, 1, 50, 120, -1, 'holy', 0.16); });
      return safe(after(C, () => run(D, (u) => { if (q) q.y = t.y - 26 + (p.y - 78 - t.y + 26) * u * u; })).then(() => { impact(p, 'holy', k); ring(p.x, p.y + 30, 150, 'gold', 0.4, { squash: 0.45 }); for (let i = 0; i < 5; i++) sprite(MV.feather, p.x + rnd(-50, 50), p.y - rnd(20, 110), rnd(14, 22), { rot: rnd(0, TAU), vrot: rnd(-2, 2), vy: rnd(40, 80), vx: rnd(-30, 30), life: rnd(0.8, 1.2), layer: 3 }); shake(5); camera(p, 0.7); }), C + D);
    },
    mvSolar(from, pts, { k }) { // Solar Explosion: a small sun is lit at the fist, driven into the target, and opens
      const p = pts[0], C = 0.3, D = 0.14; sfx('cast', 'fire'); base.stageDim(0.5, C + D + 0.4, 0.1, 0.4); const S = { x: from.x, y: from.y - 30 }, q = add(K.ball, S.x, S.y, { w: 6, pal: 'gold', life: C + D + 0.02, layer: 3, env: [0.1, 1], add: 0.3 });
      run(C, (u) => { rays(S.x, S.y, 2, 70, 170, -1, 'gold', 0.18); if (q) q.w = q.h = 8 + 34 * u; glow(S.x, S.y, 50 + 70 * u, 'gold', 0.06, { alpha: 0.6 }); }); light(S.x, S.y, 420, 'fire', C + D, 0.5);
      return safe(after(C, () => { sfx('throw', 'fire'); return fly(S, p, D, 0, (x, y, d, u, dt, px, py) => { if (q) { q.x = x; q.y = y; } between(px, py, x, y, 14, (a, b) => flame(a + rnd(-8, 8), b + rnd(-8, 8), rnd(34, 52), { life: rnd(0.2, 0.4) })); }); }).then(() => { impact(p, 'fire', Math.max(1.2, k)); glow(p.x, p.y, 230, 'gold', 0.22, { grow: 1.3 }); times(18, (i, n) => { const a = (i / n) * TAU; add(K.streak, p.x + Math.cos(a) * 60, p.y + Math.sin(a) * 60, { w: i % 2 ? 58 : 92, h: 8, rot: a, vx: Math.cos(a) * 330, vy: Math.sin(a) * 330, drag: 0.88, pal: 'gold', life: 0.46, add: 0.6, env: [0, 0.3], layer: 3 }); }); ring(p.x, p.y, 200, 'gold', 0.4); ring(p.x, p.y, 130, 'fire', 0.5, { delay: 0.06 }); shake(9); camera(p, 1.1); }), C + D);
    },
    // ---------- steel and wood ----------
    mvSpears(from, pts, { k }) { // Hundred Spears: a flurry of thrusts too quick to count, and the last one goes home
      const p = pts[0], n = 6, W = 0.1, d = ang(from, p), nx = -Math.sin(d), ny = Math.cos(d); sfx('throw', 'physical'); light(p.x, p.y, 320, 'fire', 0.6, 0.4);
      for (let i = 0; i < n; i++) after(W + i * 0.052, () => { const s = ((i * 7) % n) / (n - 1) - 0.5, q = { x: p.x + nx * s * 90, y: p.y + ny * s * 90 }, a = { x: q.x - Math.cos(d) * 230 + nx * s * 90, y: q.y - Math.sin(d) * 230 + ny * s * 90 }; spearIn(q, a, 92, 0.07, { stick: 0.05 }).then(() => { sfx('cue', 'lance', { vol: 0.4, rate: 1.2 + i * 0.05, gap: 0 }); sparks(q.x, q.y, 7, 'fire', { angle: d, spread: 0.9, speed: 560 }); glow(q.x, q.y, 54, 'fire', 0.1); }); });
      const L = W + n * 0.052 + 0.05; return safe(after(L, () => spearIn(p, { x: p.x - Math.cos(d) * 330, y: p.y - Math.sin(d) * 330 }, 140, 0.09, { stick: 0.3 })).then(() => { impact(p, 'physical', 1.2 * k); sfx('cue', 'lance', { vol: 1, gap: 0 }); times(8, () => flame(p.x + rnd(-24, 24), p.y + rnd(-24, 24), rnd(30, 52), { vx: Math.cos(d) * 200, vy: Math.sin(d) * 200 })); add(K.streak, p.x + Math.cos(d) * 60, p.y + Math.sin(d) * 60, { w: 150, h: 16, rot: d, pal: 'fire', life: 0.28, add: 0.6 }); shake(7, d); camera(p, 0.8); }), L + 0.1);
    },
    mvTrap(from, pts, { k }) { // Ankle Snare: the iron jaws lie open around the target's feet, then they are shut
      const C = 0.26, D = 0.06; sfx('cue', 'chain', { vol: 0.6 });
      return safe(all(pts, 0.02, (p) => { const g = { x: p.x, y: p.y + 34 }, w = 84, life = C + D + 0.6, a = sprite(MV.jaw, g.x, g.y - 30, w, { h: 34, life, env: [0.08, 0.8], layer: 2 }), b = sprite(MV.jaw, g.x, g.y + 26, w, { h: -26, life, env: [0.08, 0.8], layer: 3 }); light(g.x, g.y, 200, 'ice', C, 0.4); ring(g.x, g.y, 110, 'ice', C, { squash: 0.45, grow: 0.7, w: 80 });
        const shut = (e) => { if (a) { a.h = 34 + 48 * e; a.y = g.y - 34 - 8 * e; } if (b) { b.h = -(26 + 34 * e); b.y = g.y + 26 - 30 * e; } };
        return after(C, () => run(D, (u) => shut(u * u))).then(() => { sfx('cue', 'hammer', { rate: 1.35, vol: 0.9 }); sfx('impact', 'ice', k * 0.8); sparks(g.x, g.y - 10, 18, 'steel', { speed: 560 }); chunks(g.x, g.y + 20, 6, 'stone', { size: 7, up: 220 }); after(0.05, () => iceBurst(p, 0.62)); shake(5); }); }), C + D);
    },
    mvDisarm(from, pts, { k }) { // Disarm: one shot at the hand; the weapon goes spinning off the board
      const p = pts[0]; sfx('throw', 'bullet'); return safe(tracer(from, p, 0.09, 'bullet', 1).then(() => { sfx('cue', 'cut_ring', { vol: 0.9 }); impact(p, 'bullet', k); const s = p.x >= from.x ? 1 : -1; sprite(MV.holysword, p.x, p.y, 62, { vx: s * 330, vy: -430, grav: 1250, vrot: 17 * s, life: 0.85, env: [0, 0.8], layer: 3 }); sparks(p.x, p.y, 22, 'steel', { angle: -Math.PI / 2, spread: 2, speed: 640 }); ring(p.x, p.y, 90, 'physical', 0.24); }), 0.1);
    },
    mvCart(from, pts) { // Cart Revolution: the loaded cart is swung through the whole row
      const L = [...pts].sort((a, b) => a.x - b.x), D = 0.4, y = mid(L).y + 6, x0 = L[0].x - 330, x1 = L[L.length - 1].x + 330, w = 122; sfx('throw', 'physical'); let was = x0; const o = { life: D + 0.34, env: [0.05, 0.86], layer: 3 }, q = sprite(MV.cart, x0, y, w, o) || add(K.rock, x0, y, { ...o, w: 52, pal: 'gold' });
      const at = (u) => x0 + (x1 - x0) * u; let done; const hit = new Promise((r) => { done = r; }), last = L[L.length - 1].x;
      run(D, (u, dt) => { const x = at(u * (0.75 + 0.25 * u)); if (q) { q.x = x; q.y = y - 14 - Math.abs(Math.sin(u * 15)) * 15; q.rot = 0.16 + Math.sin(u * 15) * 0.13; } dust(x - 60, y + 56, 1.2, 34, 160); if (Math.random() < 0.6) add(K.streak, x - 110, y + rnd(-50, 50), { w: 80, h: 5, pal: 'dust', life: 0.2, alpha: 0.6 });
        for (const p of L) if (was < p.x && x >= p.x) { blunt(p, 1.15); sfx('impact', 'physical', 1); chunks(p.x, p.y, 5, 'gold', { size: 6, up: 320, speed: 340 }); chunks(p.x, p.y, 4, 'stone', { size: 9, up: 260 }); base.addDecal(p.x, p.y + 30, 'crack', 58); shake(5); } was = x; if (x >= last) done(); }).then(done);
      return safe(hit, D);
    },
    mvTatami(from, pts, { k }) { // Flip Tatami: the floor mats are kicked up on edge under everyone
      const C = 0.17; sfx('throw', 'physical');
      return safe(all(pts, 0.025, (p) => { const w = 84, g = p.y + 66, q = sprite(MV.tatami, p.x, g, w, { h: 4, rot: 0, life: C + 0.62, env: [0, 0.84], layer: 3 }), put = (e) => { if (q) { q.h = Math.max(3, w * e); q.y = g - w * 0.62 * e; q.w = w * (1.12 - 0.12 * e); } };
        return run(C, (u) => put(1 - (1 - u) * (1 - u))).then(() => { sfx('impact', 'physical', 0.9 * k); blunt({ x: p.x, y: p.y + 14 }, 0.95); dust(p.x, g - 6, 10, 46, 260); times(6, () => add(K.streak, p.x + rnd(-40, 40), p.y + rnd(0, 40), { w: 13, h: 2.6, pal: 'gold', vx: rnd(-240, 240), vy: rnd(-420, -160), grav: 800, face: true, life: rnd(0.4, 0.7) })); shake(3); after(0.16, () => run(0.24, (u) => put(1 - u * u))); }); }), C + 0.2);
    },
    // ---------- water, fire, shadow ----------
    mvWater(from, pts, { k }) { // Watery Evasion: the water circles the ninja, runs out as a wave, and freezes around the target
      const p = pts[0], C = 0.24, D = 0.2; let a = 0; sfx('cast', 'ice'); light(from.x, from.y, 340, 'ice', C, 0.45);
      const drop = (x, y, n, v = 200) => times(n, () => add(K.bubble, x + rnd(-12, 12), y + rnd(-10, 10), { w: rnd(3, 9), pal: 'ice', vx: rnd(-v, v), vy: rnd(-v * 1.2, 0), grav: 720, life: rnd(0.3, 0.6), layer: 3 }));
      const wet = (x, y, w, rot) => { add(K.streak, x, y, { w, h: w * 0.24, rot, pal: 'ice', life: rnd(0.18, 0.3), alpha: 0.85, add: 0.25, env: [0, 0.2], layer: 2 }); if (Math.random() < 0.3) smoke(x, y, w * 0.4, { pal: 'ice', alpha: 0.55, life: 0.4, layer: 2 }); };
      run(C, (u, dt) => { a += dt * 15; for (let i = 0; i < 3; i++) { const r = 104 - 16 * u + i * 9, b = a + i * TAU / 3, x = from.x + Math.cos(b) * r, y = from.y + 10 + Math.sin(b) * r * 0.5; wet(x, y, 62, Math.atan2(Math.cos(b) * 0.5, -Math.sin(b))); if (Math.random() < 0.3) drop(x, y, 1, 120); } });
      return safe(after(C, () => { sfx('throw', 'ice'); const d0 = ang(from, p), crest = [add(K.moon, from.x, from.y, { w: 66, rot: d0, pal: 'ice', life: D + 0.03, alpha: 0.8, add: 0.2, env: [0.1, 1], layer: 2 })];
        return fly(from, p, D, 0.1, (x, y, d, u, dt, px, py) => { crest.forEach((q) => { if (q) { q.x = x - Math.cos(d) * 24; q.y = y - Math.sin(d) * 24; q.rot = d; } }); between(px, py, x, y, 24, (qx, qy) => { const nx = -Math.sin(d), ny = Math.cos(d); for (let i = 0; i < 6; i++) { const o = rnd(-46, 46), bk = 8 + (o * o) / 46; wet(qx + nx * o - Math.cos(d) * bk, qy + ny * o - Math.sin(d) * bk, rnd(26, 52), d + rnd(-0.35, 0.35)); } for (let i = 0; i < 3; i++) { const o = rnd(-52, 52), bk = (o * o) / 52 - 20; smoke(qx + nx * o - Math.cos(d) * bk, qy + ny * o - Math.sin(d) * bk, rnd(15, 26), { pal: 'ice', alpha: 0.9, life: rnd(0.2, 0.42), grow: 1.3, layer: 3 }); } drop(qx, qy, 2, 190); }); }); }).then(() => { let b = 0; sfx('impact', 'ice', k); glow(p.x, p.y, 120, 'ice', 0.16); ring(p.x, p.y + 20, 150, 'ice', 0.34, { squash: 0.6 }); drop(p.x, p.y, 18, 330);
        run(0.3, (u, dt) => { b += dt * 20; for (let i = 0; i < 2; i++) wet(p.x + Math.cos(b + i * Math.PI) * 60, p.y + 52 - 125 * u + Math.sin(b + i * Math.PI) * 18, 46, Math.atan2(Math.cos(b + i * Math.PI) * 0.3, -Math.sin(b + i * Math.PI))); }); after(0.16, () => iceBurst(p, 0.78)); shake(4); }), C + D);
    },
    mvBlossom(from, pts) { // Crimson Blossom: a pillar of fire walks down the row, turning, and throws burning petals
      const L = [...pts].sort((a, b) => a.x - b.x), D = 0.62, x0 = L[0].x - 150, x1 = L[L.length - 1].x + 150, y = mid(L).y + 64; let a = 0, was = x0, done; const hit = new Promise((r) => { done = r; }), last = L[L.length - 1].x; sfx('cast', 'fire'); after(0.1, () => sfx('aoe', 'fire', 0.7)); base.stageDim(0.45, D + 0.3, 0.1, 0.4);
      run(D, (u, dt) => { const x = x0 + (x1 - x0) * u, H = 215 * Math.min(1, u * 6); a += dt * 15; light(x, y - 60, 300, 'fire', 0.08, 0.3);
        times(15, (i, n) => { const h = (i + Math.random()) / n, r = 8 + 58 * h * h + 14 * h, b = a + h * 6 + (i % 2) * Math.PI, X = x - 26 * h + Math.cos(b) * r, Y = y - H * h + Math.sin(b) * r * 0.3, back = Math.sin(b) < 0, w = 13 + 17 * h; flame(X, Y, w, { h: w * 0.62, rot: -Math.cos(b) * 0.35, vrot: 0, life: rnd(0.1, 0.17), vx: -Math.sin(b) * 200, vy: -40, pal: back ? 'red' : 'fire', layer: back ? 1 : 3 }); if (i % 5 === 0) add(K.streak, X, Y, { w: 16 + 22 * h, h: 4, rot: back ? 0 : Math.PI, pal: 'gold', life: 0.13, add: 0.6, layer: 3 }); }); if (Math.random() < 0.7) add(K.leaf, x + rnd(-40, 40), y - rnd(30, 190), { w: rnd(9, 16), h: rnd(7, 11), pal: 'red', vx: rnd(-240, 240), vy: rnd(-160, 20), grav: 130, drag: 0.96, vrot: rnd(-6, 6), life: rnd(0.6, 1.1), layer: 3 });
        for (const p of L) if (was < p.x && x >= p.x) { impact(p, 'fire', 0.8); leaf(p.x, p.y, 5, 'red'); shake(4); } was = x; if (x >= last) done(); }).then(done);
      return safe(hit, D);
    },
    mvMist(from, pts, { k }) { // Shamac: black mist runs in from every side, closes over the target, and the sound goes out
      const p = pts[0], C = 0.42; sfx('cast', 'shadow'); base.stageDim(0.55, C + 0.6, 0.12, 0.4); const S = Array.from({ length: 5 }, (_, i) => (i / 5) * TAU);
      run(C, (u, dt) => S.forEach((_, i) => { S[i] += dt * (4 + 9 * u); const r = 190 * (1 - u) + 34, x = p.x + Math.cos(S[i]) * r, y = p.y + Math.sin(S[i]) * r * 0.7; smoke(x, y, 42, { pal: i % 2 ? 'shadow' : 'smoke', alpha: 0.75, life: 0.45, grow: 1.3, layer: 3, vx: -Math.sin(S[i]) * 90, vy: Math.cos(S[i]) * 60 }); if (i < 2) flame(x, y, 26, { pal: 'shadow', life: 0.24, layer: 3 }); }));
      return safe(after(C, () => { sfx('impact', 'shadow', k); sprite(SPR.dark, p.x, p.y, 96, { life: 0.5, grow: 0.55, vrot: -5, env: [0.05, 0.6], layer: 3 }); times(10, () => smoke(p.x + rnd(-44, 44), p.y + rnd(-50, 40), rnd(40, 62), { pal: Math.random() < 0.5 ? 'shadow' : 'smoke', alpha: 0.85, life: rnd(0.6, 1), layer: 3, grow: 1.25 })); rays(p.x, p.y, 12, 90, 200, -1, 'shadow', 0.24); ring(p.x, p.y, 220, 'shadow', 0.3, { grow: 0.3, w: 130 }); shake(3); }), C);
    },
    mvLoop(from, pts, { k }) { // Return by Death: the clock of the loop turns over the board; every strand of it is another ending
      const n = volley('loop'), c = { x: 800, y: (from.y + mid(pts).y) / 2 };
      if (!n) { base.stageDim(0.6, 1.5, 0.12, 0.5); sfx('cast', 'shadow'); const o = { pal: 'shadow', life: 1.5, env: [0.12, 0.7], squash: 0.5, layer: 1 }; { let a = 0; run(1.1, (u, dt) => { a += dt * 7; for (let i = 0; i < 3; i++) { const b = a + i * TAU / 3, r = rnd(50, 130); smoke(c.x + Math.cos(b) * r, c.y + Math.sin(b) * r * 0.5, 30, { pal: 'shadow', alpha: 0.6, life: 0.4, layer: 1, vx: -Math.sin(b) * 150, vy: Math.cos(b) * 75 }); } }); } add(K.sigil, c.x, c.y, { ...o, w: 230, q: 4, vrot: -1.4, add: 0.4 }); add(K.sigil, c.x, c.y, { ...o, w: 150, q: 3, vrot: 2.6, pal: 'gold', add: 0.4 });
        for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; let r = a; add(K.chain, c.x, c.y, { w: 74, h: 9, q: 6, pal: 'gold', life: 1.4, env: [0.1, 0.7], layer: 1, follow: (q, dt) => { r += dt * 1.7; q.x = c.x + Math.cos(r) * 150; q.y = c.y + Math.sin(r) * 75; q.rot = Math.atan2(Math.cos(r) * 75, -Math.sin(r) * 150); } }); } }
      const D = n ? 0.1 : 0.34; return safe(after(D, () => pts.forEach((p, i) => { const t = { x: p.x + rnd(-30, 30), y: p.y - 330 }, pal = (n + i) % 2 ? 'gold' : 'shadow'; add(K.pillar, p.x, p.y - 150, { w: 26 * Math.max(0.8, k), h: 210, pal, life: 0.34, add: 0.5, env: [0, 0.3], layer: 3 }); arc(t, p, { pal: 'arcane', w: 13, jag: 18, segs: 7, forks: 1, life: 0.12 }); impact(p, 'shadow', k * 0.85); stars(p.x, p.y, 5, 'gold', { r: 26, speed: 260 }); })), D);
    },
    // ---------- guns ----------
    mvPlasma(from, pts, { k }) { // Venatu's arm cannon: fat red bolts with a ring of heat at the muzzle
      sfx('throw', 'bullet'); return safe(all(pts, 0.05, (p) => { const d = ang(from, p), m = { x: from.x + Math.cos(d) * 34, y: from.y + Math.sin(d) * 34 }, q = add(K.ball, m.x, m.y, { w: 17, h: 17, pal: 'red', life: 0.2, layer: 3, env: [0, 1], add: 0.3 }); glow(m.x, m.y, 74, 'red', 0.12); ring(m.x, m.y, 64, 'red', 0.2);
        return fly(m, p, 0.12, 0, (x, y, a, u, dt, px, py) => { if (q) { q.x = x; q.y = y; } between(px, py, x, y, 18, (qx, qy) => { add(K.streak, qx, qy, { w: 38, h: 13, rot: a, pal: 'red', life: 0.17, add: 0.6, env: [0, 0.1] }); flame(qx, qy, 18, { pal: 'red', life: 0.2 }); }); }).then(() => { if (q) q.life = 0; impact(p, 'bullet', k); ring(p.x, p.y, 90, 'red', 0.28); boltRing(p.x, p.y, 34, 'red', 2); }); }), 0.3);
    },
    mvHeat(from, pts, { k }) { // Heat Barrel: both barrels run red; burning rounds rake the whole row
      sfx('cast', 'fire'); const W = 0.14, B = [-24, 24].map((o) => ({ x: from.x + o, y: from.y - 10 })); run(W, () => B.forEach((b) => { glow(b.x, b.y, 44, 'fire', 0.07); flame(b.x, b.y, 22, { vy: -120, life: 0.24 }); }));
      return safe(after(W, () => all(pts, 0.02, (p, i) => { const fire = (b, j) => { sfx('throw', 'bullet'); return tracer(b, { x: p.x + rnd(-16, 16), y: p.y + rnd(-16, 16) }, 0.1, 'fire', 0.8, (x, y) => flame(x, y, rnd(16, 26), { life: 0.24 })); }; after(0.09, () => fire(B[(i + 1) % 2])).then(() => after(0.1, () => { sparks(p.x, p.y, 8, 'fire', { speed: 420 }); flame(p.x, p.y, 44, { vy: -80 }); })); return fire(B[i % 2]).then(() => { impact(p, 'fire', 0.75 * Math.max(0.9, k)); shake(2); }); })), W + 0.34);
    },
    mvTrack(from, pts, { k }) { // Tracking Shot: the sight closes on the target and locks; then one round, straight through
      const p = pts[0], C = 0.36, q = sprite(MV.scope, p.x + 70, p.y - 40, 170, { life: C + 0.3, env: [0.15, 0.7], layer: 3 }) || add(K.ring, p.x, p.y, { w: 90, pal: 'red', life: C + 0.2, q: 0.05, layer: 3 }); sfx('cast', 'bullet'); base.stageDim(0.4, C + 0.3, 0.1, 0.35);
      run(C, (u) => { if (!q) return; const e = 1 - (1 - Math.min(1, u / 0.72)) ** 3, lock = u > 0.76 ? 1 : 0; q.x = p.x + 70 * (1 - e); q.y = p.y - 40 * (1 - e); q.w = q.h = 170 - 104 * e - 8 * lock; q.rot = 1.5 * (1 - e); }); after(C * 0.76, () => { glow(p.x, p.y, 40, 'red', 0.12); sfx('cue', 'cut_spark', { vol: 0.4, rate: 1.6 }); });
      return safe(after(C, () => { sfx('throw', 'bullet'); return tracer(from, p, 0.07, 'bullet', 1.7); }).then(() => { const d = ang(from, p); impact(p, 'bullet', 1.25 * k); add(K.streak, p.x + Math.cos(d) * 110, p.y + Math.sin(d) * 110, { w: 170, h: 10, rot: d, pal: 'bullet', life: 0.26, add: 0.7 }); sparks(p.x, p.y, 22, 'bullet', { angle: d, spread: 0.7, speed: 900 }); ring(p.x, p.y, 120, 'red', 0.26); shake(6 * k, d); camera(p, 0.8 * k); }), C + 0.1);
    },
    // ---------- monsters ----------
    mvSnake(from, pts, { k }) { // Evil Snake Lord: a head out of the dark for each of them; it bites, and the cold stays
      const C = 0.18, D = 0.12, w = pts.length > 4 ? 78 : 104; sfx('cast', 'shadow'); base.stageDim(0.4, C + D + 0.4, 0.1, 0.4);
      return safe(all(pts, 0.03, (p, i) => { const s = i % 2 ? -1 : 1, a = { x: p.x - s * 175, y: p.y + 74 }, hit = { x: p.x - s * w * 0.42, y: p.y + 4 }, q = sprite(MV.snake, a.x, a.y, w, { life: C + D + 0.52, env: [0.1, 0.8], layer: 3 }), put = (x, y, r, z) => { if (q) { q.x = x; q.y = y; q.w = w * z; q.h = s < 0 ? -w * z : w * z; q.rot = s < 0 ? Math.PI + r : r; } }; put(a.x, a.y, 0, 0.8);
        run(C, (u) => { put(a.x - s * 30 * u, a.y - 34 * Math.sin(u * 2.2), -s * 0.35 * u, 0.7 + 0.35 * u); smoke(a.x - s * 40, a.y + 24, 40, { pal: 'poison', alpha: 0.4, life: 0.5, layer: 3 }); });
        return after(C, () => run(D, (u) => { const e = u * u, x0 = a.x - s * 30, y0 = a.y - 27; put(x0 + (hit.x - x0) * e, y0 + (hit.y - y0) * e, -s * 0.35 * (1 - u), 1.05 + 0.12 * u); add(K.streak, q ? q.x - s * 60 : x0, q ? q.y + 10 : y0, { w: 60, h: 20, rot: s > 0 ? 0 : Math.PI, pal: 'wind', life: 0.18, alpha: 0.6 }); })).then(() => { sfx('cue', 'claw', { vol: 0.8, rate: 0.85, gap: 0.05 }); sfx('impact', 'ice', 0.8 * k); sparks(p.x, p.y, 12, 'poison', { speed: 460 }); blade(p.x, p.y, 120, 'ice', 0.5 * s); after(0.06, () => iceBurst(p, 0.66)); after(0.14, () => run(0.26, (u) => put(hit.x - s * 150 * u * u, hit.y + 70 * u * u, 0, 1.17 - 0.3 * u))); }); }).then(() => shake(8)), C + D + 0.2);
    },
    mvVines(from, pts, { k }) { // Entweihen: thorned roots written over with green runes break out of the ground
      const n = volley('vines'), D = 0.11; if (!n) { sfx('cast', 'poison'); base.stageDim(0.4, 0.9, 0.1, 0.4); }
      return safe(all(pts, 0.03, (p, i) => { const g = p.y + 74; fissure({ x: p.x, y: g - 24 }, 4, 80, 'wind', 0.3); [[-1, 46, 86], [1, 40, 74], [n % 2 ? 1 : -1, 6, 98]].forEach(([s, dx, w], j) => { const r = -Math.PI / 2 + s * (j === 2 ? 0.05 : 0.5) * -1, bx = p.x + s * dx, o = { life: 0.72, env: [0, 0.78], layer: 3 }, q = sprite(MV.vine, bx, g, w, o) || add(K.streak, bx, g, { ...o, w, h: 12, pal: 'wind' }), put = (e) => { if (q) { q.w = w * e; q.h = q.k === K.streak ? 12 : s * w * (0.55 + 0.45 * e); q.rot = r; q.x = bx + Math.cos(r) * w * e * 0.92; q.y = g + Math.sin(r) * w * e * 0.92; } }; put(0.05); run(D, (u) => put(1.08 * (1 - (1 - u) ** 2)), j * 0.02).then(() => after(0.28, () => run(0.24, (u) => put(1.08 - 0.95 * u * u)))); });
        return after(D, () => { sfx('impact', 'physical', 0.7 * k); sfx('cue', 'claw', { vol: 0.5, rate: 0.7, gap: 0.05 }); chunks(p.x, g - 16, 8, 'stone', { size: 9, up: 300 }); dust(p.x, g - 10, 6, 36, 200); sparks(p.x, p.y, 14, 'wind', { speed: 460 }); glow(p.x, p.y, 90, 'wind', 0.18); stars(p.x, p.y, 4, 'heal', { r: 30 }); base.addDecal(p.x, p.y + 32, 'crack', 58); shake(3); }); }), D + 0.2);
    }
  };
  const trailOf = (pal) => (x, y, d) => add(K.streak, x, y, { w: 34, h: 3.6, rot: d, pal, life: 0.2, add: 0.8, alpha: 0.6, env: [0, 0.1] });
  const drip = (x, y) => { if (Math.random() < 0.6) flame(x + rnd(-6, 6), y + rnd(-6, 6), rnd(12, 20), { pal: 'poison', life: rnd(0.2, 0.36), vy: 60, grav: 160 }); };
  function tracer(a, b, D, pal, k = 1, tail = null) { const d = ang(a, b); glow(a.x, a.y, 66 * k, pal, 0.1); sparks(a.x, a.y, 9, pal, { angle: d, spread: 0.7, speed: 640 }); smoke(a.x, a.y, 20, { alpha: 0.4 }); return fly(a, b, D, 0, (x, y, r, u, dt, px, py) => between(px, py, x, y, 30, (qx, qy) => { add(K.streak, qx, qy, { w: 46 * k, h: 5.5 * k, rot: d, pal, life: 0.16, add: 0.75, env: [0, 0.1] }); if (tail) tail(qx, qy); })); }

  // ---------- a body blow: what is seen on the target when a minion reaches it, by the way it fights (MELEE in melee.js) ----------
  // d: the direction of the blow · k: its weight · style: the element of the attacker
  const EL = ['fire', 'ice', 'holy', 'lightning', 'poison', 'shadow', 'wind', 'heal'], M = {
    thrust(p, d, k, pal) { add(K.streak, p.x + Math.cos(d) * 34, p.y + Math.sin(d) * 34, { w: 150 * k, h: 13 * k, rot: d, pal, life: 0.24, add: 0.5, env: [0, 0.2], layer: 3 }); add(K.ring, p.x, p.y, { w: 30 * k, h: 13 * k, rot: d + Math.PI / 2, grow: 2.6, growY: 2.6, q: 0.13, pal, life: 0.26, add: 0.5, layer: 3 }); sparks(p.x, p.y, 18 * k, pal, { angle: d, spread: 0.6, speed: 820 }); glow(p.x, p.y, 70 * k, pal, 0.12); },
    smash(p, d, k, pal) { blunt(p, 1.2 * k, pal); ring(p.x, p.y + 40, 190 * k, 'dust', 0.34, { squash: 0.42 }); fissure({ x: p.x, y: p.y + 44 }, 6, 120 * k, 'gold', 0.26); chunks(p.x, p.y + 30, 12 * k, 'stone', { size: 11, up: 360, speed: 380 }); base.addDecal(p.x, p.y + 32, 'crack', 74 * k); shake(5 * k, Math.PI / 2); },
    claw(p, d, k, pal, s) { rake(p, 1.05 * k, EL.includes(pal) ? pal : 'red', s); dust(p.x, p.y + 20, 5, 30, 150); },
    bite(p, d, k) { chomp(p, 0.95 * k, 0.05); },
    dive(p, d, k, pal, s) { rake(p, 0.9 * k, EL.includes(pal) ? pal : 'arrow', s); leaf(p.x, p.y - 10, 8 * k, 'dust'); add(K.streak, p.x, p.y - 30, { w: 130 * k, h: 16, rot: Math.PI / 2, pal: 'wind', life: 0.2, alpha: 0.6, layer: 1 }); },
    bounce(p, d, k, pal) { ring(p.x, p.y, 130 * k, pal, 0.3); times(8 * k, () => add(K.bubble, p.x, p.y, { w: rnd(6, 13), pal, vx: rnd(-260, 260), vy: rnd(-300, -40), grav: 760, life: rnd(0.4, 0.7), layer: 3 })); stars(p.x, p.y - 16, 6, 'gold', { r: 26, speed: 220 }); dust(p.x, p.y + 30, 6, 30, 160); },
    fist(p, d, k, pal) { [0, 1, 2, 3].forEach((i) => add(K.streak, p.x, p.y, { w: (i % 2 ? 60 : 100) * k, h: 13 * k, rot: d + (i * Math.PI) / 4, pal: 'gold', life: 0.17, add: 0.7, layer: 3 })); ring(p.x, p.y, 120 * k, pal, 0.24); add(K.ring, p.x + Math.cos(d) * 40, p.y + Math.sin(d) * 40, { w: 32 * k, h: 15 * k, rot: d + Math.PI / 2, grow: 3, growY: 3, q: 0.1, pal: 'physical', life: 0.26, add: 0.4 }); sparks(p.x, p.y, 14 * k, 'gold', { angle: d, spread: 1, speed: 700 }); dust(p.x, p.y + 24, 6, 32, 200); },
    charge(p, d, k) { blunt(p, 1.15 * k); dust(p.x - Math.cos(d) * 60, p.y - Math.sin(d) * 60 + 30, 12, 48, 220); for (let i = 1; i < 5; i++) smoke(p.x - Math.cos(d) * i * 52, p.y - Math.sin(d) * i * 52 + 26, 34 - i * 3, { pal: 'dust', life: 0.5, alpha: 0.6 }); chunks(p.x, p.y + 20, 8 * k, 'stone', { size: 9, up: 240 }); shake(4 * k, d); },
    ghost(p, d, k, pal) { const c = EL.includes(pal) ? pal : 'shadow'; add(K.moon, p.x, p.y, { w: 66 * k, rot: d, pal: c, life: 0.3, add: 0.4, grow: 1.4, vx: Math.cos(d) * 320, vy: Math.sin(d) * 320 }); times(9 * k, () => smoke(p.x + rnd(-30, 30), p.y + rnd(-36, 30), rnd(28, 44), { pal: c, alpha: 0.6, vx: Math.cos(d) * rnd(60, 240), vy: Math.sin(d) * rnd(60, 240), life: rnd(0.4, 0.8), layer: 3 })); glow(p.x, p.y, 90 * k, c, 0.2); },
    elem(p, d, k, pal) { if (pal === 'ice') { iceBurst(p, 0.62 * k); return true; } impact(p, EL.includes(pal) ? pal : 'arcane', Math.min(1.15, 0.85 * k)); return true; }
  };
  function melee(kind, p, from, k = 1, style = 'physical') {
    const f = M[kind]; if (!f || !p) return false; const d = from ? ang(from, p) : -Math.PI / 2, pal = style === 'arcane' ? 'physical' : style, s = from && from.x > p.x ? -1 : 1;
    if (f(p, d, k, pal, s)) return true; sfx('blow', k); light(p.x, p.y, 300 * k, pal, 0.3, 0.4);
    if (EL.includes(pal) && kind !== 'claw' && kind !== 'dive') { glow(p.x, p.y, 100 * k, pal, 0.22, { alpha: 0.6 }); times(5 * k, () => { if (pal === 'ice') crystals(p.x, p.y, 1, 'frost'); else if (pal === 'fire' || pal === 'shadow' || pal === 'poison') flame(p.x + rnd(-24, 24), p.y + rnd(-24, 24), rnd(20, 34) * k, { pal, vx: Math.cos(d) * 120, vy: Math.sin(d) * 120 - 40 }); else sparks(p.x, p.y, 2, pal); }); }
    return true;
  }
  // fired with the muzzle at its chest: no flight to speak of, all of it is the blast
  function pointBlank(kind, a, b, k = 1, pal = 'arcane') {
    const d = ang(a, b), u = (r) => ({ x: a.x + Math.cos(d) * r, y: a.y + Math.sin(d) * r }), m = u(40);
    if (kind === 'bow') { sfx('throw', 'arrow'); glow(m.x, m.y, 70, 'gold', 0.12); times(7, () => { const s = rnd(-0.5, 0.5); add(K.streak, m.x, m.y, { w: rnd(40, 80), h: 3, rot: d + s, pal: 'gold', vx: Math.cos(d + s) * 520, vy: Math.sin(d + s) * 520, life: 0.16, add: 0.7 }); }); return safe(toss(MV.arrow, u(-14), b, 0.08, 104, { stick: 0.34, step: 22, tail: (x, y, r) => add(K.streak, x, y, { w: 46, h: 8, rot: r, pal: 'gold', life: 0.18, add: 0.7, alpha: 0.7 }) }).then(() => mark(b, 'arrow', k)), 0.1); }
    if (kind === 'gun') { sfx('throw', 'bullet'); light(m.x, m.y, 260, 'fire', 0.12, 0.4); glow(m.x, m.y, 74, 'bullet', 0.08); for (const [s, w, h] of [[0, 120, 20], [0.36, 72, 11], [-0.36, 72, 11]]) { const q = u(40 + w * 0.4); add(K.streak, m.x + (q.x - m.x) * Math.cos(s) - (q.y - m.y) * Math.sin(s), m.y + (q.x - m.x) * Math.sin(s) + (q.y - m.y) * Math.cos(s), { w, h, rot: d + s, pal: 'fire', life: 0.12, add: 0.9, layer: 3 }); } sparks(m.x, m.y, 20, 'bullet', { angle: d, spread: 0.7, speed: 900 }); smoke(m.x, m.y, 34, { alpha: 0.5 }); camera(b, 0.9); return safe(after(0.04, () => mark(b, 'bullet', k * 1.1)), 0.05); }
    // a circle opens in its hand and bursts
    sfx('throw', pal); glow(m.x, m.y, 120, pal, 0.16); ring(m.x, m.y, 120, pal, 0.3); ring(m.x, m.y, 190, pal, 0.36, { delay: 0.05 }); rays(m.x, m.y, 12, 34, 150, 1, pal, 0.24); camera(b, 0.7); return safe(after(0.05, () => mark(b, pal, k)), 0.06);
  }
  return { pointBlank, loosen: (v) => { loose = v; }, play: (kind, from, pts, o) => (T[kind] ? T[kind](from, pts, o) : null), melee, kinds: Object.keys(T), meleeKinds: ['cut', ...Object.keys(M)] };
}
