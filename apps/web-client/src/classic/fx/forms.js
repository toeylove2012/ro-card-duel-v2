// Spells whose thing is THERE before it is let go: it takes shape at the caster's Hero while the player is still aiming (that time costs
// nothing), hangs there for as long as it takes, draws back a little, sets off slowly and arrives fast. stage/cast.js says when.
// Two kinds. FORM: spells whose own flight is written here; make(p, h) builds the thing and returns { go(target, k): Promise at contact }.
// THING: what everybody else holds, by the way the card strikes (STRIKE in helpers.js): it draws back, bursts, and the strike takes over.
const STYLE = { fire: ['ball', 'fire'], ice: ['spikes', 'frost', 2], lightning: ['ball', 'lightning'], shadow: ['ball', 'shadow'], poison: ['ball', 'poison'], holy: ['star', 'holy'], heal: ['star', 'heal'], arcane: ['star', 'arcane'], wind: ['moon', 'wind'], arrow: ['fan', MV.arrow, 1, 92], bullet: ['rounds', 'bullet', 3], physical: ['star', 'gold'] };
// [layout, picture or colour, how many, width, turns per second]
export const THING = {
  mvKunai: ['fan', MV.kunai, 1, 88], mvVenomKnife: ['fan', MV.vknife, 2, 80], mvArrow: ['fan', MV.arrow, 3, 88], mvFocus: ['fan', MV.arrow, 1, 124], mvFeatherShot: ['fan', MV.feather, 3, 64], mvSpears: ['fan', MV.spear, 3, 112], mvLex: ['fan', MV.holysword, 1, 116],
  mvTrack: ['one', MV.scope, 1, 92, 0.25], mvCart: ['one', MV.cart, 1, 104], mvTatami: ['one', MV.tatami, 1, 92], mvTrap: ['one', MV.jaw, 1, 96], mvSound: ['one', MV.note, 1, 72], mvDisarm: ['rounds', 'bullet', 1], mvHeat: ['rounds', 'fire', 4], mvSkyBolt: ['ball', 'lightning'], mvWater: ['ball', 'ice'], mvBlossom: ['ball', 'fire'], mvMist: ['one', RO.stripShadow, 1, 96, -0.6],
  mvSolar: ['one', RO.magnumBreak, 1, 92, 0.3], mvLoop: ['one', RO.soulEsma, 1, 112, -0.7], roMeteor: ['ball', 'fire'], roMagnumBreak: ['ball', 'fire'], roAsura: ['one', RO.asura, 1, 112], roSonicBlow: ['one', RO.sonicBlow, 1, 92, 0.4], roSonicRush: ['one', RO.sonicBlow, 1, 92, 0.4], roStripShadow: ['one', RO.stripShadow, 1, 96, 0.8], roGrandCross: ['one', RO.grandCross, 1, 112, 0.12], roDiamondDust: ['one', RO.diamondDust, 1, 108, 0.9],
  roMammonite: ['one', RO.mammonite, 1, 100, 0.3], roAcidBomb: ['ball', 'poison'], roDesperado: ['rounds', 'bullet', 5], roHuumaShuriken: ['one', RO.huumaShuriken, 1, 104, 1.6], roSoulEsma: ['one', RO.soulEsma, 1, 100, 0.8], shuriken: ['wheels', 'physical', 3], crystal: ['spikes', 'frost', 3], slash: ['moon', 'wind'],
  jjkBlue: ['one', SPR.blue, 1, 92, 0.6], jjkRed: ['one', SPR.red, 1, 92, -0.6], purple: ['one', SPR.purple, 1, 124, 0.8], blackFlash: ['one', SPR.blackFlash, 1, 96], dismantle: ['one', SPR.dismantle, 1, 96], cleaveWeb: ['one', SPR.cleave, 1, 96], fuga: ['one', SPR.fuga, 1, 116], worldSlash: ['one', SPR.worldSlash, 1, 120], shrineCuts: ['one', SPR.dismantle, 1, 120],
  slVital: ['one', SL.vital_strike, 1, 92], slMutilate: ['one', SL.mutilate, 1, 96], slRuler: ['one', SL.rulers_authority, 1, 104, 0.3], slWave: ['one', SL.kamish_wrath, 1, 96], slDomain: ['one', SL.monarchs_domain, 1, 116, 0.2], slVenom: ['one', SL.kasaka_fang, 1, 92], slTusk: ['one', SL.tusk, 1, 104]
};
import { K, MV, RO, SPR, SL } from './gl.js';
const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), out3 = (u) => 1 - (1 - u) ** 3;
export function createForms({ add, run, after, safe, sfx, base, shake, camera, glow, light, sparks, stars, crystals, smoke, flame, arc, sprite, impact, iceBurst, ok }) {
  // a particle that stays at one point of its life until it is let go
  const keep = (q, h, at = 0.4) => { if (q) q.follow = () => { if (!h.off) q.t = q.life * at; }; return q; };
  const loop = (h, fn) => { const T = 0.5; let t0 = 0; (function again() { if (h.off || h.gone) return; run(T, (u) => { if (!h.off && !h.gone) fn(t0 + u * T); }).then(() => { t0 += T; again(); }); })(); };

  // The board is a table seen from above, so what falls out of the sky is announced by its shadow: a faint dot that grows, darkens and slides
  // in under the thing until the two meet at contact.
  const shade = (x, y, w, T, linger = 0.12) => { const q = add(K.glow, x, y, { w: 6, h: 4, pal: 'shade', life: T + linger, add: 0, alpha: 0, layer: 0, env: [0, 0.999] }); if (!q) return; run(T, (u) => { const e = u * u * 0.65 + u * 0.35, d = (1 - e) * 46; q.x = x + d; q.y = y + d * 0.7; q.w = w * (0.2 + 0.8 * e); q.h = q.w * 0.64; q.alpha = 0.45 + 0.55 * e; }).then(() => run(linger, (u) => { q.alpha = 0.95 * (1 - u); })); };
  // what is held when the spell has no flight of its own; go = draw back and burst (the strike takes over), toss = it flies there itself (Heals, buffs)
  function hold(p, h, d) {
    const [how, what, n = 1, w = 90, turn = 0] = (d.strike && THING[d.strike[1]]) || STYLE[d.style] || STYLE.arcane, pal = (d.strike && d.strike[2]) || (typeof what === 'string' ? what : d.style) || 'arcane', S = [], c = { x: p.x, y: p.y - 38 }, st = { g: 0 }; sfx('cast', d.style);
    const put = (k, w0, h0, o = {}) => { const q = keep(add(k, c.x, c.y, { w: 2, h: 2, pal: what, life: 1, layer: 3, ...o.q }), h); if (q) S.push({ w: w0, h: h0, dx: 0, dy: 0, r: 0, ...o, q }); return q; }, mid = (i) => i - (n - 1) / 2, pic = (i, o) => { const q = keep(sprite(what, c.x, c.y, 2, { life: 1, layer: 3, env: null }), h); if (q) S.push({ q, w, h: w, dx: 0, dy: 0, r: 0, ...o }); return q; };
    put(K.glow, 88, 88, { q: { pal, add: 1, alpha: 0.2, layer: 2 } }); put(K.glow, 210, 130, { q: { pal, add: 1, alpha: 0.16, layer: 0 } });
    if (how === 'fan') { let any = false; for (let i = 0; i < n; i++) any = pic(i, { dx: mid(i) * 46, dy: Math.abs(mid(i)) * 16 - 26, r: -Math.PI / 2 + mid(i) * 0.3 }) || any; if (!any) put(K.star, 60, 60, { q: { pal, add: 0.8 } }); }
    else if (how === 'one') { if (!pic(0, { spin: turn * TAU })) put(K.ball, 32, 32, { q: { pal } }); }
    else if (how === 'spikes') for (let i = 0; i < n; i++) put(K.ice, 17 - Math.abs(mid(i)) * 3, 58 - Math.abs(mid(i)) * 12, { dx: mid(i) * 50, dy: Math.abs(mid(i)) * 18 - 24, r: mid(i) * 0.32, q: { pal } });
    else if (how === 'rounds') for (let i = 0; i < n; i++) put(K.streak, 46, 9, { dx: mid(i) * 24, dy: Math.abs(mid(i)) * 6 - 20, r: -Math.PI / 2 + mid(i) * 0.1, q: { add: 0.35 } });
    else if (how === 'wheels') for (let i = 0; i < n; i++) put(K.shuriken, 40, 40, { dx: mid(i) * 54, dy: Math.abs(mid(i)) * 16 - 20, spin: 14, q: { pal } });
    else if (how === 'moon') put(K.moon, 46, 46, { spin: 9, q: { pal } });
    else if (how === 'star') { put(K.star, 70, 70, { spin: 1.6, q: { pal, add: 0.5 } }); put(K.ring, 44, 44, { q: { pal, q: 0.08, add: 0.6 } }); }
    else put(K.ball, 31, 31, { spin: 4, q: {} });
    const lay = (t, x = 0, y = 0, k = 1) => S.forEach((o, i) => { o.q.x = c.x + x + o.dx * k + Math.sin(t * 2.1 + i * 2) * 2.5; o.q.y = c.y + y + o.dy * k + Math.sin(t * 2.9 + i * 1.9) * 5; o.q.w = o.w * st.g * k; o.q.h = o.h * st.g * k; o.q.rot = o.r + (o.spin || 0) * t; });
    let T = 0; run(0.34, (u) => { st.g = out3(u) * (1 + 0.14 * Math.sin(u * Math.PI)); });
    const fire = pal === 'fire' || pal === 'red', sting = () => { const a = rnd(0, TAU), r = rnd(70, 120); add(K.streak, c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, { w: 17, h: 2.4, vx: -Math.cos(a) * r * 4, vy: -Math.sin(a) * r * 4, face: true, pal, life: 0.2, add: 0.4, env: [0.35, 0.8] }); };
    loop(h, (t) => { T = t; if (!h.back) lay(t); if (Math.random() < 0.3) sting(); if (how === 'ball' && fire && Math.random() < 0.7) flame(c.x + rnd(-15, 15), c.y + rnd(-12, 12), rnd(24, 40), { vy: rnd(-130, -50), life: rnd(0.2, 0.4) }); if (how === 'ball' && pal === 'lightning' && Math.random() < 0.4) { const a = rnd(0, TAU); arc({ x: c.x + Math.cos(a) * 62, y: c.y + Math.sin(a) * 62 }, c, { w: 7, jag: 13, segs: 5, forks: 0, life: 0.08 }); } if (how === 'ball' && pal === 'poison' && Math.random() < 0.3) add(K.bubble, c.x + rnd(-30, 30), c.y + rnd(-10, 20), { w: rnd(4, 9), pal, vy: -70, life: 0.5, layer: 3 }); });
    const draw = (b) => { h.back = true; const l = Math.hypot(b.x - c.x, b.y - c.y) || 1, ux = (b.x - c.x) / l, uy = (b.y - c.y) / l; return [run(0.13, (u) => lay(T, -ux * 24 * out3(u), -uy * 24 * out3(u), 1 + 0.12 * u)), ux, uy]; };
    return { bits: S.map((o) => o.q), go(b) { const [q, ux, uy] = draw(b); return safe(q.then(() => { glow(c.x, c.y, 120, pal, 0.14); sparks(c.x, c.y, 9, pal, { angle: Math.atan2(uy, ux), spread: 1.2, speed: 460 }); return run(0.06, (u) => lay(T, ux * (60 * u - 24), uy * (60 * u - 24), 1.12 - 0.5 * u)); }).then(() => h.end(0)), 0.2); },
      toss(b) { const [q, ux, uy] = draw(b), D = 0.3; return safe(q.then(() => { sfx('throw', d.style); return run(D, (u) => { const e = u ** 1.9, x = -ux * 24 + (b.x - c.x + ux * 24) * e, y = -uy * 24 + (b.y - c.y + uy * 24) * e; lay(T, x, y, 1.12 - 0.4 * e); add(K.glow, c.x + x, c.y + y, { w: 34, pal, life: 0.24, add: 0.8, alpha: 0.6, grow: 0.4 }); }); }).then(() => { h.end(0); glow(b.x, b.y, 110, pal, 0.2); stars(b.x, b.y, 8, pal, { r: 34, speed: 170 }); }), 0.13 + D); } };
  }
  // the rain of Arrow Storm, lighter for the smaller ones: N arrows, `need` seconds to take shape
  const rain = (N, need, dim, more) => ({ need, make: (p, h) => volley(p, h, N, need, dim, more) });
  const FORM = {
    ar_arr_strm: rain(11, 0.95, 0.58, 12), sig_severe_rainstorm: rain(9, 0.75, 0.5, 9), ar_arr_show: rain(7, 0.6, 0, 6),
    // Cold Bolt: three spears of ice grow beside the Hero, point up, wait; then they rise over the target, turn and fall
    mg_cold_bolt: { need: 0.42, make(p, h) {
      sfx('cast', 'ice'); const S = [[0, -96, 1, 0], [-66, -62, 0.78, -0.34], [66, -62, 0.78, 0.34]].map(([dx, dy, s, r], i) => ({ s, r, x: p.x + dx, y: p.y + dy, i, q: keep(add(K.ice, p.x + dx, p.y + dy + 30, { w: 2, h: 4, rot: r, pal: 'frost', life: 1, layer: 3 }), h) }));
      S.forEach((o) => after(o.i * 0.07, () => { sfx('cue', 'ice', { vol: 0.35, rate: 1.5 + o.i * 0.14, gap: 0 }); run(0.34, (u) => { if (!o.q) return; const e = out3(u) * (1 + 0.12 * Math.sin(u * Math.PI)); o.q.w = 18 * o.s * e; o.q.h = 62 * o.s * e; o.q.y = o.y + 30 * (1 - e); }); }));
      loop(h, (t) => { S.forEach((o) => { if (o.q && t > 0.5 && !h.back) { o.q.x = o.x + Math.sin(t * 2.2 + o.i * 2) * 3; o.q.y = o.y + Math.sin(t * 3 + o.i * 2.1) * 6; } }); if (Math.random() < 0.35) { const o = S[(Math.random() * 3) | 0], a = rnd(0, TAU), r = rnd(46, 80); add(K.shard, o.x + Math.cos(a) * r, o.y + Math.sin(a) * r, { w: 3.4, h: 9, rot: a + Math.PI / 2, vx: -Math.cos(a) * r * 3.6, vy: -Math.sin(a) * r * 3.6, pal: 'ice', life: 0.25, layer: 2, env: [0.3, 0.85] }); } if (Math.random() < 0.12) smoke(p.x + rnd(-80, 80), p.y - 30, 26, { pal: 'ice', alpha: 0.35, life: 0.6, vy: -24 }); });
      return { bits: S.map((o) => o.q), go(b, k) {
        const BACK = 0.12, RISE = 0.27, HANG = 0.08, DROP = 0.2, Y = Math.max(80, b.y - 215); h.back = true;
        const from = S.map((o) => ({ x: o.q ? o.q.x : o.x, y: o.q ? o.q.y : o.y }));
        add(K.sigil, b.x, Y - 46, { w: 112, pal: 'ice', life: BACK + RISE + HANG + DROP + 0.15, q: 6, add: 0.35, squash: 0.34, vrot: 2, env: [0.3, 0.75], layer: 2 }); light(b.x, Y, 300, 'ice', BACK + RISE + HANG + DROP, 0.45);
        after(BACK + RISE * 0.55, () => shade(b.x, b.y + 34, 230, RISE * 0.45 + HANG + DROP));
        const each = S.map((o, i) => { const q = o.q, f = from[i], top = { x: b.x + (o.i === 0 ? 0 : o.i === 1 ? -58 : 58), y: Y }, end = { x: b.x + (o.i === 0 ? 0 : o.i === 1 ? -26 : 26), y: b.y - 34 * o.s };
          return run(BACK, (u) => { if (q) q.y = f.y + 20 * out3(u); })
            .then(() => { if (!i) sfx('throw', 'ice'); return run(RISE, (u) => { const e = u * u * (3 - 2 * u), bend = Math.sin(e * Math.PI) * (i === 1 ? -70 : i === 2 ? 70 : 24); if (!q) return; const x = f.x + (top.x - f.x) * e + bend, y = f.y + 20 + (top.y - 46 - f.y - 20) * e; q.rot = o.r + (Math.PI - o.r) * Math.max(0, (e - 0.55) / 0.45); q.x = x; q.y = y; add(K.streak, x, y + 34, { w: 34, h: 4, rot: Math.PI / 2, pal: 'ice', life: 0.18, add: 0.6, alpha: 0.6 }); }); })
            .then(() => run(HANG, (u) => { if (q) q.y = top.y - 46 - 10 * u; }))
            .then(() => run(DROP, (u) => { const e = u ** 2.4; if (!q) return; q.x = top.x + (end.x - top.x) * e; q.y = top.y - 56 + (end.y - top.y + 56) * e; const near = 1 + 0.55 * Math.sin(Math.min(1, u * 1.15) * Math.PI) * (1 - u * 0.5); q.w = 18 * o.s * near; q.h = 62 * o.s * near * (1.1 + 0.25 * u); add(K.streak, q.x, q.y - 56, { w: 44 * u + 6, h: 5, rot: Math.PI / 2, pal: 'ice', life: 0.16, add: 0.6, alpha: 0.6 }); }))
            .then(() => { if (i) crystals(end.x, b.y + 6, 6, 'frost', { speed: 280 }); }); });
        return safe(Promise.all(each).then(() => { h.end(0.34); sfx('impact', 'ice', k); iceBurst(b, 0.86 * Math.max(0.9, k)); shake(5); }), 0.7);
      } };
    } },
    // Jupitel Thunder: a ball of lightning gathers in front of the Hero, crackling; it flies slowly at first and goes off in a chain of shocks
    mg_jupitel: { need: 0.45, make(p, h) {
      sfx('cast', 'lightning'); const c = { x: p.x, y: p.y - 34 }, o = { life: 1, layer: 3 }, core = keep(add(K.ball, c.x, c.y, { ...o, w: 3, pal: 'lightning' }), h), halo = keep(add(K.glow, c.x, c.y, { ...o, w: 10, pal: 'lightning', add: 1, alpha: 0.8, layer: 2 }), h), lamp = keep(add(K.glow, c.x, c.y, { ...o, w: 20, h: 14, pal: 'lightning', add: 1, alpha: 0.4, layer: 0 }), h), R = { r: 0 };
      const put = (x, y, r) => { c.x = x; c.y = y; R.r = r; for (const [q, w, hh] of [[core, 1, 1], [halo, 2.5, 2.5], [lamp, 7, 4.6]]) if (q) { q.x = x; q.y = y; q.w = r * w; q.h = r * hh; } }, crack = (n) => { for (let i = 0; i < n; i++) { const a = rnd(0, TAU), b = a + rnd(0.7, 2.2), r = R.r * rnd(1.05, 1.7); arc({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r }, { x: c.x + Math.cos(b) * r, y: c.y + Math.sin(b) * r }, { w: 7, jag: 12, segs: 5, forks: 0, life: 0.08 }); } };
      run(0.42, (u) => { put(c.x, c.y, 36 * out3(u) * (1 + 0.16 * Math.sin(u * Math.PI))); if (Math.random() < 0.7) { const a = rnd(0, TAU), r = rnd(80, 130); arc({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r }, c, { w: 7, jag: 16, segs: 6, forks: 0, life: 0.07 }); } });
      loop(h, (t) => { if (t > 0.45 && !h.back) put(p.x, p.y - 34 + Math.sin(t * 3) * 5, 36 + Math.sin(t * 17) * 2.4); if (Math.random() < 0.55) crack(1); if (Math.random() < 0.05) sfx('cue', 'shock', { vol: 0.16, rate: 1.5, gap: 0.3 }); });
      return { bits: [core, halo, lamp], go(b, k) {
        const BACK = 0.15, D = 0.38; h.back = true; const s = { ...c };
        return safe(run(BACK, (u) => { put(s.x, s.y + 26 * out3(u), 36 + 8 * u); crack(1); }).then(() => { sfx('throw', 'lightning'); const a = { ...c }, len = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
          return run(D, (u) => { const e = u ** 2.1, sw = Math.sin(e * Math.PI) * 26, x = a.x + (b.x - a.x) * e + nx * sw, y = a.y + (b.y - a.y) * e + ny * sw, px = c.x, py = c.y; put(x, y, 44); crack(2); arc({ x, y }, { x: px - (x - px) * 1.6, y: py - (y - py) * 1.6 }, { w: 11, jag: 20, segs: 6, forks: 1, life: 0.12 }); glow(x, y, 46, 'lightning', 0.2); }); }).then(() => {
          h.end(0); impact(b, 'lightning', 1.25 * Math.max(0.9, k)); shake(8); camera(b, 0.8); for (let i = 0; i < 4; i++) after(0.05 + i * 0.075, () => { const a = rnd(0, TAU); arc({ x: b.x + Math.cos(a) * 110, y: b.y + Math.sin(a) * 100 }, { x: b.x - Math.cos(a) * 60, y: b.y - Math.sin(a) * 60 }, { w: 15, jag: 26, segs: 7, forks: 2, life: 0.11 }); sparks(b.x, b.y, 7, 'lightning', { speed: 520 }); sfx('cue', 'shock', { vol: 0.45, rate: 1.1 + i * 0.08, gap: 0 }); });
        }), BACK + D);
      } };
    } },
  };
  // Arrow Storm: the board goes dark, eleven arrows light up one by one over the Hero; all of them go up at once; silence. The light comes back,
  // small shadows grow on the table, and every arrow lands in its own
  function volley(p, h, N, need, dim, more) {
      const HOLD = need - 0.25, still = need - 0.2; if (dim) base.stageDim(dim, HOLD, 0.25, 0.4); sfx('cast', 'arrow'); light(p.x, p.y - 90, 520, 'wind', 1.6, 0.45);
      const S = Array.from({ length: N }, (_, i) => { const u = i / (N - 1), a = Math.PI * (1.08 - 1.16 * u) , x = p.x + Math.cos(a) * 250, y = p.y - 50 - Math.sin(a) * 118, o = { x, y, i, r: -Math.PI / 2 + (u - 0.5) * 0.62 }; o.late = (Math.abs(i - (N - 1) / 2) / ((N - 1) / 2)) * Math.max(0.16, need - 0.575); return o; });
      S.forEach((o) => after(o.late + 0.06, () => { if (h.off) return; o.q = keep(sprite(MV.arrow, o.x, o.y + 26, 54, { life: 1, layer: 3, rot: o.r, env: null }) || add(K.streak, o.x, o.y, { w: 44, h: 6, rot: o.r, pal: 'wind', life: 1, layer: 3, add: 0.4 }), h); o.g = keep(add(K.glow, o.x, o.y, { w: 60, h: 24, rot: o.r, pal: 'wind', life: 1, add: 1, alpha: 0.5, layer: 2 }), h); bits.push(o.q, o.g); sfx('cue', 'ping', { vol: 0.3, rate: 1.35 - o.late, gap: 0 }); stars(o.x, o.y, 4, 'wind', { speed: 90 }); run(0.2, (u) => { const y = o.y + 26 * (1 - out3(u)); if (o.q) o.q.y = y; if (o.g) o.g.y = y; }); }));
      const bits = []; loop(h, (t) => { if (h.back || t < still) return; const sh = Math.min(1, (t - still) * 3) * 1.7; S.forEach((o) => { const x = o.x + rnd(-sh, sh), y = o.y + 6 * Math.min(1, (t - still) * 2) + rnd(-sh, sh); for (const q of [o.q, o.g]) if (q) { q.x = x; q.y = y; } }); });
      // one arrow comes down on p: large while it is still near the eye, true to size on the table, where it stays stuck for a moment
      const FALL = 0.4, fall = (x, y, big) => { const w = big ? 60 : 46, tilt = rnd(-0.16, 0.16), rot = Math.PI / 2 + 0.3 + tilt, L = 640; shade(x + 6, y + 6, big ? 120 : 72, FALL, big ? 0.7 : 0.9);
        const q = sprite(MV.arrow, x, -200, w, { life: FALL + (big ? 0.75 : 0.95), rot, layer: 3, env: [0, 0.8] }) || add(K.streak, x, -200, { w: 48, h: 6, rot, pal: 'wind', life: FALL + 0.5, layer: 3 }), at = (e) => [x - Math.cos(rot) * (L * (1 - e) + w * 0.42), y - Math.sin(rot) * (L * (1 - e) + w * 0.42)];
        return run(FALL, (u) => { const e = Math.max(0, (u - 0.36) / 0.64) ** 1.5, [px, py] = at(e); if (q) { q.x = px; q.y = py; q.w = w * (1 + 1.3 * (1 - e)); q.alpha = Math.min(1, e * 9); } if (e > 0.05) add(K.streak, px, py, { w: 70 * (1.6 - e), h: 4, rot, pal: 'wind', life: 0.13, add: 0.5, alpha: 0.6 }); })
          .then(() => { if (q) run(0.22, (u) => { q.rot = rot + Math.sin(u * 26) * 0.09 * (1 - u); }); if (big) { sfx('impact', 'arrow', 0.62); glow(x, y, 62, 'wind', 0.14); sparks(x, y, 9, 'wind', { speed: 420 }); shake(3); } else { sfx('cue', 'ping', { vol: 0.14, rate: rnd(0.7, 1), gap: 0.05 }); sparks(x, y, 3, 'dust', { speed: 190 }); smoke(x, y + 4, 13, { pal: 'dust', life: 0.4, alpha: 0.5 }); } }); };
      const STEP = 0.15, falls = []; let tg = []; const call = (i, wait) => { if (i < tg.length && !falls[i]) { const t = tg[i]; falls[i] = after(wait, () => fall(t.x + rnd(-20, 20), t.y + rnd(-18, 22), true)); } };
      return { bits, shot(i, p) { if (!falls[i]) { tg[i] = tg[i] || p; call(i, 0); } return safe(falls[i], FALL + STEP).then(() => call(i + 3, Math.max(0, 3 * STEP - FALL))); }, go(b, k, pts = [b]) {
        const BACK = 0.16, UP = 0.24, QUIET = 0.1; tg = pts.map((p) => p || b); h.back = true; sfx('cue', 'bow', { vol: 0.9, rate: 0.7, gap: 0 });
        return safe(run(BACK, (u) => S.forEach((o) => { for (const q of [o.q, o.g]) if (q) { q.x = o.x - Math.cos(o.r) * 26 * out3(u); q.y = o.y + 6 - Math.sin(o.r) * 26 * out3(u); } })).then(() => { sfx('throw', 'arrow'); sfx('cue', 'whoosh', { vol: 0.8, rate: 1.2, gap: 0 }); shake(5); glow(p.x, p.y - 80, 190, 'wind', 0.2);
          return run(UP, (u) => S.forEach((o) => { const e = u ** 1.9 * 980, x = o.x + Math.cos(o.r) * e, y = o.y + Math.sin(o.r) * e; for (const q of [o.q, o.g]) if (q) { q.x = x; q.y = y; } if (y > 20) add(K.streak, x, y + 30, { w: 60, h: 4, rot: o.r, pal: 'wind', life: 0.24, add: 0.6, alpha: 0.7 }); })); }).then(() => { h.end(0); return after(QUIET, () => { const s = b.y < 450 ? -1 : 1; for (let i = 0; i < 3; i++) call(i, i * STEP); for (let i = 0; i < more; i++) after(rnd(0, STEP * tg.length * 0.8), () => { fall(rnd(330, 1270), 450 + s * rnd(20, 230), false); }); }); }), BACK + UP + QUIET);
      } };
  }
  return {
    shade, formIds: () => Object.keys(FORM), thingKinds: () => Object.keys(THING),
    formNeed: (id, cost = 3, hits = true) => (FORM[id] ? FORM[id].need : !hits ? 0.34 : cost >= 6 ? 0.85 : cost >= 4 ? 0.6 : 0.42),
    // d = { strike, style } of the card, for a spell that is not in FORM. h.own: its flight is written here, launch() IS the hit; otherwise the strike follows it
    // h.toss(target): it flies there by itself and hurts nobody ·
    // h.launch(target, size, all the targets of a rain): Promise at contact · h.shot(i, p): the i-th hit of a rain lands · h.drop(): the caster thought better of it
    formHold(id, p, d = {}) {
      if (!ok(p)) return null; const h = { id, p, own: !!FORM[id], off: false, back: false, gone: false }; let f = null;
      h.end = (fade = 0) => { if (h.off) return; h.off = true; for (const q of f.bits) if (q) { q.follow = null; if (!fade) q.life = 0; else { q.t = 0; q.life = fade; q.env = [0, 0.35]; } } };
      f = FORM[id] ? FORM[id].make(p, h) : hold(p, h, d); const t0 = performance.now(); h.age = () => (performance.now() - t0) / 1000;
      h.launch = (b, k = 1, pts) => (h.gone || !ok(b) ? Promise.resolve() : ((h.gone = true), f.go(b, k, pts))); h.toss = (b, k = 1) => (h.gone || !ok(b) ? Promise.resolve() : ((h.gone = true), (f.toss || f.go)(b, k, [b]))); h.shot = f.shot || null; h.drop = () => { if (!h.gone) { h.gone = true; h.end(0.22); } }; return h;
    }
  };
}
