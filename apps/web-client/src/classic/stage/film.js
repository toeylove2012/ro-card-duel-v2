// Plays a Titan's last skill as a film (fx/ultimate.js) over the whole screen: the board drains to grey, the film runs, and
// `impact` resolves when the blast tears it open, so the damage is played on the real board underneath.
import { warm } from '../hd.js';
import { createUltimate, planUltimate, ZAN } from '../fx/ultimate.js';
import { U } from './common.js';

// where the eyes are in the art (0..1), per film
const FILMS = { samurai: { eyes: [[0.617, 0.285], [0.668, 0.287]] } };
const COARSE = (() => { try { return matchMedia('(pointer: coarse)').matches; } catch { return false; } })();

// (kept here, not in classic.css: the card Inspect screen plays the film too, outside a duel)
const CSS = `
#ultFilm{position:fixed;inset:0;z-index:40;overflow:hidden;cursor:pointer}
#ultFilm canvas{position:absolute;inset:0;width:100%;height:100%}
.uf-bar{position:absolute;left:0;right:0;height:9%;background:#000;transition:transform .32s cubic-bezier(.2,.8,.2,1)}
.uf-bar.t{top:0;transform:translateY(-100%)}.uf-bar.b{bottom:0;transform:translateY(100%)}
#ultFilm.on .uf-bar{transform:none}#ultFilm.open .uf-bar.t{transform:translateY(-100%)}#ultFilm.open .uf-bar.b{transform:translateY(100%)}
.uf-zan{position:absolute;right:3.5%;top:15%;height:46%;aspect-ratio:1;fill:#0a0809;opacity:0;transform:scale(1.9) rotate(-9deg)}
.uf-name{position:absolute;left:5%;bottom:12.5%;color:#fff;opacity:0;transform:translateX(-7%) skewX(-8deg)}
.uf-name b{display:block;font:italic 900 clamp(30px,13vh,120px)/.95 'Arial Black','Segoe UI Black',Impact,system-ui,sans-serif;letter-spacing:-.035em;text-transform:uppercase;text-shadow:0 0 .35em #ff1030aa,0 .03em 0 #000}
.uf-name small{display:block;margin-top:.5em;font:700 clamp(12px,3.4vh,26px)/1.2 system-ui,'Noto Sans Thai',sans-serif;color:#ffd7d2;text-shadow:0 1px 4px #000}
#ultFilm.named .uf-zan{opacity:.93;transform:rotate(-6deg);transition:transform .16s cubic-bezier(.1,.9,.2,1),opacity .06s}
#ultFilm.named .uf-name{opacity:1;transform:skewX(-8deg);transition:transform .34s .1s cubic-bezier(.08,.9,.2,1),opacity .1s .1s}
.uf-skip{position:absolute;right:2.5%;bottom:2.2%;font:600 12px system-ui,'Noto Sans Thai',sans-serif;color:#ffffff80;opacity:0;transition:opacity .4s 1s}
#ultFilm.on .uf-skip{opacity:1}#ultFilm.cut .uf-skip{opacity:.6}#ultFilm.open .uf-skip{opacity:0;transition:none}
#ultFilm.open{pointer-events:none}`;

