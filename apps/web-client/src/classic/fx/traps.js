// What a Secret Trap looks like where it is sprung (classic/stage/trap.js says when). A new trap needs a line in BLOW; without one it bursts plainly.
import { K } from './gl.js';
const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);
export function createTraps({ add, after, times, sfx, cue, shake, glow, light, ring, rune, smoke, sparks, stars, dust, chunks, crystals, fissure, flame, slash, blade }) {
  // a charge going off under the feet: k = how big
  const blast = (p, k) => {
    const y = p.y + 44; cue('burst', { vol: 1 }); cue('boom', { vol: 0.75 * k, rate: 1.15 - k * 0.2 }); shake(7 + k * 7); light(p.x, y, 620 * k, 'fire', 0.5, 0.7); glow(p.x, y, 170 * k, 'fire', 0.2);
    fissure({ x: p.x, y }, 7, 150 * k, 'fire', 0.5); ring(p.x, y, 330 * k, 'fire', 0.34, { squash: 0.55 }); times(14 * k, () => flame(p.x + rnd(-46, 46) * k, y + rnd(-14, 14), rnd(26, 52) * k, { vy: -rnd(120, 330) * k, vx: rnd(-120, 120) * k }));
    chunks(p.x, y, 15 * k, 'stone', { size: 11, speed: 420 * k, up: 330 * k }); dust(p.x, y, 12, 60 * k, 250 * k); after(0.12, () => times(6 * k, () => smoke(p.x + rnd(-60, 60), y - rnd(10, 60), rnd(60, 100) * k, { vy: -60 })));
  };
  const BLOW = {
    ar_landmine: (p) => blast(p, 0.85), ar_blast_m: (p) => blast(p, 1.25), gs_mine_tr: (p) => blast(p, 0.65),
    ar_claymore: (p, pts) => { // steel balls fan out over the whole row
      blast(p, 0.6); for (const q of pts.length ? pts : [p]) { const a = Math.atan2(q.y - p.y, q.x - p.x) || Math.PI / 2, l = Math.hypot(q.x - p.x, q.y - p.y) || 60; times(9, () => { const b = a + rnd(-0.2, 0.2), v = l / 0.16; add(K.streak, p.x, p.y + 20, { w: rnd(22, 40), h: 3.4, vx: Math.cos(b) * v, vy: Math.sin(b) * v, face: true, pal: 'bullet', life: 0.18, add: 0.4 }); }); after(0.15, () => { sparks(q.x, q.y, 14, 'bullet', { speed: 360 }); glow(q.x, q.y, 80, 'bullet', 0.14); }); }
    },
    ar_sandman: (p) => { // sand rises, winds round it and hardens
      sfx('cast', 'wind'); cue('windblade', { vol: 0.6, rate: 0.7 }); light(p.x, p.y, 420, 'dust', 0.6, 0.5); dust(p.x, p.y + 40, 16, 70, 150);
      times(46, (i, n) => { const a = (i / n) * TAU * 3, r = 96 - (i / n) * 46; after((i / n) * 0.34, () => add(K.smoke, p.x + Math.cos(a) * r, p.y + 56 - (i / n) * 120 + Math.sin(a) * r * 0.35, { w: rnd(26, 46), pal: 'dust', life: rnd(0.35, 0.6), vx: -Math.sin(a) * 190, vy: -90, alpha: 0.85, env: [0.1, 0.4], rot: a, layer: i % 2 ? 0 : 3 })); });
      after(0.3, () => { crystals(p.x, p.y, 14, 'dust', { speed: 240 }); ring(p.x, p.y, 230, 'dust', 0.3); });
    },
    jjk_simple_domain: (p, pts, from) => { // the blossom opens round the one who is guarded, then cuts back
      cue('glitter', { vol: 0.8 }); rune(p.x, p.y + 30, 190, 'blood', 0.7); light(p.x, p.y, 460, 'blood', 0.6, 0.5);
      times(34, (i, n) => { const a = (i / n) * TAU, v = rnd(110, 260); add(K.leaf, p.x + Math.cos(a) * 34, p.y + Math.sin(a) * 34, { w: rnd(9, 17), vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8 - 40, rot: rnd(0, TAU), vrot: rnd(-7, 7), pal: 'blood', life: rnd(0.55, 1), drag: 0.94, env: [0.05, 0.6] }); });
      after(0.16, () => { cue('cut_quick'); const q = from || pts[0] || p; blade(q.x, q.y, 230, 'blood', -0.7); blade(q.x, q.y, 170, 'blood', 0.7, 0.04); sparks(q.x, q.y, 16, 'blood', { speed: 380 }); });
    }
  };
  const plain = (p) => { cue('burst'); shake(8); glow(p.x, p.y, 150, 'arcane', 0.2); ring(p.x, p.y, 280, 'arcane', 0.34); sparks(p.x, p.y, 24, 'arcane'); dust(p.x, p.y + 40, 9, 54, 210); };
  return {
    // "click": a mark lights up under the feet. Yours is gold, the enemy's red.
    trapSet: (p, mine) => { const pal = mine ? 'gold' : 'blood'; rune(p.x, p.y + 42, 150, pal, 1.1, { vrot: 1.4 }); ring(p.x, p.y + 42, 260, pal, 0.4, { squash: 0.55 }); glow(p.x, p.y + 42, 90, pal, 0.22); stars(p.x, p.y + 42, 10, pal, { speed: 140 }); },
    trapBlow: (id, p, pts = [], from = null) => (BLOW[id] || plain)(p, pts, from), trapKnown: (id) => !!BLOW[id]
  };
}
