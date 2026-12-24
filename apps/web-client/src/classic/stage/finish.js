// The last blow of a match: the board slows down and leans in, the blow lands, the loser's portrait falls in the manner of what struck it
// (classic/finishers.js, fx/finish.js), and one word says how. About 2.5 seconds; a tap hurries it. Everyone gets one: you, the enemy, a boss.
import { FINISH, finishOf } from '../finishers.js';
import { U } from './common.js';

export function mountFinish(X) {
  const { $, VFX, V, sfx, pace, centerOf, stage, calm } = X, SLOW = 0.5, ZOOM = 1.26;
  const layers = () => ['#shaker', '#vfxGL', '#vfxCanvas'].map((q) => $(q)).filter(Boolean); // the board and the effects over it lean in together
  let on = null; // the finish that is playing
  const speed = (k) => { if (V.SPEED === on.now) V.SPEED = on.now = on.base * k; }; // the player's own speed button wins
  const hurry = () => { if (on) { on.fast = true; speed(3.2); } };
  function openFinish(side) { // before the last blow flies
    if (on) return; const h = $(`#hero-${side} .hero-frame`); if (!h) return; on = { side, base: V.SPEED, now: V.SPEED, at: centerOf(h), an: [], fast: false };
    const G = VFX.gl, r = h.getBoundingClientRect(); on.box = { x: on.at.x, y: on.at.y, w: r.width / V.SCALE, h: r.height / V.SCALE }; if (G && G.ok()) G.prepareHero(h.querySelector('img'), on.box.w, on.box.h);
    stage.addEventListener('pointerdown', hurry, true); if (calm()) return;
    speed(SLOW); stage.classList.add('finishing'); V.closeUp = true;
    for (const l of layers()) { l.style.transformOrigin = `${on.at.x}px ${on.at.y}px`; on.an.push(l.animate([{ scale: '1' }, { scale: String(ZOOM) }], { duration: 620, easing: 'cubic-bezier(.3,0,.2,1)', fill: 'forwards' })); }
  }
  const landed = () => { if (!on || on.hit) return; on.hit = true; if (!on.fast) speed(1); VFX.hitstop && VFX.hitstop(150, 0.06); }; // contact: time runs again
  // how: { way, strike, style, from } of the blow (null: nobody struck, e.g. fatigue)
  async function playFinish(side, how) {
    openFinish(side); landed(); const h = $(`#hero-${side} .hero-frame`), box = on ? on.box : null, kind = finishOf(how || {}), from = how && how.from; let d = side === 1 ? -Math.PI / 2 : Math.PI / 2; if (from && box && Math.hypot(box.x - from.x, box.y - from.y) > 30) d = Math.atan2(box.y - from.y, box.x - from.x);
    V.finish = kind; const drawn = !!(h && box && VFX.stats().gpu && VFX.finish(kind, h.querySelector('img'), box, d)); if (!drawn) return false;
    V.fallen = side; $(`#hero-${side}`).classList.add('fallen'); X.impactFrame(box, 90); await pace(760);
    VFX.critBurst({ x: box.x, y: box.y + (side === 1 ? 150 : -150) }, U(...FINISH[kind]), V.SPEED); await pace(900); return true;
  }
  async function closeFinish() { // always: the speed, the lens and the listener go back, whatever happened
    if (!on) return; const f = on; if (V.SPEED === f.now) V.SPEED = f.base; on = null; V.closeUp = false; stage.removeEventListener('pointerdown', hurry, true); stage.classList.remove('finishing');
    for (const a of f.an) { try { a.reverse(); a.playbackRate = -2; a.finished.then(() => a.cancel(), () => {}); } catch {} }
  }
  return { openFinish, landed, playFinish, closeFinish, finishing: () => !!on };
}
