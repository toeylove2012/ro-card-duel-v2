// The scenery takes damage too: a heavy blow breaks a prop on the board, and two turns later a crew of Mosslings comes to mend it.
// Only for show: nothing here is known to the engine, nothing waits for it, and it never covers anything you need.
import { U } from './common.js';

// where each prop is on the 1600 x 900 stage, the square of its broken picture (box: x, y, side), where its crew stands, and from which side it comes.
// spotKey: the clickable place it is (boardToys.js SPOTS). wreckSfx / mendSfx: what is heard when it breaks (a cue) and when it is whole again (a toy sound)
export const PROPS = {
  aldermere: {
    ald_fountain: { x: 126, y: 118, r: 100, box: [-9, 0, 270], crew: [[58, 180], [200, 176]], from: -190, phone: true, spotKey: 'water', wreckSfx: 'glass', mendSfx: 'water' },
    ald_window: { x: 1466, y: 168, r: 90, box: [1341, 43, 250], crew: [[1398, 230], [1540, 226]], from: 1800, phone: true, spotKey: 'rose', wreckSfx: 'glass', mendSfx: 'rose' },
    ald_sundial: { x: 87, y: 729, r: 90, box: [-38, 604, 250], crew: [[19, 791], [161, 787]], from: -190, phone: false, spotKey: 'rune_lantern', wreckSfx: 'quake', mendSfx: 'lantern' },
    ald_brazier: { x: 1528, y: 715, r: 85, box: [1408, 595, 240], crew: [[1460, 777], [1602, 773]], from: 1800, phone: false, spotKey: 'brazier', wreckSfx: 'quake', mendSfx: 'brazier' }
  },
  candlewick_court: {
    can_books: { x: 40, y: 350, r: 75, box: [-70, 240, 220], crew: [[-28, 412], [114, 408]], from: -190, phone: true, spotKey: 'book', wreckSfx: 'thud', mendSfx: 'book' },
    can_clock: { x: 1545, y: 165, r: 95, box: [1420, 40, 250], crew: [[1477, 227], [1619, 223]], from: 1800, phone: true, spotKey: 'gate', wreckSfx: 'quake', mendSfx: 'gate' },
    can_window: { x: 60, y: 745, r: 85, box: [-60, 625, 240], crew: [[-8, 807], [134, 803]], from: -190, phone: false, spotKey: 'gems', wreckSfx: 'glass', mendSfx: 'gems' },
    can_stair: { x: 1525, y: 740, r: 85, box: [1405, 620, 240], crew: [[1457, 802], [1599, 798]], from: 1800, phone: false, spotKey: 'rubble', wreckSfx: 'quake', mendSfx: 'rubble' }
  },
  the_long_stair: {
    lng_bell: { x: 251, y: 122, r: 95, box: [126, 0, 250], crew: [[183, 184], [325, 180]], from: -190, phone: true, spotKey: 'bell', wreckSfx: 'quake', mendSfx: 'bell' },
    lng_stones: { x: 1330, y: 140, r: 95, box: [1200, 10, 260], crew: [[1262, 202], [1404, 198]], from: 1800, phone: true, spotKey: 'gems', wreckSfx: 'glass', mendSfx: 'gems' },
    lng_brazier: { x: 209, y: 767, r: 80, box: [94, 652, 230], crew: [[141, 829], [283, 825]], from: -190, phone: false, spotKey: 'brazier', wreckSfx: 'quake', mendSfx: 'brazier' },
    lng_winch: { x: 1382, y: 737, r: 85, box: [1262, 617, 240], crew: [[1314, 799], [1456, 795]], from: 1800, phone: false, spotKey: 'gate', wreckSfx: 'quake', mendSfx: 'gate' }
  }
};
export const propAt = (board, spot) => Object.keys(PROPS[board] || {}).find((k) => PROPS[board][k].spotKey === spot) || null; // the prop that stands at a clickable place
export const MEND_AFTER = 2; // turns
// how much a blow does to the scenery: 0 nothing, 1 it rattles, 2 one prop breaks, 3 everything breaks
export const blowOf = (amt, sweep) => (amt >= 8 || (sweep && amt >= 4) ? 3 : amt >= 5 || (sweep && amt >= 2) ? 2 : amt >= 3 ? 1 : 0);
// what is broken, for how long, and who is being mended. No DOM: tested in client.test.mjs
export function wreckState(props) { // a list, or a function that gives it (a phone shows fewer props)
  const all = typeof props === 'function' ? props : () => props;
  const age = new Map(); let next = 0, job = null;
  return {
    broken: (k) => age.has(k), get job() { return job; },
    hit(level) { if (level < 2) return []; const whole = all().filter((k) => !age.has(k)); const out = level > 2 ? whole : whole.length ? [whole[next++ % whole.length]] : []; out.forEach((k) => age.set(k, 0)); return out; },
    turn() { for (const [k, n] of age) age.set(k, n + 1); if (job) return null; job = [...age].filter(([k, n]) => n >= MEND_AFTER && all().includes(k)).sort((a, b) => b[1] - a[1]).map(([k]) => k)[0] || null; return job; },
    mended() { if (job) age.delete(job); job = null; },
    flee() { if (job) age.set(job, MEND_AFTER - 1); job = null; } // back next turn
  };
}

