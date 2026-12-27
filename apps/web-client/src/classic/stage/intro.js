// The start of a duel: the two heroes slam together, fly to their places, and the coin says who goes first. A click or Space skips it.
import { U } from './common.js';

// the coin toss in ms: when it starts, its highest point, each landing, the moment it falls over, the whole of it, and time to read who goes first
export const TOSS = { at: 360, top: 560, land: [1150, 1650, 1950], fall: 3020, ms: 3180, read: 1250 };

export function mountIntro(X) {
  const { $, V, VFX, portraitOf, rootEl, sfx, stagePt, triggerShake } = X;
  // a thin bar while the pictures of this match come in (match/loadout.js); on a good line nobody ever sees it
  const barHTML = () => `<div class="mi-load"><i></i><b>${U('Preparing both decks', 'กำลังเตรียมเด็คทั้งสองฝั่ง')}</b></div>`;
  function watch(el, loading) { const box = el.querySelector('.mi-load'), bar = box.querySelector('i'), t = setInterval(() => { bar.style.transform = `scaleX(${loading.progress()})`; }, 80); return () => { clearInterval(t); box.classList.add('done'); }; }
  // without the opening (AUTO, a continued match, reduced motion): only a cover, and only if it is needed
  async function waitLoading(loading) {
    if (!loading || await Promise.race([loading.ready.then(() => true), new Promise((r) => setTimeout(r, 120))])) return;
    const el = document.createElement('div'); el.id = 'matchIntro'; el.className = 'only-load'; el.innerHTML = `<div class="mi-bg"></div>${barHTML()}`; for (const n of ['pointerdown', 'click']) el.addEventListener(n, (e) => e.stopPropagation()); rootEl.appendChild(el); const stop = watch(el, loading);
    await loading.ready; stop(); el.classList.add('out'); setTimeout(() => el.remove(), 200);
  }
  // me / foe: { id, name, boss } · first: 0 = you go first · loading: the pictures (loadout.js). Resolves when the board is free.
  function playIntro({ me, foe, first = 0, loading = null }) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return waitLoading(loading);
    const k = 1 / V.SPEED, el = document.createElement('div'); el.id = 'matchIntro'; el.setAttribute('role', 'presentation');
    const side = (c, h) => `<div class="mi-hero ${c}${h.boss ? ' boss' : ''}"><span><img src="${portraitOf(h.id)}" alt=""></span><b>${h.name}</b></div>`;
    el.innerHTML = `<div class="mi-bg"></div><div class="mi-stage">${side('l', me)}${side('r', foe)}<div class="mi-vs"><i>VS</i></div><div class="mi-sparks">${Array.from({ length: 22 }, (_, i) => `<i style="--a:${Math.round((i * 360) / 22 + (i % 3) * 7)}deg;--d:${150 + (i % 5) * 52}px"></i>`).join('')}</div>
      <div class="mi-shade"></div><div class="mi-coin"><div class="mi-flip">${[-6, -3, 0, 3, 6].map((z) => `<i style="transform:translateZ(${z}px)"></i>`).join('')}<span class="f"><img src="${portraitOf(me.id)}" alt=""></span><span class="b"><img src="${portraitOf(foe.id)}" alt=""></span></div></div><div class="mi-first"><b>${first === 0 ? U('You go first', 'คุณได้เริ่มก่อน') : U('You go second', 'คุณได้เริ่มทีหลัง')}</b><small>${first === 0 ? U('The enemy gets The Coin', 'ศัตรูได้รับเหรียญ') : U('You get The Coin', 'คุณได้รับเหรียญ')}</small></div></div><div class="mi-skip">${matchMedia('(pointer: coarse)').matches ? U('Tap to skip', 'แตะเพื่อข้าม') : U('Click to skip', 'คลิกเพื่อข้าม')}</div>`;
    el.insertAdjacentHTML('beforeend', barHTML()); rootEl.appendChild(el); const q = (s) => el.querySelector(s), anims = []; let live = true;
    const go = (n, frames, o) => { const a = n.animate(frames, { fill: 'both', easing: 'cubic-bezier(.2,.8,.2,1)', ...o, duration: o.duration * k, delay: (o.delay || 0) * k }); anims.push(a); return a; };
    let open = !loading, skip = false, stopBar = loading ? watch(el, loading) : () => {}; const showBar = setTimeout(() => el.classList.add('loading'), 900 * k); // the bar only shows when the line is slow
    const timers = []; const at = (ms, fn) => timers.push(setTimeout(() => live && fn(), ms * k));
    return new Promise((done) => {
      const end = () => { if (!live) return; if (!open) { skip = true; return; } live = false; stopBar(); clearTimeout(showBar); timers.forEach(clearTimeout); window.removeEventListener('keydown', key, true); el.classList.add('out'); setTimeout(() => { anims.forEach((a) => a.cancel()); el.remove(); }, 200); done(); };
      const key = (e) => { if (e.code === 'Space' || e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); } };
      window.addEventListener('keydown', key, true); el.addEventListener('pointerdown', (e) => { e.stopPropagation(); end(); }); el.addEventListener('click', (e) => e.stopPropagation());
      const L = q('.mi-hero.l'), R = q('.mi-hero.r');
      go(q('.mi-bg'), [{ clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(76% at 50% 50%)' }], { duration: 260 });
      go(L, [{ transform: 'translateX(-130vw) rotate(-7deg)' }, { transform: 'translateX(14px) rotate(1deg)', offset: 0.8 }, { transform: 'none' }], { duration: 430, delay: 120, easing: 'cubic-bezier(.6,0,.9,.5)' });
      go(R, [{ transform: 'translateX(130vw) rotate(7deg)' }, { transform: 'translateX(-14px) rotate(-1deg)', offset: 0.8 }, { transform: 'none' }], { duration: 430, delay: 120, easing: 'cubic-bezier(.6,0,.9,.5)' });
      go(q('.mi-vs'), [{ transform: 'translate(-50%,-50%) scale(3.4)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(.9)', opacity: 1, offset: 0.7 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }], { duration: 230, delay: 440, easing: 'ease-in' });
      at(470, () => { sfx.vsSlam && sfx.vsSlam(); el.classList.add('hit'); triggerShake(14); });
      // each portrait flies to the hero's own frame on the board
      const fly = (n, sel) => { const a = n.querySelector('span').getBoundingClientRect(), b = $(sel + ' .hero-frame').getBoundingClientRect(), z = b.height / a.height; n.querySelector('span').animate([{ transform: 'none' }, { transform: `translate(${b.left + b.width / 2 - a.left - a.width / 2}px,${b.top + b.height / 2 - a.top - a.height / 2}px) scale(${z})`, opacity: 1, offset: 0.86 }, { transform: `translate(${b.left + b.width / 2 - a.left - a.width / 2}px,${b.top + b.height / 2 - a.top - a.height / 2}px) scale(${z})`, opacity: 0 }], { duration: 430 * k, easing: 'cubic-bezier(.6,0,.3,1)', fill: 'forwards' }); };
      // the two stay face to face until the board behind them is complete
      const leave = () => { open = true; stopBar(); clearTimeout(showBar); el.classList.remove('loading'); if (skip) return end();
        at(0, () => { el.classList.add('away'); go(q('.mi-bg'), [{ opacity: 1 }, { opacity: 0 }], { duration: 380 }); go(q('.mi-vs'), [{ opacity: 1, transform: 'translate(-50%,-50%) scale(1)' }, { opacity: 0, transform: 'translate(-50%,-50%) scale(1.5)' }], { duration: 200 }); fly(L, '#hero-0'); fly(R, '#hero-1'); sfx.draw && sfx.draw(); });
        at(380, () => { for (const s of ['#hero-0', '#hero-1']) { const r = $(s + ' .hero-frame').getBoundingClientRect(); VFX.land && VFX.land(stagePt(r.left + r.width / 2, r.top + r.height * 0.7), 1.1, 'gold'); } sfx.land && sfx.land(1); });
        // the coin: your face on one side, the enemy's on the other. Tossed high, two bounces, up on its edge as if the other one had it, and over
        const F = first === 0 ? 2520 : 2700, C = TOSS.ms, kf = (l) => l.map(([t, f, easing]) => ({ ...f, offset: t / C, ...(easing ? { easing } : {}) })), pos = (y, z, r = 0) => ({ transform: `translate(-50%,${y}%) scale(${z}) rotate(${r}deg)` }), turn = (d) => ({ transform: `rotateX(${d}deg)` }), UP = 'cubic-bezier(.2,.65,.45,1)', DOWN = 'cubic-bezier(.55,0,.8,.35)';
        at(TOSS.at, () => { el.classList.add('toss'); sfx.coinFlip && sfx.coinFlip();
          go(q('.mi-coin'), kf([[0, { ...pos(130, 0.5, -16), opacity: 0 }, UP], [110, { opacity: 1 }], [TOSS.top, pos(-128, 1.24, -10), DOWN], [TOSS.land[0], pos(-50, 1, 5), UP], [1400, pos(-98, 1.08, -4), DOWN], [TOSS.land[1], pos(-50, 1, 2), UP], [1800, pos(-66, 1.02), DOWN], [TOSS.land[2], pos(-50, 1)], [C, { ...pos(-50, 1), opacity: 1 }]]), { duration: C, easing: 'linear' });
          go(q('.mi-flip'), kf([[0, turn(0)], [TOSS.land[0], turn(1800)], [TOSS.land[1], turn(F - 300), 'cubic-bezier(.3,.6,.5,1)'], [2060, turn(F - 142), 'ease-in-out'], [2560, turn(F - 99), 'ease-in-out'], [2760, turn(F - 84), 'cubic-bezier(.6,0,.95,.5)'], [TOSS.fall, turn(F), 'ease-out'], [TOSS.fall + 80, turn(F - 9), 'ease-in'], [C, turn(F)]]), { duration: C, easing: 'linear' });
          go(q('.mi-shade'), kf([[0, { transform: 'translate(-50%,-50%) scale(.5)', opacity: 0 }, UP], [TOSS.top, { transform: 'translate(-50%,-50%) scale(.45)', opacity: 0.25 }, DOWN], [TOSS.land[0], { transform: 'translate(-50%,-50%) scale(1)', opacity: 0.8 }, UP], [1400, { transform: 'translate(-50%,-50%) scale(.75)', opacity: 0.5 }, DOWN], [TOSS.land[1], { transform: 'translate(-50%,-50%) scale(1)', opacity: 0.8 }], [C, { transform: 'translate(-50%,-50%) scale(1)', opacity: 0.8 }]]), { duration: C, easing: 'linear' }); });
        const spot = () => { const r = q('.mi-shade').getBoundingClientRect(); return stagePt(r.left + r.width / 2, r.top + r.height / 2); };
        TOSS.land.forEach((t, i) => at(TOSS.at + t, () => { sfx.coin && sfx.coin(); if (!i && VFX.land) VFX.land(spot(), 0.7, 'gold'); }));
        at(TOSS.at + TOSS.fall, () => { sfx.land && sfx.land(1); sfx.coin && sfx.coin(); if (VFX.land) VFX.land(spot(), 1.1, 'gold'); el.classList.add('said', first === 0 ? 'mine' : 'theirs'); });
        at(TOSS.at + C + TOSS.read, end); };
      Promise.all([loading ? loading.ready : null, new Promise((r) => setTimeout(r, 1120 * k))]).then(() => { if (live) leave(); });
    });
  }
  return { playIntro, waitLoading };
}
