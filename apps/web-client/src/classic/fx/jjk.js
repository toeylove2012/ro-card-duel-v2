// The painted techniques of the two Jujutsu Kaisen classes (Gojo, Sukuna). Eight supplied pictures (assets/vfx/vfx_jjk_*, vfx_sk_*,
// cells 8-15 of the sprite sheet, see gl.js loadExtra) carry them; the shared particles give them weight. Same rule as strikes.js:
// each promise resolves AT contact, so the number, the knock-back and the sound land on the same frame.
import { K, SPR, WIPE } from './gl.js';

const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mid = (pts) => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length });

export function createTechniques({ add, run, after, times, safe, sfx, base, shake, camera, glow, light, smoke, sparks, stars, dust, chunks, fissure, blade, flame, arc, sprite }) {
  // streaks falling into (dir -1) or flying out of (dir 1) a point
  const rays = (x, y, n, r0, r1, dir, pal, life = 0.24) => times(n, () => { const a = rnd(0, TAU), r = rnd(r0, r1), v = (r / life) * 0.9; add(K.streak, x + Math.cos(a) * (dir < 0 ? r : r0 * 0.4), y + Math.sin(a) * (dir < 0 ? r : r0 * 0.4), { w: rnd(16, 34), h: rnd(2, 3.6), vx: Math.cos(a) * v * dir, vy: Math.sin(a) * v * dir, face: true, pal, life, add: 0.5, env: [0.2, 0.7] }); });
  // a picture that is moved by hand: returns the particle (or a stand-in ball while the sheet is not loaded)
  const orb = (cell, x, y, w, pal, life, o = {}) => sprite(cell, x, y, w, { life, env: [0.06, 0.94], ...o }) || add(K.ball, x, y, { w: w * 0.45, pal, life, layer: 2 });
  const fly = (o, a, b, dur, w0, w1, spin, tail) => run(dur, (u, dt) => { if (!o) return; const e = u * u * 0.6 + u * 0.4; o.x = a.x + (b.x - a.x) * e; o.y = a.y + (b.y - a.y) * e; o.w = o.h = w0 + (w1 - w0) * u; o.rot += spin * dt; if (tail) tail(o.x, o.y, u); });
  const boltRing = (x, y, r, pal, n) => { for (let i = 0; i < n; i++) { const a = rnd(0, TAU), b = a + rnd(-0.5, 0.5), l = r * rnd(0.9, 1.7); arc({ x: x + Math.cos(a) * r * 0.4, y: y + Math.sin(a) * r * 0.4 }, { x: x + Math.cos(b) * l, y: y + Math.sin(b) * l }, { pal, w: 9, jag: 20, segs: 6, forks: 1, life: 0.12 }); } };

  const land = (id, back, opt) => { if (!sfx('playRecipe', id, { part: 'hit', ...opt })) back(); }; // the technique's own recorded blow; `back` while it is not loaded
  const T = {
    // Lapse: Blue. A point that swallows the space around it; the neighbours are dragged toward it
    jjkBlue(from, pts, { k }) {
      const p = pts[0], D = 0.2, H = 0.36, o = orb(SPR.blue, from.x, from.y, 30, 'lightning', D + H + 0.1, { add: 0.15 }); sfx('throw', 'lightning'); sfx('cue', 'charge_up', { rate: 0.95 / (D + H), vol: 0.8, jitter: 0 }); light(p.x, p.y, 520, 'lightning', D + H + 0.4, 0.5);
      return safe(fly(o, from, p, D, 26, 60, -7, (x, y) => rays(x, y, 1, 40, 80, -1, 'lightning', 0.14)), D).then(() => { shake(3); return safe(run(H, (u, dt) => {
        if (o) { o.rot -= dt * (9 + 22 * u); o.w = o.h = (150 + 34 * Math.sin(u * Math.PI)) * k * (u > 0.82 ? 1 - (u - 0.82) * 3.2 : 1); }
        rays(p.x, p.y, 3, 150, 300, -1, 'lightning', 0.2); for (const q of pts.slice(1)) if (Math.random() < 0.5) arc(q, p, { w: 6, jag: 18, segs: 6, forks: 0, life: 0.07 }); if (Math.random() < 0.5) chunks(p.x + rnd(-170, 170), p.y + rnd(40, 90), 1, 'stone', { size: 7, speed: 40, up: 90 });
      }), H); }).then(() => { land('lapse_blue', () => { sfx('impact', 'lightning', 1.2); sfx('cue', 'shock', { rate: 1.15, vol: 0.7 }); }); glow(p.x, p.y, 190 * k, 'lightning', 0.2); boltRing(p.x, p.y, 90, 'lightning', 6); rays(p.x, p.y, 14, 60, 240, 1, 'lightning'); base.addDecal(p.x, p.y + 30, 'crack', 72); shake(7); camera(p, 0.9); });
    },
    // Reversal: Red. Everything is thrown outward
    jjkRed(from, pts, { k }) {
      const p = pts[0], C = 0.22, D = 0.15, o = orb(SPR.red, from.x, from.y - 20, 22, 'red', C + D + 0.04, { add: 0.2 }), a = { x: from.x, y: from.y - 20 }; sfx('cast', 'fire'); light(from.x, from.y, 380, 'red', C + D, 0.5);
      return safe(run(C, (u, dt) => { if (o) { o.w = o.h = 20 + 46 * u + rnd(-3, 3); o.rot += dt * 5; } rays(a.x, a.y, 2, 60, 130, -1, 'red', 0.16); }), C).then(() => { sfx('throw', 'fire'); return safe(fly(o, a, p, D, 62, 74, 4, (x, y) => { glow(x, y, 60, 'red', 0.12); sparks(x, y, 2, 'red', { speed: 240 }); }), D); }).then(() => {
        land('reversal_red', () => { sfx('impact', 'fire', 1.2); sfx('cue', 'shock'); }); sprite(SPR.red, p.x, p.y, 118 * k, { grow: 1.9, life: 0.5, vrot: 1.6, env: [0.02, 0.35], layer: 3 }); glow(p.x, p.y, 230 * k, 'red', 0.2, { grow: 1.3 }); [0, 0.07].forEach((d) => add(K.ring, p.x, p.y, { w: 60, grow: 5.2, q: 0.08, pal: 'red', life: 0.42, add: 0.4, delay: d }));
        rays(p.x, p.y, 20, 70, 380, 1, 'red', 0.3); boltRing(p.x, p.y, 110, 'red', 5); chunks(p.x, p.y + 30, 12, 'stone', { size: 11, speed: 520, up: 260 }); dust(p.x, p.y + 34, 9, 56, 420); base.addDecal(p.x, p.y + 30, 'scorch', 86); shake(12); camera(p, 1.2);
      });
    },
    // Hollow Technique: Purple. Blue and Red circle each other, become one, and the thing that is left erases the row
    purple(from, pts, { power }) {
      const c = mid(pts), M = 0.52, D = 0.46, h = { x: from.x, y: from.y - 34 }, b = orb(SPR.blue, h.x, h.y, 54, 'lightning', M + 0.02), r = orb(SPR.red, h.x, h.y, 54, 'red', M + 0.02); base.stageDim(0.62, M + D + 0.5, 0.14, 0.5); sfx('cue', 'charge_up', { rate: 0.95 / (M + D), vol: 1.2, jitter: 0 }, ['cast', 'shadow']); light(h.x, h.y, 620, 'shadow', M + D, 0.5);
      return safe(run(M, (u, dt) => { const a = -Math.PI / 2 + u * u * 15, R = 128 * (1 - u) ** 0.8; [[b, 1], [r, -1]].forEach(([q, s]) => { if (!q) return; q.x = h.x + Math.cos(a) * R * s; q.y = h.y + Math.sin(a) * R * 0.62 * s; q.w = q.h = 58 + 14 * u; q.rot += dt * 9 * s; }); if (b && r && Math.random() < 0.7) arc(b, r, { pal: u > 0.5 ? 'shadow' : 'lightning', w: 9, jag: 26, segs: 7, forks: 1, life: 0.08 }); if (u > 0.55) rays(h.x, h.y, 3, 90, 210, -1, 'shadow', 0.17); }), M).then(() => {
        const o = orb(SPR.purple, h.x, h.y, 90, 'shadow', D + 0.05, { layer: 3 }); sfx('impact', 'shadow', 1); sfx('vsSlam'); glow(h.x, h.y, 220, 'shadow', 0.18); shake(8);
        return safe(fly(o, h, c, D, 96, 190, 2.4, (x, y, u) => { glow(x, y, 150 + 80 * u, 'shadow', 0.12, { alpha: 0.4 }); boltRing(x, y, 90 + 70 * u, Math.random() < 0.5 ? 'shadow' : 'lightning', 1); chunks(x + rnd(-120, 120), y + rnd(40, 110), 1, 'stone', { size: 8, speed: 60, up: 190 }); smoke(x + rnd(-60, 60), y + rnd(-40, 60), rnd(40, 70), { pal: 'shadow', alpha: 0.5, life: 0.5 }); }), D);
      }).then(() => {
        land('hollow_purple', () => { sfx('cue', 'boom', { jitter: 0 }, ['aoe', 'shadow', 1.2]); sfx('impact', 'shadow', 1.5); }); sprite(SPR.purple, c.x, c.y, 260, { grow: 2.1, life: 0.72, vrot: 1.4, env: [0.02, 0.35], layer: 3 }); glow(c.x, c.y, 620, 'shadow', 0.3, { grow: 1.4 }); [0, 0.09, 0.2].forEach((d, i) => add(K.ring, c.x, c.y, { w: 110, grow: 7 - i, q: 0.07, pal: i === 1 ? 'arcane' : 'shadow', life: 0.62, add: 0.4, delay: d, squash: 0.62 }));
        boltRing(c.x, c.y, 240, 'shadow', 10); rays(c.x, c.y, 34, 120, 620, 1, 'shadow', 0.36); pts.forEach((p, i) => after(i * 0.02, () => { glow(p.x, p.y, 130, 'shadow', 0.24); chunks(p.x, p.y + 20, 7, 'stone', { size: 10, speed: 420, up: 280 }); base.addDecal(p.x, p.y + 32, 'crack', 80); })); fissure({ x: c.x, y: c.y + 40 }, 9, 420, 'shadow', 0.6); shake(12 + 6 * power);
      });
    },
    // Black Flash: one frame of nothing, then the blow and the black lightning after it
    blackFlash(from, pts, { k }) {
      const p = pts[0], dir = Math.atan2(p.y - from.y, p.x - from.x); sfx('throw', 'physical'); run(0.12, (u) => times(3, () => add(K.streak, from.x + (p.x - from.x) * u + rnd(-20, 20), from.y + (p.y - from.y) * u + rnd(-20, 20), { w: 60, h: 4, rot: dir, pal: 'red', life: 0.14, add: 0.4, env: [0, 0.2] })));
      return safe(after(0.14, () => {
        land('black_flash', () => { sfx('impact', 'physical', 1.4); sfx('cue', 'shock', { rate: 0.95, vol: 1.1 }); sfx('impact', 'lightning', 0.8); }); sprite(SPR.blackFlash, p.x, p.y, 138 * k, { grow: 1.35, life: 0.5, rot: rnd(-0.4, 0.4), env: [0, 0.4], layer: 3 }); after(0.08, () => sprite(SPR.blackFlash, p.x, p.y, 96 * k, { grow: 1.5, life: 0.34, rot: rnd(1, 2), env: [0, 0.3], layer: 3 }));
        glow(p.x, p.y, 160 * k, 'red', 0.16); boltRing(p.x, p.y, 80, 'red', 7); sparks(p.x, p.y, 24, 'red', { speed: 720, len: 17 }); base.addDecal(p.x, p.y + 28, 'crack', 74); shake(10); camera(p, 1.1);
      }), 0.14);
    },
    // Dismantle: cuts nobody saw coming; the lines appear where the targets stand
    dismantle(from, pts, { k }) {
      sfx('throw', 'physical'); times(8, () => add(K.streak, from.x + rnd(-50, 50), from.y + rnd(-40, 20), { w: 40, h: 2.6, rot: rnd(-0.9, -0.5), pal: 'red', life: 0.14, add: 0.4, env: [0, 0.3] }));
      pts.forEach((p, i) => after(0.05 + i * 0.05, () => { const r = i % 2 ? Math.PI / 2 + rnd(-0.2, 0.2) : rnd(-0.2, 0.2); sprite(SPR.dismantle + WIPE, p.x, p.y, 128 * k, { rot: r, life: 0.44, grow: 1.08, layer: 3 }); [-34, 0, 34].forEach((o, j) => blade(p.x + o * 0.7, p.y + o * 0.4, (210 - j * 14) * k, 'red', -0.95 + r + rnd(-0.06, 0.06), j * 0.03)); }));
      return safe(after(0.15 + (pts.length - 1) * 0.05, () => { land('cleave', () => sfx('impact', 'physical', 1), { vol: 0.85 }); pts.forEach((p) => { glow(p.x, p.y, 90 * k, 'red', 0.12); sparks(p.x, p.y, 14 * k, 'red', { speed: 560, angle: -0.8, spread: 1.6 }); base.addDecal(p.x, p.y + 26, 'crack', 50 * k); }); shake(6); }), 0.3);
    },
    // Cleave: a web of cuts opens from one touch, sized to the victim
    cleaveWeb(from, pts, { k }) {
      const p = pts[0]; sfx('throw', 'physical'); glow(p.x, p.y, 40, 'red', 0.2, { env: [0.5, 0.95] });
      return safe(after(0.16, () => {
        land('cleave', () => sfx('impact', 'physical', 1.4)); sprite(SPR.cleave, p.x, p.y, 112 * k, { grow: 1.5, life: 0.66, rot: rnd(-0.2, 0.2), env: [0, 0.42], layer: 3 }); for (let i = 0; i < 6; i++) blade(p.x + rnd(-14, 14), p.y + rnd(-14, 14), (250 - i * 12) * k, 'red', (i / 6) * Math.PI + rnd(-0.1, 0.1), i * 0.016);
        glow(p.x, p.y, 130 * k, 'red', 0.16); sparks(p.x, p.y, 26, 'red', { speed: 680, len: 16 }); chunks(p.x, p.y + 24, 9, 'stone', { size: 9, speed: 380, up: 240 }); base.addDecal(p.x, p.y + 28, 'crack', 82); shake(9); camera(p, 1);
      }), 0.2);
    },
    // Fuga: the flame is drawn like an arrow, loosed, and the ground under the row becomes a furnace
    fuga(from, pts, { power }) {
      const c = mid(pts), C = 0.42, D = 0.16, h = { x: from.x, y: from.y - 24 }, dir = Math.atan2(c.y - h.y, c.x - h.x), RX = clamp(Math.max(...pts.map((p) => Math.abs(p.x - c.x))) + 200, 300, 620); base.stageDim(0.56, C + D + 0.7, 0.14, 0.5); sfx('cast', 'fire'); sfx('cue', 'charge_up', { rate: 0.95 / (C + D), jitter: 0 }); light(h.x, h.y, 520, 'fire', C + D, 0.55);
      const shaft = add(K.streak, h.x, h.y, { w: 20, h: 9, rot: dir, pal: 'fire', life: C + D + 0.02, add: 0.4, env: [0.1, 0.98], layer: 3 });
      return safe(run(C, (u) => { if (shaft) { shaft.w = 30 + 120 * u; shaft.x = h.x - Math.cos(dir) * 40 * u; shaft.y = h.y - Math.sin(dir) * 40 * u; } times(3, () => { const s = rnd(-1, 1), bow = 96 * u; flame(h.x - Math.sin(dir) * s * bow + Math.cos(dir) * (1 - s * s) * 34, h.y + Math.cos(dir) * s * bow + Math.sin(dir) * (1 - s * s) * 34, rnd(16, 28), { rot: dir + Math.PI / 2, pal: 'fire', life: 0.24, vy: -40 }); }); rays(h.x, h.y, 2, 70, 170, -1, 'fire', 0.18); }), C).then(() => { sfx('throw', 'fire'); return safe(run(D, (u) => { const e = u, x = h.x + (c.x - h.x) * e, y = h.y + (c.y - h.y) * e; if (shaft) { shaft.x = x; shaft.y = y; } times(6, () => flame(x + rnd(-20, 20), y + rnd(-20, 20), rnd(34, 56), { rot: dir, vx: -Math.cos(dir) * 260, vy: -Math.sin(dir) * 260, life: rnd(0.2, 0.36) })); }), D); }).then(() => {
        land('furnace', () => { sfx('cue', 'boom', { rate: 0.94, jitter: 0 }, ['aoe', 'fire', 1.3]); sfx('impact', 'fire', 1.6); }); let a = 0; const L = 1.05;
        [[1, 5, 0.95], [0.6, -7, 0.85]].forEach(([r, sp, al]) => sprite(SPR.fuga, c.x, c.y + 26, RX * r, { life: L, squash: 0.46, alpha: al, layer: r === 1 ? 0 : 2, env: [0.04, 0.5], follow: (q, dt) => { a = q.rot + sp * dt; q.rot = a; q.w = q.h = RX * r * Math.min(1.12, 0.5 + q.t * 4); } }));
        sprite(SPR.fuga, c.x, c.y, 150, { grow: 2.4, life: 0.42, vrot: 7, env: [0, 0.35], layer: 3 }); glow(c.x, c.y, 640, 'fire', 0.3, { grow: 1.3 }); light(c.x, c.y, RX * 2, 'fire', L, 0.6); [0, 0.1].forEach((d) => add(K.ring, c.x, c.y + 10, { w: 110, grow: 6, q: 0.07, pal: 'fire', life: 0.5, add: 0.4, squash: 0.5, delay: d }));
        pts.forEach((p, i) => after(i * 0.02, () => { base.addDecal(p.x, p.y + 34, 'scorch', 92); chunks(p.x, p.y + 24, 6, 'stone', { size: 10, speed: 380, up: 320 }); run(0.7, (u) => { if (Math.random() < 1 - u) flame(p.x + rnd(-56, 56), p.y + rnd(0, 60), rnd(44, 74), { h: rnd(28, 44), rot: -Math.PI / 2 + rnd(-0.5, 0.5), vy: rnd(-300, -120), life: rnd(0.35, 0.65), grav: -140 }); }); }));
        times(26, (i, n) => { const q = (i / n) * TAU; flame(c.x + Math.cos(q) * RX * 0.5, c.y + 24 + Math.sin(q) * RX * 0.2, rnd(60, 96), { vx: Math.cos(q) * 520, vy: Math.sin(q) * 200 - 60, drag: 0.9, life: rnd(0.4, 0.8) }); }); times(8, () => smoke(c.x + rnd(-RX, RX) * 0.8, c.y + rnd(-40, 30), rnd(60, 100), { delay: 0.25, vy: -110, alpha: 0.55 })); shake(12 + 6 * power);
      });
    },
    // World Cutting Slash: silence, then one line through everything. pts: the Hero, and the minion it destroys
    worldSlash(from, pts) {
      const c = mid(pts), a = pts[0], b = pts[1] || { x: a.x + 170, y: a.y + 170 }, dir = Math.atan2(b.y - a.y, b.x - a.x), S = 0.42; base.stageDim(0.7, S + 0.6, 0.12, 0.5); if (!sfx('playRecipe', 'world_slash', { hitIn: S })) sfx('cue', 'cut_rift', { jitter: 0 }, ['cast', 'shadow']); run(S * 0.8, () => times(1.4, () => { const s = rnd(-1, 1) * 420; add(K.star, c.x + Math.cos(dir) * s + rnd(-20, 20), c.y + Math.sin(dir) * s + rnd(-20, 20), { w: rnd(3, 8), pal: 'red', life: 0.3, add: 0.7 }); }));
      return safe(after(S, () => {
        sfx('filmCut', 2); blade(c.x, c.y, 1500, 'red', dir); blade(c.x, c.y, 1100, 'holy', dir, 0.02); sprite(SPR.worldSlash, c.x, c.y, 330, { rot: dir - Math.PI / 4, grow: 1.12, life: 0.95, env: [0.02, 0.55], layer: 3 }); after(0.07, () => sprite(SPR.worldSlash, c.x, c.y, 430, { rot: dir - Math.PI / 4, grow: 1.05, life: 0.4, alpha: 0.5, env: [0, 0.2], layer: 2 }));
        for (let i = -4; i <= 4; i++) { const x = c.x + Math.cos(dir) * i * 110, y = c.y + Math.sin(dir) * i * 110; after(Math.abs(i) * 0.012, () => { sparks(x, y, 7, 'red', { speed: 620, angle: dir + Math.PI / 2, spread: 0.9 }); sparks(x, y, 7, 'red', { speed: 620, angle: dir - Math.PI / 2, spread: 0.9 }); arc({ x, y }, { x: x + rnd(-90, 90), y: y + rnd(-90, 90) }, { pal: 'red', w: 7, jag: 14, segs: 5, forks: 0, life: 0.2 }); }); }
        pts.forEach((p) => { glow(p.x, p.y, 170, 'red', 0.2); chunks(p.x, p.y + 20, 10, 'stone', { size: 11, speed: 460, up: 260 }); base.addDecal(p.x, p.y + 30, 'crack', 92); }); shake(18);
      }), S);
    },
    // Malevolent Shrine: everything inside the domain is cut without pause
    shrineCuts(from, pts, { power }) {
      const c = mid(pts), RX = clamp(Math.max(...pts.map((p) => Math.abs(p.x - c.x))) + 190, 320, 640), H = 0.3; base.stageDim(0.5, 1, 0.12, 0.5); light(c.x, c.y, RX * 1.8, 'red', 1.1, 0.55); sfx('cue', 'cut_multi', { gap: 0.3 }, ['throw', 'physical']);
      const cut = (x, y, w) => { if (Math.random() < 0.5) sprite((Math.random() < 0.7 ? SPR.dismantle : SPR.cleave) + (Math.random() < 0.7 ? WIPE : 0), x, y, w, { rot: rnd(0, TAU), life: 0.34, grow: 1.1, layer: 3 }); blade(x, y, w * rnd(1.8, 2.8), 'red', rnd(-1.2, 1.2)); };
      run(H + 0.42, () => { if (Math.random() < 0.75) cut(c.x + rnd(-RX, RX), c.y + rnd(-90, 90), rnd(70, 120)); if (Math.random() < 0.3) { sfx('filmCut', Math.floor(rnd(0, 6))); shake(5); } });
      return safe(after(H, () => { land('shrine_cuts', () => sfx('impact', 'physical', 1.4)); pts.forEach((p, i) => after(i * 0.018, () => { sprite(SPR.cleave, p.x, p.y, 70, { grow: 1.8, life: 0.42, rot: rnd(0, TAU), env: [0, 0.4], layer: 3 }); glow(p.x, p.y, 110, 'red', 0.14); sparks(p.x, p.y, 12, 'red', { speed: 560 }); base.addDecal(p.x, p.y + 30, 'crack', 62); })); shake(9 + 5 * power); }), H);
    }
  };
  // Mahoraga's wheel turns above it
  const wheel = (p) => { sfx('cue', 'glitter', {}, ['shieldUp']); add(K.sigil, p.x, p.y - 74, { w: 74, pal: 'gold', life: 0.9, q: 8, add: 0.3, env: [0.12, 0.7], vrot: 4.2, squash: 0.42, layer: 3 }); add(K.ring, p.x, p.y - 74, { w: 62, q: 0.08, pal: 'gold', life: 0.8, squash: 0.42, grow: 1.15, add: 0.4, env: [0.1, 0.6] }); glow(p.x, p.y, 120, 'gold', 0.3, { alpha: 0.5 }); stars(p.x, p.y - 20, 14, 'gold', { r: 50, speed: 150 }); };
  // the space around the Hero refuses to be crossed
  const infinity = (p, on) => { if (on) sfx('shieldUp'); else sfx('shatter'); sfx('cue', 'cut_spark', { vol: on ? 0.6 : 1.3, gap: 0.15 }); [0, 0.1, 0.2].forEach((d, i) => add(K.ring, p.x, p.y, { w: on ? 150 - i * 26 : 70 + i * 22, grow: on ? 0.62 : 2.1, q: 0.06, pal: 'ice', life: 0.5, add: 0.4, delay: d, env: [0.2, 0.6] })); add(K.sigil, p.x, p.y, { w: 104, pal: 'ice', life: 0.6, q: 6, add: 0.3, env: [0.1, 0.5], vrot: on ? 1.5 : -3, grow: on ? 0.9 : 1.5, layer: 3 }); glow(p.x, p.y, 130, 'ice', 0.22, { alpha: 0.6 }); if (!on) stars(p.x, p.y, 18, 'ice', { r: 60, speed: 320 }); };
  const mote = (p, pal) => { glow(p.x, p.y, 90, pal, 0.28, { alpha: 0.7, grow: 1.5 }); stars(p.x, p.y, 12, pal, { r: 40, speed: 130, size: 11 }); };
  return { kit: { rays, fly, boltRing }, mote, play: (kind, from, pts, o) => (T[kind] ? T[kind](from, pts, o) : null), wheel, infinity };
}
