// A Death Duel (engine: deathDuel): the board goes dark, a ring of souls closes, two fighters stand in it alone. Strength is stolen, they trade
// blows, one falls, the ring breaks and the other goes home. The engine has decided it all; the events between `duel` and `duelend` are played here
// on copies of the two minions, so a redraw of the board cannot disturb the scene.
import * as H from '../helpers.js';
import { U } from './common.js';
import { lookOf } from './numbers.js';
import { meleeOf } from '../melee.js';

export function mountDuel(X) {
  const { $, S, V, VFX, sfx, cards, calm, centerOf, corpses, elOfRef, floatText, impactFrame, killCorpse, pace } = X, C = { x: 800, y: 430 }, ms = (t) => t / V.SPEED;
  const veil = document.createElement('div'); veil.id = 'duelVeil'; veil.setAttribute('aria-hidden', 'true'); const layer = document.createElement('div'); layer.id = 'duelLayer'; layer.setAttribute('aria-hidden', 'true'); $('#corpseLayer').after(veil, layer);
  function actor(ref) { // a copy that stands exactly where the minion stands; `mv` moves it, seen from there
    const src = elOfRef(ref) || corpses.get(ref.uid); if (!src) return null; const at = centerOf(src), k = parseFloat(getComputedStyle(src).scale) || 1, el = src.cloneNode(true); el.classList.remove('targetable', 'ready', 'rush-ready', 'selected', 'corpse'); el.classList.add('duelist'); el.querySelectorAll('.zzz').forEach((q) => q.remove());
    el.style.cssText = `position:absolute;left:${at.x - src.offsetWidth / 2}px;top:${at.y - src.offsetHeight / 2}px;width:${src.offsetWidth}px;height:${src.offsetHeight}px;margin:0;flex:none;translate:none;rotate:none;transition:none;animation:none;scale:${k}`; layer.appendChild(el); src.classList.add('duel-away');
    // (phones draw minions at a scale of their own, which also stretches the way they move)
    const o = { el, src, ref, at, k, x: at.x, y: at.y, s: 1, r: 0, tf: 'none' };
    o.mv = async (frames, t, easing = 'linear') => { const F = frames.map((f) => ({ transform: `translate3d(${(((f.x ?? o.x) - at.x) / k).toFixed(1)}px,${(((f.y ?? o.y) - at.y) / k).toFixed(1)}px,0) rotate(${f.r || 0}deg) scale(${f.s ?? o.s})`, ...(f.o !== undefined && { offset: f.o }), ...(f.e && { easing: f.e }) })), an = el.animate([{ transform: o.tf }, ...F], { duration: ms(t), fill: 'forwards', easing }); await an.finished.catch(() => {}); const z = frames[frames.length - 1]; o.x = z.x ?? o.x; o.y = z.y ?? o.y; o.s = z.s ?? o.s; o.tf = F[F.length - 1].transform; el.style.transform = o.tf; an.cancel(); };
    o.pt = () => ({ x: o.x, y: o.y }); o.set = (kind, n, cls = '') => { const b = el.querySelector(`.badge.${kind}`); if (b) b.outerHTML = H.badge(kind, Math.max(0, n), cls); };
    return o;
  }
  // evs: everything from `duel` up to and including `duelend`. Returns the uids that have already fallen here (their `die` needs no second death)
  async function playDuel(evs, shown) {
    const e = evs[0], end = evs[evs.length - 1], gone = new Set(); if (calm() || !VFX.duelRing || !VFX.stats().gpu) return null;
    const a = actor(e.a), b = actor(e.b); if (!a || !b) { layer.innerHTML = ''; return null; } a.lives = end.aLives; b.lives = end.bLives;
    const fs = S.fxStats || (S.fxStats = { aoe: 0, proj: 0 }); fs.duel = (fs.duel || 0) + 1;
    const L = e.a.side === 0 ? a : b, R = L === a ? b : a, big = V.COMPACT_ON ? 1.2 : 1.5, by = (uid) => (uid === a.ref.uid ? a : b), other = (o) => (o === a ? b : a);
    a.set('atk', e.was[0][0]); a.set('hp', e.was[0][1]); b.set('atk', e.was[1][0]); b.set('hp', e.was[1][1]);
    veil.classList.add('on'); veil.animate([{ clipPath: 'circle(2000px at 50% 48%)', opacity: 0 }, { clipPath: 'circle(2000px at 50% 48%)', opacity: 1 }], { duration: ms(300) }); sfx.cue && sfx.cue('sub_drop', { vol: 0.8 });
    const ring = VFX.duelRing({ x: C.x, y: C.y + 74 }, 440, 158, (x, y) => y < C.y + 120 && Math.abs(Math.abs(x - C.x) - 205) < 118); const seat = (o, s) => ({ x: C.x + s * 205, y: C.y });
    await Promise.all([[L, -1], [R, 1]].map(([o, s]) => { const q = seat(o, s); return o.mv([{ x: (o.x + q.x) / 2, y: Math.min(o.y, q.y) - 46, s: big * 0.86, r: s * -5, o: 0.5, e: 'cubic-bezier(.3,0,.5,1)' }, { ...q, s: big, r: 0 }], 360, 'cubic-bezier(.4,0,.2,1)'); }));
    // the theft
    b.mv([{ x: b.x + (b === R ? 6 : -6), s: big * 0.97, o: 0.3 }, { x: b.x, s: big * 0.88 }], 320); await VFX.soulDrain(b.pt(), a.pt(), 0.32); a.set('atk', e.was[0][0] + e.steal, 'buffed'); a.set('hp', e.was[0][1] + e.steal, 'buffed'); b.set('atk', e.was[1][0] - e.steal); b.set('hp', e.was[1][1] - e.steal, 'damaged');
    floatText(b.ref, `-${e.steal}/-${e.steal}`, 'info', { x: b.x, y: b.y - 90 }); floatText(a.ref, `+${e.steal}/+${e.steal}`, 'heal', { x: a.x, y: a.y - 90 }); await a.mv([{ s: big * 1.2, o: 0.4 }, { s: big * 1.1 }], 190);
    // the blows: the first and the last are seen in full, whatever lies between runs by
    const rounds = []; for (const x of evs.slice(1, -1)) { if (x.type === 'duelround') rounds.push([]); else if (rounds.length) rounds[rounds.length - 1].push(x); }
    for (let i = 0; i < rounds.length; i++) {
      const last = i === rounds.length - 1, quick = i > 0 && !last, T = quick ? 0.45 : last ? 1.15 : 0.85, step = (o) => (o === L ? 1 : -1), sa = a.s, sb = b.s; if (last && rounds.length > 1) await pace(60);
      await Promise.all([a, b].map((o) => o.mv([{ x: C.x - step(o) * 262, r: -step(o) * 9, s: (o === a ? sa : sb) * 1.04, o: 0.6, e: 'cubic-bezier(.7,0,1,.6)' }, { x: C.x - step(o) * 74, r: step(o) * 7 }], 250 * T)));
      const mid = { x: C.x, y: C.y }; for (const o of [a, b]) { const foe = other(o), id = X.idOf(foe.ref.uid), way = meleeOf(id); if (quick) continue; if (!(way && way !== 'cut' && VFX.melee(way, o.pt(), foe.pt(), last ? 1.2 : 0.95, 'physical'))) VFX.addSlash(o.x, o.y, 'physical', null, false, last ? 1.3 : 1); }
      VFX.parryHit && VFX.parryHit(mid, last ? 'gold' : 'steel'); VFX.hitstop && VFX.hitstop(last ? 150 : 60, 0.05); if (last) { impactFrame(mid, 110); VFX.camera && VFX.camera(mid, 1.8); }
      await X.held(); // both stand still with the sparks, then they are thrown apart
      for (const x of rounds[i]) { shown(x); const o = x.ref ? by(x.ref.uid) : x.uid ? by(x.uid) : null; if (!o) continue;
        if (x.type === 'dmg') { o.set('hp', x.hp, 'damaged'); floatText(x.ref, `${x.amt}`, x.weak ? 'weak' : '', { x: o.x - step(o) * 46, y: o.y - 24 }, x.amt, { look: lookOf('physical', true), cut: true }); o.el.animate([{ filter: 'brightness(2.4)' }, { filter: 'none' }], { duration: ms(220) }); }
        else if (x.type === 'pop') { VFX.shieldBreak(o.pt()); const q = o.el.querySelector('.m-shield'); if (q) q.remove(); } else if (x.type === 'heal') floatText(x.ref, `+${x.amt}`, 'heal'); }
      await Promise.all([a, b].map((o) => o.mv([{ x: C.x - step(o) * (last ? 236 : 205), r: -step(o) * (last ? 6 : 2), o: 0.6 }, { x: C.x - step(o) * 205, r: 0 }], 230 * T, 'cubic-bezier(.1,.8,.3,1)')));
    }
    for (const x of evs) shown(x); await pace(90);
    // whoever is dead falls in the ring, the way everyone falls
    await Promise.all([a, b].filter((o) => !o.lives).map((o) => { gone.add(o.ref.uid); const old = corpses.get(o.ref.uid); if (old && old !== o.el) old.remove(); o.src.style.visibility = 'hidden'; o.el.style.transform = 'none'; Object.assign(o.el.style, { left: `${o.x - o.src.offsetWidth / 2}px`, top: `${o.y - o.src.offsetHeight / 2}px`, scale: String(o.k * o.s) }); o.el.classList.add('corpse'); $('#corpseLayer').appendChild(o.el); $('#corpseLayer').classList.add('over-duel'); corpses.set(o.ref.uid, o.el); V.killStyle.set(o.ref.uid, 'shadow'); return killCorpse(o.ref.uid, o.pt()); })); $('#corpseLayer').classList.remove('over-duel');
    ring.break(); veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms(320) }).finished.catch(() => {}).then(() => veil.classList.remove('on'));
    await Promise.all([a, b].filter((o) => o.lives).map(async (o) => { await o.mv([{ x: (o.x + o.at.x) / 2, y: Math.min(o.y, o.at.y) - 40, s: 1.2, o: 0.5 }, { x: o.at.x, y: o.at.y, s: 1 }], 380, 'cubic-bezier(.4,0,.3,1)'); if (VFX.land) VFX.land(o.at); }));
    for (const o of [a, b]) o.src.classList.remove('duel-away'); layer.innerHTML = ''; return gone;
  }
  const endDuel = () => { layer.innerHTML = ''; veil.classList.remove('on'); $('#corpseLayer').classList.remove('over-duel'); for (const q of document.querySelectorAll('.duel-away')) q.classList.remove('duel-away'); };
  return { playDuel, endDuel, actor };
}
