// Plays a finisher as a film over the whole screen: a Colossus's last skill (fx/ultimate.js) or the last techniques of Gojo and Sukuna
// (fx/films.js). The board drains to grey, the film runs, and `impact` resolves when it tears open, so the damage is played on the
// real board underneath. A film is a plan (when things happen) and draw(t); this file is the projector.
import { warm } from '../hd.js';
import { createUltimate, planUltimate, ZAN } from '../fx/ultimate.js';
import { createFilmGovernor } from '../fx/governor.js';
import { createFilm, planFilm, FILM_SPECS } from '../fx/films.js';
import { U } from './common.js';

const SAMURAI = { eyes: [[0.633, 0.277], [0.667, 0.285]] }; // where the eyes are in the art (0..1)
export const FILM_OF = { jjk_hollow_purple: 'purple', jjk_unlimited_void: 'void', sk_fuga: 'fuga', sk_world_slash: 'world', sk_malevolent_shrine: 'shrine', sig_asura_strike: 'ro_asura', mg_fire_ball: 'ro_meteor', sig_tetra_vortex: 'ro_meteor', th_sonic_b: 'ro_sonic', sl_monarchs_domain: 'sl_arise', mvp_card_dark_lord: 'dl_meteor', mvp_card_ifrit: 'ifrit_breath', mvp_card_naght: 'naght_cross', mvp_card_entweihen: 'crothen_thorns', rz_emilia: 'emilia_frost', jjk_nanami: 'nanami_ratio', rz_crusch: 'crusch_gale' }; // a spell, or a minion whose Arrival hits hard
export const filmHero = (film) => FILM_SPECS[film] && FILM_SPECS[film].hero; // whose portrait the film needs // spells that are a film
export const filmFits = (id, amts) => amts.length > 0 && Math.max(...amts) >= ((FILM_SPECS[FILM_OF[id]] || {}).min || 1); // a minion's film needs a blow to show
export const filmOfCard = (d) => (d ? FILM_OF[d.id] || ((d.titan || []).find((s) => s.film) || {}).film || null : null);
const calmNow = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
// one brush character per film (outlines from Noto Serif CJK, SIL OFL 1.1): purple, nothing, open, take apart, kitchen
const GLYPH = { samurai: ZAN,
  purple: 'M62 76 61 77C68 81 76 88 80 95C92 99 96 77 62 76ZM31 74C26 81 16 90 7 95L7 96C19 93 32 88 39 82C41 83 42 82 43 81ZM20 47 19 47C24 51 30 56 33 61C39 64 43 57 38 51C43 49 49 46 53 44C55 44 56 44 56 43L44 37L54 34L54 32L38 34V23H51C53 23 54 22 54 21C51 18 45 12 45 12L40 20H38V7C41 7 42 6 42 4L28 3V35L22 35V16C24 15 25 14 25 13L13 12V36L4 36L10 48C11 48 12 47 12 46C25 43 34 40 42 38C40 41 37 45 35 49C31 47 26 46 20 47ZM81 9C78 12 72 16 66 19V7C68 6 69 6 69 4L55 3V34C55 41 57 43 67 43H76C92 43 96 41 96 36C96 35 95 33 92 32L92 23H91C89 27 88 31 87 32C86 33 85 33 84 33C83 33 80 33 77 33H69C66 33 66 33 66 31V23C74 22 81 20 87 18C89 19 91 19 92 18ZM61 45C56 51 46 59 36 64C23 65 13 65 6 64L11 76C12 76 13 76 14 74L45 71V97H47C53 97 56 95 56 95V70C65 69 72 68 78 67C81 70 83 73 84 76C96 81 102 58 68 56L67 57C70 59 73 61 75 64L44 64C54 61 64 56 70 52C72 52 73 51 74 50Z',
  void: 'M21 72C20 78 14 84 9 85C6 87 4 89 5 93C6 97 11 98 15 96C20 93 26 85 22 72ZM34 73 33 73C34 79 35 86 34 93C42 102 54 85 34 73ZM51 73 50 73C54 79 58 87 58 94C67 102 77 82 51 73ZM70 72 69 72C76 78 83 87 85 95C97 102 104 78 70 72ZM35 45V66H28V45ZM45 45H52V66H45ZM35 43H28V22H35ZM45 43V22H52V43ZM62 45H69V66H62ZM62 43V22H69V43ZM23 3C18 16 10 29 4 37L5 38C9 36 14 33 18 29V43H3L4 45H18V66H4L5 69H94C95 69 96 68 97 67C93 63 87 58 87 58L81 66H80V45H94C96 45 97 45 97 44C93 40 87 35 87 35L81 43H80V22H91C92 22 93 22 93 21C89 17 82 11 82 11L76 19H28L28 19C30 17 32 14 34 11C36 11 38 11 38 10Z',
  fuga: 'M52 50V65H43L43 62V50ZM20 65 21 68H33C32 76 30 85 22 92L22 93C37 86 42 77 43 68H52V92H54C59 92 62 90 62 89V68H73C75 68 76 67 76 66C73 63 67 58 67 58L62 65H62V50H72C73 50 74 50 74 49C71 45 65 40 65 40L59 47H22L23 50H33V62V65ZM32 12V22H17V12ZM5 9V97H7C13 97 17 94 17 93V37H32V42H34C37 42 42 39 43 39V14C44 13 46 12 46 12L36 4L31 9H17L5 4ZM17 24H32V34H17ZM79 12V22H63V12ZM52 9V41H54C58 41 63 39 63 38V37H79V82C79 83 78 84 77 84C75 84 67 83 67 83V85C71 86 73 87 74 89C75 90 76 93 76 97C89 96 90 91 90 83V14C92 14 94 13 95 12L83 3L78 9H64L52 5ZM63 24H79V34H63Z',
  world: 'M29 18C28 22 27 26 25 30H21L15 28C18 25 20 22 22 18ZM17 4C14 17 9 29 3 37L4 37C6 36 8 35 10 33V50C10 65 10 81 3 95L4 95C14 87 17 76 18 65H37V83C37 84 36 85 35 85C33 85 24 84 24 84V86C28 86 30 87 31 89C33 90 33 93 33 96C45 95 46 91 46 84V43L46 44C60 38 68 28 71 15H80C80 24 79 29 78 30C78 31 77 31 76 31C74 31 70 31 68 30V32C71 32 73 33 74 35C75 36 75 39 75 41C80 41 83 40 85 39C89 36 90 30 91 16C93 16 94 16 94 15L85 7L80 12H46L47 15H59C58 26 55 35 46 42V34C48 34 50 33 50 32L40 24L36 30H28C32 27 37 22 40 19C42 19 43 19 44 18L34 10L29 15H24L27 10C29 10 30 9 30 8ZM19 32H24V46H19ZM19 49H24V63H19C19 58 19 54 19 50ZM37 32V46H32V32ZM37 49V63H32V49ZM53 43C52 52 49 61 46 68L48 68C51 66 54 62 56 59H66V72H47L48 75H66V96H68C72 96 76 94 76 93V75H94C96 75 97 75 97 74C93 70 87 65 87 65L82 72H76V59H92C93 59 94 58 94 57C91 54 85 50 85 50L80 56H76V45C79 45 79 44 80 43L66 42V56H58C59 54 60 51 61 48C63 49 65 48 65 47Z',
  shrine: 'M61 45 59 46C61 51 63 59 63 66C71 74 81 58 61 45ZM75 21V38H60L61 40C58 37 53 33 53 33L49 39H45V31H60C62 31 62 31 63 30C59 27 54 23 54 23L49 29H45V23C48 23 48 22 48 21L35 20V29H22L23 31H35V39H23L24 42H59C61 42 62 42 62 41L62 41H75V83C75 84 75 85 73 85C71 85 61 84 61 84V85C66 86 68 87 70 89C71 90 72 93 72 96C84 95 86 91 86 84V41H94C96 41 97 40 97 39C94 36 90 31 90 31L86 37V25C88 24 89 23 89 22ZM25 49V67H26L28 67C30 70 31 75 30 79C37 86 47 73 30 67C32 66 34 65 34 65V63H46V66H48C51 66 56 65 56 64V53C57 52 58 52 59 51L50 44L45 49H34L25 45ZM34 60V52H46V60ZM45 66C44 70 43 77 42 81C32 82 24 83 19 83L25 95C26 94 27 93 28 92C44 87 55 83 63 80L63 78L45 80C48 78 51 74 54 72C56 72 57 71 57 70ZM11 15V41C11 59 10 78 3 94L4 94C21 80 22 58 22 41V18H93C95 18 96 17 96 16C92 13 85 7 85 7L80 15H57V8C60 8 61 7 61 5L46 4V15H23L11 11Z' };
