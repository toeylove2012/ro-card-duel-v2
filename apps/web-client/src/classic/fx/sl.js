// Sung Jinwoo's painted effects (assets/vfx/vfx_sl_atlas.webp, cells SL.* of gl.js, baked by tools/make_sl_sheet.py). Three doors:
//   play(kind)  a spell or weapon that deals damage: gather, contact, aftermath; the promise resolves AT contact (STRIKE in helpers.js)
//   aura(id)    a card without damage · blow(id)  what a soldier or a dagger leaves on the target it hits with its body
// Without the sheet every one still plays with the drawn particles.
import { K, SL } from './gl.js';
const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mid = (pts) => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length }), ang = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);

export function createShadow({ kit, add, run, after, times, safe, sfx, base, shake, camera, glow, light, smoke, sparks, stars, dust, chunks, fissure, blade, flame, arc, sprite, impact, iceBurst }) {
  const { rays, boltRing } = kit, cue = (n, o) => sfx('cue', n, { gap: 0.03, ...o }), ring = (x, y, w, pal, life, o = {}) => add(K.ring, x, y, { w: w * 0.4, grow: 2.7, q: 0.06, pal, life, add: 0.45, env: [0, 0.4], ...o });
  const reach = (pts, pad, lo, hi) => clamp(Math.max(...pts.map((p) => Math.abs(p.x - mid(pts).x))) + pad, lo, hi), wisp = (x, y, n, o = {}) => times(n, () => { flame(x + rnd(-34, 34), y + rnd(-10, 30), rnd(18, 34), { pal: Math.random() < 0.25 ? 'lightning' : 'shadow', vy: rnd(-260, -90), life: rnd(0.3, 0.6), layer: 3, ...o }); });
  const slash = (cell, p, w, rot, o = {}) => sprite(cell, p.x, p.y, w, { rot, life: 0.42, grow: 1.16, env: [0, 0.4], layer: 3, ...o }) || blade(p.x, p.y, w * 2, 'shadow', rot);
  // a soldier's column: it shoots up out of the ground and thins out. big: a Knight or a general, small: Infantry
  function rise(p, big = true) {
    const w = big ? 92 : 70, g = p.y + 78, q = sprite(big ? SL.arise : SL.shadow_infantry, p.x, g, w, { life: 0.85, env: [0, 0.62], layer: 3 }); run(0.2, (u) => { if (q) { const e = 1 - (1 - u) ** 3; q.w = w * (1.25 - 0.25 * e); q.h = w * 1.35 * Math.max(0.05, e); q.y = g - q.h * 0.96; } });
    ring(p.x, g - 6, big ? 170 : 120, 'shadow', 0.46, { squash: 0.4 }); light(p.x, p.y, big ? 420 : 300, 'shadow', 0.8, 0.5); run(0.42, () => wisp(p.x, g - 20, big ? 1.6 : 0.9)); fissure({ x: p.x, y: g - 8 }, big ? 6 : 4, big ? 120 : 80, 'arcane', 0.34); cue(big ? 'dark_surge' : 'dark_portal', { vol: big ? 0.8 : 0.5, gap: 0.12 });
  }
  const T = {
    // Vital Strike: he is gone; a star of steel where the target is weakest
    slVital(from, pts, { k }) {
      const p = pts[0], C = 0.2; cue('swish'); smoke(from.x, from.y, 46, { pal: 'shadow', alpha: 0.7 }); run(C, () => rays(p.x, p.y, 1, 60, 150, -1, 'lightning', 0.14));
      return safe(after(C, () => { cue('cut_snap'); const d = ang(from, p); sprite(SL.vital_strike, p.x, p.y, 138 * Math.max(0.9, k), { rot: rnd(-0.2, 0.2), life: 0.5, grow: 1.25, env: [0, 0.3], layer: 3 }); blade(p.x, p.y, 420, 'lightning', d - 0.7); glow(p.x, p.y, 120, 'lightning', 0.12); sparks(p.x, p.y, 20, 'lightning', { angle: d, spread: 0.9, speed: 780 }); sfx('impact', 'physical', 1.1); shake(8, d); camera(p, 0.9); }), C);
    },
    // Mutilate: one burst of crossing cuts for every hit of the volley, each from another side
    slMutilate(from, pts, { k }) { return safe(Promise.all(pts.map((p, i) => after(i * 0.05, () => { cue('cut_quick', { rate: rnd(0.95, 1.2), vol: 0.8 }); const r = rnd(0, TAU); slash(SL.mutilate, p, 104, r, { vrot: 5, life: 0.36 }); [0, 1].forEach((j) => blade(p.x, p.y, 260, j ? 'shadow' : 'lightning', r + j * 1.2, j * 0.03)); sparks(p.x, p.y, 10, 'arcane', { speed: 620 }); sfx('impact', 'physical', 0.7 * k); shake(3); }))), 0.1); },
    // Ruler's Authority: the hand closes, the air above the row sinks, everything is pressed into the floor and cannot move
    slRuler(from, pts) {
      const c = mid(pts), w = reach(pts, 130, 210, 420), C = 0.36; base.stageDim(0.5, C + 0.6, 0.12, 0.5); cue('dark_portal'); light(c.x, c.y, w * 2, 'shadow', C + 0.4, 0.5); const q = sprite(SL.rulers_authority, c.x, c.y - 130, w * 1.3, { life: C + 0.6, squash: 0.45, vrot: 2.4, env: [0.2, 0.7], layer: 3 });
      run(C, (u) => { const e = u * u * u; if (q) { q.y = c.y - 130 + 150 * e; q.w = q.h = w * (1.3 - 0.35 * e); } pts.forEach((p) => { if (Math.random() < 0.5) add(K.streak, p.x + rnd(-50, 50), p.y - 160 + 120 * u, { w: 26, h: 3, rot: Math.PI / 2, vy: 420, pal: 'arcane', life: 0.2, add: 0.6 }); }); });
      return safe(after(C, () => { cue('sub_drop'); sfx('impact', 'shadow', 1.3); ring(c.x, c.y + 30, w * 2.1, 'arcane', 0.5, { squash: 0.42 }); pts.forEach((p, i) => { fissure({ x: p.x, y: p.y + 50 }, 6, 120, 'arcane', 0.4); chunks(p.x, p.y + 40, 9, 'stone', { size: 9, up: 260 }); base.addDecal(p.x, p.y + 32, 'crack', 78); after(0.08 + i * 0.02, () => iceBurst(p, pts.length > 4 ? 0.6 : 0.7)); }); shake(14, Math.PI / 2); camera(c, 1); }), C);
    },
    // Tusk: the dragon of fire he sings runs through the whole row
    slTusk(from, pts) {
      const L = [...pts].sort((a, b) => a.x - b.x), D = 0.46, x0 = L[0].x - 260, x1 = L[L.length - 1].x + 240, y = mid(L).y - 4, last = L[L.length - 1].x, q = sprite(SL.tusk, x0, y, 150, { h: 150, life: D + 0.28, env: [0.08, 0.82], layer: 3 }); let was = x0, done; const hit = new Promise((r) => { done = r; }); cue('fire'); sfx('cast', 'fire'); base.stageDim(0.42, D + 0.3, 0.1, 0.4); if (q) { q.rot = Math.PI; q.h = -150; } // the painted head looks left: turned round
      run(D, (u) => { const x = x0 + (x1 - x0) * u; if (q) { q.x = x; q.y = y + Math.sin(u * 10) * 12; } times(4, () => flame(x - rnd(40, 170), y + rnd(-56, 60), rnd(26, 52), { vx: -90, life: rnd(0.25, 0.5) })); light(x, y, 300, 'fire', 0.08, 0.3); for (const p of L) if (was < p.x && x >= p.x) { impact(p, 'fire', 0.8); shake(5); } was = x; if (x >= last) done(); }).then(done);
      return safe(hit, D);
    },
    // Monarch's Domain without its film (reduced motion, or a copy): the seal turns under both rows, then everything rises
    slDomain(from, pts) {
      const c = { x: 800, y: 430 }, C = 0.5; base.stageDim(0.6, C + 1, 0.12, 0.5); cue('dark_surge'); sprite(SL.monarchs_domain, c.x, c.y, 430, { life: C + 1, squash: 0.46, vrot: 0.9, env: [0.2, 0.7], layer: 1 }); run(C, () => wisp(c.x + rnd(-420, 420), c.y + rnd(-60, 160), 2));
      return safe(after(C, () => burst(pts)), C);
    },
    // the venom that stays in the wound (after a blow of Kasaka's fang)
    slVenom(from, pts, { k }) { const p = pts[0]; cue('poison', { vol: 0.8 }); times(10, () => add(K.bubble, p.x + rnd(-26, 26), p.y + rnd(-10, 30), { w: rnd(4, 11), pal: 'poison', vy: rnd(-120, -30), life: rnd(0.4, 0.7), layer: 3 })); return safe(after(0.12, () => impact(p, 'poison', 0.6 * k)), 0.12); },
    // Kamish's Wrath: two crescents of a dragon's mana roll over the enemy side
    slWave(from, pts) {
      const c = mid(pts), d = ang(from, c), D = 0.22; cue('cut_wind'); cue('boom', { vol: 0.6 }); light(c.x, c.y, 700, 'red', 0.5, 0.45); [0, 1].forEach((j) => { const q = sprite(SL.kamish_wrath, from.x, from.y, 90, { rot: d + 0.75, life: D + 0.3, env: [0.05, 0.6], layer: 3, delay: j * 0.05 }); run(D, (u) => { if (q) { q.x = from.x + (c.x - from.x) * u + (j ? 70 : -70); q.y = from.y + (c.y - from.y) * u; q.w = q.h = 90 + 190 * u; } }, j * 0.05); });
      return safe(after(D, () => { pts.forEach((p, i) => after(i * 0.015, () => { blade(p.x, p.y, 220, i % 2 ? 'red' : 'shadow', -0.6); glow(p.x, p.y, 90, 'red', 0.16); sparks(p.x, p.y, 10, 'red', { angle: d, spread: 1, speed: 620 }); boltRing(p.x, p.y, 34, 'red', 1); })); sfx('impact', 'physical', 1); shake(8, d); }), D);
    }
  };
  // the army answers: columns out of the ground under every enemy, one ring over the whole board
  function burst(pts) { const c = pts.length ? mid(pts) : { x: 800, y: 300 }; cue('sub_drop'); cue('quake', { vol: 0.8 }); sfx('impact', 'shadow', 1.4); ring(c.x, c.y + 20, 900, 'shadow', 0.6, { squash: 0.45 }); pts.forEach((p, i) => after(i * 0.02, () => { rise(p, true); sparks(p.x, p.y, 14, 'arcane', { speed: 640 }); base.addDecal(p.x, p.y + 32, 'crack', 78); })); shake(16); camera(c, 1.3); }
  const A = {
    sl_daily_quest(p) { cue('sparkle'); sprite(SL.daily_quest, p.x, p.y, 118, { life: 1, grow: 1.12, env: [0.12, 0.6], layer: 3 }); [0, 0.16].forEach((t) => ring(p.x, p.y, 200, 'ice', 0.5, { delay: t })); stars(p.x, p.y, 12, 'ice', { angle: -Math.PI / 2, spread: 1.6, r: 60, speed: 180 }); },
    sl_stealth(p) { cue('dark_surge', { rate: 1.2 }); sprite(SL.stealth, p.x, p.y, 128, { life: 0.8, grow: 1.35, env: [0.06, 0.4], layer: 3 }); times(8, () => smoke(p.x + rnd(-40, 40), p.y + rnd(-40, 40), 40, { pal: 'smoke', alpha: 0.8, layer: 3, life: 0.8 })); light(800, 450, 1500, 'red', 0.5, 0.35); boltRing(p.x, p.y, 60, 'red', 4); },
    sl_shadow_exchange(p) { cue('portal'); sprite(SL.shadow_exchange, p.x, p.y, 124, { life: 0.95, vrot: -8, env: [0.12, 0.55], layer: 3 }); run(0.5, () => { rays(p.x, p.y, 1, 90, 190, -1, 'shadow', 0.22); wisp(p.x, p.y, 0.6); }); boltRing(p.x, p.y, 56, 'arcane', 3); },
    sl_iron(p) { cue('armor_hit', { vol: 0.8 }); sprite(SL.iron, p.x, p.y, 108, { life: 0.5, grow: 1.22, env: [0, 0.35], layer: 3 }); ring(p.x, p.y, 170, 'lightning', 0.34); },
    sl_beru(p) { cue('claw', { rate: 0.75 }); sprite(SL.beru, p.x, p.y, 116, { life: 0.6, grow: 1.2, env: [0, 0.4], layer: 3 }); wisp(p.x, p.y + 30, 8); ring(p.x, p.y, 190, 'arcane', 0.4); }
  };
  const aura = (id, pts) => { if (!A[id]) return false; pts.filter(Boolean).forEach(A[id]); return true; };
  // body blows with a picture of their own: [cell, width, turned with the blow?, colour, shake]
  const BLOW = { sl_kasaka_fang: ['kasaka_fang', 118, 'shadow', 3], sl_knight_killer: ['knight_killer', 122, 'red', 4], sl_kamish_wrath: ['kamish_wrath', 132, 'red', 6], sl_tank: ['tank', 116, 'ice', 6], tok_sl_ice_bear: ['tank', 88, 'ice', 3], sl_iron: ['iron', 108, 'lightning', 6], sl_igris: ['igris', 142, 'red', 6], sl_kaisel: ['kaisel', 132, 'arcane', 6], sl_beru: ['beru', 122, 'arcane', 6], sl_bellion: ['bellion', 146, 'shadow', 7] };
  function blow(id, p, from, k = 1) {
    const b = BLOW[String(id).replace(/_forged$/, '')]; if (!b) return false; const [cell, w, pal, sh] = b, d = from ? ang(from, p) : -Math.PI / 2, s = from && from.x > p.x ? -1 : 1; sfx('blow', k); light(p.x, p.y, 340 * k, pal, 0.35, 0.45); glow(p.x, p.y, 90 * k, pal, 0.14);
    const q = sprite(SL[cell], p.x, p.y, w * k, { rot: cell === 'kaisel' || cell === 'iron' ? 0 : s < 0 ? Math.PI * 0.5 : 0, vrot: cell === 'kaisel' ? 3 : 0, life: 0.5, grow: 1.2, env: [0, 0.35], layer: 3 }); if (!q) blade(p.x, p.y, 200 * k, pal, -0.6);
    if (cell === 'bellion') cue('chain', { vol: 0.7 }); if (cell === 'kasaka_fang') times(6, () => add(K.bubble, p.x + rnd(-24, 24), p.y + rnd(-20, 24), { w: rnd(4, 9), pal: 'poison', vy: -70, life: 0.5, layer: 3 })); if (cell === 'tank') sparks(p.x, p.y, 10, 'ice', { speed: 460 }); if (cell === 'beru' || cell === 'kaisel') boltRing(p.x, p.y, 44, 'arcane', 3);
    sparks(p.x, p.y, 14 * k, pal, { angle: d, spread: 1.1, speed: 620 }); if (sh > 4) { dust(p.x, p.y + 30, 7, 40, 220); shake(sh * k, d); } return true;
  }
  return { play: (kind, from, pts, o) => (T[kind] ? T[kind](from, pts, o) : null), kinds: Object.keys(T), aura, auras: Object.keys(A), blow, blows: Object.keys(BLOW), rise, burst };
}
