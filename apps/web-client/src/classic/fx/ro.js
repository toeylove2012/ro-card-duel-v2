// The painted Ragnarok skills: sixteen supplied pictures (assets/vfx/vfx_ro_atlas.webp, cells RO.* of gl.js), each with its own choreography
// in three beats: gather, contact, what stays on the ground. Same rule as jjk.js and strikes.js: the promise resolves AT contact, so the
// number, the knock-back, the shake and the sound land on one frame. Which card uses which: STRIKE in helpers.js (attacks), AURA below (heals).
import { K, RO, WIPE } from './gl.js';
const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mid = (pts) => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length });
// heals and blessings: key = card id or 'power:<hero>'
export const AURA = {
  nv_firstaid: 'firstAid', ac_heal_s: 'firstAid', tk_peaceful: 'firstAid', 'power:acolyte': 'firstAid', 'power:priest': 'firstAid',
  ac_sanct: 'sanctuary', ac_suffrag: 'sanctuary', ac_hpriest: 'sanctuary', sig_assumptio: 'sanctuary', ac_resurrect: 'sanctuary', sig_kaizel: 'soulEsma'
};

// what is left on the board when a film has opened (specs in films.js: burst; 'arise' is drawn by sl.js)
export const BURSTS = { asura: { pal: 'gold', pic: RO.asura }, meteor: { pal: 'fire', pic: RO.magnumBreak }, sonic: { pal: 'shadow', pic: RO.sonicBlow + WIPE }, frost: { pal: 'frost', pic: RO.diamondDust }, cross: { pal: 'fire' }, thorn: { pal: 'wind' }, ratio: { pal: 'gold' }, gale: { pal: 'wind' } };
export function createRoSkills({ ready, kit, add, run, after, times, safe, sfx, base, shake, camera, glow, light, smoke, sparks, stars, dust, chunks, crystals, fissure, blade, flame, arc, sprite }) {
  const { rays, fly, boltRing } = kit, ring = (x, y, w, pal, life, o = {}) => add(K.ring, x, y, { w, grow: 4.4, q: 0.045, pal, life, add: 0.4, env: [0, 0.4], ...o });
  const reach = (pts, pad, lo, hi) => clamp(Math.max(...pts.map((p) => Math.abs(p.x - mid(pts).x))) + pad, lo, hi); // half the width of the struck row
  const mark = (pts, kind, w) => pts.forEach((p) => base.addDecal(p.x, p.y + 30, kind, w));
  let volleyAt = 0; // a barrage calls once per shot: its big picture is drawn once per volley

  const T = {
    // Asura Strike: all the spirit is drawn in, one breath of nothing, then a single blow
    roAsura(from, pts, { k }) {
      const row = pts.length > 1, c = mid(pts), C = row ? 0.3 : 0.26, w = row ? reach(pts, 110, 170, 330) : 186 * k, sq = row ? 0.66 : 1; base.stageDim(0.65, C + 0.6, 0.1, 0.5); sfx('cast', 'fire'); light(from.x, from.y, 420, 'gold', C, 0.5);
      run(C * 0.8, (u) => { rays(from.x, from.y, 3, 90, 230, -1, 'gold', 0.18); glow(from.x, from.y, 40 + 60 * u, 'gold', 0.08, { alpha: 0.5 }); });
      return safe(after(C, () => {
        sfx('impact', 'fire', 1.5); sprite(RO.asura, c.x, c.y, w, { life: 0.8, grow: 1.22, squash: sq, env: [0, 0.4], layer: 3 }); after(0.07, () => sprite(RO.asura, c.x, c.y, w * 0.72, { rot: rnd(1.2, 2.2), life: 0.42, grow: 1.5, squash: sq, env: [0, 0.3], layer: 3 }));
        glow(c.x, c.y, w * 1.5, 'gold', 0.18, { grow: 1.3 }); ring(c.x, c.y, 70, 'gold', 0.4, { squash: sq }); fissure({ x: c.x, y: c.y + 34 }, row ? 8 : 6, w * 1.1, 'fire', 0.5); rays(c.x, c.y, 18, 70, w * 1.8, 1, 'gold', 0.28);
        pts.forEach((p) => { chunks(p.x, p.y + 26, row ? 5 : 13, 'stone', { size: 11, speed: 460, up: 280 }); sparks(p.x, p.y, row ? 8 : 22, 'fire', { speed: 680, len: 16 }); }); dust(c.x, c.y + 34, 8, 52, 400); mark(pts, 'crack', row ? 72 : 100); shake(14, Math.PI / 2, 0.6); camera(c, 1.25);
      }), C);
    },
    // Meteor Storm / Fire Ball: stones fall one after another along the row
    roMeteor(from, pts, { k }) {
      const light1 = k < 0.7, n = light1 ? 1 : pts.length === 1 ? 1 : clamp(pts.length, 3, 4), D = light1 ? 0.2 : 0.3, at = (i) => (pts.length === 1 ? pts[0] : n >= pts.length ? pts[i] || { x: pts[0].x + rnd(-60, 60), y: pts[0].y } : pts[Math.round((i * (pts.length - 1)) / (n - 1))]), w = light1 ? 84 : 128, UP = light1 ? 0 : 0.16; /* the shadow is there before the rock */
      if (!light1) { base.stageDim(0.4, UP + D + 0.6, 0.12, 0.5); sfx('cast', 'fire'); } sfx('throw', 'fire');
      for (let i = 0; i < n; i++) { const p = at(i), a = { x: p.x + 250, y: p.y - 330 }; if (base.shadeAt) after(i * 0.065, () => base.shadeAt(p.x, p.y + 26, w * 1.7, UP + D)); after(UP + i * 0.065, () => {
        const o = sprite(RO.meteor, a.x, a.y, w * 0.7, { life: D + 0.03, env: [0.1, 0.96], layer: 3 }); fly(o, a, p, D, w * 0.7, w, 0, (x, y) => { flame(x + rnd(4, 26), y - rnd(4, 30), rnd(24, 40), { vx: 90, vy: -120, life: 0.34 }); if (Math.random() < 0.4) smoke(x + 20, y - 26, 30, { alpha: 0.5, life: 0.5 }); });
        after(D, () => { sfx('impact', 'fire', light1 ? 0.8 : 1.15); sprite(RO.magnumBreak, p.x, p.y + 10, light1 ? 74 : 108, { life: 0.5, grow: 1.6, squash: 0.72, env: [0, 0.35], layer: 3 }); glow(p.x, p.y, w, 'fire', 0.18); ring(p.x, p.y + 14, 40, 'fire', 0.36, { squash: 0.55 }); chunks(p.x, p.y + 20, light1 ? 4 : 8, 'stone', { size: 10, speed: 400, up: 280 }); times(light1 ? 3 : 7, () => flame(p.x + rnd(-40, 40), p.y + rnd(0, 34), rnd(30, 52), { vy: rnd(-240, -90), grav: -120 })); base.addDecal(p.x, p.y + 32, 'scorch', w * 0.62); shake(light1 ? 3 : 7); });
      }); }
      return safe(after(UP + D, () => 0), UP + D);
    },
    // Diamond Dust / Storm Gust: two wheels of ice turn against each other on the ground
    roDiamondDust(from, pts) {
      const c = mid(pts), R = reach(pts, 170, 270, 520), C = 0.36, L = 1.15; base.stageDim(0.5, C + L, 0.14, 0.5); sfx('cast', 'ice'); light(c.x, c.y, R * 2, 'ice', C + L, 0.5);
      [[1, 4, 0.95, 0], [0.64, -6, 0.85, 2]].forEach(([r, sp, al, layer]) => sprite(RO.diamondDust, c.x, c.y + 20, R * r, { life: C + L, squash: 0.46, alpha: al, layer, env: [0.12, 0.6], follow: (q, dt) => { q.rot += sp * dt * (q.t < C ? 0.6 : 1); q.w = q.h = R * r * Math.min(1.08, 0.35 + q.t * 1.9); } }));
      run(C, () => rays(c.x, c.y, 2, 170, 380, -1, 'ice', 0.2));
      return safe(after(C, () => {
        sfx('impact', 'ice', 1.4); sprite(RO.diamondDust, c.x, c.y, 150, { life: 0.42, grow: 2.1, vrot: 5, squash: 0.6, env: [0, 0.3], layer: 3 }); glow(c.x, c.y, R * 1.1, 'ice', 0.24, { grow: 1.3 }); [0, 0.1].forEach((d) => ring(c.x, c.y + 14, 100, 'ice', 0.5, { squash: 0.5, delay: d }));
        pts.forEach((p, i) => after(i * 0.03, () => { crystals(p.x, p.y + 10, 8, 'ice', { up: 240 }); stars(p.x, p.y, 6, 'ice', { r: 44, speed: 150 }); base.addDecal(p.x, p.y + 30, 'frost', 82); })); shake(10);
      }), C);
    },
    // Lord of Vermilion / Jupitel: the sky opens over the row and chains down to everyone in it
    roVermilion(from, pts, { k }) {
      const c = mid(pts), row = pts.length > 1, C = row ? 0.4 : 0.24, w = row ? 230 : 172 * k, top = { x: c.x, y: c.y - w * 1.5 }; base.stageDim(0.55, C + 0.7, 0.12, 0.5); sfx('cast', 'lightning'); light(c.x, c.y - 60, 620, 'lightning', C + 0.3, 0.5);
      run(C, (u) => { rays(top.x, top.y, 2, 80, 220, -1, 'lightning', 0.16); if (Math.random() < 0.3 + u * 0.5) boltRing(top.x, top.y, 40 + 60 * u, 'lightning', 1); });
      return safe(after(C, () => {
        sfx('impact', 'lightning', row ? 1.5 : 1.2); sprite(RO.vermilion + WIPE, c.x, c.y - w * 0.34, w, { life: 0.8, env: [0, 0.5], layer: 3 }); after(0.07, () => sprite(RO.vermilion, c.x, c.y - w * 0.34, w * 1.08, { life: 0.24, alpha: 0.5, env: [0, 0.2], layer: 2 }));
        glow(c.x, c.y, w * 1.3, 'lightning', 0.18); boltRing(c.x, c.y, w * 0.4, 'lightning', row ? 8 : 5); if (row) pts.forEach((p, i) => after(0.02 + i * 0.025, () => { arc(c, p, { w: 13, jag: 30, segs: 8, forks: 1, life: 0.16 }); glow(p.x, p.y, 100, 'lightning', 0.18); sparks(p.x, p.y, 9, 'lightning', { speed: 560 }); }));
        else sparks(c.x, c.y, 20, 'lightning', { speed: 640 }); fissure({ x: c.x, y: c.y + 36 }, 6, row ? 280 : 130, 'lightning', 0.4); mark(pts, 'crack', 70); shake(row ? 12 : 8); camera(c, row ? 1.1 : 0.9);
      }), C);
    },
    // Grand Cross: the cross opens on the ground and two beams run out of it to the edges of the board
    roGrandCross(from, pts, { k }) {
      const c = mid(pts), row = pts.length > 1, C = row ? 0.38 : 0.22, w = row ? reach(pts, 130, 190, 330) : 134 * k, sq = row ? 0.74 : 1; base.stageDim(0.55, C + 0.7, 0.12, 0.5); sfx('cast', 'holy'); light(c.x, c.y, w * 2.4, 'holy', C + 0.6, 0.5); run(C, () => { rays(c.x, c.y, 2, 120, 300, -1, 'gold', 0.2); });
      return safe(after(C, () => {
        sfx('impact', 'holy', row ? 1.5 : 1.1); sprite(RO.grandCross + WIPE, c.x, c.y, w, { life: 1, grow: 1.1, squash: sq, env: [0, 0.55], layer: 3 }); [0, Math.PI / 2].forEach((r, i) => { blade(c.x, c.y, (i ? 620 : 1300) * (row ? 1 : 0.42), 'gold', r, i * 0.05); blade(c.x, c.y, (i ? 460 : 1000) * (row ? 1 : 0.42), 'holy', r, 0.03 + i * 0.05); });
        glow(c.x, c.y, w * 1.4, 'holy', 0.24, { grow: 1.3 }); pts.forEach((p, i) => after(i * 0.02, () => { stars(p.x, p.y, 9, 'gold', { r: 34, speed: 230 }); glow(p.x, p.y, 90, 'holy', 0.2); })); mark(pts, 'crack', 62); shake(row ? 12 : 7); if (row) camera(c, 1);
      }), C);
    },
    // Sonic Blow: too many cuts to count, then the one that matters
    roSonicBlow(from, pts, { k }) {
      const p = pts[0], n = 5, G = 0.045, C = 0.08; base.stageDim(0.42, 0.7, 0.08, 0.4); sfx('throw', 'physical');
      for (let i = 0; i < n; i++) after(C + i * G, () => { const x = p.x + rnd(-24, 24), y = p.y + rnd(-26, 26), r = (i % 2 ? 1.6 : 0) + rnd(-0.4, 0.4); sprite(RO.sonicBlow + WIPE, x, y, (86 + i * 8) * k, { rot: r, life: 0.32, env: [0, 0.4], layer: 3 }); blade(x, y, 230 * k, i % 2 ? 'holy' : 'shadow', r - 0.7); sparks(x, y, 5, 'shadow', { speed: 480 }); sfx('filmCut', i); shake(2); });
      return safe(after(C + n * G + 0.06, () => { sfx('impact', 'physical', 1.3); sprite(RO.sonicBlow + WIPE, p.x, p.y, 146 * k, { life: 0.5, grow: 1.14, env: [0, 0.4], layer: 3 }); blade(p.x, p.y, 420 * k, 'holy', -0.8); glow(p.x, p.y, 130 * k, 'shadow', 0.18); sparks(p.x, p.y, 22, 'shadow', { speed: 680, len: 16 }); ring(p.x, p.y, 44, 'shadow', 0.34); mark([p], 'crack', 66); shake(9); camera(p, 1); }), C + n * G + 0.06);
    },
    // Sonic Blow itself, as in the game: eight cuts as fast as the eye can follow, left and right by turns, one number when they are done
    roSonicRush(from, pts, { k }) {
      const p = pts[0], n = 8, G = 0.062, C = 0.06; base.stageDim(0.45, 0.95, 0.08, 0.4); sfx('throw', 'physical');
      for (let i = 0; i < n; i++) after(C + i * G, () => { const s = i % 2 ? 1 : -1, y = p.y + (i % 4 < 2 ? -20 : 18) + rnd(-8, 8), r = s * (0.5 + (i % 3) * 0.28); sprite(RO.sonicBlow + WIPE, p.x + s * 16, y, (92 + i * 5) * k, { rot: s > 0 ? r : Math.PI + r, life: 0.24, env: [0, 0.4], layer: 3 }); blade(p.x + s * 10, y, (240 + i * 10) * k, i % 2 ? 'holy' : 'shadow', r); sparks(p.x - s * 26, y, 6, 'shadow', { speed: 520 }); sfx('filmCut', i); shake(2 + i * 0.3); });
      return safe(after(C + n * G + 0.07, () => { sfx('impact', 'physical', 1.4); [0.75, -0.75].forEach((r) => blade(p.x, p.y, 460 * k, 'holy', r)); sprite(RO.sonicBlow + WIPE, p.x, p.y, 150 * k, { life: 0.5, grow: 1.16, env: [0, 0.4], layer: 3 }); glow(p.x, p.y, 140 * k, 'shadow', 0.18); sparks(p.x, p.y, 24, 'shadow', { speed: 720, len: 16 }); ring(p.x, p.y, 44, 'shadow', 0.34); mark([p], 'crack', 66); shake(10); camera(p, 1); }), C + n * G + 0.07);
    },
    // Strip / Grimtooth: a whirl of shadow pulls, and lets go
    roStripShadow(from, pts, { k }) {
      const c = mid(pts), row = pts.length > 1, w = row ? reach(pts, 110, 180, 320) : 136 * k, sq = row ? 0.6 : 1, C = 0.28; base.stageDim(0.48, C + 0.6, 0.1, 0.45); sfx('cast', 'shadow');
      sprite(RO.stripShadow + WIPE, c.x, c.y, w, { life: C + 0.42, vrot: -3.2, squash: sq, env: [0.1, 0.6], layer: 2 }); run(C, () => { rays(c.x, c.y, 2, 130, 280, -1, 'arcane', 0.18); if (Math.random() < 0.5) smoke(c.x + rnd(-w, w) * 0.7, c.y + rnd(-50, 60), rnd(36, 60), { pal: 'shadow', alpha: 0.6, life: 0.5 }); });
      return safe(after(C, () => { sfx('impact', 'shadow', row ? 1.3 : 1.1); sprite(RO.stripShadow, c.x, c.y, w * 0.8, { life: 0.4, grow: 1.5, vrot: 6, squash: sq, env: [0, 0.3], layer: 3 }); pts.forEach((p) => { glow(p.x, p.y, 110, 'shadow', 0.2); sparks(p.x, p.y, 11, 'arcane', { speed: 520 }); times(3, () => smoke(p.x + rnd(-30, 30), p.y + rnd(-20, 30), rnd(40, 64), { pal: 'shadow', alpha: 0.6, life: 0.7 })); }); ring(c.x, c.y, 60, 'arcane', 0.4, { squash: sq }); shake(row ? 8 : 6); }), C);
    },
    // Magnum Break: a ring of fire bursts out from the ground
    roMagnumBreak(from, pts) {
      const c = mid(pts), w = reach(pts, 90, 170, 300), C = 0.2; base.stageDim(0.48, C + 0.7, 0.1, 0.45); sfx('cast', 'fire'); light(c.x, c.y, w * 2.6, 'fire', C + 0.7, 0.5); run(C, () => { rays(c.x, c.y, 3, 110, 260, -1, 'fire', 0.16); });
      return safe(after(C, () => {
        sfx('impact', 'fire', 1.4); sprite(RO.magnumBreak, c.x, c.y + 8, w * 0.72, { life: 0.72, grow: 1.85, vrot: 0.8, squash: 0.62, env: [0, 0.4], layer: 3 }); glow(c.x, c.y, w * 1.5, 'fire', 0.2, { grow: 1.3 }); [0, 0.08].forEach((d) => ring(c.x, c.y + 12, 80, 'fire', 0.46, { squash: 0.52, delay: d }));
        times(20, (i, n) => { const a = (i / n) * TAU; flame(c.x + Math.cos(a) * w * 0.4, c.y + 18 + Math.sin(a) * w * 0.17, rnd(44, 74), { vx: Math.cos(a) * 460, vy: Math.sin(a) * 170 - 50, drag: 0.9 }); }); pts.forEach((p) => chunks(p.x, p.y + 24, 4, 'stone', { size: 9, speed: 340, up: 240 })); mark(pts, 'scorch', 84); shake(9); camera(c, 0.9);
      }), C);
    },
    // Mammonite: money, swung like a hammer
    roMammonite(from, pts, { k }) {
      const p = pts[0], C = 0.24; sfx('throw', 'physical'); run(C * 0.85, (u) => { glow(p.x, p.y - 210 + 60 * u, 30 + 34 * u, 'gold', 0.08, { alpha: 0.7 }); stars(p.x + rnd(-30, 30), p.y - 190 + rnd(-30, 30), 1, 'gold', { size: 10 }); }); after(C - 0.06, () => add(K.streak, p.x, p.y - 110, { w: 120, h: 12, rot: Math.PI / 2, pal: 'gold', life: 0.12, add: 0.4, env: [0, 0.3] }));
      return safe(after(C, () => { sfx('impact', 'physical', 1.4); base.coinBurst(p); sprite(RO.mammonite, p.x, p.y, 104 * k, { life: 0.7, grow: 1.6, env: [0, 0.45], layer: 3 }); glow(p.x, p.y, 150 * k, 'gold', 0.18); ring(p.x, p.y + 10, 52, 'gold', 0.4, { squash: 0.7 }); times(16, () => { const a = rnd(0, TAU), v = rnd(140, 430); add(K.ball, p.x, p.y, { w: rnd(5, 9), h: rnd(3, 8), vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - 300, grav: 980, pal: 'gold', life: rnd(0.6, 0.95), vrot: 9, layer: 2 }); }); stars(p.x, p.y, 10, 'gold', { r: 30, speed: 260 }); chunks(p.x, p.y + 24, 7, 'stone', { size: 9, speed: 360, up: 220 }); mark([p], 'crack', 82); shake(10); camera(p, 1); }), C);
    },
    // Acid Demonstration: the bottle turns over in the air, and breaks
    roAcidBomb(from, pts, { k }) {
      const p = pts[0], D = 0.34, h = { x: from.x, y: from.y - 20 }, o = add(K.ball, h.x, h.y, { w: 17, pal: 'poison', life: D + 0.02, layer: 3 }); sfx('throw', 'poison'); 
      return safe(run(D, (u) => { const x = h.x + (p.x - h.x) * u, y = h.y + (p.y - h.y) * u - Math.sin(u * Math.PI) * 150; if (o) { o.x = x; o.y = y; } glow(x, y, 34, 'poison', 0.1, { alpha: 0.6 }); if (Math.random() < 0.6) add(K.bubble, x, y, { w: rnd(4, 9), pal: 'poison', life: 0.4, vy: -40, layer: 2 }); }), D).then(() => {
        sfx('impact', 'poison', 1.3); sprite(RO.acidBomb, p.x, p.y, 128 * k, { life: 0.8, grow: 1.35, env: [0, 0.5], layer: 3 }); glow(p.x, p.y, 150 * k, 'poison', 0.2); ring(p.x, p.y + 12, 46, 'poison', 0.42, { squash: 0.6 }); times(8, () => flame(p.x + rnd(-44, 44), p.y + rnd(-6, 40), rnd(30, 54), { pal: 'poison', vy: rnd(-190, -70), life: rnd(0.4, 0.8), grav: -90 })); times(8, () => add(K.bubble, p.x + rnd(-54, 54), p.y + rnd(-20, 40), { w: rnd(6, 14), pal: 'poison', life: rnd(0.5, 1), vy: rnd(-130, -50), layer: 2 })); chunks(p.x, p.y, 6, 'ice', { size: 6, speed: 380, up: 200 }); mark([p], 'poison', 92); shake(8); camera(p, 0.8); });
    },
    // Arrow Shower: the sky is full of them. In a barrage the volley is drawn once and every shot is an arrow of its own
    roArrowShower(from, pts, { k }) {
      const c = mid(pts), now = performance.now(), D = 0.15, d = { x: 0.79, y: 0.61 }, big = now - volleyAt > 900; volleyAt = now; if (big) { base.stageDim(0.4, 0.9, 0.1, 0.4); sfx('cast', 'arrow'); }
      const pass = (i) => { const x = c.x + (i - 1) * 130, w = 230, o = sprite(RO.arrowShower + WIPE, x - 170, c.y - 130, w, { life: 0.5, env: [0, 0.5], layer: 3, alpha: 0.92 }); run(D, (u) => { if (o) { o.x = x - 170 * (1 - u); o.y = c.y - 130 * (1 - u); } }); times(5, () => add(K.streak, x + rnd(-240, 40), c.y + rnd(-190, 0), { w: rnd(50, 90), h: 2.6, vx: d.x * 1300, vy: d.y * 1300, face: true, pal: 'wind', life: 0.2, add: 0.5 })); }; if (big) [0, 1, 2].forEach((i) => after(i * 0.08, () => pass(i)));
      pts.forEach((p) => { const a = { x: p.x - 260, y: p.y - 200 }, o = add(K.streak, a.x, a.y, { w: 54, h: 6, rot: Math.atan2(d.y, d.x), pal: 'wind', life: D + 0.02, layer: 3, add: 0.3, env: [0, 0.98] }); fly(o && { set x(v) { o.x = v; }, set y(v) { o.y = v; }, rot: 0 }, a, p, D, 0, 0, 0); });
      return safe(after(D, () => { sfx('impact', 'arrow', k); pts.forEach((p) => { glow(p.x, p.y, 74, 'wind', 0.14); sparks(p.x, p.y, 9, 'wind', { speed: 460, angle: Math.atan2(d.y, d.x), spread: 1.6 }); ring(p.x, p.y, 26, 'wind', 0.26); }); shake(3); }), D);
    },
    // Desperado: he turns on the spot with both barrels open
    roDesperado(from, pts, { k }) {
      const now = performance.now(), row = pts.length > 1 || k > 0.7, big = now - volleyAt > 700; volleyAt = now; const C = row ? 0.26 : 0.09; if (big) { sfx('cast', 'bullet'); (row ? [0, 0.09, 0.18] : [0]).forEach((d, i) => after(d, () => { sprite(RO.desperado, from.x, from.y - 20, 88 + i * 16, { life: 0.36, rot: i * 0.5, vrot: 7, grow: 1.25, env: [0, 0.4], layer: 3 }); sparks(from.x, from.y - 20, 12, 'bullet', { speed: 760 }); shake(3); })); }
      const c = mid(pts); after(Math.max(0, C - 0.07), () => pts.forEach((p) => run(0.07, (u) => add(K.streak, from.x + (p.x - from.x) * u, from.y + (p.y - from.y) * u, { w: 44, h: 4, rot: Math.atan2(p.y - from.y, p.x - from.x), pal: 'bullet', life: 0.08, add: 0.4 }))));
      return safe(after(C, () => { sfx('impact', 'bullet', row ? 1.3 : k); if (row) sprite(RO.desperado, c.x, c.y, reach(pts, 70, 130, 250), { life: 0.55, vrot: 2.4, grow: 1.2, squash: pts.length > 1 ? 0.7 : 1, env: [0, 0.4], layer: 3 }); pts.forEach((p) => { glow(p.x, p.y, 78, 'bullet', 0.14); sparks(p.x, p.y, 10, 'bullet', { speed: 580 }); base.addDecal(p.x, p.y + 26, 'scorch', 44); }); shake(row ? 5 : 3); if (row) [0.06, 0.12].forEach((d) => after(d, () => shake(4))); }), C);
    },
    // Huuma Shuriken: it goes out, cuts, and comes back to the hand
    roHuumaShuriken(from, pts, { k }) {
      const p = pts[0], D = 0.2, w = 74 + 26 * k, o = sprite(RO.huumaShuriken, from.x, from.y, w * 0.6, { life: D + 0.26, env: [0.05, 0.7], layer: 3 }); sfx('throw', 'wind');
      const trail = (x, y) => add(K.glow, x, y, { w: 34, pal: 'wind', life: 0.16, add: 1, alpha: 0.45 });
      return safe(fly(o, from, p, D, w * 0.6, w, 18, trail), D).then(() => { sfx('impact', 'shadow', k); blade(p.x, p.y, 210 * k + 40, 'wind', rnd(-1.2, -0.3)); blade(p.x, p.y, 150 * k + 40, 'holy', rnd(0.4, 1.2), 0.03); glow(p.x, p.y, 84, 'wind', 0.14); sparks(p.x, p.y, 10, 'wind', { speed: 540 }); shake(3); const b = { x: p.x + (from.x - p.x) * 0.45, y: p.y + (from.y - p.y) * 0.45 }; fly(o, { x: p.x, y: p.y }, b, 0.24, w, w * 0.6, 18, trail); });
    },
    // Esma: two spirits circle each other and fall on the target as one
    roSoulEsma(from, pts, { k }) {
      const p = pts[0], D = k < 0.7 ? 0.22 : 0.32, mk = (pal) => add(K.ball, from.x, from.y, { w: 15 + 6 * k, pal, life: D + 0.02, layer: 3 }), A = mk('lightning'), B = mk('shadow'); sfx('throw', 'arcane');
      return safe(run(D, (u) => { const e = u * u * 0.6 + u * 0.4, x = from.x + (p.x - from.x) * e, y = from.y + (p.y - from.y) * e, a = u * 13, R = 54 * (1 - u); [[A, 1, 'lightning'], [B, -1, 'shadow']].forEach(([q, s, pal]) => { const X = x + Math.cos(a) * R * s, Y = y + Math.sin(a) * R * s; if (q) { q.x = X; q.y = Y; } glow(X, Y, 34, pal, 0.14, { alpha: 0.55 }); }); }), D).then(() => {
        sfx('impact', 'arcane', k); sprite(RO.soulEsma, p.x, p.y, 72 + 52 * k, { life: 0.55, vrot: 5, grow: 1.35, env: [0, 0.4], layer: 3 }); glow(p.x, p.y, 110, 'arcane', 0.18); ring(p.x, p.y, 36, 'arcane', 0.36); stars(p.x, p.y, 10, 'arcane', { r: 26, speed: 260 }); shake(k < 0.7 ? 3 : 6); });
    }
  };
  // ---------- heals and blessings: nothing to wait for, they rise under the number ----------
  const seen = new Map();
  function aura(key, pts) {
    const pic = AURA[key]; if (!pic || !ready(RO[pic])) return; const now = performance.now();
    for (const p of pts || []) {
      if (!p || !Number.isFinite(p.x)) continue; const id = `${pic}:${Math.round(p.x / 30)}`; if (now - (seen.get(id) || 0) < 700) continue; if (seen.size > 40) seen.clear(); seen.set(id, now);
      if (pic === 'sanctuary') { [[128, 0.9, 0.95, 0], [86, -1.3, 0.8, 2]].forEach(([w, v, alpha, layer]) => sprite(RO.sanctuary, p.x, p.y + 34, w, { life: 1.15, squash: 0.48, vrot: v, alpha, env: [0.15, 0.6], layer })); light(p.x, p.y, 300, 'heal', 1.1, 0.4); times(12, (i) => stars(p.x + rnd(-96, 96), p.y + 50, 1, i % 2 ? 'gold' : 'heal', { r: 4, speed: 150, angle: -Math.PI / 2, spread: 0.3 })); }
      else if (pic === 'soulEsma') { sprite(RO.soulEsma, p.x, p.y, 116, { life: 0.8, vrot: 3, env: [0.12, 0.5], layer: 3 }); stars(p.x, p.y, 10, 'arcane', { r: 40, speed: 140 }); }
      else { const o = sprite(RO.firstAid, p.x, p.y + 40, 80, { life: 0.95, env: [0.15, 0.55], layer: 3 }); run(0.9, (u) => { if (o) o.y = p.y + 40 - 44 * u; }); stars(p.x, p.y + 30, 10, 'heal', { r: 46, speed: 150, angle: -Math.PI / 2, spread: 0.6 }); }
    }
  }
  // ---------- an ultimate's film has torn open: the blow on the real board, and what hangs in the air for two seconds after it ----------
  function burst(kind, pts, stop) {
    const P = (pts || []).filter((p) => p && Number.isFinite(p.x)); if (!P.length) return; const c = mid(P), row = P.length > 1, w = row ? reach(P, 130, 190, 340) : 190, { pal, pic } = BURSTS[kind] || BURSTS.meteor; base.stageDim(0.5, 1.5, 0.02, 0.8);
    if (pic !== undefined && ready(RO.asura)) { sprite(pic, c.x, c.y, w, { life: 0.85, grow: 1.3, squash: row ? 0.66 : 1, env: [0, 0.4], layer: 3 }); if (kind === 'meteor') P.forEach((p) => sprite(RO.meteor, p.x, p.y, 120, { life: 0.4, env: [0, 0.3], layer: 2 })); if (kind === 'sonic') P.forEach((p, i) => after(0.05 + i * 0.03, () => sprite(RO.sonicBlow + WIPE, p.x, p.y, 120, { rot: 1.6, life: 0.45, env: [0, 0.4], layer: 3 }))); }
    glow(c.x, c.y, w * 1.5, pal, 0.22, { grow: 1.3 }); ring(c.x, c.y, row ? 90 : 54, pal, 0.4, { squash: row ? 0.6 : 0.9 }); P.forEach((p) => { chunks(p.x, p.y + 24, row ? 5 : 12, 'stone', { size: 11, speed: 460, up: 280 }); sparks(p.x, p.y, row ? 9 : 22, pal, { speed: 660, len: 16 }); }); if (kind !== 'frost') mark(P, kind === 'meteor' ? 'scorch' : 'crack', 100); if (kind === 'cross') P.forEach((p) => { sparks(p.x, p.y, 9, 'frost', { speed: 560, len: 14 }); ring(p.x, p.y, 46, 'frost', 0.4, { squash: 0.9 }); }); if (['asura', 'meteor', 'cross'].includes(kind)) fissure({ x: c.x, y: c.y + 34 }, 7, w * 1.1, 'fire', 0.5); if (kind === 'sonic') shake(12, -0.48, 0.25); else shake(16, Math.PI / 2, 0.6); camera(c, 1.3); if (stop) stop(75, 0.08);
    light(c.x, c.y, 1100, pal, 2, 0.26); let acc = 0; run(2, (u, dt) => { acc += dt * 26 * (1 - u); while (acc > 1) { acc -= 1; const x = c.x + rnd(-620, 620), y = c.y + rnd(-150, 260);
      if (kind === 'asura' || kind === 'ratio') add(K.star, x, y, { w: rnd(4, 9), pal, vy: rnd(-90, -40), vx: rnd(-20, 20), life: rnd(0.8, 1.4), add: 0.9, env: [0.2, 0.5] }); else if (kind === 'frost') add(K.ball, x, y - 200, { w: rnd(2, 5), pal, vy: rnd(40, 110), vx: rnd(-25, 25), life: rnd(1, 1.7), env: [0.2, 0.5], layer: 2 }); else if (kind === 'thorn' || kind === 'gale') add(K.ball, x, y, { w: rnd(2, 4.5), pal, vy: rnd(-90, -40), vx: rnd(-20, 20), life: rnd(0.9, 1.5), env: [0.2, 0.5], layer: 2 }); else if (kind === 'meteor' || kind === 'cross') add(K.ball, x, y - 220, { w: rnd(2, 4.5), pal, vy: rnd(90, 170), vx: rnd(-60, -10), life: rnd(0.9, 1.5), env: [0.15, 0.6], layer: 2 }); else smoke(x, y, rnd(26, 50), { pal: 'shadow', alpha: 0.32, vx: rnd(30, 90), vy: rnd(-30, -8), life: rnd(0.8, 1.4) }); } });
  }
  return { aura, burst, has: (kind) => !!T[kind], play: (kind, from, pts, o) => (T[kind] && ready(RO.asura) ? T[kind](from, pts, o) : null) };
}