const COARSE = (() => { try { return matchMedia('(pointer: coarse)').matches; } catch { return false; } })();

// a phone began every film at 1.15 px per CSS px (414 lines on a 720 line screen) and only then grew: a two-second film was over before it was sharp.
// It starts at what this phone managed last time; the first time at 1.6, or its own pixels if there are fewer
const Q_KEY = 'ro_film_q_v1', startQ = (h) => { let k = 0; try { k = +localStorage.getItem(Q_KEY) || 0; } catch {} return Math.max(0.9, Math.min(k || 1.6, window.devicePixelRatio || 1, 1100 / h, 2.2)); };

// (kept here, not in classic.css: the card Inspect screen plays the film too, outside a duel)
const CSS = `
#ultFilm{position:fixed;inset:0;z-index:40;overflow:hidden;cursor:pointer}
#ultFilm canvas{position:absolute;inset:0;width:100%;height:100%}
.uf-bar{position:absolute;left:0;right:0;height:9%;background:#000;transition:transform .32s cubic-bezier(.2,.8,.2,1)}
.uf-bar.t{top:0;transform:translateY(-100%)}.uf-bar.b{bottom:0;transform:translateY(100%)}
#ultFilm.on .uf-bar{transform:none}#ultFilm.open .uf-bar.t{transform:translateY(-100%)}#ultFilm.open .uf-bar.b{transform:translateY(100%)}
.uf-zan{position:absolute;right:3.5%;top:15%;height:46%;aspect-ratio:1;fill:var(--uf-ink,#0a0809);opacity:0;transform:scale(1.9) rotate(-9deg)}
.uf-name{position:absolute;left:5%;bottom:12.5%;color:#fff;opacity:0;transform:translateX(-7%) skewX(-8deg)}
.uf-name b{display:block;font:italic 900 clamp(30px,13vh,120px)/.95 'Arial Black','Segoe UI Black',Impact,system-ui,sans-serif;letter-spacing:-.035em;text-transform:uppercase;text-shadow:0 0 .35em var(--uf-glow,#ff1030aa),0 .03em 0 #000}
.uf-name em{display:block;margin-bottom:.35em;font:italic 800 clamp(13px,4.2vh,36px)/1 system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#ffffffd9;text-shadow:0 0 .6em var(--uf-glow,#ff1030aa),0 1px 4px #000}.uf-name em:empty{display:none}
.uf-name small{display:block;max-width:62vw;margin-top:.5em;font:700 clamp(12px,3.4vh,26px)/1.2 system-ui,'Noto Sans Thai',sans-serif;color:#ffd7d2;text-shadow:0 1px 4px #000}
#ultFilm.named .uf-zan{opacity:.93;transform:rotate(-6deg);transition:transform .16s cubic-bezier(.1,.9,.2,1),opacity .06s}
#ultFilm.named .uf-name{opacity:1;transform:skewX(-8deg);transition:transform .34s .1s cubic-bezier(.08,.9,.2,1),opacity .1s .1s}
.uf-skip{position:absolute;right:2.5%;bottom:2.2%;font:600 12px system-ui,'Noto Sans Thai',sans-serif;color:#ffffff80;opacity:0;transition:opacity .4s 1s}
#ultFilm.lit .uf-zan{filter:drop-shadow(0 0 14px var(--uf-glow)) drop-shadow(0 0 3px #000)}#ultFilm.on .uf-skip{opacity:1}#ultFilm.cut .uf-skip{opacity:.6}#ultFilm.open .uf-skip{opacity:0;transition:none}
#ultFilm.open{pointer-events:none}
.uf-slash{position:absolute;left:-4%;bottom:10.5%;min-width:58%;padding:1.6vh 9% 1.8vh 9%;color:#fff;transform:rotate(-8deg) translateX(-112%);transform-origin:0 100%;background:linear-gradient(90deg,#000000e6 55%,#00000000);overflow:hidden}
.uf-slash::before,.uf-slash::after{content:'';position:absolute;left:0;right:0;height:3px;background:linear-gradient(90deg,var(--uf-glow) 60%,transparent)}.uf-slash::before{top:0}.uf-slash::after{bottom:0}
.uf-slash b{display:block;font:italic 900 clamp(26px,10.5vh,100px)/1 'Arial Black','Segoe UI Black',Impact,system-ui,sans-serif;letter-spacing:.02em;text-transform:uppercase;white-space:nowrap;text-shadow:0 0 .3em var(--uf-glow),0 .04em 0 #000}
.uf-slash small{display:block;margin-top:.35em;font:800 clamp(12px,3.3vh,28px)/1.25 system-ui,'Noto Sans Thai',sans-serif;letter-spacing:.2em;text-transform:uppercase;white-space:nowrap;color:var(--uf-glow);text-shadow:0 1px 4px #000}.uf-slash small:lang(th){letter-spacing:.04em}
.uf-slash i{position:absolute;top:-20%;bottom:-20%;left:-30%;width:16%;background:linear-gradient(90deg,transparent,#ffffffd0,transparent);transform:skewX(-24deg)}
#ultFilm.named .uf-slash{transform:rotate(-8deg);transition:transform .26s cubic-bezier(.06,.92,.2,1)}#ultFilm.named .uf-slash i{left:120%;transition:left .5s .12s ease-out}
#ultFilm.cut .uf-slash{transform:rotate(-8deg) translateX(112%);opacity:0;transition:transform .16s ease-in,opacity .16s}`;