export function mountFilm(X) {
  if (!document.getElementById('film-css')) { const st = document.createElement('style'); st.id = 'film-css'; st.textContent = CSS; document.head.appendChild(st); }
  const { V, rootEl, stage, sfx, cardArtImg, elOfRef } = X;
  const loaded = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; setTimeout(() => res(i.complete && i.naturalWidth ? i : null), 1500); });
  const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.height / 2 }; };
  // from: the Titan's ref · targets: [{ ref, img }] · returns { impact, done } or null when it cannot be shown (the caller falls back)
  function playFilm({ film, card, from, targets, title, sub }) {
    const F = FILMS[film], calm = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } })(); if (!F || calm) return null;
    const w = window.innerWidth, h = window.innerHeight, sEl = elOfRef(from), src = box(sEl && (sEl.querySelector('.m-body') || sEl)) || { x: w / 2, y: h * 0.6, r: h * 0.09 };
    const T = targets.map((t) => { const e = elOfRef(t.ref), b = box(e && (e.querySelector('.m-body') || e)); return b && { ...b, img: t.img }; }).filter(Boolean); if (!T.length) return null;
    const ov = document.createElement('div'); ov.id = 'ultFilm';
    ov.innerHTML = `<canvas></canvas><div class="uf-bar t"></div><div class="uf-bar b"></div>
      <svg class="uf-zan" viewBox="0 0 100 100" aria-hidden="true"><defs><filter id="ufInk" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="3" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="5"/></filter></defs><path d="${ZAN}" filter="url(#ufInk)"/></svg>
      <div class="uf-name"><b></b><small></small></div><div class="uf-skip"></div>`;
    ov.querySelector('b').textContent = title; ov.querySelector('small').textContent = sub; ov.querySelector('.uf-skip').textContent = U('Tap to skip', 'แตะเพื่อข้าม');
    const canvas = ov.querySelector('canvas'), P = planUltimate({ targets: T, w, h }); rootEl.appendChild(ov); void ov.offsetWidth; ov.classList.add('on'); stage.classList.add('ink');
    let hit, end; const impact = new Promise((r) => { hit = r; }), done = new Promise((r) => { end = r; });
    let film3 = null, t = 0, last = 0, stop = false, mean = 16, frames = 0, q = COARSE ? 1.15 : Math.min(1, 1100 / h), slow = false; const Q_MAX = Math.max(q, Math.min(window.devicePixelRatio || 1, 1100 / h, 2.2)); const fired = new Set();
    const once = (k, at, fn) => { if (t >= at && !fired.has(k)) { fired.add(k); fn(); } };
    const S = (n, ...a) => { try { sfx[n] && sfx[n](...a); } catch {} };
    function close() { if (stop) return; stop = true; stage.classList.remove('ink'); rootEl.classList.remove('film-on'); hit(); ov.remove(); if (film3) film3.destroy(); end(); }
    function frame(now) {
      if (stop) return; requestAnimationFrame(frame);
      const dt = last ? Math.min(66, now - last) : 16; last = now; t += (dt / 1000) * V.SPEED; mean += (dt - mean) * 0.15;
      if (frames > 14 && mean < 18.5 && q < Q_MAX && !slow) { q = Math.min(Q_MAX, q * 1.28); film3.setQuality(q); frames = 0; } // it runs freely: sharper
      if (++frames > 10 && mean > 25 && q > 0.42) { slow = true; q = Math.max(0.42, q * 0.8); film3.setQuality(q); frames = 0; mean = 16; } // slower phone: fewer pixels, same film
      once('drain', 0, () => S('filmDrain'));
      once('eyes', P.eyes, () => { S('filmEyes'); rootEl.classList.add('film-on'); ov.classList.add('wide'); });
      once('ink', P.ink, () => S('filmInk')); once('name', P.ink + 0.16, () => ov.classList.add('named')); once('field', P.field - 0.04, () => { ov.classList.remove('named'); ov.classList.add('cut'); });
      P.cuts.forEach((c, i) => once('c' + i, P.field + c.t, () => S('filmCut', i)));
      once('sheath', P.sheath, () => S('filmSheath')); once('click', P.click, () => S('filmClick')); once('sun', P.blast, () => S('filmSun')); once('boom', P.blast + 0.30, () => S('filmBlast'));
      once('board', P.blast + 0.62, () => { rootEl.classList.remove('film-on'); stage.classList.remove('ink'); ov.classList.add('open'); }); once('impact', P.impact + 0.42, hit);
      // the camera: a jolt on every cut, a long one on the blast
      let j = 0; for (const c of P.cuts) { const a = t - P.field - c.t; if (a > 0) j = Math.max(j, Math.exp(-a * 22) * 0.010); } { const a = t - P.blast - 0.30; if (a > 0) j = Math.max(j, Math.exp(-a * 3.2) * 0.020); }
      canvas.style.transform = j > 0.0004 ? `translate(${((Math.random() - 0.5) * 2 * j * h).toFixed(1)}px,${((Math.random() - 0.5) * 2 * j * h).toFixed(1)}px) scale(${(1 + j * 2.2).toFixed(4)})` : '';
      film3.draw(t); if (t >= P.end) close();
    }
    (async () => {
      const [art, pic, ...tp] = await Promise.all([warm(cardArtImg(card)).then((im) => im || loaded(cardArtImg(card))), loaded(cardArtImg(card)), ...T.map((x) => loaded(x.img))]);
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30))); // let the grey start before the shaders compile
      try { film3 = art && createUltimate({ canvas, art, eyes: F.eyes, src: { ...src, img: pic }, targets: T.map((x, i) => ({ ...x, img: tp[i] || pic })), w, h, quality: q }); } catch (e) { console.warn(e); film3 = null; }
      if (!film3 || !ov.isConnected) { close(); return; }
      requestAnimationFrame(frame);
    })();
    setTimeout(() => close(), 14000 / V.SPEED); // never leave the screen covered (a sleeping tab, a lost context)
    canvas.addEventListener('webglcontextlost', close);
    ov.addEventListener('click', (e) => { e.stopPropagation(); if (film3 && t < P.blast) { t = P.blast; for (const k of ['drain', 'eyes', 'ink', 'name', 'field', 'sheath', 'click', ...P.cuts.map((_, i) => 'c' + i)]) fired.add(k); rootEl.classList.add('film-on'); ov.classList.remove('named'); ov.classList.add('wide', 'cut'); } });
    return { impact, done, close };
  }
  return { playFilm };
}

// Watch it from the card Inspect screen: no duel, five stand-in targets. resolves when it is over
export function previewFilm({ card, art, targets, sfx }) {
  const last = card.titan.find((s) => s.last), root = document.createElement('div'), w = window.innerWidth, h = window.innerHeight, un = Math.min(w / 16, h / 9);
  root.style.cssText = 'position:fixed;inset:0;z-index:9000'; const spot = (x, y) => { const e = document.createElement('div'); e.style.cssText = `position:absolute;left:${x - un * 0.62}px;top:${y - un * 0.73}px;width:${un * 1.24}px;height:${un * 1.46}px`; root.appendChild(e); return e; };
  const me = spot(w / 2, h * 0.6), foes = targets.map((_, i) => (i === targets.length - 1 ? spot(w / 2, h * 0.14) : spot(w / 2 + (i - (targets.length - 2) / 2) * un * 1.5, h * 0.4))); document.body.appendChild(root);
  const film = mountFilm({ V: { SPEED: 1 }, rootEl: root, stage: document.createElement('div'), sfx, cardArtImg: () => art, elOfRef: (k) => (k === 'me' ? me : foes[k]) })
    .playFilm({ film: last.film, card, from: 'me', targets: targets.map((img, i) => ({ ref: i, img })), title: last.name, sub: U(last.text, last.textTH).replace(/<[^>]+>/g, '') });
  if (!film) { root.remove(); return Promise.resolve(false); }
  return film.done.then(() => { root.remove(); return true; });
}
