// The last blow of a match: the board slows down and leans in, the blow lands, the loser's portrait falls in the manner of what struck it
// (classic/finishers.js, fx/finish.js), and one word says how. About 2.5 seconds; a tap hurries it. Everyone gets one: you, the enemy, a boss.
import { FINISH, finishOf } from '../finishers.js';
import { U } from './common.js';

export function mountFinish(X) {
  const { $, VFX, V, sfx, pace, centerOf, stage, calm } = X, SLOW = 0.5, ZOOM = 1.26, CLOSE = 1.62, HOLD = 350, CRAWL = 0.2; // before the blow: half speed. AT the blow: a third of a second at a fifth of the speed
  const layers = () => ['#shaker', '#vfxGL', '#vfxCanvas', '#fx'].map((q) => $(q)).filter(Boolean); // the board and the effects over it lean in together
  const bars = document.createElement('div'); bars.id = 'finBars'; bars.innerHTML = '<i></i><i></i>'; // the two black bars of a film
  let on = null; // the finish that is playing
  const speed = (k) => { if (V.SPEED === on.now) V.SPEED = on.now = on.base * k; }; // the player's own speed button wins
  const hurry = () => { if (on) { on.fast = true; if (on.release) on.release(); speed(3.2); } };
  function openFinish(side) { // before the last blow flies
    if (on) return; const h = $(`#hero-${side} .hero-frame`); if (!h) return; on = { side, base: V.SPEED, now: V.SPEED, at: centerOf(h), an: [], fast: false };
    const G = VFX.gl, r = h.getBoundingClientRect(); on.box = { x: on.at.x, y: on.at.y, w: r.width / V.SCALE, h: r.height / V.SCALE }; if (G && G.ok()) G.prepareHero(h.querySelector('img'), on.box.w, on.box.h);
    stage.addEventListener('pointerdown', hurry, true); if (calm()) return;
    speed(SLOW); stage.classList.add('finishing'); V.closeUp = true;
    bars.className = 'on'; X.rootEl.appendChild(bars);
    for (const l of layers()) { l.style.transformOrigin = `${on.at.x - (l.id === 'vfxGL' ? parseFloat(l.style.left) || 0 : 0)}px ${on.at.y}px`; /* the effect canvas may start left of the stage (gl.js resize) */ on.an.push(l.animate([{ scale: '1' }, { scale: String(ZOOM) }], { duration: 620, easing: 'cubic-bezier(.3,0,.2,1)', fill: 'forwards' })); }
  }
  // contact: everything that moves crawls for a third of a second, the lens closes in on the one who falls, one deep note; then time runs again
  const landed = () => {
    if (!on || on.hit) return; const f = on; f.hit = true; if (!f.fast) speed(1); if (calm() || f.fast) { VFX.hitstop && VFX.hitstop(150, 0.06); f.hold = Promise.resolve(); return; }
    const hold = HOLD / f.base; VFX.hitstop && VFX.hitstop(hold, 0.06); X.crackFrame(f.at, 'heavy', true); if (sfx.cue) { sfx.cue('sub_drop', { vol: 1.25, rate: 0.9, jitter: 0 }, ['boom']); sfx.cue('boom', { vol: 0.5, rate: 0.6, jitter: 0 }); }
    // the Heroes stand at the edges of the board: the picture slides them towards the middle, no further than the bars hide the edge
    const bar = (window.innerHeight * 0.1) / V.SCALE, room = (f.at.y < 450 ? f.at.y : 900 - f.at.y) * (CLOSE - 1) + bar * 0.9, dy = (f.at.y < 450 ? 1 : -1) * Math.min(150, room);
    for (const l of layers()) f.an.push(l.animate([{ scale: String(ZOOM), translate: '0 0' }, { scale: String(CLOSE - 0.06), translate: `0 ${dy * 0.94}px`, offset: 0.34, easing: 'linear' }, { scale: String(CLOSE), translate: `0 ${dy}px` }], { duration: hold, easing: 'cubic-bezier(.1,.85,.25,1)', fill: 'forwards' }));
    const slow = new Set(), crawl = () => { if (!f.crawling) return; for (const a of stage.getAnimations({ subtree: true })) if (!f.an.includes(a) && !slow.has(a) && a.playState === 'running') { slow.add(a); a.playbackRate *= CRAWL; } requestAnimationFrame(crawl); };
    f.crawling = true; crawl(); f.hold = new Promise((r) => { f.release = () => { if (!f.crawling) return; f.crawling = false; for (const a of slow) { try { a.playbackRate /= CRAWL; } catch {} } r(); }; setTimeout(f.release, hold); });
  };
  // how: { way, strike, style, from } of the blow (null: nobody struck, e.g. fatigue)
  async function playFinish(side, how) {
    openFinish(side); landed(); if (on && on.hold) await on.hold; const h = $(`#hero-${side} .hero-frame`), box = on ? on.box : null, kind = finishOf(how || {}), from = how && how.from; let d = side === 1 ? -Math.PI / 2 : Math.PI / 2; if (from && box && Math.hypot(box.x - from.x, box.y - from.y) > 30) d = Math.atan2(box.y - from.y, box.x - from.x);
    V.finish = kind; const drawn = !!(h && box && VFX.stats().gpu && VFX.finish(kind, h.querySelector('img'), box, d)); if (!drawn) return false;
    for (const n of $('#fx').querySelectorAll('.float.dmg,.crack-fx')) n.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180 / V.SPEED, fill: 'forwards' }); // the number has been read: nothing covers the fall
    V.fallen = side; $(`#hero-${side}`).classList.add('fallen'); await pace(760);
    VFX.critBurst({ x: box.x, y: box.y + (side === 1 ? 150 : -150) }, U(...FINISH[kind]), V.SPEED); await pace(900); return true;
  }
  async function closeFinish() { // always: the speed, the lens and the listener go back, whatever happened
    if (!on) return; const f = on; if (V.SPEED === f.now) V.SPEED = f.base; on = null; V.closeUp = false; stage.removeEventListener('pointerdown', hurry, true); stage.classList.remove('finishing'); if (f.release) f.release(); bars.className = ''; setTimeout(() => { if (!on) bars.remove(); }, 260);
    for (const a of f.an) { try { a.reverse(); a.playbackRate = -2; a.finished.then(() => a.cancel(), () => {}); } catch {} }
  }
  return { openFinish, landed, playFinish, closeFinish, finishing: () => !!on };
}
