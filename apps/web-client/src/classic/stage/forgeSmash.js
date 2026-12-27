// The Forge of the cards from other worlds: the card slides out of the deck, a war hammer falls on it, and it cools down as its stronger self.
// The hammer is our own picture, nothing of it comes from another game. For the enemy the card stays face down: his hand is his secret.
import { K } from '../fx/gl.js';
import { U } from './common.js';

export const HAMMER = '/assets/ui/forge_hammer.webp'; // tools/make_forge_hammer.py

export function mountForgeSmash(X) {
  const { $, V, VFX, sfx, cards, cardBox, centerOf, CARD_W, CARD_H, pushHistory, triggerShake, calm } = X, ms = (t) => t / V.SPEED, wait = (t) => new Promise((r) => setTimeout(r, ms(t)));
  const at = (p, k, more = '') => `translate(${p.x - CARD_W / 2}px,${p.y - CARD_H / 2}px) scale(${k})${more}`, rnd = (a, b) => a + Math.random() * (b - a);
  const go = (el, frames, t, easing = 'ease-out') => el.animate(frames, { duration: ms(t), easing, fill: 'forwards' }).finished.catch(() => {});
  function blaze(p, k) { // everything the blow throws up
    const G = VFX.gl; VFX.stageDim && VFX.stageDim(0.42, 0.9, 0.05, 0.5); triggerShake(15); VFX.freeze && VFX.freeze(ms(70)); if (!G || !G.ok()) return; const w = CARD_W * k, h = CARD_H * k;
    G.add(K.glow, p.x, p.y, { w: w * 2.6, h: h * 1.7, pal: 'fire', life: 0.2, add: 0.4, alpha: 0.6, layer: 3 }); G.add(K.ring, p.x, p.y, { w: w * 0.9, grow: 3.4, pal: 'gold', life: 0.42, add: 0.8, squash: 0.62, layer: 3 });
    for (let i = 0; i < 30; i++) { const e = (i / 30) * Math.PI * 2 + rnd(-0.1, 0.1), x = p.x + Math.cos(e) * w * rnd(0.62, 0.8), y = p.y + Math.sin(e) * h * rnd(0.56, 0.7); G.add(K.flame, x, y, { w: rnd(34, 84), pal: 'fire', vx: Math.cos(e) * rnd(160, 420), vy: Math.sin(e) * 200 - rnd(40, 200), life: rnd(0.4, 0.85), grow: 1.4, add: 0, layer: 1 }); } // round it, not over it: the hammer is what one should see
    for (let i = 0; i < 22; i++) { const e = rnd(0, Math.PI * 2), v = rnd(420, 1050); G.add(K.streak, p.x, p.y, { w: rnd(30, 80), h: rnd(3, 6), rot: e, vx: Math.cos(e) * v, vy: Math.sin(e) * v - 160, ay: 900, pal: i % 3 ? 'fire' : 'gold', life: rnd(0.3, 0.6), add: 1, layer: 3 }); }
    for (let i = 0; i < 6; i++) G.add(K.smoke, p.x + rnd(-w, w) * 0.6, p.y + rnd(0, h) * 0.4, { w: rnd(70, 130), pal: 'smoke', vy: -rnd(40, 110), life: rnd(0.7, 1.2), grow: 1.7, alpha: 0.4, layer: 2 }); VFX.start && VFX.start();
  }
  // e: { side, uid, was, id }; the enemy's has no ids
  async function forgeSmash(e) {
    const mine = e.side === 0, was = cards[e.was], now = cards[e.id], inHand = mine && $(`#hand .card[data-uid="${e.uid}"]`); if (inHand) inHand.style.visibility = 'hidden';
    const from = centerOf($('#deck-' + e.side)), k0 = V.COMPACT_ON ? (0.5 * window.innerHeight) / (CARD_H * V.SCALE) : 1.5, k = mine ? k0 : k0 * 0.72, P = { x: from.x - (mine ? 270 : 230), y: mine ? 452 : 300 };
    const el = document.createElement('div'); el.className = 'fg-card'; el.innerHTML = `<div class="fg-face">${was ? cardBox(was, { cost: was.cost, syncArt: true }) : '<div class="dl-face back-face"></div>'}</div><div class="fg-heat"></div>`;
    const ham = document.createElement('div'); ham.className = 'fg-hammer'; ham.innerHTML = `<img src="${X.asset(HAMMER)}" alt="" decoding="sync">`; const L = $('#drawLayer'), hk = k * 1.02, face = el.firstChild, heat = el.lastChild;
    // the head of the hammer (120,150 in its picture) lies on the card when it is at 0 degrees; it swings round the end of its handle (386,361: transform-origin in classic.css)
    const H = (deg, dx = 0, dy = 0, s = 1) => `translate(${P.x - 386 + 266 * hk + dx}px,${P.y - 361 + 211 * hk + dy}px) scale(${hk * s}) rotate(${deg}deg)`; ham.style.opacity = '0'; L.appendChild(el); $('#fx').appendChild(ham); // above the sparks
    const drop = () => { el.remove(); ham.remove(); const n = mine && $(`#hand .card[data-uid="${e.uid}"]`); if (n) n.style.visibility = ''; if (inHand && inHand !== n) inHand.style.visibility = ''; };
    try {
      sfx.draw && sfx.draw(); heat.animate([{ opacity: 0 }, { opacity: 0.5 }], { duration: ms(430), fill: 'forwards' });
      const slide = go(el, [{ transform: at(from, 0.5, ' rotate(8deg)'), opacity: 0.2 }, { transform: at(P, k), opacity: 1 }], 280, 'cubic-bezier(.2,.8,.3,1)');
      if (calm()) { await slide; if (now) face.innerHTML = cardBox(now, { cost: now.cost, syncArt: true }); await go(heat, [{ opacity: 0.5 }, { opacity: 0 }], 300); }
      else {
        await wait(130); sfx.cue && sfx.cue('whoosh', { rate: 0.7, vol: 0.7 });
        await go(ham, [{ transform: H(12, 30, 0), opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: H(42, -70, 30), opacity: 1 }], 330, 'cubic-bezier(.3,.1,.2,1)'); await wait(50);
        await go(ham, [{ transform: H(42, -70, 30) }, { transform: H(0) }], 115, 'cubic-bezier(.7,0,1,.6)');
        sfx.impact && sfx.impact('fire', mine ? 1.5 : 1.1); sfx.cue && sfx.cue('hammer', { rate: 0.8, vol: 1 }); blaze(P, k);
        heat.getAnimations().forEach((a) => a.cancel()); heat.style.opacity = '1'; if (now) face.innerHTML = cardBox(now, { cost: now.cost, syncArt: true });
        el.animate([{ transform: at(P, k, ' scale(1.16,.74)') }, { transform: at(P, k, ' scale(.95,1.07)'), offset: 0.45 }, { transform: at(P, k) }], { duration: ms(300), easing: 'ease-out', fill: 'forwards' });
        await wait(200); go(ham, [{ transform: H(0), opacity: 1 }, { transform: H(16, 24, -20), opacity: 1, offset: 0.4 }, { transform: H(40, 70, -50), opacity: 0 }], 300, 'ease-out');
        await go(heat, [{ opacity: 1, clipPath: 'inset(0 0 0 0)' }, { opacity: 1, clipPath: 'inset(0 0 0 0)', offset: 0.25 }, { opacity: 0.55, clipPath: 'inset(100% 0 0 0)' }], 520, 'ease-in-out');
      }
      pushHistory(mine ? { owner: 0, kind: now.type, img: X.cardArtImg(now), card: now, title: now.name, detail: U('Forged: its effect is stronger now', 'หลอมแล้ว: เอฟเฟกต์แรงขึ้น') } : { owner: 1, kind: 'spell', img: X.asset('/assets/cardback_stair.webp'), title: U('Forged a card', 'หลอมการ์ด 1 ใบ'), detail: U('A card in the enemy hand is stronger now', 'การ์ดบนมือศัตรู 1 ใบแรงขึ้นแล้ว') });
      if (mine) await wait(480);
      const to = centerOf(mine ? $(`#hand .card[data-uid="${e.uid}"]`) || $('#hand') : $('#hand-1') || $('#deck-1')); await go(el, [{ transform: at(P, k), opacity: 1 }, { transform: at(to, 0.5), opacity: 0.6 }], 260, 'ease-in');
    } finally { drop(); }
  }
  return { forgeSmash };
}