const seen = new WeakMap(); // duel -> the lib films it has shown
export function mountFilm(X) {
  if (!document.getElementById('film-css')) { const st = document.createElement('style'); st.id = 'film-css'; st.textContent = CSS; document.head.appendChild(st); }
  const { V, rootEl, stage, sfx, cardArtImg, elOfRef } = X;
  const loaded = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; setTimeout(() => res(i.complete && i.naturalWidth ? i : null), 1500); });
  const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.height / 2 }; };
  // film: 'samurai' or a key of FILM_SPECS · card: whose art it is · from: the caster's ref · targets: [{ ref, img }] · hero: the caster's portrait
  // (FILM_SPECS films) · at: { x, y } in viewport px when nothing is hit. Returns { impact, done } or null when it cannot be shown
  // match: the duel (any object): the first time a `lib` film is seen in it, or when it kills (lethal), it runs in full; after that, brief
  function playFilm({ film, card, from, targets, title, sub, hero, at, match, lethal }) {
    if (X.ownMove && X.ownMove[film]) return X.ownMove[film](); // the engine trial (?demo=flambe)
    const spec = FILM_SPECS[film], sam = film === 'samurai'; if ((!spec && !sam) || calmNow()) return null; const lib = !!(spec && spec.lib); let brief = false; if (lib && match) { const s = seen.get(match) || new Set(); brief = s.has(film) && !lethal; s.add(film); seen.set(match, s); }
    const w = window.innerWidth, h = window.innerHeight, sEl = elOfRef(from), src = box(sEl && (sEl.querySelector('.m-body') || sEl)) || { x: w / 2, y: h * 0.6, r: h * 0.09 };
    const T = targets.map((t) => { const e = elOfRef(t.ref), b = box(e && (e.querySelector('.m-body') || e)); return b && { ...b, el: e, img: t.img || (e.querySelector('.m-body img') || {}).src }; }).filter(Boolean); if (sam && !T.length) return null;
    const dst = spec && spec.lift && T[0] ? { x: T[0].x, y: T[0].y } : T.length ? { x: T.reduce((a, q) => a + q.x, 0) / T.length, y: T.reduce((a, q) => a + q.y, 0) / T.length } : at || { x: w / 2, y: h * 0.36 };
    const ov = document.createElement('div'); ov.id = 'ultFilm'; if (spec) { ov.style.setProperty('--uf-ink', '#fff'); ov.style.setProperty('--uf-glow', spec.ink); ov.classList.add('lit'); }
    ov.innerHTML = `<canvas></canvas><div class="uf-bar t"></div><div class="uf-bar b"></div>
      <svg class="uf-zan" viewBox="0 0 100 100" aria-hidden="true"><defs><filter id="ufInk" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="3" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="5"/></filter></defs><path d="${GLYPH[film] || 'M0 0'}" filter="url(#ufInk)"/></svg>
      <div class="uf-name"><em></em><b></b><small></small></div><div class="uf-skip"></div>`; if (lib) { ov.querySelector('.uf-zan').remove(); ov.querySelector('.uf-name').outerHTML = `<div class="uf-slash"><em hidden></em><b></b><small lang="${U('en', 'th')}"></small><i></i></div>`; sub = U(...spec.sub); if (spec.title) title = U(...spec.title); }
    { const [kick, big] = /: /.test(title) ? title.split(/: (.*)/) : ['', title]; ov.querySelector('em').textContent = kick; ov.querySelector('b').textContent = big.replace(/\s*\(.*\)$/, ''); } ov.querySelector('small').textContent = sub.trim(); ov.querySelector('.uf-skip').textContent = U('Tap to skip', 'แตะเพื่อข้าม');
    const canvas = ov.querySelector('canvas'), P = sam ? planUltimate({ targets: T, w, h }) : planFilm(film, brief); rootEl.appendChild(ov); void ov.offsetWidth; ov.classList.add('on'); stage.classList.add('ink');
    const up = spec && spec.lift && T[0] && T[0].el, lift = (on) => { if (up) up.style.opacity = on ? '0' : ''; }; // it cannot be in the air and on the board at once
    let hit, end; const impact = new Promise((r) => { hit = () => { lift(false); r(); }; }), done = new Promise((r) => { end = r; });
    let film3 = null, t = 0, last = 0, stop = false, frames = 0, q = COARSE ? startQ(h) : Math.min(1, 1100 / h); const gov = createFilmGovernor(q, Math.max(q, Math.min(window.devicePixelRatio || 1, 1100 / h, 2.2))); const fired = new Set();
    const once = (k, at, fn) => { if (t >= at && !fired.has(k)) { fired.add(k); fn(); } };
    const S = (n, ...a) => { try { sfx[n] && sfx[n](...a); } catch {} };
    function close() { if (stop) return; stop = true; if (COARSE && frames) try { localStorage.setItem(Q_KEY, String(Math.round(q * 100) / 100)); } catch {} stage.classList.remove('ink'); rootEl.classList.remove('film-on'); hit(); ov.remove(); if (film3) film3.destroy(); end(); }
    function frame(now) {
      if (stop) return; requestAnimationFrame(frame);
      const dt = last ? Math.min(66, now - last) : 16; last = now; t += (dt / 1000) * V.SPEED;
      if (++frames > 2) { const w = gov.frame(dt); if (w !== q) film3.setQuality(q = w); } // the first frames compile
      once('wide', P.wide ?? 0.32, () => { rootEl.classList.add('film-on'); ov.classList.add('wide'); });
      P.cues.forEach(([when, ...cue], i) => once('q' + i, when, () => S(...cue)));
      once('name', P.name, () => ov.classList.add('named')); once('unname', P.unname, () => { ov.classList.remove('named'); ov.classList.add('cut'); });
      once('board', P.open, () => { rootEl.classList.remove('film-on'); stage.classList.remove('ink'); ov.classList.add('open'); }); once('hit', P.hit, hit); if (t < P.hit) lift(true);
      let j = 0; for (const [a0, size, fade] of P.jolts) { const a = t - a0; if (a > 0) j = Math.max(j, Math.exp(-a * fade) * size); } // the camera
      canvas.style.transform = j > 0.0004 ? `translate(${((Math.random() - 0.5) * 2 * j * h).toFixed(1)}px,${((Math.random() - 0.5) * 2 * j * h).toFixed(1)}px) scale(${(1 + j * 2.2).toFixed(4)})` : '';
      film3.draw(t); if (t >= P.end) close();
    }
    (async () => {
      const fxp = spec && spec.fx ? await Promise.all(spec.fx.map((u) => loaded(X.asset ? X.asset(u) : document.baseURI + u.slice(1)))) : []; const big = (u) => warm(u).then((im) => im || loaded(u)), [art, pic, ...tp] = await Promise.all([big(cardArtImg(card)), sam ? loaded(cardArtImg(card)) : big(spec.self ? cardArtImg(card) : hero), ...(sam ? T.map((x) => loaded(x.img)) : up || (spec.lift && T[0]) ? [T[0].img ? loaded(T[0].img) : null] : [])]);
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30))); // let the grey start before the shaders compile
      try { film3 = art && !sam ? pic && createFilm({ id: film, brief, canvas, art: pic, card: art, fx: fxp, tgt: tp[0], rad: T[0] && T[0].r, src, dst, w, h, quality: q }) : art && createUltimate({ canvas, art, eyes: SAMURAI.eyes, src: { ...src, img: pic }, targets: T.map((x, i) => ({ ...x, img: tp[i] || pic })), w, h, quality: q }); } catch (e) { console.warn(e); film3 = null; }
      if (!film3 || !ov.isConnected) { close(); return; }
      requestAnimationFrame(frame);
    })();
    setTimeout(() => close(), 14000 / V.SPEED); // never leave the screen covered (a sleeping tab, a lost context)
    canvas.addEventListener('webglcontextlost', close);
    ov.addEventListener('click', (e) => { e.stopPropagation(); if (film3 && t < P.last) { t = P.last; P.cues.forEach(([when], i) => { if (when < P.last) fired.add('q' + i); }); for (const k of ['wide', 'name', 'unname']) fired.add(k); rootEl.classList.add('film-on'); ov.classList.remove('named'); ov.classList.add('wide', 'cut'); } });
    return { impact, done, close, burst: lib ? spec.burst : null };
  }
  return { playFilm, canFilm: (d) => !!(d && FILM_OF[d.id]) && !calmNow() };
}

