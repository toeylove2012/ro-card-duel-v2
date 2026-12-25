// A Secret Trap is sprung where it happens: the attacker sets out, half way there is a click, time almost stands, the trap's card turns over
// next to it, the trap goes off right there and throws it back. No window over the board: only the edges of the screen go dark.
import * as H from '../helpers.js';
import { U } from './common.js';

const STRIDE = 250, HOLD = 860, THROW = 330;
export const MARK = { ar_landmine: 'fire', ar_blast_m: 'fire', gs_mine_tr: 'fire', ar_claymore: 'bullet', ar_sandman: 'physical', jjk_simple_domain: 'slash' }; // how its damage looks (the number, the fall)

export function mountTrap(X) {
  const { $, S, V, VFX, sfx, cards, cardInner, calm, centerOf, corpses, elOfRef, heroPt, pace, ptOfRef, raiseRow, rootEl } = X;
  const box = $('#trapReveal'), wrap = $('#trCardWrap'), tag = $('#trBanner');

  function openCard(d, mine, p) { // beside the one it caught, on the side with more room, always whole on the screen
    const W = window.innerWidth, Hh = window.innerHeight, x = V.LEFT + p.x * V.SCALE, y = V.TOP + p.y * V.SCALE;
    box.className = mine ? 'is-player' : ''; box.style.setProperty('--tx', `${x}px`); box.style.setProperty('--ty', `${y}px`); box.style.setProperty('--tr', `${Math.max(120, 210 * V.SCALE)}px`);
    tag.textContent = mine ? U('YOUR TRAP!', 'กับดักของเรา!') : U('IT\'S A TRAP!', 'โดนกับดัก!');
    wrap.innerHTML = `<div class="card is-spell cls-${H.cardClassOf(d)}${H.skinClass(d)}">${cardInner(d, { syncArt: true })}</div>`;
    const c = wrap.firstChild, w0 = c.offsetWidth || 150, h0 = c.offsetHeight || 210, h = Math.min(Hh * 0.62, Math.max(200, Hh * 0.38)), k = h / h0, w = w0 * k, gap = 78 * V.SCALE + 14, right = x < W / 2;
    const left = Math.max(10, Math.min(W - w - 10, right ? x + gap : x - gap - w)), top = Math.max(38, Math.min(Hh - h - 10, y - h / 2));
    Object.assign(wrap.style, { left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${h}px` }); c.style.transform = `scale(${k})`; Object.assign(tag.style, { left: `${left + w / 2}px`, top: `${top - 32}px` });
    void box.offsetWidth; box.classList.add('on');
  }
  const closeCard = () => { box.classList.remove('on'); setTimeout(() => { if (!box.classList.contains('on')) wrap.innerHTML = ''; }, 240); };

  // e: the event { side, id, on, target, to }; hits: where its damage will land. Ends when the trap has gone off and everyone stands at home again.
  async function playTrap(e, hits) {
    const d = cards[e.id]; if (!d) return null; const mine = e.side === 0, still = calm();
    const el = e.target && (elOfRef(e.target) || corpses.get(e.target.uid)) || null, home = el ? centerOf(el) : null, goal = e.to ? ptOfRef(e.to) : null;
    const walks = !still && el && el.animate && goal && (e.on === 'enemy_attack' || e.on === 'hero_attacked'), dx = walks ? (goal.x - home.x) * 0.46 : 0, dy = walks ? (goal.y - home.y) * 0.46 : 0;
    const p = walks ? { x: home.x + dx, y: home.y + dy } : e.on === 'enemy_damage_spell' || !home ? heroPt(e.side) : home, there = `translate3d(${dx}px,${dy}px,0)`; let step = null;
    (S.fxStats || (S.fxStats = { aoe: 0, proj: 0 })).trap = (S.fxStats.trap || 0) + 1;
    try {
      if (walks) { el.style.zIndex = '50'; raiseRow(el, true); sfx.lunge && sfx.lunge(STRIDE / 1000 / V.SPEED, 2, false); step = el.animate([{ transform: 'none' }, { transform: `${there} scale(1.06)` }], { duration: STRIDE / V.SPEED, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'forwards' }); await step.finished.catch(() => {}); }
      if (sfx.cue) { sfx.cue('cut_snap', { vol: 1.1, rate: 1.3, jitter: 0 }, ['pop']); sfx.cue(mine ? 'bell' : 'sub_drop', { vol: mine ? 0.5 : 0.7, jitter: 0 }); } sfx.trapTrigger && sfx.trapTrigger();
      if (VFX.trapSet) VFX.trapSet(p, mine); else VFX.secretPop(p); VFX.hitstop && VFX.hitstop(160 / V.SPEED, 0.15);
      openCard(d, mine, p); await pace(HOLD); closeCard();
      if (VFX.trapBlow) VFX.trapBlow(e.id, p, hits, home && e.on !== 'enemy_play_minion' ? p : null); else VFX.hitSpark(p, MARK[e.id] === 'fire' ? 'fire' : 'physical');
      VFX.camera && !still && VFX.camera(p, 1.2);
      if (el && el.animate && !still) { // thrown back to its place (or up and down where it stands)
        const up = walks ? 70 : 54, spin = p.x < 800 ? -9 : 9; const back = el.animate([{ transform: `${there} scale(1.06)`, filter: 'brightness(2)' }, { transform: `translate3d(${dx * 0.5}px,${dy * 0.5 - up}px,0) scale(1.1) rotate(${spin}deg)`, filter: 'none', offset: 0.45, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: 'none', filter: 'none' }], { duration: THROW / V.SPEED, easing: 'cubic-bezier(.1,.7,.4,1)' });
        if (step) step.cancel(); step = null; await back.finished.catch(() => {});
      } else await pace(200);
    } finally { if (step) step.cancel(); if (walks) { el.style.zIndex = ''; raiseRow(el, false); } if (box.classList.contains('on')) closeCard(); }
    return { at: p, style: MARK[e.id] || 'physical' };
  }
  return { playTrap };
}
