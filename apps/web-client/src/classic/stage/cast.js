// The first half of a spell (fx/forms.js draws the thing itself). While you aim, its card burns up and becomes the thing, which waits at your
// Hero; when the target is chosen the queue claims it (castClaim) and lets it go. Nobody aims (AUTO, the enemy, a spell without a target): it forms first.
import * as H from '../helpers.js';

export function mountCast(X) {
  const { $, V, VFX, calm, cards, cardInner, heroPt } = X; let held = null;
  function burn(id, from, to) { // the card turns into light and runs into the caster
    if (calm() || !cards[id]) return; const d = cards[id], el = document.createElement('div'); el.className = 'cast-burn'; el.style.cssText = `left:${from.x}px;top:${from.y}px`;
    el.innerHTML = `<div class="card is-spell cls-${H.cardClassOf(d)}${H.skinClass(d)}">${cardInner(d)}</div>`; $('#fx').appendChild(el);
    const dx = to.x - from.x, dy = to.y - from.y - 40, T = 360 / V.SPEED;
    el.animate([{ transform: 'scale(1.1)', filter: 'none', opacity: 1 }, { transform: `translate(${dx * 0.2}px,${dy * 0.2}px) scale(1.02)`, filter: 'brightness(1.7) saturate(1.4) drop-shadow(0 0 18px #9fdcff)', opacity: 1, offset: 0.4, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: `translate(${dx}px,${dy}px) scale(.16) rotate(8deg)`, filter: 'brightness(6) saturate(0) drop-shadow(0 0 30px #dff4ff)', opacity: 0.2 }], { duration: T, fill: 'forwards' }).finished.then(() => el.remove(), () => el.remove());
  }
  // what the spell looks like while it is held: from the way it strikes, else from its element (fx/forms.js)
  const castHold = (id, p) => { const d = { ...cards[id], id }; let style = 'arcane'; try { style = H.vfxStyleOf(d) || style; } catch { /* no art entry */ } if (style === 'poison' && !H.strikeOf(d) && !/poison|venom/i.test(d.name)) style = 'physical'; /* a tonic, a taunt: nothing to do with venom */ return (VFX.formHold && VFX.formHold(id, p, { strike: H.strikeOf(d), style })) || null; };
  const letGo = () => { if (held) { clearTimeout(held.t); held.h.drop(); held = null; } };
  return {
    castAim(id, from) { // called on every move of the aim
      if (held && held.id === id) { clearTimeout(held.t); held.t = 0; return; } letGo(); if (!cards[id] || cards[id].type !== 'spell') return;
      const p = heroPt(0), h = castHold(id, p); if (!h) return; held = { id, h, t: 0 }; burn(id, from, p);
    },
    castAimEnd() { if (held && !held.t) held.t = setTimeout(letGo, 260); }, // a cast takes it over within this time; a change of mind lets it fade
    castClaim(id) { if (!held || held.id !== id) { letGo(); return null; } const h = held.h; clearTimeout(held.t); held = null; return h; },
    castHold, castHeld: () => (held ? held.id : null), castBurn: burn
  };
}