// Watch it from the card Inspect screen: no duel, five stand-in targets. resolves when it is over
export function previewFilm({ card, art, hero, targets, sfx }) {
  const id = FILM_OF[card.id], last = id ? card : card.titan.find((s) => s.last), root = document.createElement('div'), w = window.innerWidth, h = window.innerHeight, un = Math.min(w / 16, h / 9);
  root.style.cssText = 'position:fixed;inset:0;z-index:9000'; const spot = (x, y) => { const e = document.createElement('div'); e.style.cssText = `position:absolute;left:${x - un * 0.62}px;top:${y - un * 0.73}px;width:${un * 1.24}px;height:${un * 1.46}px`; root.appendChild(e); return e; };
  const me = spot(w / 2, h * (id ? 0.78 : 0.6)), foes = targets.map((_, i) => (i === targets.length - 1 ? spot(w / 2, h * 0.14) : spot(w / 2 + (i - (targets.length - 2) / 2) * un * 1.5, h * 0.4))); document.body.appendChild(root);
  const film = mountFilm({ V: { SPEED: 1 }, rootEl: root, stage: document.createElement('div'), sfx, cardArtImg: () => art, elOfRef: (k) => (k === 'me' ? me : foes[k]) })
    .playFilm({ film: id || last.film, card, hero, from: 'me', targets: targets.map((img, i) => ({ ref: i, img })), title: last.name, sub: U(last.text, last.textTH || last.text).replace(/<[^>]+>/g, '') });
  if (!film) { root.remove(); return Promise.resolve(false); }
  return film.done.then(() => { root.remove(); return true; });
}
