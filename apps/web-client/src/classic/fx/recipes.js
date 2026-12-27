// The choreography of every effect, built on the GPU layer (gl.js). Each spell reads in four beats:
//   gather (energy pulls in at the caster) -> travel (a body with a tail) -> impact (flash, shape, light on the board) -> aftermath
// Same function names as the 2D engine (vfx.js), which stays as the fallback and still draws decals, the stage dim and motes.
import { createForms } from './forms.js';
import { createDuel } from './duel.js';
import { createSpectacle } from './spectacle.js';
import { createTraps } from './traps.js';
import { K, SPR, WIPE, EXTRA } from './gl.js';
import { createRoSkills } from './ro.js';
import { createTechniques } from './jjk.js';
import { createFinish } from './finish.js';
import { createStrikes } from './strikes.js';

const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)];
const ok = (p) => !!p && Number.isFinite(p.x) && Number.isFinite(p.y);

export function createRecipes({ G, base, shake, camera, SFX, centerOf, $ }) {
  const add = (k, x, y, o) => { base.start(); return G.add(k, x, y, o); };
  const run = (dur, fn, delay) => { base.start(); return G.run(dur, fn, delay); };
  const after = (sec, fn) => { base.start(); return G.after(sec, fn); };
  const times = (n, fn) => { const m = Math.max(1, Math.round(n * G.density())); for (let i = 0; i < m; i++) fn(i, m); };
  // an awaited beat must end even if the tab sleeps or the GPU is lost
  const safe = (p, sec) => Promise.race([p, new Promise((r) => setTimeout(r, sec * 1000 + 900))]);
  const sfx = (name, ...a) => { try { return SFX[name] && SFX[name](...a); } catch { return false; } };

  // ---------- building blocks ----------
  const glow = (x, y, w, pal, life, o = {}) => add(K.glow, x, y, { w, pal, life, add: 1, alpha: 0.9, env: [0, 0.1], ...o });
  const light = (x, y, w, pal, life, a = 0.42) => add(K.glow, x, y, { w, h: w * 0.62, pal, life, add: 1, alpha: a, env: [0.08, 0.2], layer: 0 }); // colour spilling over the board
  const ring = (x, y, w, pal, life, o = {}) => add(K.ring, x, y, { w: w * 0.35, grow: 1 / 0.35, pal, life, q: 0.075, add: 0.3, ...o });
  const flame = (x, y, w, o = {}) => add(K.flame, x, y, { w, life: rnd(0.35, 0.6), rot: rnd(0, TAU), vrot: rnd(-1.5, 1.5), layer: 1, grow: 1.25, ...o });
  const smoke = (x, y, w, o = {}) => add(K.smoke, x, y, { w, pal: 'smoke', life: rnd(0.8, 1.3), rot: rnd(0, TAU), vrot: rnd(-0.5, 0.5), layer: 0, grow: 1.9, alpha: 0.6, env: [0.12, 0.35], drag: 0.95, ...o });
  const sparks = (x, y, n, pal, o = {}) => times(n, () => { const { speed = 420, spread = TAU, angle = 0, len = 15, ...r } = o, a = angle + (Math.random() - 0.5) * spread, v = speed * rnd(0.35, 1.15); add(K.streak, x, y, { w: len * rnd(0.6, 1.3), h: rnd(2, 3.8), vx: Math.cos(a) * v, vy: Math.sin(a) * v, pal, life: rnd(0.25, 0.6), drag: 0.93, grav: 380, face: true, add: 0.7, env: [0, 0.5], grow: 0.4, ...r }); });
  const stars = (x, y, n, pal, o = {}) => times(n, () => { const { speed = 170, spread = TAU, angle = 0, r = 20, size = 13, ...q } = o, a = angle + (Math.random() - 0.5) * spread, v = speed * rnd(0.3, 1.1), b = rnd(0, TAU); add(K.star, x + Math.cos(b) * rnd(0, r), y + Math.sin(b) * rnd(0, r), { w: size * rnd(0.6, 1.5), vx: Math.cos(a) * v, vy: Math.sin(a) * v, pal, life: rnd(0.4, 0.9), drag: 0.95, add: 0.9, vrot: rnd(-3, 3), env: [0.15, 0.45], grow: 0.3, ...q }); });
  const dust = (x, y, n, w, reach, o = {}) => times(n, (i, m) => { const a = (i / m) * TAU + rnd(-0.2, 0.2), v = reach * rnd(0.8, 1.2), r0 = o.r0 || 0.6; add(K.smoke, x + Math.cos(a) * w * r0, y + Math.sin(a) * w * r0 * 0.95, { w: w * rnd(0.42, 0.62), vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8, pal: 'dust', life: rnd(0.65, 1.05), rot: rnd(0, TAU), vrot: rnd(-0.8, 0.8), drag: 0.915, grow: 1.9, alpha: 0.82, env: [0.04, 0.25], layer: 0, ...o }); });
  const chunks = (x, y, n, pal, o = {}) => times(n, () => { const { speed = 300, size = 9, up = 150, r = 30, ...q } = o, a = rnd(0, TAU), v = speed * rnd(0.4, 1.1); add(K.rock, x + Math.cos(a) * rnd(0, r), y + Math.sin(a) * rnd(0, r), { w: size * rnd(0.6, 1.6), vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 - up, pal, life: rnd(0.6, 1), grav: 900, vrot: rnd(-12, 12), drag: 0.985, env: [0, 0.7], layer: 2, ...q }); });
  const crystals = (x, y, n, pal, o = {}) => times(n, () => { const { speed = 340, size = 11, up = 90, ...q } = o, a = rnd(0, TAU), v = speed * rnd(0.4, 1.1); add(K.shard, x, y, { w: size * rnd(0.35, 0.6), h: size * rnd(0.9, 1.7), vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, rot: rnd(0, TAU), vrot: rnd(-14, 14), pal, life: rnd(0.45, 0.85), grav: 760, env: [0, 0.6], layer: 2, ...q }); });
  // a jagged arc between two points, made of glowing segments; flickers by being re-rolled
  function arc(a, b, { pal = 'lightning', w = 15, life = 0.09, jag = 34, segs = 9, forks = 2, alpha = 1 } = {}) {
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, pts = [a];
    for (let i = 1; i < segs; i++) { const t = i / segs, o = rnd(-1, 1) * jag * Math.sin(t * Math.PI) ** 0.6; pts.push({ x: a.x + dx * t + nx * o, y: a.y + dy * t + ny * o }); } pts.push(b);
    for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i], l = Math.hypot(q.x - p.x, q.y - p.y); add(K.bolt, (p.x + q.x) / 2, (p.y + q.y) / 2, { w: l / 2 + w * 0.35, h: w, rot: Math.atan2(q.y - p.y, q.x - p.x), pal, life, add: 0.25, alpha, env: [0, 0.35] }); }
    for (let f = 0; f < forks; f++) { const p = pts[1 + Math.floor(Math.random() * (pts.length - 2))], an = Math.atan2(dy, dx) + rnd(-1.1, 1.1), l = rnd(0.16, 0.34) * Math.min(len, 340); arc(p, { x: p.x + Math.cos(an) * l, y: p.y + Math.sin(an) * l }, { pal, w: w * 0.5, life, jag: jag * 0.45, segs: 4, forks: 0, alpha: alpha * 0.8 }); }
  }
  const crackle = (x, y, r, pal, dur, n = 2) => run(dur, () => { if (Math.random() < 0.5) times(n, () => { const a = rnd(0, TAU), b = a + rnd(0.5, 1.5); arc({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 1.15 }, { x: x + Math.cos(b) * r * rnd(0.8, 1.35), y: y + Math.sin(b) * r * rnd(0.9, 1.4) }, { pal, w: 6, jag: 13, segs: 5, forks: 0, life: 0.07 }); }); });
  const pillar = (x, ground, w, h, pal, life, o = {}) => add(K.pillar, x, ground - h, { w, h, pal, life, add: 0.5, env: [0.12, 0.45], ...o });
  const rune = (x, y, w, pal, life, o = {}) => add(K.rune, x, y, { w, pal, life, q: 6, add: 0.3, env: [0, 0.7], vrot: 0.7, squash: 0.52, layer: 3, ...o });
  const sigil = (x, y, w, pal, life, o = {}) => add(K.sigil, x, y, { w, pal, life, q: 4, add: 0.25, env: [0, 0.65], vrot: 0.5, grow: 1.18, layer: 3, ...o });
  // the ground splits: jagged glowing cracks run out from a point, flattened to the board
  function fissure(p, n, len, pal, life = 0.55) { for (let i = 0; i < n; i++) { const a = (i / n) * TAU + rnd(-0.3, 0.3), l = len * rnd(0.6, 1.15); arc(p, { x: p.x + Math.cos(a) * l, y: p.y + Math.sin(a) * l * 0.5 }, { pal, w: 8, life, jag: 17, segs: 6, forks: 1 }); } }
  // a crossed cut of light: the mark of a clean hit
  const cross = (x, y, w, pal, rot = -0.6, spread = 1.35) => { blade(x, y, w, pal, rot); blade(x, y, w * 0.72, pal, rot + spread, 0.03); };
  const slash = (x, y, w, pal, rot, o = {}) => add(K.slash, x, y, { w, h: w * 0.5, pal, rot, life: 0.3, q: 0.34, add: 0.25, layer: 2, ...o });

  const tech = createTechniques({ add, run, after, times, safe, sfx, base, shake, camera, glow, light, smoke, sparks, stars, dust, chunks, fissure, blade: (...a) => blade(...a), flame, arc, sprite: (...a) => sprite(...a) });
  const roSkills = createRoSkills({ ready: (c) => G.sprites(c), kit: tech.kit, add, run, after, times, safe, sfx, base, shake, camera, glow, light, smoke, sparks, stars, dust, chunks, crystals, fissure, blade: (...a) => blade(...a), flame, arc, sprite: (...a) => sprite(...a) });
  const traps = createTraps({ add, after, times, sfx, cue: (n, o) => SFX.cue && SFX.cue(n, o), shake, glow, light, ring, rune, smoke, sparks, stars, dust, chunks, crystals, fissure, flame, slash, blade: (...a) => blade(...a) });
  const forms = createForms({ add, run, after, safe, sfx, base, shake, camera, glow, light, sparks, stars, crystals, smoke, flame, arc, sprite: (...a) => sprite(...a), impact: (...a) => impact(...a), iceBurst: (...a) => strikes.iceBurst(...a), ok });
  base.shadeAt = forms.shade; // a shadow that grows on the board under whatever is falling (used by the strikes)
  const strikes = createStrikes({ tech, roSkills, add, run, after, times, safe, sfx, base, shake, camera, glow, light, smoke, sparks, stars, dust, chunks, crystals, fissure, cross, blade, flame, arc, sprite: (...a) => sprite(...a), fly: (...a) => fly(...a), between: (...a) => between(...a), impact: (...a) => impact(...a) });

  // ---------- 1. gather ----------
  function castWindup(pt, style = 'arcane') {
    if (!ok(pt)) return; const pal = G2(style), T = 0.42; sfx('cast', style);
    base.stageDim(0.42, 0.95, 0.22, 0.5); // the board goes dark under the units, so the spell is the brightest thing on it
    glow(pt.x, pt.y, 26, pal, T, { grow: 2.9, alpha: 0.85, add: 0.6, env: [0.6, 0.92] }); light(pt.x, pt.y, 300, pal, T + 0.1, 0.3);
    run(T * 0.8, (u) => { const a = rnd(0, TAU), r = rnd(85, 150); times(2, () => { const b = a + rnd(0, TAU); add(K.streak, pt.x + Math.cos(b) * r, pt.y + Math.sin(b) * r, { w: 19, h: 2.4, vx: -Math.cos(b) * r * 4.4, vy: -Math.sin(b) * r * 4.4, face: true, pal, life: 0.2, add: 0.35, env: [0.35, 0.8] }); });
      if (style === 'fire') flame(pt.x + Math.cos(a) * 46 * (1 - u * 0.6), pt.y + Math.sin(a) * 46 * (1 - u * 0.6), 15 + u * 14, { life: 0.3, vy: -60 });
      else if (style === 'shadow') smoke(pt.x + Math.cos(a) * 60, pt.y + Math.sin(a) * 60, 24, { pal: 'shadow', life: 0.4, vx: -Math.cos(a) * 130, vy: -Math.sin(a) * 130, alpha: 0.8, grow: 0.5, layer: 1, k: K.smoke });
      else if (style === 'poison') add(K.bubble, pt.x + Math.cos(a) * 44, pt.y + Math.sin(a) * 34, { w: rnd(5, 11), pal: 'poison', life: 0.4, vy: -70, layer: 2 });
      else if (style === 'ice' && Math.random() < 0.6) add(K.shard, pt.x + Math.cos(a) * 90, pt.y + Math.sin(a) * 90, { w: 5, h: 14, rot: a + Math.PI / 2, vx: -Math.cos(a) * 260, vy: -Math.sin(a) * 260, pal: 'ice', life: 0.28, layer: 2, env: [0.3, 0.8] });
      else if (style === 'lightning' && Math.random() < 0.5) arc({ x: pt.x + Math.cos(a) * 78, y: pt.y + Math.sin(a) * 78 }, pt, { w: 6, jag: 14, segs: 5, forks: 0, life: 0.07 }); });
    if (style === 'holy' || style === 'heal') pillar(pt.x, pt.y + 70, 44, 190, pal, 0.55, { alpha: 0.6 }); else if (style === 'arcane' || style === 'shadow') sigil(pt.x, pt.y, 112, pal, 0.6, { q: style === 'shadow' ? 3 : 4, vrot: 2.4 });
  }
  const G2 = (s) => (['wind', 'fire', 'ice', 'lightning', 'holy', 'heal', 'poison', 'shadow', 'arrow', 'bullet', 'physical', 'arcane'].includes(s) ? s : 'arcane');

  // ---------- 2. travel ----------
  // eases in (leaves slowly, arrives fast); fn(x, y, dir, u, dt) paints the body and its tail each frame
  function fly(a, b, dur, bend, fn) {
    const mx = (a.x + b.x) / 2 - (b.y - a.y) * bend, my = (a.y + b.y) / 2 + (b.x - a.x) * bend; let px = a.x, py = a.y;
    return run(dur, (u, dt) => { const t = u * u * 0.55 + u * 0.45, i = 1 - t, x = i * i * a.x + 2 * i * t * mx + t * t * b.x, y = i * i * a.y + 2 * i * t * my + t * t * b.y; const dir = Math.atan2(y - py || b.y - a.y, x - px || b.x - a.x); fn(x, y, dir, u, dt, px, py); px = x; py = y; });
  }
  const between = (px, py, x, y, step, fn) => { const l = Math.hypot(x - px, y - py), n = Math.max(1, Math.min(9, Math.ceil(l / step))); for (let i = 1; i <= n; i++) fn(px + ((x - px) * i) / n, py + ((y - py) * i) / n); }; // a tail has no gaps, however fast it flies
  function castProjectile(a, b, style = 'fire', size = 1, kind = null) { // kind: see STRIKE in helpers.js
    if (!ok(a) || !ok(b)) return Promise.resolve();
    { const j = (kind || style === 'wind') && strikes.strike(kind || ['wind', 'slash', 'wind'], a, [b], size); if (j) return j; }
    const s = G2(style), dist = Math.hypot(b.x - a.x, b.y - a.y), D = size < 0.8 ? 0.14 : Math.min(0.42, 0.2 + dist / 3400), bend = rnd(-0.1, 0.1), body = (k, w, pal, o = {}) => add(k, a.x, a.y, { w, pal, life: D + 0.02, layer: 2, ...o });
    const lamp = add(K.glow, a.x, a.y, { w: 210, h: 170, pal: s, life: D, add: 1, alpha: 0.42, layer: 0 }); sfx('throw', s);
    const carry = (x, y) => { if (lamp) { lamp.x = x; lamp.y = y; } };
    let trip;
    if (s === 'lightning') { trip = run(0.17, (u) => { if (u === 0 || Math.random() < 0.8) arc(a, b, { w: 19, life: 0.075, forks: 3, jag: Math.min(60, dist * 0.09), segs: 11 }); }); }
    else if (s === 'arrow' || s === 'bullet') {
      const d0 = Math.atan2(b.y - a.y, b.x - a.x); glow(a.x, a.y, s === 'bullet' ? 62 : 40, s, 0.12); if (s === 'bullet') { sparks(a.x, a.y, 9, 'bullet', { angle: d0, spread: 0.8, speed: 620 }); smoke(a.x, a.y, 22, { alpha: 0.4 }); }
      const h = body(K.streak, s === 'bullet' ? 62 : 84, s, { h: s === 'bullet' ? 6.5 : 7.5, add: 0.45 });
      trip = fly(a, b, Math.min(size < 0.8 ? 0.14 : 0.2, 0.09 + dist / 6500), bend * 0.4, (x, y, dir, u, dt, px, py) => { carry(x, y); if (h) { h.x = x - Math.cos(dir) * 40; h.y = y - Math.sin(dir) * 40; h.rot = dir; } between(px, py, x, y, 40, (qx, qy) => { add(K.streak, qx, qy, { w: 34, h: 3.4, rot: dir, pal: s, life: 0.2, add: 0.8, alpha: 0.55, env: [0, 0.1] }); }); }).then(() => { if (h) h.life = 0; });
    } else if (s === 'ice') {
      const h = [0, 1, 2].map((i) => body(K.shard, i ? 9 : 14, 'ice', { h: i ? 24 : 40 }));
      trip = fly(a, b, D, bend, (x, y, dir, u, dt, px, py) => { carry(x, y); h.forEach((q, i) => { if (!q) return; const o = i ? (i === 1 ? 17 : -17) : 0, bk = i ? 18 : 0; q.x = x - Math.cos(dir) * bk - Math.sin(dir) * o; q.y = y - Math.sin(dir) * bk + Math.cos(dir) * o; q.rot = dir + Math.PI / 2; }); between(px, py, x, y, 17, (qx, qy) => { smoke(qx, qy, rnd(13, 21), { pal: 'ice', alpha: 0.6, life: rnd(0.3, 0.55), layer: 1, grow: 1.7 }); if (Math.random() < 0.5) add(K.star, qx + rnd(-12, 12), qy + rnd(-12, 12), { w: rnd(5, 12), pal: 'ice', life: 0.4, add: 0.9, vy: 30 }); }); }).then(() => h.forEach((q) => { if (q) q.life = 0; }));
    } else if (s === 'shadow') {
      const h = body(K.ball, 21, 'shadow', { life: D + 0.05 });
      trip = fly(a, b, D, bend * 1.6, (x, y, dir, u, dt, px, py) => { carry(x, y); if (h) { h.x = x; h.y = y; } between(px, py, x, y, 13, (qx, qy) => { flame(qx + rnd(-7, 7), qy + rnd(-7, 7), rnd(18, 28), { pal: 'shadow', life: rnd(0.25, 0.45), vx: -Math.cos(dir) * 60, vy: -Math.sin(dir) * 60 }); if (Math.random() < 0.4) smoke(qx, qy, 18, { pal: 'smoke', life: 0.6, alpha: 0.5 }); }); });
    } else if (s === 'poison') {
      const h = body(K.bubble, 23, 'poison');
      trip = fly(a, b, D, bend * 1.8, (x, y, dir, u, dt, px, py) => { carry(x, y); if (h) { h.x = x; h.y = y; } between(px, py, x, y, 15, (qx, qy) => { flame(qx + rnd(-6, 6), qy + rnd(-6, 6), rnd(12, 20), { pal: 'poison', life: rnd(0.25, 0.4), vy: 50, grav: 160 }); if (Math.random() < 0.35) add(K.bubble, qx, qy, { w: rnd(3, 8), pal: 'poison', life: 0.5, vy: rnd(-60, 20), layer: 2 }); }); });
    } else if (s === 'fire') {
      const h = body(K.ball, 29, 'fire', { life: D + 0.05 });
      trip = fly(a, b, D, bend, (x, y, dir, u, dt, px, py) => { carry(x, y); if (h) { h.x = x; h.y = y; h.rot += dt * 7; }
        [0.75, -0.75].forEach((o) => flame(x + Math.cos(dir + o) * 15, y + Math.sin(dir + o) * 15, 46, { h: 27, rot: dir + o * 0.35, vrot: 0, vx: -Math.cos(dir) * 200, vy: -Math.sin(dir) * 200, life: 0.17 }));
        between(px, py, x, y, 16, (qx, qy) => { const e = 0.35 + 0.65 * Math.min(1, u * 1.6); flame(qx + rnd(-9, 9), qy + rnd(-9, 9), rnd(44, 66) * e * size ** 0.5, { h: rnd(22, 34) * e * size ** 0.5, rot: dir + rnd(-0.4, 0.4), vrot: rnd(-0.8, 0.8), life: rnd(0.2, 0.52), vx: -Math.cos(dir) * rnd(20, 110) + rnd(-26, 26), vy: -Math.sin(dir) * rnd(20, 110) + rnd(-26, 26), grow: 0.95 }); if (Math.random() < 0.28) sparks(qx, qy, 1, 'fire', { speed: 190, grav: 120, len: 9 }); if (Math.random() < 0.3) smoke(qx, qy, rnd(16, 24), { delay: rnd(0.2, 0.34), vy: -30, alpha: 0.42, life: rnd(0.7, 1.1) }); }); });
    } else { // holy, heal, arcane, physical: a bright orb trailing stars and ribbons
      const h = body(K.glow, 40, s, { add: 0.8, alpha: 1 }), c = body(K.star, 46, s, { add: 0.9, vrot: 9, layer: 3 });
      trip = fly(a, b, D, bend * 1.5, (x, y, dir, u, dt, px, py) => { carry(x, y); [h, c].forEach((q) => { if (q) { q.x = x; q.y = y; } }); between(px, py, x, y, 16, (qx, qy) => { const w = Math.sin(u * 26) * 17; [w, -w].forEach((o) => add(K.glow, qx - Math.sin(dir) * o, qy + Math.cos(dir) * o, { w: 13, pal: s, life: 0.32, add: 0.9, grow: 0.3 })); if (Math.random() < 0.6) add(K.star, qx + rnd(-14, 14), qy + rnd(-14, 14), { w: rnd(6, 15), pal: s, life: rnd(0.3, 0.55), add: 0.9, vrot: 4, grow: 0.3, vy: 24 }); }); });
    }
    return safe(trip, D).then(() => { impact(b, s, size); });
  }

  // ---------- 3. impact + 4. aftermath ----------
  // a painted picture from the atlas; returns null while it is not loaded, so callers keep their drawn version
  const sprite = (i, x, y, w, o = {}) => (G.sprites(i) ? add(K.sprite, x, y, { w, q: i, pal: 'physical', life: 0.5, env: [0.08, 0.7], layer: 2, ...o }) : null);
  const HIT = { fire: (x, y, k) => sprite(SPR.blast, x, y - 8 * k, 92 * k, { grow: 1.45, life: 0.5 }), lightning: (x, y, k) => sprite(SPR.bolt, x, y - 40 * k, 104 * k, { grow: 1.12, life: 0.42, add: 0.35 }),
    holy: (x, y, k) => sprite(SPR.cross, x, y - 46 * k, 124 * k, { grow: 1.1, life: 0.85, layer: 3, env: [0.1, 0.65] }), poison: (x, y, k) => sprite(SPR.venom, x, y, 88 * k, { grow: 1.4, life: 0.55, rot: rnd(-0.5, 0.5) }),
    shadow: (x, y, k) => sprite(SPR.dark + WIPE, x, y, 112 * k, { grow: 1.1, life: 0.42, rot: rnd(-0.35, 0.25) }) };
  function impact(p, style = 'arcane', k = 1) { // k: size (0.6 a small hit of a sweep, 1 a spell, 1.5 heavy)
    if (!ok(p)) return; if (style === 'wind') return strikes.windCut(p, k); const s = G2(style), { x, y } = p; sfx('impact', s, k);
    glow(x, y, 96 * k, s, 0.16, { grow: 1.5, alpha: 1 }); light(x, y, 360 * k, s, 0.5, 0.4); if (HIT[s]) HIT[s](x, y, k);
    if (s === 'fire') {
      times(5 * k, (i, n) => { const a = -Math.PI / 2 + ((i + 0.5) / n - 0.5) * 2.6; flame(x + Math.cos(a) * 20, y + 10 + Math.sin(a) * 20, rnd(60, 88) * k, { h: rnd(18, 26) * k, rot: a, vrot: 0, vx: Math.cos(a) * 330 * k, vy: Math.sin(a) * 330 * k, drag: 0.86, life: rnd(0.3, 0.5) }); }); times(24 * k, () => { const a = rnd(0, TAU), v = rnd(30, 400) * k, r = rnd(0, 34) * k, z = rnd(0.45, 1.15); flame(x + Math.cos(a) * r, y + Math.sin(a) * r, 54 * z * k, { h: 36 * z * k, rot: a + rnd(-0.7, 0.7), vrot: rnd(-1.6, 1.6), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, drag: 0.88, life: rnd(0.32, 0.68), grav: -170 }); });
      sparks(x, y, 20 * k, 'fire', { speed: 560, len: 13 }); times(6 * k, () => smoke(x + rnd(-34, 34), y + rnd(-34, 24), rnd(28, 42) * k, { delay: rnd(0.12, 0.3), vy: rnd(-90, -40), alpha: 0.62 })); base.addDecal(x, y + 24, 'scorch', 60 * k);
    } else if (s === 'ice' && k >= 0.9) { strikes.iceBurst(p, 0.8 * k); crystals(x, y, 8 * k, 'ice'); stars(x, y, 8 * k, 'ice', { r: 50 });
    } else if (s === 'ice') {
      blade(x, y + 40 * k, 150 * k, 'ice', 0); times(5, (i) => add(K.shard, x + (i - 2) * 25 * k, y + 46 * k, { w: 15 * k, h: (64 - Math.abs(i - 2) * 15) * k * rnd(0.85, 1.1), rot: (i - 2) * 0.23, vy: -430 * k, drag: 0.7, pal: 'ice', life: rnd(0.55, 0.75), env: [0.04, 0.72], layer: 2 })); times(9 * k, (i, n) => { const a = (i / n) * TAU + rnd(-0.25, 0.25), r = 34 * k; add(K.shard, x + Math.cos(a) * r, y + Math.sin(a) * r, { w: 7 * k, h: rnd(22, 40) * k, rot: a + Math.PI / 2, vx: Math.cos(a) * 210, vy: Math.sin(a) * 210, drag: 0.8, pal: 'ice', life: rnd(0.42, 0.62), env: [0.06, 0.62], layer: 2 }); });
      crystals(x, y, 13 * k, 'ice'); times(7 * k, () => smoke(x + rnd(-30, 30), y + rnd(-30, 30), rnd(28, 44) * k, { pal: 'ice', alpha: 0.5, vx: rnd(-90, 90), vy: rnd(-60, 40), life: rnd(0.5, 0.9) })); stars(x, y, 8 * k, 'ice', { r: 50 }); base.addDecal(x, y + 24, 'frost', 62 * k);
    } else if (s === 'lightning') {
      fissure({ x, y: y + 34 }, 5, 130 * k, 'lightning', 0.14); after(0.09, () => fissure({ x, y: y + 34 }, 4, 110 * k, 'lightning', 0.12)); sparks(x, y, 24 * k, 'lightning', { speed: 640, len: 12 }); crackle(x, y, 44 * k, 'lightning', 0.42); times(4 * k, () => smoke(x + rnd(-26, 26), y + rnd(-20, 20), 26 * k, { alpha: 0.4, delay: 0.1, vy: -50 })); base.addDecal(x, y + 24, 'crack', 52 * k);
    } else if (s === 'holy' || s === 'heal') {
      if (s === 'heal' || !G.sprites()) pillar(x, y + 66 * k, 46 * k, 200 * k, s, 0.62); blade(x, y - 14, 170 * k, s, 0); blade(x, y - 14, 230 * k, s, Math.PI / 2, 0.02); stars(x, y, 16 * k, s, { r: 46, angle: -Math.PI / 2, spread: 1.6, speed: 210 }); if (s === 'holy') times(6 * k, () => add(K.leaf, x + rnd(-50, 50), y + rnd(-60, 20), { w: rnd(9, 15), h: rnd(9, 15), pal: 'holy', life: rnd(0.8, 1.3), vx: rnd(-40, 40), vy: rnd(-70, -20), grav: 60, rot: rnd(0, TAU), vrot: rnd(-2, 2), env: [0.1, 0.6], layer: 2 }));
    } else if (s === 'poison') {
      times(14 * k, () => { const a = rnd(0, TAU), v = rnd(60, 280) * k; flame(x, y, rnd(18, 34) * k, { pal: 'poison', vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, drag: 0.9, grav: 420, life: rnd(0.35, 0.65) }); }); times(11 * k, () => add(K.bubble, x + rnd(-44, 44), y + rnd(-26, 40), { w: rnd(4, 12), pal: 'poison', life: rnd(0.5, 1), vy: rnd(-120, -40), delay: rnd(0, 0.25), layer: 2, env: [0.1, 0.9] })); times(6 * k, () => smoke(x + rnd(-30, 30), y + rnd(-20, 20), rnd(34, 48) * k, { pal: 'poison', alpha: 0.42, vy: -36, life: rnd(0.8, 1.3) })); base.addDecal(x, y + 24, 'poison', 56 * k);
    } else if (s === 'shadow') {
      [-0.95, -0.7, -0.45].forEach((r, i) => slash(x + (i - 1) * 22, y + (i - 1) * 8, 78 * k, 'shadow', r, { delay: i * 0.035, q: 0.24, life: 0.34 })); times(11 * k, () => { const a = rnd(0, TAU), v = rnd(40, 230) * k; flame(x, y, rnd(24, 40) * k, { pal: 'shadow', vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.9, grav: -90, life: rnd(0.4, 0.75) }); }); times(5, () => smoke(x + rnd(-30, 30), y + rnd(-30, 30), 34 * k, { alpha: 0.5 })); sparks(x, y, 10 * k, 'shadow', { grav: 0 });
    } else if (s === 'arrow') { cross(x, y, 130 * k, 'arrow', rnd(-0.9, -0.5)); sparks(x, y, 18 * k, 'arrow', { speed: 520 }); dust(x, y + 8, 7, 30 * k, 120, { alpha: 0.55 }); times(5, () => add(K.leaf, x, y, { w: 10, pal: 'arrow', vx: rnd(-190, 190), vy: rnd(-220, -40), grav: 420, vrot: rnd(-9, 9), rot: rnd(0, TAU), life: 0.7, layer: 2 }));
    } else if (s === 'bullet') { sparks(x, y, 24 * k, 'bullet', { speed: 700, len: 12 }); times(5 * k, () => flame(x + rnd(-10, 10), y + rnd(-10, 10), rnd(18, 30) * k, { pal: 'bullet', life: rnd(0.2, 0.36) })); chunks(x, y, 6 * k, 'stone', { size: 5 }); times(4, () => smoke(x + rnd(-18, 18), y + rnd(-18, 18), 24 * k, { alpha: 0.5, vy: -46 })); [0, 1.05, 2.1].forEach((o) => blade(x, y, 96 * k, 'bullet', o + 0.3));
    } else if (s === 'physical') { strikes.blunt(p, k);
    } else { sigil(x, y, 116 * k, 'arcane', 0.5, { vrot: 1.6 }); sigil(x, y, 78 * k, 'arcane', 0.44, { rot: 0.78, vrot: -2.4, delay: 0.04 }); crystals(x, y, 9 * k, 'arcane', { size: 13 }); stars(x, y, 18 * k, 'arcane', { speed: 330, r: 12, size: 16 }); times(8 * k, () => { const a = rnd(0, TAU); flame(x, y, rnd(20, 32) * k, { pal: 'arcane', vx: Math.cos(a) * 190 * k, vy: Math.sin(a) * 190 * k, drag: 0.88, life: rnd(0.28, 0.5) }); }); }
  }
  const hitSpark = (p, style = 'arcane') => { if (!ok(p)) return; const s = G2(style); glow(p.x, p.y, 62, s, 0.14); sparks(p.x, p.y, 7, s, { speed: 360 }); };

  // ---------- whole-row sweeps ----------
  // pts: where the struck units stand; from: who sends it (a minion's Arrival)
  async function castAoE(side, style = 'arcane', power = 1, pts = null, from = null, kind = null) {
    const el = $('#board-' + side), c = el ? centerOf(el) : { x: 800, y: side === 1 ? 270 : 445 }, s = G2(style), X0 = c.x - 500, W = 1000, y = c.y; let T = 0.25; const T0 = (pts || []).filter(ok);
    if (T0.length && (kind || s === 'ice' || s === 'wind')) {
      base.stageDim(0.5, s === 'ice' && !kind ? 1.5 : 1, 0.16, 0.5); const src = from || { x: c.x, y: side === 1 ? 640 : 200 };
      const j = kind || s === 'wind' ? strikes.strike(kind || ['wind', 'slash', 'wind'], src, T0, 1, power) : strikes.iceStorm(T0, power); if (j) return j;
    }
    base.stageDim(0.46, 0.7, 0.16, 0.5); sfx('aoe', s, power);
    light(c.x, y, 900, s, 0.95, 0.4);
    const sweep = (dur, fn) => run(dur, (u, dt) => fn(X0 + W * u, u, dt));
    if (s === 'fire') { // a wall of fire rolls across the row and keeps burning behind itself
      const wall = sweep(0.46, (x) => { times(3.4, () => flame(x + rnd(-44, 26), y + rnd(-46, 62), rnd(54, 84), { h: rnd(34, 52), rot: -Math.PI / 2 + rnd(-0.6, 0.6), vrot: rnd(-0.8, 0.8), vy: rnd(-190, -60), life: rnd(0.4, 0.8), grav: -120, grow: 1.1 })); sparks(x, y + 40, 2, 'fire', { angle: -Math.PI / 2, spread: 1.6, speed: 520 }); if (Math.random() < 0.6) smoke(x, y - 20, rnd(44, 66), { delay: 0.25, vy: -80, alpha: 0.5 }); if (Math.random() < 0.18) base.addDecal(x, y + 44, 'scorch', 62); glow(x, y, 130, 'fire', 0.18, { alpha: 0.6 }); });
      await safe(wall, 0.46); T = 0.12;
    } else if (s === 'ice') { // a blizzard: mist and slanting shards, then spikes burst out of the ground
      sweep(0.5, (x) => { times(2, () => smoke(x + rnd(-120, 40), y + rnd(-90, 70), rnd(50, 84), { pal: 'ice', alpha: 0.42, vx: 260, life: rnd(0.6, 1) })); times(3, () => { const sx = x + rnd(-90, 90); add(K.shard, sx - 120, y - 270, { w: 5, h: 20, rot: 0.42 + Math.PI, vx: 520, vy: 1180, pal: 'ice', life: 0.24, layer: 2, env: [0.1, 0.9] }); }); });
      await safe(run(0.5, (() => { let n = 0; return (u) => { while (n < 9 && u >= n / 9) { const x = X0 + 60 + n * 110, i = n++; times(3, (j) => add(K.shard, x + (j - 1) * 24, y + 52, { w: 13, h: rnd(40, 66), rot: (j - 1) * 0.24, vy: -330, drag: 0.72, pal: 'ice', life: 0.62, env: [0.05, 0.7], layer: 2 })); crystals(x, y + 26, 5, 'ice'); glow(x, y + 20, 74, 'ice', 0.2); if (i % 2) base.addDecal(x, y + 34, 'frost', 70); } }; })()), 0.5);
    } else if (s === 'lightning') {
      let n = 0; await safe(run(0.52, (u) => { while (n < 7 && u >= n / 7) { const x = X0 + 70 + n * 145 + rnd(-24, 24), top = { x: x + rnd(-120, 120), y: y - 380 }; n++; run(0.15, () => arc(top, { x, y: y + 20 }, { w: 20, life: 0.07, jag: 42, segs: 10, forks: 3 })); impact({ x, y }, 'lightning', 0.62); } }), 0.52);
    } else if (s === 'holy' || s === 'heal') {
      blade(c.x, y + 60, 700, s, 0); let n = 0; await safe(run(0.45, (u) => { while (n < 7 && u >= n / 7) { const x = X0 + 60 + n * 146; n++; pillar(x, y + 84, 62, 280, s, 0.75); stars(x, y + 20, 7, s, { angle: -Math.PI / 2, spread: 1, speed: 240, r: 40 }); blade(x, y + 70, 80, s, 0); } }), 0.45);
    } else if (s === 'arrow') {
      let n = 0; await safe(run(0.5, (u) => { while (n < 20 && u >= n / 20) { const x = X0 + 30 + ((n * 7) % 20) * 50 + rnd(-16, 16), ty = y + rnd(-34, 46); n++; add(K.streak, x - 90, ty - 330, { w: 95, h: 10, vx: 600, vy: 2200, face: true, pal: 'arrow', life: 0.15, add: 0.15 }); after(0.13, () => add(K.streak, x, ty, { w: 34, h: 6, rot: 1.3, pal: 'arrow', life: 0.5, layer: 2, env: [0, 0.6] })); after(0.15, () => { sparks(x, ty, 5, 'arrow', { speed: 330 }); dust(x, ty + 6, 4, 28, 110, { alpha: 0.75 }); glow(x, ty, 56, 'arrow', 0.14);  }); } }), 0.5); T = 0.2;
    } else if (s === 'poison') {
      await safe(sweep(0.5, (x) => { times(3, () => smoke(x + rnd(-60, 40), y + rnd(-50, 60), rnd(56, 86), { pal: 'poison', alpha: 0.46, vy: rnd(-46, -8), vx: 90, life: rnd(0.8, 1.4), layer: 1, k: K.smoke })); times(2, () => add(K.bubble, x + rnd(-50, 50), y + rnd(-20, 60), { w: rnd(5, 14), pal: 'poison', life: rnd(0.5, 1), vy: rnd(-150, -50), layer: 2 })); if (Math.random() < 0.18) base.addDecal(x, y + 40, 'poison', 66); }), 0.5);
    } else if (s === 'arcane') {
      [-300, 0, 300].forEach((dx, i) => sigil(c.x + dx, y - 6, 150, 'arcane', 0.95, { delay: i * 0.07, vrot: 0.9 })); let n = 0; await safe(run(0.5, (u) => { while (n < 8 && u >= n / 8) { const x = X0 + 60 + n * 126; n++; add(K.streak, x - 40, y - 330, { w: 60, h: 10, vx: 260, vy: 2100, face: true, pal: 'arcane', life: 0.16, add: 0.7 }); after(0.15, () => impact({ x, y: y + rnd(-14, 14) }, 'arcane', 0.6)); } }), 0.5); T = 0.2;
    } else { // shadow, physical, bullet: crossing cuts
      let n = 0; await safe(run(0.42, (u) => { while (n < 8 && u >= n / 8) { const x = X0 + 70 + n * 124, f = n++ % 2 ? 1 : -1; slash(x, y + rnd(-14, 14), 130, s, f * 0.66, { q: 0.3, h: 66 }); sparks(x, y, 6, s, { speed: 460, angle: f * 0.66, spread: 1.2 }); if (s === 'shadow') times(2, () => flame(x + rnd(-40, 40), y + rnd(-30, 30), rnd(26, 42), { pal: 'shadow', vy: -60 })); else dust(x, y + 34, 4, 34, 130, { alpha: 0.6 }); } }), 0.42);
    }
    if (T0.length) { T = Math.min(T, 0.08); after(T, () => T0.forEach((p, i) => after(i * 0.02, () => impact(p, s, T0.length > 4 ? 0.55 : 0.68)))); } // the sweep ends ON the units, with the numbers
    blade(c.x, y + 12, 620, s, rnd(-0.05, 0.05)); shake(11 * power); if (power >= 0.5) camera(c, 0.6 * power);
    await safe(after(T, () => {}), T);
  }

  // ---------- board events ----------
  function addSlash(x, y, style = 'physical', angle = null, wide = false, k = 1) { // a weapon / claw blow
    const s = G2(style), r = angle ?? rnd(-1.05, -0.45); sfx('blow', k);
    slash(x, y, (wide ? 150 : 104) * k, s === 'arcane' ? 'physical' : s, r, { q: 0.36 }); glow(x, y, 72 * k, s, 0.13); sparks(x, y, 14 * k, s, { angle: r, spread: 1.6, speed: 560 }); sparks(x, y, 7 * k, s, { angle: r + Math.PI, spread: 1.4, speed: 420 }); dust(x, y + 14, 8, 36 * k, 150 * k, { alpha: 0.6 });
    if (s !== 'physical' && s !== 'arcane') times(6 * k, () => { const a = rnd(0, TAU); if (s === 'fire' || s === 'shadow' || s === 'poison') flame(x, y, rnd(18, 30) * k, { pal: s, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, drag: 0.9 }); else if (s === 'ice') crystals(x, y, 1, 'ice'); else stars(x, y, 1, s, { speed: 260 }); }); if (s === 'lightning') crackle(x, y, 38, 'lightning', 0.22);
    blade(x, y, 150 * k, s === 'arcane' ? 'physical' : s, r + rnd(-0.2, 0.2), 0.02);
    if (k > 1.15) { fissure({ x, y: y + 34 }, 6, 150 * k, 'gold', 0.3); chunks(x, y + 20, 8 * k, 'stone', { size: 7 }); }
  }
  // a minion lands: a ring of dust rolls out from under its frame. k: weight (its cost), tint: colour of its light
  function land(p, k = 1, pal = 'gold') {
    if (!ok(p)) return; const w = 62 + 16 * k; sfx('land', k); dust(p.x, p.y + 14, 17 + 6 * k, w * 0.86, 260 + 90 * k, { r0: 1.05 });
    blade(p.x, p.y + 66, 130 + 40 * k, pal, 0); glow(p.x, p.y, 80 + 14 * k, pal, 0.22, { alpha: 0.7 }); if (k > 1.3) { fissure({ x: p.x, y: p.y + 56 }, 5, 90 + 36 * k, pal, 0.35); chunks(p.x, p.y + 44, 9 * k, 'stone', { size: 6, r: 50, up: 190 }); base.addDecal(p.x, p.y + 44, 'crack', 58 + 14 * k); }
  }
  const summonPop = (p) => land(p, 0.7, 'gold');
  // ---------- entrances: how a boss or Legendary takes the field (stage side of it: ../stage/entries.js) ----------
  // each has a lead-in that starts at once and a blow at `hit` seconds, when the body arrives
  const lateral = (x, y, dir, n, pal) => times(n, () => add(K.streak, x - dir * rnd(60, 260), y + rnd(-60, 60), { w: rnd(30, 90), h: rnd(2, 4), vx: dir * rnd(500, 1100), pal, life: rnd(0.16, 0.3), add: 0.4, env: [0.2, 0.4] }));
  const ENTER = {
    arise(p, hit, pal) { strikes.shadow.rise(p, pal !== 'shadow'); }, // Jinwoo's soldiers
    // swoops out of the sky on a curve, wind and feathers behind it
    dive(p, hit, pal, big) { const a = { x: p.x - 620, y: p.y - 460 }; light(p.x, p.y + 60, 150, 'smoke', hit, 0); fly(a, p, hit, -0.22, (x, y, dir, u, dt, px, py) => { between(px, py, x, y, 26, (qx, qy) => { add(K.leaf, qx + rnd(-46, 46), qy + rnd(-46, 46), { w: rnd(9, 20), pal, vx: rnd(-60, 60), vy: rnd(20, 120), rot: rnd(0, TAU), vrot: rnd(-5, 5), life: rnd(0.6, 1.2), layer: 2, env: [0, 0.6] }); add(K.streak, qx + rnd(-40, 40), qy + rnd(-40, 40), { w: 58, h: 3, rot: dir, pal, life: 0.26, add: 0.4, alpha: 0.7 }); }); });
      after(hit, () => { dust(p.x, p.y + 30, 16, 74, 420, { r0: 1 }); [-1, 1].forEach((d) => { lateral(p.x, p.y + 40, d, 9, pal); slash(p.x + d * 56, p.y + 6, 118, pal, d * 0.5, { life: 0.36, q: 0.22 }); }); times(big ? 20 : 8, () => add(K.leaf, p.x + rnd(-70, 70), p.y - rnd(20, 130), { w: rnd(10, 20), pal, vx: rnd(-80, 80), vy: rnd(10, 70), rot: rnd(0, TAU), vrot: rnd(-3, 3), life: rnd(0.9, 1.7), layer: 2, env: [0.1, 0.6] })); }); },
    // the ground bulges and tears open, rocks fly, the body climbs out
    burrow(p, hit, pal, big) { const g = { x: p.x, y: p.y + 58 }; run(hit, (u) => { if (Math.random() < 0.3 + u * 0.6) { chunks(g.x, g.y, 2, 'stone', { size: 6 + u * 6, up: 120 + u * 230, r: 60 }); dust(g.x, g.y, 2, 46, 110, { alpha: 0.6 }); } if (Math.random() < 0.16) fissure(g, 2, 60 + u * 130, pal, 0.3); }); run(0.001, () => {}).then(() => { base.addDecal(g.x, g.y - 8, 'crack', 70); });
      after(hit * 0.55, () => { chunks(g.x, g.y, big ? 26 : 12, 'stone', { size: 14, up: 480, speed: 330, r: 66 }); dust(g.x, g.y, 14, 70, 330); }); after(hit, () => { fissure(g, 9, 240, pal, 0.5); chunks(g.x, g.y, 12, 'stone', { size: 9, up: 300, speed: 420, r: 60 }); base.addDecal(g.x, g.y, 'crack', 96); }); },
    // a dark slit opens in the ground, cold souls stream up, something rises with them
    grave(p, hit, pal) { const y = p.y + 60; add(K.glow, p.x, y, { w: 150, h: 22, pal: 'smoke', alpha: 1, add: 0, life: hit + 0.6, env: [0.2, 0.7], layer: 0 }); run(hit + 0.25, () => { times(2, () => flame(p.x + rnd(-84, 84), y + rnd(-6, 8), rnd(20, 40), { h: rnd(12, 20), rot: -Math.PI / 2 + rnd(-0.2, 0.2), vrot: 0, pal, vy: rnd(-330, -120), life: rnd(0.35, 0.7) })); if (Math.random() < 0.5) smoke(p.x + rnd(-100, 100), y, rnd(34, 58), { pal: 'smoke', alpha: 0.6, vy: -40 }); });
      times(5, (i) => run(0.7, (u) => { const a = u * 5 + i * 1.3; flame(p.x + Math.cos(a) * (96 - 50 * u), y - u * 210, 19 * (1 - u * 0.5), { pal: 'lightning', life: 0.24, alpha: 0.75 }); }, hit * 0.3 + i * 0.06)); after(hit, () => { blade(p.x, y, 260, pal, 0); times(16, () => flame(p.x + rnd(-60, 60), p.y + rnd(-50, 60), rnd(26, 48), { pal, vy: rnd(-260, -80), life: rnd(0.4, 0.8) })); }); },
    // space is cut open: crossing slashes, a black tear, and somebody steps out of it
    rift(p, hit, pal, big) { const cuts = big ? 5 : 3; for (let i = 0; i < cuts; i++) after((hit * 0.62 * i) / cuts, () => { const r = -1.25 + i * 0.62 + rnd(-0.12, 0.12); blade(p.x + rnd(-14, 14), p.y + rnd(-14, 14), 300, pal, r); slash(p.x, p.y, 170, pal, r, { q: 0.12, life: 0.22 }); sfx('blow', 0.5); });
      after(hit * 0.5, () => { add(K.shard, p.x, p.y, { w: 50, h: 150, pal: 'smoke', life: 0.42, env: [0.25, 0.5], layer: 2, alpha: 1 }); [-1, 1].forEach((d) => add(K.glow, p.x + d * 26, p.y, { w: 16, h: 165, pal, life: 0.45, add: 0.8, env: [0.2, 0.4] })); run(0.3, () => times(2, () => flame(p.x + rnd(-36, 36), p.y + rnd(-110, 110), rnd(20, 38), { pal, vx: rnd(-160, 160), life: rnd(0.3, 0.5) }))); }); after(hit, () => { cross(p.x, p.y, 420, pal, -0.75, 1.5); crystals(p.x, p.y, big ? 22 : 10, pal, { size: 16, speed: 520 }); }); },
    // falls as a burning rock from beyond the screen
    meteor(p, hit, pal, big) { const a = { x: p.x + 520, y: p.y - 620 }, h = add(K.ball, a.x, a.y, { w: big ? 58 : 38, pal, life: hit, layer: 2 }); add(K.glow, p.x, p.y + 30, { w: 70, h: 26, pal, life: hit, add: 1, alpha: 0.8, env: [0.8, 0.98], grow: 2, layer: 0 });
      fly(a, p, hit, 0, (x, y, dir, u, dt, px, py) => { if (h) { h.x = x; h.y = y; h.rot += dt * 6; } between(px, py, x, y, 24, (qx, qy) => { flame(qx + rnd(-20, 20), qy + rnd(-20, 20), rnd(60, 96), { h: rnd(32, 50), rot: dir + rnd(-0.3, 0.3), vrot: 0, pal, life: rnd(0.26, 0.55), vx: -Math.cos(dir) * 90, vy: -Math.sin(dir) * 90 }); if (Math.random() < 0.4) smoke(qx, qy, 40, { delay: 0.25, alpha: 0.5, vy: -40 }); }); });
      after(hit, () => { impact(p, pal === 'shadow' ? 'shadow' : 'fire', 1.7); chunks(p.x, p.y + 30, 20, 'stone', { size: 12, up: 380, speed: 460, r: 50 }); fissure({ x: p.x, y: p.y + 50 }, 9, 260, 'fire', 0.7); dust(p.x, p.y + 30, 18, 90, 420); base.addDecal(p.x, p.y + 40, 'scorch', 120); }); },
    // ice climbs out of the board, holds the shape for a breath, and bursts
    glacier(p, hit, pal) { const y = p.y + 74, grow = hit * 0.7; run(grow, (u) => { if (Math.random() < 0.6) smoke(p.x + rnd(-90, 90), y - rnd(0, 120 * u), rnd(34, 60), { pal: 'ice', alpha: 0.45 }); stars(p.x, p.y, 1, 'ice', { r: 90 }); }); for (let i = 0; i < 9; i++) { const o = i - 4, d = Math.abs(o) * 0.045, hh = (130 - Math.abs(o) * 19) * rnd(0.85, 1.1); add(K.shard, p.x + o * 22, y - hh * 0.55 + 30, { w: 19, h: hh * 0.25, growY: 4, grow: 1, rot: o * 0.11, pal: 'ice', delay: d, life: hit - d, env: [0.05, 1], layer: 2 }); }
      after(hit, () => { glow(p.x, p.y, 190, 'ice', 0.24); crystals(p.x, p.y, 40, 'ice', { size: 19, speed: 560, up: 150 }); blade(p.x, p.y + 60, 330, 'ice', 0); times(10, () => smoke(p.x + rnd(-80, 80), p.y + rnd(-60, 70), rnd(50, 80), { pal: 'ice', alpha: 0.5, vx: rnd(-160, 160) })); base.addDecal(p.x, p.y + 44, 'frost', 130); }); },
    // three bolts from the sky find the same spot; the third one leaves somebody standing there
    thunder(p, hit, pal) { [0.15, 0.5, 1].forEach((f, i) => after(hit * f, () => { const x = p.x + (i === 2 ? 0 : i ? 74 : -88), k = i === 2 ? 1 : 0.55; run(i === 2 ? 0.2 : 0.1, () => arc({ x: x + rnd(-90, 90), y: p.y - 560 }, { x, y: p.y + 54 }, { pal, w: 26 * k + 6, jag: 58, segs: 12, forks: 3, life: 0.06 })); fissure({ x, y: p.y + 54 }, i === 2 ? 9 : 4, 220 * k, pal, 0.16); glow(x, p.y + 30, 190 * k, pal, 0.18); sparks(x, p.y + 50, 22 * k, pal, { angle: -Math.PI / 2, spread: 2.4, speed: 640 }); sfx('impact', 'lightning', k); })); after(hit, () => crackle(p.x, p.y, 66, pal, 0.6, 3)); },
    // a sword of light drops point first, then one long draw-cut across the board
    blade(p, hit, pal) { const s1 = add(K.shard, p.x, p.y - 640, { w: 20, h: 150, rot: Math.PI, pal, life: hit + 0.35, env: [0, 0.8], layer: 2 }); run(hit * 0.7, (u) => { if (s1) s1.y = p.y - 640 + 620 * u * u * u; }).then(() => { fissure({ x: p.x, y: p.y + 54 }, 7, 190, pal, 0.4); blade(p.x, p.y + 56, 260, pal, 0); }); pillar(p.x, p.y + 80, 34, 420, pal, hit + 0.4, { alpha: 0.8 }); after(hit, () => { blade(p.x, p.y, 1100, pal, -0.13); blade(p.x, p.y, 1100, pal, 0.1, 0.05); lateral(p.x, p.y, 1, 16, pal); lateral(p.x, p.y, -1, 16, pal); crystals(p.x, p.y, 14, pal, { size: 14, speed: 520 }); }); },
    // petals gather on the wind into a figure
    petals(p, hit, pal) { run(hit, (u) => times(5, () => { const a = rnd(0, TAU) + u * 5, r = 300 * (1 - u) + 40, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r * 0.7; add(K.leaf, x, y, { w: rnd(9, 17), pal, vx: -Math.cos(a) * r * 1.5 - Math.sin(a) * 260, vy: -Math.sin(a) * r + Math.cos(a) * 190, rot: rnd(0, TAU), vrot: rnd(-6, 6), life: 0.42, layer: 2, env: [0.2, 0.7] }); })); after(hit, () => { times(34, () => { const a = rnd(0, TAU), v = rnd(120, 460); add(K.leaf, p.x, p.y, { w: rnd(10, 20), pal, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, drag: 0.94, grav: 60, rot: rnd(0, TAU), vrot: rnd(-6, 6), life: rnd(0.7, 1.4), layer: 2, env: [0, 0.6] }); }); slash(p.x, p.y, 180, pal, -0.5, { life: 0.4, q: 0.2 }); slash(p.x, p.y, 160, pal, 2.5, { life: 0.4, q: 0.2, delay: 0.05 }); }); },
    // a shaft of light opens in the sky and the figure comes down it, feathers falling
    descend(p, hit, pal) { pillar(p.x, p.y + 90, 110, 560, pal, hit + 0.7); pillar(p.x, p.y + 90, 40, 560, 'lightning', hit + 0.4, { alpha: 0.5 }); run(hit + 0.3, () => { if (Math.random() < 0.7) add(K.leaf, p.x + rnd(-150, 150), p.y - rnd(60, 380), { w: rnd(12, 24), pal: 'holy', vy: rnd(60, 160), vx: rnd(-40, 40), rot: rnd(0, TAU), vrot: rnd(-2, 2), life: rnd(0.9, 1.5), layer: 2, env: [0.15, 0.7] }); }); after(hit, () => { blade(p.x, p.y - 20, 420, pal, 0); blade(p.x, p.y - 20, 560, pal, Math.PI / 2); stars(p.x, p.y, 26, pal, { angle: -Math.PI / 2, spread: 2.6, speed: 360, r: 60, size: 17 }); [-1, 1].forEach((d) => [0.25, 0.6, 0.95].forEach((r, i) => slash(p.x + d * (58 + i * 16), p.y - 34 + i * 26, 128 - i * 18, 'holy', d * -r, { q: 0.2, life: 0.5, delay: i * 0.03 }))); }); }
  };
  // big: a Legendary / boss (dim, camera, shake, rim light); the same moves serve ordinary minions in a small version
  function enter(kind, p, { hit = 0.6, pal = 'gold', big = true } = {}) { if (!ok(p) || !ENTER[kind]) return; if (big) { base.stageDim(0.5, hit + 0.45, 0.16, 0.6); sfx('charge', hit); const v = { descend: 'choir', glacier: 'frost_gust', grave: 'dark_surge', rift: 'dark_portal' }[kind]; if (v) sfx('cue', v, { vol: 0.8 }); } ENTER[kind](p, hit, pal, big); if (big) after(hit, () => { sfx('land', 2.4); shake(9); camera(p, 1); light(p.x, p.y, 560, pal, 0.8, 0.34); }); }
  function legendSlam(p) { enter('burrow', p, { hit: 0.05, pal: 'gold' }); }
  // how a minion dies depends on what killed it; the portrait itself is broken up in stage/corpses.js
  // everything here is over within ~0.42 s, together with the flying pieces (corpses.js BREAK_MS): nothing may still be
  // burning when the neighbours start to close the gap
  function deathPuff(p, dr = false, style = null) {
    if (!ok(p)) return; const { x, y } = p, s = style, life = () => rnd(0.26, 0.4), puff = { env: [0.08, 0.3], grow: 2.1 };
    if (s === 'fire' || s === 'bullet') { times(9, () => smoke(x + rnd(-34, 34), y + rnd(-40, 40), rnd(30, 48), { vy: rnd(-150, -60), alpha: 0.72, life: life(), ...puff })); sparks(x, y, 14, 'fire', { speed: 340, grav: -60, len: 8, life: life() }); times(4, () => flame(x + rnd(-26, 26), y + rnd(-30, 30), 24, { vy: -140, life: life() })); }
    else if (s === 'ice') { crystals(x, y, 20, 'ice', { speed: 520, size: 13, life: rnd(0.34, 0.42) }); times(6, () => smoke(x + rnd(-30, 30), y + rnd(-34, 34), 40, { pal: 'ice', alpha: 0.5, life: life(), ...puff })); }
    else if (s === 'poison') { times(10, () => flame(x + rnd(-26, 26), y + rnd(-34, 34), rnd(20, 34), { pal: 'poison', vy: 60, grav: 320, life: life() })); times(10, () => add(K.bubble, x + rnd(-36, 36), y + rnd(-30, 40), { w: rnd(4, 11), pal: 'poison', life: life(), vy: rnd(-190, -70), layer: 2 })); }
    else if (s === 'shadow') { times(12, () => flame(x + rnd(-30, 30), y + rnd(-40, 40), rnd(24, 40), { pal: 'shadow', vy: rnd(-220, -80), life: life() })); }
    else { times(8, () => smoke(x + rnd(-34, 34), y + rnd(-40, 40), rnd(28, 44), { pal: 'stone', vy: rnd(-70, -16), vx: rnd(-90, 90), alpha: 0.55, life: life(), ...puff })); if (s === 'holy') stars(x, y, 16, 'holy', { angle: -Math.PI / 2, spread: 1.4, r: 50, speed: 260, life: life() }); if (s === 'lightning') crackle(x, y, 46, 'lightning', 0.3); }
    // the soul: a pale wisp that rises out of the wreck
    run(0.3, (u) => { const a = u * 5; flame(x + Math.sin(a) * 13 * (1 - u), y - 10 - u * 96, 17 * (1 - u * 0.7), { pal: dr ? 'arcane' : 'lightning', life: 0.12, alpha: 0.6 * (1 - u) }); });
    if (dr) { sigil(x, y, 112, 'shadow', 0.42, { q: 5, vrot: 1.8 }); times(8, () => flame(x + rnd(-24, 24), y + rnd(-24, 24), 30, { pal: 'shadow', vy: -120, life: life() })); light(x, y, 280, 'shadow', 0.4); }
  }
  const blockHit = (p) => { if (!ok(p)) return; glow(p.x, p.y, 100, 'ice', 0.2); sigil(p.x, p.y, 96, 'ice', 0.3, { q: 6, vrot: 0, grow: 0.6 }); cross(p.x, p.y, 110, 'ice'); add(K.ring, p.x, p.y, { w: 70, grow: 2.2, q: 0.08, pal: 'ice', life: 0.26, add: 0.5 }); };
  const parryHit = (p, pal) => { if (!ok(p)) return; const { x, y } = p; glow(x, y, 150, pal, 0.18); cross(x, y, 210, pal); add(K.ring, x, y, { w: 50, grow: 3.6, q: 0.05, pal, life: 0.28, add: 0.6 }); times(18, () => { const a = rnd(0, TAU), v = rnd(240, 560); add(K.shard, x, y, { w: rnd(3, 6), h: rnd(10, 20), vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a, pal, life: rnd(0.2, 0.4), add: 0.7 }); }); };
  const shieldBreak = (p) => { if (!ok(p)) return; const { x, y } = p; sfx('shatter'); glow(x, y, 120, 'gold', 0.2); sigil(x, y, 128, 'gold', 0.36, { q: 6, vrot: 0, grow: 1.5 }); cross(x, y, 170, 'gold'); times(26, () => { const a = rnd(0, TAU), v = rnd(170, 420); add(K.shard, x + Math.cos(a) * 54, y + Math.sin(a) * 66, { w: rnd(5, 10), h: rnd(10, 21), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, rot: rnd(0, TAU), vrot: rnd(-13, 13), pal: 'gold', grav: 700, life: rnd(0.5, 0.95), env: [0, 0.6], layer: 2 }); }); stars(x, y, 12, 'gold', { r: 50 }); };
  const freezeBurst = (p) => { if (!ok(p)) return; const { x, y } = p; sfx('freeze'); glow(x, y, 96, 'ice', 0.2); blade(x, y, 130, 'ice', 0.5); times(11, (i, n) => { const a = (i / n) * TAU + rnd(-0.2, 0.2); add(K.shard, x + Math.cos(a) * 47, y + Math.sin(a) * 58, { w: 8, h: rnd(17, 30), rot: a + Math.PI / 2, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, drag: 0.8, pal: 'ice', life: rnd(0.55, 0.8), env: [0.1, 0.6], layer: 2 }); }); times(7, () => smoke(x + rnd(-40, 40), y + rnd(-44, 44), 42, { pal: 'ice', alpha: 0.44, vy: -14 })); stars(x, y, 10, 'ice', { r: 56, speed: 70 }); base.addDecal(x, y + 30, 'frost', 64); };
  const silenceWave = (p) => { if (!ok(p)) return; const { x, y } = p; sfx('silence'); sigil(x, y, 116, 'arcane', 0.7, { q: 3, rot: Math.PI, vrot: 0, grow: 0.72 }); blade(x, y, 150, 'arcane', 0, 0.12); run(0.3, () => times(3, () => { const a = rnd(0, TAU); add(K.streak, x + Math.cos(a) * 110, y + Math.sin(a) * 110, { w: 15, h: 3, vx: -Math.cos(a) * 460, vy: -Math.sin(a) * 460, face: true, pal: 'arcane', life: 0.22, add: 0.8 }); })); times(8, () => flame(x + rnd(-40, 40), y + rnd(-46, 46), rnd(16, 28), { pal: 'shadow', vy: -40, delay: 0.12 })); };
  const poisonBurst = (p) => { if (ok(p)) impact(p, 'poison', 0.8); };
  function buffAura(p, isHeal = false) {
    if (!ok(p)) return; const { x, y } = p, pal = isHeal ? 'heal' : 'gold'; sfx(isHeal ? 'mend' : 'buff'); if (!isHeal) times(4, (i) => add(K.chevron, x + (i % 2 ? 26 : -26) * (i > 1 ? 0.5 : 1), y + 62 - i * 12, { w: 24, h: 17, pal, vy: -250, drag: 0.95, life: 0.62, delay: i * 0.07, add: 0.3, env: [0.1, 0.5] })); pillar(x, y + 74, 56, 128, pal, 0.62, { alpha: 0.7 }); glow(x, y, 84, pal, 0.36, { alpha: 0.5, env: [0.25, 0.4] }); light(x, y, 240, pal, 0.6, 0.26);
    run(0.42, () => times(2, () => { const a = rnd(0, TAU); add(isHeal && Math.random() < 0.3 ? K.leaf : K.star, x + Math.cos(a) * 52, y + 44 + Math.sin(a) * 20, { w: rnd(7, 15), pal, vy: rnd(-230, -110), vx: rnd(-16, 16), life: rnd(0.45, 0.85), add: 0.8, vrot: rnd(-3, 3), rot: rnd(0, TAU), env: [0.1, 0.5], grow: 0.4 }); }));
  }
  const secretPop = (p) => { if (!ok(p)) return; const { x, y } = p; glow(x, y, 150, 'arcane', 0.3); sigil(x, y, 170, 'arcane', 0.95, { q: 3, vrot: 0.9 }); sigil(x, y, 170, 'arcane', 0.95, { q: 3, rot: Math.PI, vrot: -0.9 }); cross(x, y, 330, 'arcane', 0.7, 1.7); stars(x, y, 22, 'arcane', { speed: 420 }); light(x, y, 520, 'arcane', 0.8); times(10, () => { const a = rnd(0, TAU); flame(x, y, 34, { pal: 'arcane', vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, drag: 0.88 }); }); };
  function jobChange(p, tier = 2) {
    if (!ok(p)) return; const pal = tier >= 3 ? 'arcane' : 'gold', { x, y } = p; base.stageDim(0.28, 1.1); pillar(x, y + 110, 150, 520, pal, 1.5); pillar(x, y + 110, 70, 520, 'holy', 1.4); sigil(x, y, 250, pal, 1.5, { vrot: 0.35 }); sigil(x, y, 190, 'holy', 1.4, { rot: 0.78, vrot: -0.5 }); fissure({ x, y: y + 80 }, 7, 260, pal, 0.5); light(x, y, 900, pal === 'gold' ? 'holy' : pal, 1.4, 0.32); [0, 0.25, 0.5].forEach((d, i) => blade(x, y + 90 - i * 70, 420 - i * 90, pal, 0, d));
    run(1.1, () => { times(3, () => add(K.star, x + rnd(-110, 110), y + rnd(20, 100), { w: rnd(8, 20), pal, vy: rnd(-420, -180), life: rnd(0.6, 1.1), add: 0.85, grow: 0.3, vrot: 3 })); if (Math.random() < 0.3) add(K.leaf, x + rnd(-120, 120), y - rnd(40, 180), { w: rnd(10, 17), pal: 'holy', vy: 50, vx: rnd(-40, 40), rot: rnd(0, TAU), vrot: rnd(-2, 2), life: 1.3, layer: 2, env: [0.1, 0.7] }); }); shake(10); camera(p, 1.1); sfx('impact', 'holy', 1.6);
  }
  function lifesteal(a, b) { if (!ok(a) || !ok(b)) return; [-0.3, 0, 0.3].forEach((bend, i) => { run(0.001, () => {}, i * 0.05).then(() => fly(a, b, 0.32, bend, (x, y, d, u, dt, px, py) => between(px, py, x, y, 12, (qx, qy) => flame(qx, qy, 13, { pal: 'blood', life: 0.28 }))).then(() => { glow(b.x, b.y, 74, 'blood', 0.22, { alpha: 0.6 }); stars(b.x, b.y, 5, 'heal', { r: 40 }); })); }); }
  function weaponBreak(p) { if (!ok(p)) return; const { x, y } = p; sfx('weaponBreak'); glow(x, y, 86, 'gold', 0.18); sparks(x, y, 18, 'gold'); chunks(x, y, 9, 'stone', { size: 9 }); times(10, () => { const a = rnd(0, TAU); add(K.shard, x, y, { w: rnd(4, 8), h: rnd(12, 24), vx: Math.cos(a) * 300, vy: Math.sin(a) * 300 - 120, vrot: rnd(-14, 14), rot: rnd(0, TAU), pal: 'lightning', grav: 850, life: 0.8, layer: 2 }); }); }
  function coinBurst(p) { base.coinBurst(p); if (ok(p)) { glow(p.x, p.y, 56, 'gold', 0.2); stars(p.x, p.y, 8, 'gold', { angle: -Math.PI / 2, spread: 2 }); } }
  // a hero falls: cracks of light, then the portrait bursts
  function heroDefeat(p) {
    if (!ok(p)) return; const { x, y } = p; base.stageDim(0.32, 1.2); run(0.5, (u) => { if (Math.random() < 0.4 + u * 0.5) { const a = rnd(0, TAU); arc({ x, y }, { x: x + Math.cos(a) * 100, y: y + Math.sin(a) * 105 }, { pal: 'gold', w: 7, jag: 12, segs: 5, forks: 0, life: 0.12 }); } });
    after(0.5, () => { sfx('impact', 'fire', 2); glow(x, y, 260, 'gold', 0.34); light(x, y, 900, 'fire', 1, 0.6); impact(p, 'fire', 2); chunks(x, y, 34, 'stone', { size: 14, speed: 620, up: 260, r: 60 }); dust(x, y + 20, 22, 100, 420); cross(x, y, 620, 'gold', -0.5, 1.2); fissure({ x, y: y + 40 }, 9, 300, 'gold', 0.5); shake(12); camera(p, 1.5); });
  }
  function critBurst(p, label, speed) { base.critBurst(p, label, speed, true); if (ok(p)) { sparks(p.x, p.y, 18, 'fire', { speed: 640 }); chunks(p.x, p.y, 7, 'stone', { size: 7 }); } }
  // the ink of an impact frame: hard lines rushing out of the point of contact
  function speedLines(p) { if (!ok(p)) return; times(26, () => { const a = rnd(0, TAU), r = rnd(120, 230); add(K.streak, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, { w: rnd(60, 190), h: rnd(2, 6), rot: a, vx: Math.cos(a) * 900, vy: Math.sin(a) * 900, pal: 'physical', life: 0.13, add: 0.2, env: [0, 0.4], layer: 3 }); }); const c = rnd(0.35, 0.8) * (Math.random() < 0.5 ? 1 : -1); blade(p.x, p.y, 330, 'physical', c); blade(p.x, p.y, 200, 'physical', c + rnd(1.1, 1.7), 0.03); }
  // a razor-thin cut of light, bright in the middle and gone in a few frames
  function blade(x, y, w, pal, rot, delay = 0) { add(K.glow, x, y, { w, h: 7, growY: 0.1, grow: 1.35, rot, pal, life: 0.2, add: 1, delay, env: [0, 0.35] }); add(K.glow, x, y, { w: w * 0.9, h: 2.6, grow: 1.4, growY: 0.4, rot, pal: 'lightning', life: 0.24, add: 0.4, delay, env: [0, 0.5] }); }
  // YOUR TURN: a blade of light opens behind the words
  function turnFlare(mine) { const pal = mine ? 'gold' : 'blood', y = 430; add(K.glow, 800, y, { w: 760, h: 90, pal, life: 0.9, add: 1, alpha: 0.42, env: [0.15, 0.4] }); add(K.streak, 800, y, { w: 40, h: 5, grow: 20, growY: 1, pal, life: 0.55, add: 1, env: [0.05, 0.4] }); times(16, () => add(K.star, 800 + rnd(-420, 420), y + rnd(-46, 46), { w: rnd(6, 16), pal, life: rnd(0.4, 1), add: 0.9, vx: rnd(-60, 60), vy: rnd(-40, 10), env: [0.2, 0.5], vrot: 2 })); }
  const realmShift = (id, split) => { base.realmShift(id, split); const pal = { loc_prontera: 'holy', loc_geffen: 'arcane', loc_morroc: 'fire', loc_payon: 'heal', loc_juperos: 'ice' }[id] || 'arcane'; blade(800, 452, 1500, pal, 0); sigil(800, 452, 330, pal, 1, { vrot: 0.4 }); };

  // the board's toys
  function toy(kind, p, hue) {
    if (!ok(p)) return; const { x, y } = p, puff = (n, pal, w = 30) => times(n, () => smoke(x + rnd(-w, w), y + rnd(-8, 12), rnd(18, 32), { pal, alpha: 0.45, vy: rnd(-70, -26), vx: rnd(-22, 22), life: rnd(0.7, 1.2) }));
    // in ruins
    if (kind === 'water_b') { [0, 0.16, 0.38].forEach((d) => after(d, () => times(7, () => { const a = rnd(-1.95, -1.2), v = rnd(120, 300); add(K.star, x + rnd(-10, 10), y, { w: rnd(4, 9), pal: 'ice', vx: Math.cos(a) * v, vy: Math.sin(a) * v, grav: 700, life: rnd(0.5, 0.8), add: 0.35, env: [0, 0.7] }); }))); return; }
    if (kind === 'gate_b' || kind === 'bell_b' || kind === 'rubble_b') { dust(x, y + 30, 8, 40, 90); times(5, () => add(K.rock, x + rnd(-40, 40), y + 10, { w: rnd(5, 10), pal: 'stone', vrot: rnd(-6, 6), vx: rnd(-90, 90), vy: rnd(-230, -110), grav: 760, life: rnd(0.6, 0.9), env: [0, 0.8], add: 0 })); return; }
    if (kind === 'book_b') { times(14, () => { let t = rnd(0, 6); add(K.leaf, x + rnd(-50, 50), y + rnd(-6, 20), { w: rnd(12, 22), pal: 'dust', vy: rnd(-190, -90), rot: rnd(0, TAU), vrot: rnd(-5, 5), drag: 0.97, life: rnd(1, 1.7), env: [0.05, 0.6], layer: 2, follow: (q, dt) => { t += dt; q.x += Math.cos(t * 5) * 90 * dt; } }); }); return; }
    if (kind === 'apple_b') { times(6, () => add(K.rock, x + rnd(-60, 60), y + rnd(20, 60), { w: rnd(9, 12), pal: 'red', vrot: rnd(-9, 9), vx: rnd(-120, 120), vy: rnd(-150, -70), grav: 620, life: rnd(0.55, 0.8), env: [0, 0.85], add: 0 })); dust(x, y + 60, 3, 50, 50); return; }
    if (kind === 'rose_b') { puff(4, 'dust'); stars(x, y, 9, 'holy', { r: 44, speed: 60, size: 8 }); toy('rose', { x, y: y + 20 }); return; }
    if (kind === 'candle_b') { add(K.star, x - 4, y + 8, { w: 16, pal: 'fire', life: 0.35, add: 1, vrot: 6 }); after(0.28, () => puff(4, 'smoke', 12)); return; }
    if (kind === 'brazier_b') { times(5, (i) => { let t = i * 1.3; add(K.star, x + rnd(-24, 24), y + 30, { w: rnd(8, 13), pal: 'ice', life: rnd(1.4, 2.2), add: 0.9, env: [0.1, 0.6], follow: (q, dt) => { t += dt; q.x += Math.cos(t * 3.4 + i) * 46 * dt; q.y += (-34 - Math.abs(Math.sin(t * 5)) * 40) * dt; } }); }); return; }
    if (kind === 'gems_b') { crystals(x, y + 10, 9, 'arcane', { speed: 190, size: 9 }); stars(x, y, 9, 'ice', { r: 60, size: 9 }); return; }
    if (kind === 'shrug') { times(5, (i) => smoke(x + rnd(-46, 46), y + rnd(-6, 6), rnd(12, 20), { pal: 'dust', alpha: 0.4, vy: rnd(-26, -8), vx: (i % 2 ? 1 : -1) * rnd(20, 60), life: rnd(0.5, 0.8) })); return; } // a Hero that does not flinch
    if (kind === 'flowers_b') { dust(x - 38, y + 24, 3, 24, 40); times(5, () => add(K.leaf, x - 38 + rnd(-14, 14), y + 6, { w: rnd(8, 13), pal: 'heal', vx: rnd(-70, 70), vy: rnd(-170, -80), grav: 260, rot: rnd(0, TAU), vrot: rnd(-5, 5), life: rnd(0.7, 1.1), env: [0, 0.7], add: 0 })); return; }
    if (kind === 'sack_b') { stars(x - 20, y + 40, 8, 'gold', { r: 46, speed: 50, size: 7 }); return; }
    if (kind === 'rune_lantern_b') { times(7, (i) => { let t = i * 1.1; add(K.star, x + rnd(-14, 18), y - 24, { w: rnd(8, 14), pal: i % 3 ? 'fire' : 'gold', life: rnd(1, 1.8), add: 0.9, env: [0.08, 0.55], follow: (q, dt) => { t += dt; q.x += Math.cos(t * 4 + i) * 70 * dt; q.y += (-40 - Math.abs(Math.sin(t * 6)) * 60) * dt; } }); }); return; }
    // the bottom right corner, whole
    if (kind === 'flowers') { times(20, (i) => { let t = rnd(0, 6); add(K.leaf, x + (i % 2 ? rnd(-54, -20) : rnd(8, 66)), y + rnd(-14, 12), { w: rnd(9, 16), pal: i % 2 ? (i % 4 > 1 ? 'fire' : 'red') : 'holy', vx: rnd(-46, 46), vy: rnd(-210, -110), grav: 170, rot: rnd(0, TAU), vrot: rnd(-4, 4), drag: 0.985, life: rnd(1, 1.7), env: [0.04, 0.6], layer: 2, add: 0, follow: (q, dt) => { t += dt; q.x += Math.cos(t * 4) * 40 * dt; } }); }); return; }
    if (kind === 'sack') { light(x, y, 180, 'gold', 0.7, 0.4); stars(x, y, 12, 'gold', { r: 40, speed: 120, size: 9 }); return; }
    if (kind === 'rune_lantern') { const pal = hue || 'gold'; light(x, y - 40, 200, pal, 0.6, 0.5); times(10, (i) => { const a = (i / 10) * TAU; add(K.star, x + Math.cos(a) * 84, y + Math.sin(a) * 50, { w: rnd(6, 11), pal, vy: rnd(-70, -30), vrot: 3, life: rnd(0.9, 1.5), add: 0.8, env: [0.1, 0.5] }); }); return; }
    if (kind === 'rune_lantern_c') { const pal = hue || 'heal'; light(x, y - 20, 380, pal, 1, 0.6); times(30, (i) => after(i * 0.022, () => { const a = (i / 30) * TAU * 2; add(K.star, x + Math.cos(a) * 118, y + Math.sin(a) * 72, { w: rnd(9, 16), pal: ['gold', 'ice', 'blood', 'heal'][i % 4], vx: Math.cos(a) * 60, vy: Math.sin(a) * 36 - 80, vrot: 4, life: rnd(0.8, 1.3), add: 0.9, env: [0.05, 0.5] }); })); return; }
    // after a run of taps
    if (kind === 'book_c') { light(x, y, 260, 'gold', 0.9, 0.5); times(34, (i) => { const u = i / 34; after(u * 0.7, () => { const a = u * TAU * 3, r = 14 + u * 46; add(K.star, x + Math.cos(a) * r, y - u * 170, { w: 9 + u * 9, pal: i % 4 ? 'gold' : 'arcane', vy: -46, life: 0.95, add: 0.85, env: [0.1, 0.5], vrot: 3 }); }); }); rune(x, y - 20, 74, 'gold', 1.3, { alpha: 0.8 }); after(0.35, () => rune(x, y - 104, 54, 'arcane', 1, { alpha: 0.8 })); return; }
    if (kind === 'candle_c') { ['blood', 'fire', 'gold', 'heal', 'ice', 'arcane'].forEach((pal, i) => after(i * 0.09, () => { const a = Math.PI * (1 - i / 5), fx = x + 20 + Math.cos(a) * 74, fy = y - 10 - Math.sin(a) * 62; flame(fx, fy, 26, { pal, vy: -40, life: 0.8 }); times(5, () => add(K.star, fx + rnd(-10, 10), fy - 4, { w: rnd(5, 10), pal, vx: rnd(-30, 30), vy: rnd(-190, -80), life: rnd(0.8, 1.5), add: 0.8, env: [0.05, 0.5] })); })); light(x, y, 340, 'gold', 0.9, 0.5); return; }
    if (kind === 'smoke') { times(5, (i) => after(i * 0.12, () => smoke(x + Math.sin(i * 2) * 5, y + 6, 8 + i * 2, { pal: 'dust', alpha: 0.3, vy: -44, vx: Math.cos(i * 2) * 12, life: 1.2 }))); return; }
    if (kind === 'firefly') times(9, () => { let t = rnd(0, 6); const sx = rnd(-1, 1) * 46; add(K.star, x + rnd(-30, 30), y + rnd(-26, 26), { w: rnd(6, 10), pal: 'gold', life: rnd(1.8, 3), add: 0.8, env: [0.15, 0.6], follow: (q, dt) => { t += dt; q.x += (sx + Math.cos(t * 3) * 40) * dt; q.y += (-34 + Math.sin(t * 2.3) * 30) * dt; } }); });
    else if (kind === 'bubble') { glow(x, y, 80, 'red', 0.2); times(20, () => { const a = rnd(0, TAU), v = rnd(60, 260); add(K.bubble, x, y, { w: rnd(8, 22), pal: 'blood', vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, drag: 0.93, grav: -50, life: rnd(0.8, 1.7), env: [0.05, 0.75] }); }); stars(x, y, 10, 'blood', { r: 30 }); }
    else if (kind === 'ember') { light(x, y, 260, 'red', 0.7, 0.4); times(18, () => add(K.star, x + rnd(-34, 34), y + rnd(-20, 24), { w: rnd(4, 9), pal: 'fire', vx: rnd(-40, 40), vy: rnd(-150, -50), life: rnd(0.8, 1.7), add: 0.8, env: [0.05, 0.5] })); }
    else if (kind === 'water') { light(x, y, 260, 'ice', 0.6, 0.35); times(26, () => { const a = rnd(-2.5, -0.64), v = rnd(130, 330); add(K.star, x + rnd(-30, 30), y - 30, { w: rnd(4, 9), pal: 'ice', vx: Math.cos(a) * v, vy: Math.sin(a) * v, grav: 640, life: rnd(0.6, 1), add: 0.35, env: [0, 0.7] }); }); [0, 0.14, 0.3].forEach((d, i) => add(K.ring, x, y + 26, { w: 34, h: 13, grow: 2.6 + i * 0.5, q: 0.07, pal: 'ice', life: 0.75, add: 0.5, delay: d })); }
    else if (kind === 'gate') { light(x, y + 10, 220, 'gold', 0.9, 0.55); stars(x, y, 12, 'gold', { r: 26, speed: 90 }); dust(x, y + 34, 6, 26, 34); }
    else if (kind === 'book') { light(x, y, 220, 'arcane', 0.7, 0.4); times(12, () => add(K.star, x + rnd(-46, 46), y + rnd(-10, 16), { w: rnd(6, 13), pal: pick(['arcane', 'gold']), vx: rnd(-26, 26), vy: rnd(-130, -50), life: rnd(0.9, 1.6), add: 0.7, env: [0.1, 0.5], vrot: rnd(-3, 3) })); rune(x, y - 6, 62, 'arcane', 0.9, { alpha: 0.7 }); }
    else if (kind === 'apple') times(9, () => add(K.rock, x + rnd(-50, 50), y + rnd(-14, 14), { w: rnd(9, 12), pal: 'red', vrot: rnd(-5, 5), vx: rnd(-90, 90), vy: rnd(-330, -190), grav: 760, life: rnd(0.7, 0.95), env: [0, 0.85], add: 0 }));
    else if (kind === 'rose') times(22, () => { const a = rnd(0, TAU), v = rnd(30, 190); add(K.leaf, x + rnd(-24, 24), y + rnd(-20, 20), { w: rnd(7, 13), pal: 'dust', vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, grav: 70, drag: 0.95, rot: rnd(0, TAU), vrot: rnd(-4, 4), life: rnd(1.1, 2), env: [0.03, 0.6] }); });
    else if (kind === 'candle') { light(x, y, 90, 'fire', 0.8, 0.5); flame(x, y - 4, 18, { vy: -30, life: 0.6 }); times(6, () => add(K.star, x + rnd(-10, 10), y + rnd(-14, 6), { w: rnd(4, 8), pal: 'fire', vx: rnd(-34, 34), vy: rnd(-130, -40), life: rnd(0.8, 1.6), add: 0.8, env: [0.05, 0.5] })); }
    else if (kind === 'brazier') { const pal = hue || 'wind'; light(x, y, 340, pal, 0.9, 0.55); times(7, () => flame(x + rnd(-14, 14), y - 14 + rnd(-10, 6), rnd(22, 38), { pal, vy: rnd(-120, -50), life: rnd(0.5, 0.9) })); times(14, () => add(K.star, x + rnd(-18, 18), y - 18, { w: rnd(4, 9), pal, vx: rnd(-60, 60), vy: rnd(-210, -80), life: rnd(0.8, 1.5), add: 0.8, env: [0.05, 0.5] })); }
    else if (kind === 'gems') { light(x, y, 380, 'arcane', 0.8, 0.55); stars(x, y, 16, 'arcane', { r: 70 }); crystals(x, y, 8, 'arcane', { speed: 240 }); add(K.ring, x, y, { w: 46, grow: 3, q: 0.07, pal: 'arcane', life: 0.5, add: 0.6 }); }
    else if (kind === 'rubble') { light(x, y, 170, 'red', 0.8, 0.5); times(7, () => smoke(x + rnd(-16, 16), y + rnd(-10, 10), rnd(18, 30), { pal: 'shadow', vy: rnd(-60, -24), vx: rnd(-16, 16), layer: 1 })); stars(x, y - 6, 8, 'red', { r: 18, speed: 70 }); }
    else { light(x, y, 280, 'ice', 0.6, 0.5); crystals(x, y, 9, 'frost', { speed: 220 }); stars(x, y, 16, 'ice', { r: 54 }); add(K.ring, x, y, { w: 40, grow: 2.6, q: 0.08, pal: 'ice', life: 0.45, add: 0.6 }); }
  }

  const finish = createFinish({ G, kit: tech.kit, add, run, after, times, sfx, base, shake, camera, glow, light, smoke, sparks, stars, dust, chunks, crystals, fissure, blade, flame, arc, sprite, impact, iceBurst: strikes.iceBurst });
  // scenery: broken by a blow (in the blow's own element), knocked on by the repair crew, and whole again
  function wreck(p, style, k) {
    if (!ok(p)) return; const { x, y } = p; if (style === 'knock') { sparks(x, y, 5, 'gold', { speed: 240, len: 9 }); dust(x, y + 10, 2, 14, 50); return; } if (style === 'mended') { light(x, y, 300, 'gold', 0.8, 0.5); stars(x, y, 18, 'gold', { r: 60, speed: 120 }); add(K.ring, x, y, { w: 60, grow: 3, q: 0.06, pal: 'gold', life: 0.5, add: 0.6 }); return; }
    const s = G2(style), pal = s === 'arcane' ? 'physical' : s; glow(x, y, 130 * k, pal, 0.2); light(x, y, 420, pal, 1, 0.35); add(K.ring, x, y, { w: 60 * k, grow: 2.8, q: 0.07, pal, life: 0.4, add: 0.6 }); chunks(x, y, 16, 'stone', { size: 9 * k, speed: 430, up: 240 }); if (s === 'ice') crystals(x, y, 12, 'frost', { speed: 380, size: 12 }); if (s === 'fire') times(6, () => flame(x + rnd(-40, 40) * k, y + rnd(-10, 40) * k, rnd(26, 46), { vy: rnd(-120, -50), life: rnd(0.6, 1.1) })); dust(x, y + 40 * k, 9, 50 * k, 190); times(5, (i) => after(0.25 + i * 0.22, () => smoke(x + rnd(-16, 16) * k, y - 10, rnd(26, 44), { pal: 'shadow', alpha: 0.35, vy: rnd(-70, -36), vx: rnd(-12, 12), life: rnd(0.9, 1.5) })));
  }
  const duel = createDuel({ add, run, after, times, sfx, base, shake, camera, glow, light, sparks, stars, dust, chunks, flame, smoke, slash, ring });
  const spectacle = createSpectacle({ add, run, after, times, sfx, base, shake, camera, hitstop: G.hitstop, glow, light, sparks, stars, dust, chunks, fissure, slash, ring, smoke, blade, sprite });
  const api = { ...forms, ...duel, ...spectacle, pointBlank: (kind, a, b, k, style) => (ok(a) && ok(b) ? strikes.pointBlank(kind, a, b, k, G2(style)) : Promise.resolve()), trapSet: (p, m) => ok(p) && traps.trapSet(p, m), trapBlow: (id, p, pts, from) => ok(p) && traps.trapBlow(id, p, (pts || []).filter(ok), from), blockHit, parryHit, wreck, numberSlam: (p, w) => { if (!ok(p)) return; dust(p.x, p.y, w === 3 ? 12 : 5, w === 3 ? 60 : 34, w === 3 ? 300 : 170); if (w < 3) return; base.addDecal(p.x, p.y + 6, 'crack', 96); fissure(p, 7, 150, 'fire', 0.45); chunks(p.x, p.y, 12, 'stone', { size: 10, speed: 460, up: 240 }); }, finish: finish.fall, slBlow: (id, p, from, k) => ok(p) && strikes.shadow.blow(id, p, from, k), slRise: (p, big) => ok(p) && strikes.shadow.rise(p, big), slSprites: (asset) => G.loadSheet('sl', asset('/assets/vfx/vfx_sl_atlas.webp')), toy, signature: (id, pts) => strikes.shadow.aura(id, pts) || roSkills.aura(id, pts), hitstop: G.hitstop, ultBurst: (kind, pts) => (kind === 'arise' ? strikes.shadow.burst(pts) : roSkills.burst(kind, pts, G.hitstop)), roSprites: (asset) => { G.loadSheet('ro', asset('/assets/vfx/vfx_ro_atlas.webp')); G.loadSheet('moves', asset('/assets/vfx/vfx_moves_atlas.webp')); }, extraSprites: (asset) => G.loadExtra(EXTRA.map((n) => asset(`/assets/vfx/${n}.webp`))), wheel: (p) => ok(p) && tech.wheel(p), mote: (p, pal) => ok(p) && tech.mote(p, pal), infinity: (p, on) => ok(p) && tech.infinity(p, on), melee: (kind, p, from, k, style) => ok(p) && strikes.melee(kind, p, from, k, G2(style)), blunt: (p, k, style) => { if (ok(p)) { sfx('blow', k); const s = G2(style); strikes.blunt(p, k, s === 'arcane' ? 'physical' : s); } }, arrivalCharge: (p, style) => (ok(p) ? strikes.charge(p, G2(style)) : Promise.resolve()), castWindup, castProjectile, impact, hitSpark, castAoE, addSlash, land, enter, summonPop, legendSlam, deathPuff, shieldBreak, freezeBurst, silenceWave, poisonBurst, buffAura, secretPop, jobChange, lifesteal, weaponBreak, coinBurst, heroDefeat, critBurst, turnFlare, speedLines, camera: (p, k) => camera(p, k), realmShift };
  return api;
}
