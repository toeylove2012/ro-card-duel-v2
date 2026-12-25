// The first half of a spell (fx/forms.js draws the thing itself). While you aim, its card burns up and becomes the thing, which waits at your
// Hero; when the target is chosen the queue claims it (castClaim) and lets it go. Nobody aims (AUTO, the enemy, a spell without a target): it forms first.
import * as H from '../helpers.js';

// Ragnarok's cast bar: black, it fills up with green above the caster's head, and the spell goes when it is full. Only for skills that have a cast
// time in the game (seconds at the highest level before Renewal; rAthena db/pre-re/skill_db.yml); the instant ones (Sonic Blow, Arrow Shower,
// Magnum Break, Mammonite...) and heroes of other worlds have none.
export const CAST = {
  mg_cold_bolt: 7, mg_light_b: 7, mg_fire_ball: 1.5, mg_jupitel: 7, mg_storm_g: 15, mg_energy_c: 5, sig_diamond_dust: 7, sig_tetra_vortex: 9, ac_magnus: 15, ac_adoramus: 2, ac_resurrect: 6, sig_assumptio: 3, sig_grand_cross: 3, sig_asura_strike: 4,
  sig_tiger_cannon: 2, ar_arr_strm: 3.8, sig_severe_rainstorm: 3.5, sig_metallic_sound: 5.5, sig_acid_demo: 1, sig_divest_weapon: 1, gs_heat_b: 2, gs_madness: 3, nj_mirror: 4, ar_windwalk: 5.6, nj_watery: 3, sig_devotion: 3, sig_land_protector: 5, sig_esma_barrage: 2
};
const barTime = (id) => (!CAST[id] ? 0 : CAST[id] <= 2 ? 0.55 : CAST[id] <= 5 ? 0.75 : 0.95); // on this table: short, medium, long

export function mountCast(X) {
  const { $, V, VFX, calm, cards, cardInner, heroPt } = X; let held = null;
  function burn(id, from, to) { // the card turns into light and runs into the caster
    if (calm() || !cards[id]) return; const d = cards[id], el = document.createElement('div'); el.className = 'cast-burn'; el.style.cssText = `left:${from.x}px;top:${from.y}px`;
    el.innerHTML = `<div class="card is-spell cls-${H.cardClassOf(d)}${H.skinClass(d)}">${cardInner(d)}</div>`; $('#fx').appendChild(el);
    const dx = to.x - from.x, dy = to.y - from.y - 40, T = 360 / V.SPEED;
    el.animate([{ transform: 'scale(1.1)', filter: 'none', opacity: 1 }, { transform: `translate(${dx * 0.2}px,${dy * 0.2}px) scale(1.02)`, filter: 'brightness(1.7) saturate(1.4) drop-shadow(0 0 18px #9fdcff)', opacity: 1, offset: 0.4, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: `translate(${dx}px,${dy}px) scale(.16) rotate(8deg)`, filter: 'brightness(6) saturate(0) drop-shadow(0 0 30px #dff4ff)', opacity: 0.2 }], { duration: T, fill: 'forwards' }).finished.then(() => el.remove(), () => el.remove());
  }
  function castBar(id, p, brisk = 1) { // returns how to take it away
    const T = barTime(id); if (!T || !p) return () => {}; const el = document.createElement('div'), up = 98; el.className = 'ro-cast'; el.style.cssText = `left:${p.x}px;top:${Math.max(12, p.y - up)}px`; el.innerHTML = '<i></i>'; $('#fx').appendChild(el);
    el.firstChild.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: (T * brisk * 1000) / V.SPEED, fill: 'forwards' }).finished.then(() => el.classList.add('full'), () => {});
    return () => { el.classList.add('gone'); setTimeout(() => el.remove(), 180); };
  }
  // what the spell looks like while it is held: from the way it strikes, else from its element (fx/forms.js)
  const castHold = (id, p, brisk) => { const d = { ...cards[id], id }; let style = 'arcane'; try { style = H.vfxStyleOf(d) || style; } catch { /* no art entry */ } if (style === 'poison' && !H.strikeOf(d) && !/poison|venom/i.test(d.name)) style = 'physical'; /* a tonic, a taunt: nothing to do with venom */ const h = (VFX.formHold && VFX.formHold(id, p, { strike: H.strikeOf(d), style })) || null; if (!h) return null;
    const off = castBar(id, p, brisk); for (const k of ['launch', 'toss', 'drop']) { const f = h[k]; h[k] = (...a) => { off(); return f(...a); }; } return h; };
  const letGo = () => { if (held) { clearTimeout(held.t); held.h.drop(); held = null; } };
  return {
    castAim(id, from) { // called on every move of the aim
      if (held && held.id === id) { clearTimeout(held.t); held.t = 0; return; } letGo(); if (!cards[id] || cards[id].type !== 'spell') return;
      const p = heroPt(0), h = castHold(id, p); if (!h) return; held = { id, h, t: 0 }; burn(id, from, p);
    },
    castAimEnd() { if (held && !held.t) held.t = setTimeout(letGo, 260); }, // a cast takes it over within this time; a change of mind lets it fade
    castClaim(id) { if (!held || held.id !== id) { letGo(); return null; } const h = held.h; clearTimeout(held.t); held = null; return h; },
    castHold, castTimed: (id) => !!CAST[id], castNeed: (id, need) => Math.max(need, barTime(id)), castHeld: () => (held ? held.id : null), castBurn: burn
  };
}
