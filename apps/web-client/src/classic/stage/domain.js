// Domain Expansion: the caster's world opens in a circle over the board, under the units. A lasting one (Malevolent Shrine) stays as a
// faint veil until its last cut. The picture is the card's own art.
import { hd } from '../hd.js';
import { U } from './common.js';
export const DOMAINS = { jjk_unlimited_void: { cls: 'void', ms: 1500 }, jjk_02s_domain: { cls: 'flash', ms: 520 }, sk_malevolent_shrine: { cls: 'shrine', ms: 900 } };

export function mountDomain(X) {
  const { $, V, cards, cardArtImg, sfx } = X, el = document.createElement('div'); el.id = 'domain'; el.setAttribute('aria-hidden', 'true'); el.innerHTML = '<img alt=""><i></i>'; $('#stageShade').after(el);
  const img = el.querySelector('img'), calm = matchMedia('(prefers-reduced-motion: reduce)'); let owner = null, busy = false, timer = 0;
  const set = (id) => { const d = DOMAINS[id], u = cardArtImg(cards[id]); if (img.dataset.u !== u) { img.dataset.u = u; img.src = hd(u); } el.className = d.cls; };
  // resolves when the circle has closed over the board; the veil lifts by itself after `ms`
  async function openDomain(id, at) {
    const d = DOMAINS[id]; if (!d) return; clearTimeout(timer); busy = true; set(id); const p = at || { x: 800, y: 450 }; el.style.opacity = '';
    const c = `${Math.round(p.x + 250)}px ${Math.round(p.y)}px`, T = (d.cls === 'flash' ? 200 : 460) / V.SPEED; const own = d.cls !== 'flash' && sfx.playRecipe && sfx.playRecipe('domain_open', { hitIn: T / 1000 }); // the warp, then the drop as the circle closes
    if (own) { /* recorded */ } else if (d.cls === 'shrine') sfx.ultInhale && sfx.ultInhale(); else sfx.cue && sfx.cue(d.cls === 'void' ? 'cosmic' : 'burst', { jitter: 0 }, d.cls === 'void' ? ['ultInhale'] : null); el.classList.add('on');
    if (!calm.matches) await el.animate([{ clipPath: `circle(0px at ${c})` }, { clipPath: `circle(1900px at ${c})` }], { duration: T, easing: 'cubic-bezier(.5,0,.3,1)' }).finished.catch(() => {});
    if (own) { /* recorded */ } else if (d.cls === 'shrine') sfx.cue && sfx.cue('sub_drop', { jitter: 0 }, ['ultBoom']); else if (d.cls === 'void') sfx.ultBoom && sfx.ultBoom();
    timer = setTimeout(() => { busy = false; syncDomain(X.V.lastG); }, d.ms / V.SPEED);
  }
  // the plaque: whose world it is, how much Barrier is left, how long it lasts. It tells the other side what to do about it
  const bar = document.createElement('div'); bar.id = 'domBar'; $('#fx').before(bar); let shownKey = '', now = null;
  const CARD = { void: 'jjk_unlimited_void', shrine: 'sk_malevolent_shrine' };
  function plaque(side, d) {
    now = d || null; if (!d) { bar.className = ''; shownKey = ''; return; }
    const key = [side, d.id, d.barrier, d.left].join(); if (key === shownKey) return; const fell = shownKey.startsWith(`${side},${d.id},`) && +shownKey.split(',')[2] > d.barrier; shownKey = key;
    const n = Math.max(d.max, d.barrier); bar.className = `on ${d.id} ${side ? 'foe' : 'mine'}`; bar.innerHTML = `<b>${d.id === 'void' ? U('Unlimited Void', 'อาณาเขตไร้ขอบเขต') : U('Malevolent Shrine', 'อารามคำสาป')}</b><span class="db-pips">${Array.from({ length: n }, (_, i) => `<i class="${i < d.barrier ? 'full' : ''}"></i>`).join('')}</span><small>${U(`Barrier ${d.barrier} · ${d.left} turn${d.left === 1 ? '' : 's'}`, `ม่านพลัง ${d.barrier} · อีก ${d.left} เทิร์น`)}</small><em>${side ? U('Hit the Hero to break it', 'ตีฮีโร่ศัตรูเพื่อทลาย') : U('Damage to your Hero breaks it', 'ฮีโร่เราโดนตี ม่านจะลด')}</em>`;
    if (fell && !calm.matches) bar.animate([0, 7, -6, 4, -2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 360 / V.SPEED });
  }
  // what the state says: an open Domain keeps its veil and its plaque
  function syncDomain(g) { if (busy || !g) return; const s = g.over ? -1 : g.players.findIndex((p) => p.domain); owner = s < 0 ? null : CARD[g.players[s].domain.id]; plaque(s, s < 0 ? null : g.players[s].domain); if (owner) { set(owner); el.classList.add('on', 'stay'); } else el.classList.remove('on', 'stay'); }
  const dropDomain = () => { clearTimeout(timer); busy = false; el.classList.remove('on', 'stay'); plaque(0, null); }; // broken, or its time is up
  const pulseDomain = () => { if (!(sfx.playRecipe && sfx.playRecipe('domain_pulse'))) sfx.cue && sfx.cue('sub_drop', { vol: 0.6, rate: 1.2, jitter: 0 }); return el.animate([{ opacity: 0.3 }, { opacity: 0.85, offset: 0.25 }, { opacity: 0.3 }], { duration: 1100 / V.SPEED, easing: 'ease-out' }); };
  return { openDomain, syncDomain, pulseDomain, dropDomain, domainPlaque: plaque, lastPlaque: () => now, DOMAIN_CARDS: CARD };
}
