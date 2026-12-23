// Domain Expansion: the caster's world opens in a circle over the board, under the units. A lasting one (Malevolent Shrine) stays as a
// faint veil until its last cut. The picture is the card's own art.
import { hd } from '../hd.js';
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
  // what the state says: a Shrine that still owes a cut keeps its veil
  function syncDomain(g) { if (busy || !g) return; owner = !g.over && g.players.some((p) => p.shrineTurns > 0) ? 'sk_malevolent_shrine' : null; if (owner) { set(owner); el.classList.add('on', 'stay'); } else el.classList.remove('on', 'stay'); }
  const pulseDomain = () => { if (!(sfx.playRecipe && sfx.playRecipe('domain_pulse'))) sfx.cue && sfx.cue('sub_drop', { vol: 0.6, rate: 1.2, jitter: 0 }); return el.animate([{ opacity: 0.3 }, { opacity: 0.85, offset: 0.25 }, { opacity: 0.3 }], { duration: 1100 / V.SPEED, easing: 'ease-out' }); };
  return { openDomain, syncDomain, pulseDomain };
}