export function mountWreck(X) {
  const { $, asset, sfx, V, rootEl } = X, calm = matchMedia('(prefers-reduced-motion: reduce)'), under = document.createElement('div'), box = document.createElement('div');
  under.id = 'wreckUnder'; box.id = 'wreck'; $('#bg').after(under); $('#shaker').insertBefore(box, $('#enemyHand'));
  let board = '', spec = {}, st = wreckState([]), crew = [], run = 0, lastBlow = 0; const pics = {}, T = (ms) => ms / V.SPEED, nap = (ms) => new Promise((r) => setTimeout(r, T(ms)));
  const names = () => Object.keys(spec).filter((k) => spec[k].phone || !V.COMPACT_ON), cue = (n, o) => sfx.cue && sfx.cue(n, o);
  const fx = (p, style, k) => X.VFX.wreck && X.VFX.wreck(p, style, k);
  function show(k, style) { // the picture changes in the flash of the blow
    if (X.toys) X.toys.settle(spec[k].spotKey); // a blown-out candle or a dyed flame is no longer there
    const im = document.createElement('img'); im.src = pics[k]; im.alt = ''; im.draggable = false; im.className = 'wreck-pic'; im.dataset.k = k; im.dataset.by = style; const [x, y, w] = spec[k].box; im.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${w}px`; under.appendChild(im);
  }
  function mend(k) {
    const im = under.querySelector(`[data-k="${k}"]`); if (!im) return; const an = im.animate([{ opacity: 1 }, { opacity: 0 }], { duration: calm.matches ? 1 : T(420), fill: 'forwards' }); an.finished.catch(() => {}).then(() => im.remove());
  }
  const rattle = (k, n) => { if (calm.matches) return; const e = under.querySelector(`[data-k="${k}"]`); if (e) e.animate([0, 1, -0.8, 0.5, -0.3, 0].map((d) => ({ transform: `translateX(${d * n * 0.4}px)` })), { duration: T(620), easing: 'ease-out' }); };

  // ---------- the crew ----------
  const POS = (p) => `translate(${p[0]}px,${p[1]}px)`;
  function hop(c, to, ms, high = 42) { // from where it is, in hops, squashed at each landing
    const a = c.at, n = Math.max(2, Math.round(Math.hypot(to[0] - a[0], to[1] - a[1]) / 95)), kf = []; for (let i = 0; i <= n * 2; i++) { const u = i / (n * 2), x = a[0] + (to[0] - a[0]) * u, y = a[1] + (to[1] - a[1]) * u, up = i % 2; kf.push({ transform: `${POS([x, y - (up ? high : 0)])} ${up ? 'scale(.92,1.1)' : i === 0 || i === n * 2 ? 'scale(1)' : 'scale(1.16,.8)'}`, offset: u, easing: up ? 'cubic-bezier(.5,0,.9,.6)' : 'cubic-bezier(.1,.5,.4,1)' }); }
    c.at = to; const an = c.el.animate(kf, { duration: T(ms), fill: 'forwards' }); return an.finished.catch(() => {});
  }
  function hire(k) {
    crew = spec[k].crew.map((to, i) => {
      const el = document.createElement('button'), flip = to[0] > spec[k].x; el.type = 'button'; el.tabIndex = -1; el.className = `crew${flip ? '' : ' flip'}`; el.setAttribute('aria-label', U('Mossling at work', 'ช่างก้อนมอส')); el.innerHTML = `<img class="c-body" src="${pics.poring}" alt="" draggable="false"><img class="c-ham" src="${pics.hammer}" alt="" draggable="false"><b>!</b>`; box.appendChild(el);
      const c = { el, to, at: [spec[k].from + (i ? 70 : 0) * Math.sign(spec[k].from), to[1] + 20], ham: el.querySelector('.c-ham'), body: el.querySelector('.c-body'), scared: 0 }; el.style.transform = POS(c.at);
      el.addEventListener('click', (e) => { e.stopPropagation(); startle(c); }); return c;
    });
  }
  function startle(c) { // poked: it jumps out of its skin and drops the hammer
    if (performance.now() < c.scared) return; c.scared = performance.now() + T(1100); sfx.toy && sfx.toy('pop', 4); c.el.classList.add('eek'); setTimeout(() => c.el.classList.remove('eek'), T(700));
    c.body.animate([{ transform: 'none' }, { transform: 'scale(1.25,.7)', offset: 0.12 }, { transform: 'translateY(-46px) scale(.8,1.25)', offset: 0.4 }, { transform: 'scale(1.2,.78)', offset: 0.72 }, { transform: 'none' }], { duration: T(700), easing: 'ease-out' });
    c.ham.getAnimations().forEach((a) => a.cancel()); c.ham.animate([{ transform: 'rotate(-20deg)' }, { transform: 'translate(10px,-34px) rotate(200deg)', offset: 0.35 }, { transform: 'translate(20px,18px) rotate(450deg)', offset: 0.75 }, { transform: 'translate(20px,18px) rotate(450deg)' }], { duration: T(1100), easing: 'ease-in' });
  }
  let staring = false; const stares = new Map(); // your aim would end the match: the crew lets the hammers hang and looks at the one who is about to fall
  function stare(yes) { if (yes === staring) return; staring = yes; for (const c of crew) { if (yes) { stares.set(c, c.el.classList.contains('flip')); c.el.classList.add('stare'); c.el.classList.toggle('flip', c.at[0] < 800); } else if (stares.has(c)) { c.el.classList.remove('stare'); c.el.classList.toggle('flip', stares.get(c)); } } if (!yes) stares.clear(); }
  function knock(c, k, last) { // one stroke of the hammer: lift, wait, down
    if (performance.now() < c.scared) return; const d = T(430);
    c.ham.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(58deg)', offset: 0.48, easing: 'cubic-bezier(.8,0,1,.6)' }, { transform: 'rotate(-46deg)', offset: 0.66, easing: 'ease-out' }, { transform: 'rotate(0)' }], { duration: d });
    c.body.animate([{ transform: 'none' }, { transform: 'scale(.93,1.09)', offset: 0.48 }, { transform: 'scale(1.14,.84)', offset: 0.68 }, { transform: 'none' }], { duration: d });
    setTimeout(() => { if (!c.el.isConnected || performance.now() < c.scared) return; const s = c.to[0] > spec[k].x ? -1 : 1; X.VFX.wreck && X.VFX.wreck({ x: c.to[0] + s * 44, y: c.to[1] - 22 }, 'knock', 0.4); cue('thud', { rate: last ? 1.25 : 1.6, vol: 0.28, gap: 0.05 }); rattle(k, last ? 5 : 2.5); }, d * 0.66);
  }
  async function repair(k) {
    const me = ++run, off = () => me !== run || !box.isConnected; if (calm.matches) { mend(k); st.mended(); return; }
    hire(k); sfx.toy && sfx.toy('pop', 1); await Promise.all(crew.map((c, i) => nap(i * 180).then(() => (off() ? 0 : hop(c, c.to, 1500))))); if (off()) return; crew.forEach((c) => c.el.classList.add('work'));
    for (let i = 0; i < 7; i++) { while (staring && !off()) await nap(120); if (off()) return; knock(crew[i % 2], k, i === 6); if (i === 6) knock(crew[1], k, true); await nap(390); }
    await nap(120); if (off()) return; crew.forEach((c) => c.el.classList.remove('work')); mend(k); st.mended(); fx({ x: spec[k].x, y: spec[k].y }, 'mended', 1); if (sfx.toy) sfx.toy(spec[k].mendSfx || 'water', true);
    await Promise.all(crew.map((c, i) => nap(i * 90).then(() => c.body.animate([{ transform: 'none' }, { transform: 'translateY(-34px) rotate(-10deg) scale(.95,1.08)', offset: 0.3 }, { transform: 'scale(1.12,.86)', offset: 0.5 }, { transform: 'translateY(-26px) rotate(10deg)', offset: 0.72 }, { transform: 'none' }], { duration: T(900) }).finished.catch(() => {})))); if (off()) return;
    await leave(k, 1500, off);
  }
  async function leave(k, ms, off) { const mine = crew; await Promise.all(mine.map((c, i) => nap(i * 120).then(() => hop(c, [spec[k].from, c.at[1] + 14], ms, ms < 1000 ? 58 : 42)))); if (off && off()) return; mine.forEach((c) => c.el.remove()); if (crew === mine) crew = []; }
  function flee() { const k = st.job; if (!k) return; run++; stare(false); st.flee(); const mine = crew; mine.forEach((c) => { c.el.classList.add('eek'); c.el.classList.remove('work'); }); sfx.toy && sfx.toy('pop', 5); leave(k, 800); setTimeout(() => mine.forEach((c) => c.el.remove()), T(1400)); }

  return {
    setBoard(key) {
      if (key === board) return; board = key; run++; stare(false); crew = []; box.innerHTML = ''; under.innerHTML = ''; spec = PROPS[key] || {}; st = wreckState(names);
      if (!Object.keys(spec).length) return; for (const [n, f] of [...Object.keys(spec).map((k) => [k, `wreck_${k}`]), ['poring', 'crew_mossling'], ['hammer', 'crew_hammer']]) { pics[n] = asset(`/assets/toys/${f}.webp`); new Image().src = pics[n]; }
    },
    // one blow from the match: how hard, over a whole row or not, of which element. The hits of one sweep count once
    blow(amt, sweep, style = 'physical') {
      const lv = blowOf(amt, sweep), now = performance.now(); if (!lv || !Object.keys(spec).length || now - lastBlow < T(700)) return; if (lv > 1) lastBlow = now;
      if (lv === 1) { names().forEach((k) => rattle(k, 5)); return; }
      if (st.job) flee();
      st.hit(lv).forEach((k, i) => setTimeout(() => { if (!spec[k]) return; const p = { x: spec[k].x, y: spec[k].y }; show(k, style); fx(p, style, spec[k].r / 70); rattle(k, 14); cue(spec[k].wreckSfx || 'quake', { vol: 0.6, gap: 0.05 }); if (k === 'fountain' && sfx.toy) sfx.toy('water'); }, T(90 + i * 160)));
    },
    stare, turn() { const k = st.turn(); if (k) setTimeout(() => { if (st.job === k && box.isConnected) repair(k); }, T(1500)); },
    isSpotBroken: (spot) => { const k = propAt(board, spot); return !!k && st.broken(k); }, rattleSpot(spot) { const k = propAt(board, spot); if (k) rattle(k, 9); },
    state: () => ({ broken: Object.keys(spec).filter((k) => st.broken(k)), job: st.job, crew: crew.length })
  };
}
