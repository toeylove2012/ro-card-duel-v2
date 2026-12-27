// The start of a duel: the two heroes slam together, fly to their places, and the coin says who goes first. A click or Space skips it.
import { U } from './common.js';

export function mountIntro(X) {
  const { $, V, VFX, asset, portraitOf, rootEl, sfx, stagePt, triggerShake } = X;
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
      <div class="mi-coin"><img src="${asset('/assets/toys/coin_3d.webp')}" alt=""></div><div class="mi-first"><b>${first === 0 ? U('You go first', 'คุณได้เริ่มก่อน') : U('You go second', 'คุณได้เริ่มทีหลัง')}</b><small>${first === 0 ? U('The enemy gets The Coin', 'ศัตรูได้รับเหรียญ') : U('You get The Coin', 'คุณได้รับเหรียญ')}</small></div></div><div class="mi-skip">${matchMedia('(pointer: coarse)').matches ? U('Tap to skip', 'แตะเพื่อข้าม') : U('Click to skip', 'คลิกเพื่อข้าม')}</div>`;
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
        const spin = first === 0 ? 1800 : 1980; // it lands on the face or on the back
        at(360, () => { sfx.coinFlip && sfx.coinFlip(); go(q('.mi-coin'), [{ transform: 'translate(-50%,40%) scale(.35) rotateX(0deg)', opacity: 0 }, { transform: `translate(-50%,-150%) scale(1.15) rotateX(${spin * 0.55}deg)`, opacity: 1, offset: 0.46, easing: 'cubic-bezier(.5,0,.9,.5)' }, { transform: `translate(-50%,-50%) scale(1) rotateX(${spin}deg)`, opacity: 1, offset: 0.9 }, { transform: `translate(-50%,-50%) scale(1) rotateX(${spin}deg)`, opacity: 1 }], { duration: 640 }); });
        at(940, () => { sfx.coin && sfx.coin(); el.classList.add('said'); });
        at(1730, end); };
      Promise.all([loading ? loading.ready : null, new Promise((r) => setTimeout(r, 1120 * k))]).then(() => { if (live) leave(); });
    });
  }
  return { playIntro, waitLoading };
}
