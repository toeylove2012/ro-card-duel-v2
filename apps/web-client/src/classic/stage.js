// Classic-look duel stage: 1600x900 scaled stage, parchment board, hero portraits, fanned hands, canvas VFX.
// Pure view layer: reads engine state `g` and UI state `st`, never mutates game rules.
import { warm, faceOf } from './hd.js';
import cssText from './classic.css?raw';
import { STAGE_INNER } from './stageHtml.js';
import { createVFX } from './vfx.js';
import * as H from './helpers.js';
import { meleeFlight } from './melee.js';
import { damageNumber, sizeOfNumber, stackStep } from './stage/numbers.js';
import { BOARD_ART, charmRow, mainAura, signImg, STATE_ART } from './symbols.js';
import { makeCardMarkup, frameCss } from './cardMarkup.js';
import { isTH, ELEM_LABEL_TH, onLang, toggleLang } from './i18n.js';
import { U, LOCS, LOC_TINT } from './stage/common.js';
import { mountCombatLog } from './stage/combatLog.js';
import { mountDomain } from './stage/domain.js';
import { mountAmbient } from './stage/ambient.js';
import { mountPreview } from './stage/preview.js';
import { mountHistory } from './stage/history.js';
import { mountCorpses } from './stage/corpses.js';
import { entryOf, entryFrames } from './stage/entries.js';
import { mountDrawFx } from './stage/drawFx.js';
import { mountCast } from './stage/cast.js';
import { mountDuel } from './stage/duel.js';
import { BLOOD_DRIP } from './stage/bloodDrip.js';
import { windUp } from './stage/wind.js';
import { mountSpectacle } from './stage/spectacle.js';
import { mountTrap } from './stage/trap.js';
import { mountImpact } from './stage/impact.js';
import { mountFinish } from './stage/finish.js';
import { mountBoardToys } from './stage/boardToys.js';
import { mountWreck } from './stage/wreck.js';
import { startCardTilt } from './stage/cardTilt.js';
import { mountRope } from './stage/rope.js';
import { mountIntro } from './stage/intro.js';
import { mountPlayback } from './stage/playback.js';
import { mountCompactHud } from './stage/compactHud.js';
import { mountFpsMeter } from './stage/fpsMeter.js';
import { setHTML } from './stage/patch.js';
import { deskMode, boardUrl } from './boardPick.js';
import { mountFilm, FILM_OF, filmHero } from './stage/film.js';

const EXTRA_CSS = `
#clsRoot{position:fixed;inset:0;z-index:9000;background:#06080e;overflow:hidden}
#clsModal .mrow{display:flex;gap:18px;justify-content:center;flex-wrap:wrap;margin:14px 0}
#clsModal .card.mc{position:relative;left:auto;top:auto;transform:none;cursor:pointer;flex:none}
#clsModal .card.mc:hover{transform:scale(1.08)}
#clsModal .mull-panel .card.mc:hover{transform:none}
@media (hover:hover){#clsModal .mull-panel .card.mc:hover{transform:translateY(-5px)}}
#clsModal .panel{max-width:1280px;max-height:840px;overflow:auto}
#clsModal .pickb{display:flex;align-items:center;gap:18px;width:400px;padding:16px 18px;border-radius:14px;border:2px solid #d9b46a;background:linear-gradient(#3c2a16,#1b1208);color:#f3e1b6;cursor:pointer;text-align:left}
#clsModal .pickb img{width:128px;height:128px;flex:none;border-radius:50%;object-fit:cover;border:3px solid #d9b46a}#clsModal .pickb b{display:block;font:800 27px/1.15 Georgia,'Noto Sans Thai',serif;color:#ffe49c}#clsModal .pickb small{display:block;margin-top:6px;font:600 16px/1.35 system-ui,'Noto Sans Thai',sans-serif}
#clsModal .pickb:hover{filter:brightness(1.2)}
#clsModal .forge{display:flex;gap:14px;justify-content:center;margin:12px 0}
#clsModal .forge .tipbox{background:#0b0e16f2;border:1.5px solid #d9b46a88;border-radius:10px;padding:10px 14px;min-width:230px;text-align:left;font-size:14px}
#clsModal .grave{display:flex;flex-wrap:wrap;gap:16px;justify-content:center;padding:22px 8px 14px}
#timerPill{margin-left:6px}
#clsModal .modal-timer{min-height:26px;margin:4px 0 2px;text-align:center;font:700 20px Georgia,'Noto Sans Thai',serif;color:#ffe6a8}
#clsModal .modal-timer.low{color:#ff7a5a}
#topbar #autoBtn.on{border-color:#6dff9a;color:#bfffd2;box-shadow:0 0 12px #3bff7a88}
#clsRoot .hero.targetable,#clsRoot .minion.targetable{cursor:crosshair}
`;

export function mountStage({ parent, E, cards, heroes, quests, asset, manifest, sfx, onTopbar }) {
  const styleEl = document.createElement('style'); styleEl.id = 'cls-css'; styleEl.textContent = cssText + EXTRA_CSS + frameCss; document.head.appendChild(styleEl);
  const rootEl = document.createElement('div'); rootEl.id = 'clsRoot';
  rootEl.innerHTML = `<div id="stageBackdrop" aria-hidden="true"></div><div id="stage">${STAGE_INNER}</div>`; parent.appendChild(rootEl);
  const $ = (s) => rootEl.querySelector(s);
  const V = {}; // view state shared by every part: SCALE / LEFT / TOP, COMPACT_ON, SPEED, the last rendered game...
  // full-screen layers live OUTSIDE the scaled 1600x900 #stage, as viewport-level siblings: on 21:9 phones the stage
  // is letterboxed by its transform, and anything inside it stopped at the 16:9 box. Their content is zoomed by --sc.
  for (const sel of ['#trapReveal', '#locCutscene', '#refineModal', '#clsModal']) { const el = rootEl.querySelector('#stage ' + sel); if (el) rootEl.appendChild(el); }
  const stage = $('#stage');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  V.SCALE = 1; V.LEFT = 0; V.TOP = 0;
  V.COMPACT_ON = false; V.HSPAN = 0; // compact (phone) mode + the hand fan width in card units (0 = default 800)
  const CARD_W = 138, CARD_H = 194;
  // Phone hand, measured on Hearthstone's own phone screenshots, in units of the SCREEN HEIGHT (H):
  // w = card width · y = centre of the middle card · step = distance between cards · drop = how far a card sinks per (offset from the middle)²
  // · rot = degrees per card · cx = centre of the fan, from the middle of the screen · span = widest the fan may get
  const HS_HAND = { dock: { w: 0.135, y: 0.974, step: 0.117, drop: 0.0117, rot: 8.5, cx: 0.566, span: 0.55 }, open: { w: 0.237, y: 0.938, step: 0.258, drop: 0.0106, rot: 8.5, cx: 0 } };
  function fit() {
    const W = window.innerWidth, Hh = window.innerHeight;
    // the play area is 1600x900; the 21:9 board art (2100x900) extends 250 units past each side, so 16:9 screens
    // trim its outer props and 19.5:9 - 21:9 phones show it edge to edge with no vertical crop and no side bars
    V.SCALE = Math.min(W / 1600, Hh / 900); V.LEFT = (W - 1600 * V.SCALE) / 2; V.TOP = (Hh - 900 * V.SCALE) / 2;
    stage.style.transform = `scale(${V.SCALE})`; stage.style.left = V.LEFT + 'px'; stage.style.top = V.TOP + 'px';
    for (const [k, f] of Object.entries(STATE_ART)) rootEl.style.setProperty('--art-' + k, `url("${asset('/assets/ui/state/' + f)}")`); for (const [k, f] of Object.entries(BOARD_ART)) rootEl.style.setProperty('--bf-' + k, `url("${asset('/assets/ui/board/' + f)}")`);
    rootEl.style.setProperty('--sc', String(V.SCALE)); rootEl.style.setProperty('--stage-left', V.LEFT + 'px'); // viewport overlays scale their content with this
    rootEl.style.setProperty('--inv', String(1 / V.SCALE)); // stage units per screen px (phone badges are designed in screen px)
    // phones: stats stay readable — minion / weapon badges >= 30px, hero Health >= 36px on screen (used by compact CSS)
    rootEl.style.setProperty('--bk', String(Math.max(1, 30 / (38 * V.SCALE)))); rootEl.style.setProperty('--hbk', String(Math.max(1, 36 / (56 * V.SCALE))));
    rootEl.style.setProperty('--et-k', String(Math.max(1, 46 / (60 * V.SCALE)))); // END TURN stays >= 46px tall on phones
  }
  fit(); window.addEventListener('resize', fit);
  stage.addEventListener('scroll', () => { stage.scrollTop = 0; stage.scrollLeft = 0; });
  $('#shaker').addEventListener('scroll', (e) => { e.target.scrollTop = 0; e.target.scrollLeft = 0; });
  // 21:9 battlefield boards (Prontera duel, Endless Tower, Lugunica for Returner matches)
  let BOARD = '', toysPart = null, wreck = null, air = null;
  function setBoard(key) {
    const k = manifest.BOARDS && manifest.BOARDS[key] ? key : 'prontera'; if (k === BOARD && V.DESK_ON === deskMode()) return; V.DESK_ON = deskMode(); rootEl.classList.toggle('desk', V.DESK_ON); if (BOARD !== k && toysPart) { toysPart.setToys(k); wreck.setBoard(k); } if (air) air.setAir(k);
    BOARD = k; const url = `url("${asset(boardUrl(manifest, k))}")`;
    stage.dataset.board = k; $('#bg').style.backgroundImage = url; $('#stageBackdrop').style.backgroundImage = url;
  }
  setBoard('prontera'); window.addEventListener('resize', () => { if (rootEl.isConnected) setBoard(BOARD); });
  const stagePt = (cx, cy) => ({ x: (cx - V.LEFT) / V.SCALE, y: (cy - V.TOP) / V.SCALE });
  const centerOf = (el) => { const r = el.getBoundingClientRect(); return stagePt(r.left + r.width / 2, r.top + r.height / 2); };

  // ---------- art helpers ----------
  const PO = manifest.PORTRAITS;
  const CM = makeCardMarkup({ elementOf: (d) => E.elementOf(d), manifest, asset });
  const cardArtImg = CM.cardArtImg;
  const portraitOf = (heroId) => asset(PO[heroId] || PO[heroes[heroId]?.power?.artKey] || PO.swordsman);

  // ---------- VFX ----------
  // px: how hard. dir: the line of the blow in radians (a slam goes down, a cut goes along the blade), with a small roll; null: every way
  const triggerShake = (px = 8, dir = null, roll = 0) => {
    if (dir === null) return shakeAll(px); const c = Math.cos(dir) * px, s = Math.sin(dir) * px, f = (k, r) => ({ transform: `translate3d(${(c * k).toFixed(1)}px,${(s * k).toFixed(1)}px,0) rotate(${(roll * r).toFixed(2)}deg)` });
    $('#shaker').animate([f(0, 0), { ...f(1.5, 1), offset: 0.08 }, f(-0.9, -0.8), f(0.55, 0.5), f(-0.3, -0.25), f(0.12, 0.1), f(0, 0)], { duration: 320 + px * 14, easing: 'ease-out' });
  };
  const shakeAll = (px) => { $('#shaker').animate([{ transform: 'translate3d(0,0,0)' }, { transform: `translate3d(${-px}px,${px * 0.5}px,0)` }, { transform: `translate3d(${px * 0.85}px,${-px * 0.55}px,0)` }, { transform: `translate3d(${-px * 0.55}px,${-px * 0.35}px,0)` }, { transform: 'translate3d(0,0,0)' }], { duration: 260 + px * 14, easing: 'ease-out' }); };
  // play a CSS animation again without forcing a layout in the middle of a frame: the class goes, a frame is drawn, it comes back
  const again = (el, ...cls) => { el.classList.remove(...cls); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add(...cls))); };
  const S = {};
  const X = { again, E, cards, heroes, quests, asset, manifest, sfx, S, V, $, rootEl, stage }; // the stage context every part receives
  let MASTERY = { golden: false };
  const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
  // camera punch-in towards a point (separate `scale` property, so it never fights the shake's transform)
  const camera = (p, k = 1) => { const s = $('#shaker'); if (!p || !s || calm() || V.closeUp) return; s.style.transformOrigin = `${p.x}px ${p.y}px`; s.animate([{ scale: '1' }, { scale: String(1 + 0.03 * k), offset: 0.16, easing: 'cubic-bezier(.2,.7,.2,1)' }, { scale: '1' }], { duration: 420 / V.SPEED, easing: 'ease-out' }); };
  const VFX = createVFX({ asset, $, SFX: sfx, triggerShake, sleep, centerOf, camera, held: (ms) => holdAll(ms), speed: () => V.SPEED });
  // hitstop: particles, attacker and struck stop together (VFX.hitstop calls this), then all go on. What starts during the stop waits for its end
  const moving = new Set(); let holdTo = 0;
  const track = (an) => { moving.add(an); an.finished.catch(() => {}).then(() => moving.delete(an)); return an; }, heldFor = () => (V.closeUp ? 0 : Math.max(0, holdTo - performance.now()));
  function holdAll(ms) {
    if (V.closeUp || calm()) return; const now = performance.now(), end = now + Math.min(170, ms); if (end <= holdTo) return; holdTo = end; const still = [...moving].filter((a) => a.playState === 'running'); for (const a of still) a.pause();
    if (still.length) setTimeout(() => { for (const a of still) if (a.playState === 'paused') a.play(); }, end - now);
  }
  X.held = () => { const ms = heldFor(); return ms ? sleep(ms) : Promise.resolve(); };
  const impactFrame = (p, ms = 85, lines = false) => X.impactFrame(p, ms, lines); // stage/impact.js
  // a struck unit is knocked back from where the blow came, bends, and settles; a sweep only squeezes it in place
  function recoil(ref, from, amt = 1) {
    const e = elOfRef(ref); if (!e || !e.animate) return; const f = Math.min(1, 0.35 + amt * 0.09); let dx = 0, dy = 0;
    if (from) { const p = centerOf(e), l = Math.hypot(p.x - from.x, p.y - from.y) || 1; dx = ((p.x - from.x) / l) * 20 * f; dy = ((p.y - from.y) / l) * 20 * f; }
    const r = (dx / 20) * 5, z = from ? 0.96 : 1 - 0.09 * f;
    e.animate([{ transform: 'translate(0,0)', filter: 'brightness(2.6) saturate(0)' }, { transform: `translate(${dx}px,${dy}px) rotate(${r}deg) scale(${z})`, filter: 'brightness(1.8) saturate(.5)', offset: 0.18 }, { transform: `translate(${-dx * 0.22}px,${-dy * 0.22}px) rotate(${-r * 0.35}deg) scale(1.02)`, filter: 'none', offset: 0.58 }, { transform: 'translate(0,0)', filter: 'none' }], { duration: 360 / V.SPEED, delay: heldFor(), fill: 'backwards', easing: 'ease-out' });
  }
  // cut-in: a slanted band with the character's art crosses the screen before a Legendary (or a Job Change) takes the field
  async function cutIn({ img, id = '', name, sub = '', color = '#ffd35a', foe = false, legend = false }) {
    const el = document.createElement('div'); el.className = 'cutin' + (foe ? ' foe' : ''); el.style.setProperty('--ci', color); el.style.setProperty('--cd', 980 / V.SPEED + 'ms');
    el.innerHTML = '<div class="ci-ink"></div><div class="ci-band"><div class="ci-art"></div><div class="ci-fig"></div><div class="ci-lines"></div><div class="ci-shade"></div></div><div class="ci-edge a"></div><div class="ci-edge b"></div><div class="ci-txt"><small></small><b></b></div>';
    el.querySelector('.ci-art').style.backgroundImage = `url("${img}")`; el.querySelector('b').textContent = name; el.querySelector('small').textContent = sub;
    // the figure itself is shown at a size its picture can carry; the same art, large and dim, only fills the band behind it
    const pic = (await Promise.race([warm(img), sleep(320)])) || Object.assign(new Image(), { src: img }), fig = pic.cloneNode(); fig.alt = ''; el.querySelector('.ci-fig').appendChild(fig); el.style.setProperty('--face', faceOf(id)); if (name.length > 16) el.classList.add('long');
    rootEl.appendChild(el); sfx.cutin && sfx.cutin(legend); await sleep(980 / V.SPEED); el.remove();
  }
  VFX.start(); S.VFX = VFX; // (QA reads VFX.stats())

  // ---------- reconcile helpers ----------
  const setClass = (el, c) => { if (el.className !== c) el.className = c; };
  function reconcile(box, items, keyFn, create, update, onEnter) {
    const old = new Map(); for (const ch of Array.from(box.children)) old.set(ch.dataset.key, ch);
    const keep = new Set();
    items.forEach((it, i) => {
      const key = String(keyFn(it)); let el = old.get(key), isNew = false;
      if (!el) { el = create(it); el.dataset.key = key; isNew = true; }
      keep.add(key); update(el, it, i);
      const at = box.children[i]; if (at !== el) box.insertBefore(el, at || null);
      if (isNew && onEnter) onEnter(el, it);
    });
    for (const [k, el] of old) if (!keep.has(k)) el.remove();
  }

  // ---------- card / minion inner ----------
  const cardInner = CM.cardInner;
  // Windfury: streams of wind over the portrait and its frame, drawn by stage/wind.js
  const WIND = (cls = '') => `<canvas class="m-wind${cls}"></canvas>`;
  // one clock for all wind, smoke and ribbons: a re-rendered minion goes on from the same angle instead of starting over
  const windPhase = (el) => { windUp(); for (const w of el.querySelectorAll('.m-stealth,.m-elusive,.m-silence,.zzz')) if (!w.style.getPropertyValue('--wt')) w.style.setProperty('--wt', `-${(performance.now() / 1000 + ((+el.dataset.uid || 0) % 7) * 2.9).toFixed(2)}s`); }; // each minion at a time of its own
  const oldFace = new Map(); // uid -> the numbers it still shows although the engine has changed them (Satella)
  function minionInner(g, m) {
    if (oldFace.has(m.uid)) m = { ...m, ...oldFace.get(m.uid) };
    const d = cards[m.id];
    if (m.isLocation) {
      const tag = m.cooldown > 0 ? `<div class="loc-tag cd">${U('CD', 'คูลดาวน์')} ${m.cooldown}</div>` : m.side === 0 ? `<div class="loc-tag open">&#127963; ${U('USE', 'ใช้')}</div>` : ''; // the enemy's is not yours to use
      return tag + `<div class="m-body"><img src="${cardArtImg(d)}" alt="" decoding="sync"></div>` + H.elemPipHTML(E.elementOf(d)) + H.badge('dur', Math.max(0, m.durability), m.durability < (d.durability || 3) ? 'damaged' : '');
    }
    const { show, more } = charmRow(m, d), main = mainAura(m), calm = (k) => (k === main ? '' : ' calm'); // the tokens on its lower edge; what it IS changes the whole frame (symbols.js)
    const refBadge = m.refine > 0 ? `<div class="refine-badge${m.refine >= 7 ? ' high' : ''}">+${m.refine}</div>` : '';
    const pips = m.titan ? `<div class="titan-pips">${d.titan.map((s, k) => `<i class="${m.titanUsed & (1 << k) ? 'used' : ''}${s.last ? ' last' : ''}"></i>`).join('')}</div>` : '';
    return (m.taunt ? '<div class="taunt-plate"></div>' : '') + refBadge + pips +
      `<div class="m-body"><img src="${cardArtImg(d)}" alt="" decoding="sync"></div>` + H.elemPipHTML(E.elementOf(d)) +
      (m.elusive && !m.silenced ? `<div class="m-elusive${calm('elusive')}"></div>` : '') + (m.reborn && !m.silenced ? `<div class="m-reborn${calm('reborn')}"></div>` : '') + (m.shield ? '<div class="m-shield"></div>' : '') + (m.windfury && !m.silenced ? WIND((m.shield ? ' over-shield' : '') + calm('windfury')) : '') + (m.frozen && !pendingFreeze.has(m.uid) ? `<div class="m-frozen"></div>` : '') + (m.stealth ? `<div class="m-stealth${calm('stealth')}"></div>` : '') +
      (m.silenced ? '<div class="m-silence"></div>' : '') +
      (show.length ? `<div class="m-icons n${show.length}">${show.map((k) => `<i class="mi mi-${k}${k === 'block' && m.blockTurn === g.turn ? ' spent' : ''}">${signImg(k)}${k === 'block' || k === 'thorns' ? `<b class="mi-n">${m[k]}</b>` : ''}</i>`).join('')}${more ? `<b class="mi-more">+${more}</b>` : ''}</div>` : '') +
      (m.bleed > 0 && !pendingBleed.has(m.uid) ? `<div class="m-bleed${m.bleedIn === 1 ? ' soon' : ''}">${BLOOD_DRIP}</div>` : '') +
      ((m.sick && !m.charge && !m.rush && !m.frozen) ? '<div class="zzz"><i>z</i><i>z</i><i>z</i></div>' : '') +
      H.badge('atk', m.atk, m.atk > d.atk ? 'buffed' : '') + H.badge('hp', Math.max(0, hpOf(m)), hpOf(m) < m.maxHp ? 'damaged' : (m.maxHp > d.hp ? 'buffed' : ''));
  }

  // ---------- what the board may already show ----------
  // The engine has resolved the whole action; until an event has been played, the board keeps showing the state before it:
  // drawn cards and summoned minions stay hidden, Health / Armor keep their value from before the first unplayed hit.
  const pendingDraws = new Set(), pendingSummons = new Set(), pendingFreeze = new Set(), pendingBleed = new Set(), hpQueue = [], jobQueue = [], queued = new WeakSet();
  S.queueEvents = (evs) => { // called as soon as events exist, before any other render can run
    if (queued.has(evs)) return; queued.add(evs);
    for (const e of evs) {
      if (e.type === 'draw' && e.side === 0 && e.uid != null) pendingDraws.add(String(e.uid));
      else if (e.type === 'summon') pendingSummons.add(e.uid);
      else if (e.type === 'freeze' && e.ref && e.ref.kind === 'minion' && !$(`.minion[data-uid="${e.ref.uid}"] .m-frozen`)) pendingFreeze.add(e.ref.uid); // no ice on it before the ice arrives
      else if (e.type === 'bleed' && !$(`.minion[data-uid="${e.uid}"] .m-bleed`)) pendingBleed.add(e.uid); // no blood before the cut
      else if ((e.type === 'dmg' || e.type === 'heal') && e.hp0 !== undefined) hpQueue.push(e);
      else if (e.type === 'jobchange' && e.from) jobQueue.push(e); // the new face belongs to the cut-in
    }
  };
  const shown = (e) => { for (const q of [hpQueue, jobQueue]) { const i = q.indexOf(e); if (i >= 0) q.splice(i, 1); } };
  const heroShown = (g, o) => { const P = g.players[o], e = jobQueue.find((x) => x.side === o); return e ? { ...P, heroId: e.from, name: (heroes[e.from] || P).name } : P; }; // the job before an unplayed job change
  S.dropEvents = (evs) => { // this chain is over (or failed): nothing of it may stay hidden
    for (const e of evs) {
      if (e.type === 'draw' && e.uid != null) { pendingDraws.delete(String(e.uid)); const el = $(`#hand .card[data-uid="${e.uid}"]`); if (el) el.style.visibility = ''; }
      else if (e.type === 'summon') pendingSummons.delete(e.uid); else if (e.type === 'freeze' && e.ref) pendingFreeze.delete(e.ref.uid); else if (e.type === 'bleed') pendingBleed.delete(e.uid); else shown(e);
    }
  };
  function shownHp(ref, hp, armor = 0) {
    let first = null, a = null;
    for (const e of hpQueue) if (E.sameRef(e.ref, ref)) { if (!first) first = e; if (a === null && e.armor0 !== undefined) a = e.armor0; if (a !== null) break; }
    return { hp: first ? first.hp0 : hp, armor: a !== null ? a : armor };
  }
  const hpOf = (m) => shownHp({ side: m.side, kind: 'minion', uid: m.uid }, m.hp).hp;

  // ---------- section renderers ----------
  const isT = (st, ref) => !!(st.mode && st.mode.targets.some((t) => E.sameRef(t, ref)));
  function renderHero(g, st, o, active) {
    const P = heroShown(g, o), h = heroes[P.heroId], el = $('#hero-' + o), now = shownHp({ side: o, kind: 'hero' }, P.hp, P.armor);
    const cls = ['hero', 'tier-' + (h.tier || 1)];
    if (o === 0 && MASTERY.golden) cls.push('golden-hero');
    if (isT(st, { side: o, kind: 'hero' })) cls.push('targetable');
    if (now.hp <= 0) cls.push('dead'); if (V.fallen === o) cls.push('fallen');
    if (P.enraged) cls.push('enraged'); if (P.quest && quests[P.quest.id]) cls.push('has-quest');
    if (o === 0 && active && !st.mode && E.canHeroAttack(g, 0)) cls.push('weapon-ready');
    const tierLabel = h.className ? U(h.className, h.classNameTH || h.className) : h.boss ? (P.enraged ? `&#9888; ${h.etFloorLabel || 'ET'} &middot; ${U('P2', 'เฟส 2')}` : `&#128508; ${h.etFloorLabel || 'ET'} &middot; MVP`) : (h.tier === 1 ? U('1st Class', 'คลาส 1') : h.tier === 2 ? U('2nd Class', 'คลาส 2') : U('Transcendent', 'คลาส 3'));
    setClass(el, cls.join(' '));
    let sec = '';
    if (P.secrets.length) {
      const L = { 1: [[0, 14]], 2: [[-24, 17], [24, 17]], 3: [[-30, 19], [0, 14], [30, 19]], 4: [[-45, 24], [-16, 15], [16, 15], [45, 24]], 5: [[-54, 26], [-28, 17], [0, 14], [28, 17], [54, 26]] };
      const act = P.secrets.slice(0, 5), pts = P.quest ? [[-38, 20], [38, 20], [-62, 33], [62, 33], [-80, 52]] : L[act.length] || L[5]; // beside the quest pin
      sec = `<div class="secret-arc">${act.map((s, i) => { const cd = cards[s.id]; const col = (cd && cd.secret && cd.secret.color) || 'emerald'; const tip = o === 0 && cd ? `${U('Trap', 'กับดัก')}: ${cd.name}` : U('Enemy Secret Trap (?)', 'กับดักลับของศัตรู (?)'); return `<div class="secret-orb c-${col}${o === 1 ? ' enemy-orb' : ''}" data-kind="secret" data-owner="${o}" title="${tip}" style="left:${pts[i][0]}px;top:${pts[i][1]}px">?</div>`; }).join('')}</div>`;
    }
    const heroWind = P.windfury || (P.weapon && (cards[P.weapon.id] || {}).windfury); // a hero (or its weapon) with Windfury
    setHTML(el, `${sec}<div class="hero-tier t${h.tier || 1}">${tierLabel}</div><div class="hero-frame"><img src="${portraitOf(P.heroId)}" alt=""></div>${P.infinityShield ? '<i class="inf-bubble" aria-hidden="true"></i>' : ''}${heroWind ? WIND(' hero-wind') : ''}${H.elemPipHTML(h.elem)}<div class="hero-name">${P.name}</div>${H.badge('hp', Math.max(0, now.hp), now.hp < P.maxHp ? 'damaged' : '')}${now.armor > 0 ? H.badge('armor', now.armor) : ''}`);
    windPhase(el);
  }
  function renderWeapon(g, st, o, active) {
    const P = g.players[o], el = $('#weapon-' + o), w = P.weapon;
    if (!w) { el.className = 'weapon-slot'; setHTML(el, ''); return; }
    const cls = ['weapon-slot', 'on'];
    if (g.active !== o) cls.push('sheathed'); // whether it can strike is shown on the Hero (weapon-ready), not here
    setClass(el, cls.join(' '));
    const d = cards[w.id] || { artKey: 'knight', name: w.name };
    setHTML(el, `${w.refine > 0 ? `<div class="refine-badge${w.refine >= 7 ? ' high' : ''}">+${w.refine}</div>` : ''}<div class="weapon-art"><img src="${cardArtImg(d)}" alt=""></div><div class="wpn-atk">${w.atk}</div><div class="wpn-dur">${w.durability}</div>`);
  }
  function renderRes(g, o) {
    const P = g.players[o], el = $('#res-' + o);
    const sd = P.board.reduce((s, m) => s + (m.hp > 0 ? m.spellDmg || 0 : 0), 0);
    if (E.isJjk(g, o) || P.sixEyes || P.fingers || P.infinityShield || P.castBlue || P.castRed || P.castDismantle || P.castCleave) return renderJjk(g, o, el, sd);
    if (E.isShadowMonarch(g, o) || P.shadowSouls) return renderSouls(g, o, el, sd);
    const isM = P.baseHeroId === 'merchant' || P.zeny > 0, isG = P.baseHeroId === 'gunslinger' || P.coins > 0, parts = [];
    if (isM) parts.push(`&#128176; Zeny: <b>${P.zeny}</b>`);
    if (isG) parts.push(`&#129689; Coins: <b>${P.coins}</b>`);
    if (sd > 0) parts.push(`&#10024; Spell Dmg: <b>+${sd}</b>`);
    if (!parts.length) { el.classList.remove('on'); return; }
    el.className = 'res-badge on' + (isG && !isM ? ' coins' : ''); setHTML(el, parts.join(' &middot; '));
  }
  // Gojo: Six Eyes, Blue / Red, Infinity. Sukuna: Cursed Fingers, Dismantle / Cleave, Binding Vow, the Shrine. Same pill as Zeny and Coins
  const jjkLast = [null, null];
  function renderJjk(g, o, el, sd) {
    const P = g.players[o], eyes = E.isLimitless(g, o) || (!E.isCurseKing(g, o) && (P.sixEyes || P.castBlue || P.castRed)), pips = (n, max, c) => `<span class="jr-pips ${c}">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'full' : ''}"></i>`).join('')}</span>`, dot = (c, on, t) => `<i class="jr-mark ${c}${on ? ' on' : ''}">${t}</i>`, parts = [], tips = [];
    if (eyes) {
      const max = E.SIX_EYES_MAX, up = E.purpleReady(P); parts.push(`<span class="jr-lbl">Six Eyes</span><b>${P.sixEyes}/${max}</b>${pips(P.sixEyes, max, 'eye')}<span class="jr-duo${up ? ' up' : ''}">${dot('blue', P.castBlue, 'B')}${dot('red', P.castRed, 'R')}</span>`);
      tips.push(U(`Six Eyes ${P.sixEyes}/${max}`, `Six Eyes ${P.sixEyes}/${max}`), U(`Blue ${P.castBlue ? 'cast' : 'not yet'}, Red ${P.castRed ? 'cast' : 'not yet'}${up ? ': Hollow Purple deals 10' : ''}`, `Blue ${P.castBlue ? 'ร่ายแล้ว' : 'ยังไม่ร่าย'} Red ${P.castRed ? 'ร่ายแล้ว' : 'ยังไม่ร่าย'}${up ? ': Purple ดาเมจ 10' : ''}`));
    }
    if (E.isCurseKing(g, o) || P.fingers || P.castDismantle || P.castCleave) {
      const max = E.FINGERS_MAX, up = E.fugaReady(P); parts.push(`<span class="jr-lbl">${U('Fingers', 'นิ้วคำสาป')}</span><b>${P.fingers}/${max}</b>${pips(P.fingers, max, 'fin')}<span class="jr-duo cut${up ? ' up' : ''}">${dot('dis', P.castDismantle, 'D')}${dot('cle', P.castCleave, 'C')}</span>`);
      tips.push(U(`Cursed Fingers ${P.fingers}/${max}`, `นิ้วคำสาป ${P.fingers}/${max}`), U(`Dismantle ${P.castDismantle ? 'cast' : 'not yet'}, Cleave ${P.castCleave ? 'cast' : 'not yet'}${up ? ': Fuga deals 9' : ''}`, `Dismantle ${P.castDismantle ? 'ร่ายแล้ว' : 'ยังไม่ร่าย'} Cleave ${P.castCleave ? 'ร่ายแล้ว' : 'ยังไม่ร่าย'}${up ? ': Fuga ดาเมจ 9' : ''}`));
    }
    if (E.isJjk(g, o) && !P.domainUsed) { const n = P.domainCharge || 0, m = g.heroes[P.heroId].domainPower.at; parts.push(`<i class="jr-tag dom${n >= m ? ' full' : ''}">${U('Domain', 'อาณาเขต')} ${n}/${m}</i>`); tips.push(U(`Every spell charges the Domain: ${n}/${m}. Full: your Hero Power opens it, once per match`, `ทุกเวทชาร์จอาณาเขต: ${n}/${m} เต็มแล้วใช้ Hero Power กางได้ 1 ครั้งต่อแมตช์`)); }
    if (P.infinityShield) { parts.push('<i class="jr-tag inf">&infin;</i>'); tips.push(U('Infinity: the next damage hit is negated', 'โล่มุเก็น: ดาเมจครั้งถัดไปเป็น 0')); }
    if (P.bindingVowDiscount) { parts.push(`<i class="jr-tag vow">-${P.bindingVowDiscount}</i>`); tips.push(U('Binding Vow: the next spell costs less', 'พันธสัญญา: เวทใบถัดไปลดค่ามานา')); }
    if (P.burnout) { parts.push(`<i class="jr-tag shr">${U('Burnout', 'วิชาไหม้')}</i>`); tips.push(U('Burnout: no Hero Power next turn', 'วิชาไหม้: เทิร์นหน้าใช้ Hero Power ไม่ได้')); }
    if (sd > 0) parts.push(`<span class="jr-sd">&#10024;<b>+${sd}</b></span>`);
    el.className = `res-badge on jjk ${eyes ? 'lim' : 'cur'}${P.weapon ? ' armed' : ''}`; setHTML(el, parts.join('')); el.title = tips.join(' \u00b7 ');
    const v = P.sixEyes + P.fingers; if (jjkLast[o] !== null && v > jjkLast[o]) el.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.9)', offset: 0.3 }, { filter: 'brightness(1)' }], { duration: 620 }); jjkLast[o] = v;
  }
  // Sung Jinwoo: his Shadow Souls (0-10), and a lit mark while an enemy that fell this turn makes the next soldiers Knights
  const soulsLast = [null, null];
  function renderSouls(g, o, el, sd) {
    const P = g.players[o], max = E.SOULS_MAX, up = E.enemyDied(g, o) && g.active === o, parts = [`<span class="jr-lbl">${U('Shadow Souls', 'วิญญาณเงา')}</span><b>${P.shadowSouls}/${max}</b><span class="jr-souls"><i style="transform:scaleX(${P.shadowSouls / max})"></i></span>`];
    if (up) parts.push(`<i class="jr-tag kni">${U('KNIGHTS', 'อัศวิน')}</i>`); if (sd > 0) parts.push(`<span class="jr-sd">&#10024;<b>+${sd}</b></span>`);
    el.className = `res-badge on jjk mon${P.weapon ? ' armed' : ''}`; setHTML(el, parts.join('')); el.title = U(`Shadow Souls ${P.shadowSouls}/${max}: one for every enemy minion that dies. Arise! spends 1 for a 2/2 Knight.`, `วิญญาณเงา ${P.shadowSouls}/${max}: ได้ 1 ทุกครั้งที่มินเนี่ยนศัตรูตาย Arise! จ่าย 1 เพื่อได้อัศวิน 2/2`) + (up ? ` \u00b7 ${U('An enemy minion died this turn: Knights for free', 'มินเนี่ยนศัตรูตายเทิร์นนี้: ได้อัศวินฟรี')}` : '');
    if (soulsLast[o] !== null && P.shadowSouls > soulsLast[o]) el.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.9)', offset: 0.3 }, { filter: 'brightness(1)' }], { duration: 620 }); soulsLast[o] = P.shadowSouls;
  }
  const QUEST_PIN = 'M32 4C16 4 5.5 15.5 5.5 30 5.5 46 20 60 32 76 44 60 58.5 46 58.5 30 58.5 15.5 48 4 32 4Z';
  function renderQuest(g, o) {
    const P = g.players[o], el = $('#quest-' + o);
    if (!P.quest) { el.classList.remove('on'); return; }
    const q = quests[P.quest.id]; if (!q) { el.classList.remove('on'); return; }
    // a pin at the top of the Hero: its rim fills with the quest. The card, the count and the reward are on hover / hold.
    const pct = Math.min(100, Math.round(100 * P.quest.progress / q.goal)), was = el.dataset.at, at = `${P.quest.id}:${P.quest.progress}`; el.dataset.at = at; el.classList.add('on');
    el.setAttribute('aria-label', `${U('RO Quest', 'เควสต์ RO')}: ${q.name} ${P.quest.progress}/${q.goal}`);
    setHTML(el, `<svg viewBox="0 0 64 80" aria-hidden="true"><path class="qp-rim" d="${QUEST_PIN}"/><path class="qp-way" d="${QUEST_PIN}" pathLength="100"/><path class="qp-fill" d="${QUEST_PIN}" pathLength="100" style="stroke-dasharray:${pct} 100"/><path class="qp-gem" d="M32 13C22 13 14.5 20.5 14.5 30 14.5 41 24 52 32 63 40 52 49.5 41 49.5 30 49.5 20.5 42 13 32 13Z"/><path class="qp-shine" d="M20 27C21 21 26 17.5 32 17.5"/><path class="qp-mark" d="M28.200 20.5H35.800L34.400 40H29.600ZM32 43.5A4 4 0 1 1 32 51.5 4 4 0 0 1 32 43.5Z"/></svg><b class="qp-count">${P.quest.progress}/${q.goal}</b>`);
    if (was && was !== at) { again(el, 'step'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('step'), 1700); }
  }
  function renderPower(g, st, o, active) {
    const P = heroShown(g, o), pw = E.heroPower(P === g.players[o] ? g : { ...g, players: o ? [g.players[0], P] : [P, g.players[1]] }, o), el = $('#power-' + o);
    const cls = ['power']; if (o === 0 && MASTERY.golden) cls.push('golden-power');
    if (P.powerUsed) cls.push('used'); else if (o === 0 && active && !st.mode && E.powerUsable(g, 0)) cls.push('usable');
    if (st.mode && st.mode.type === 'power' && o === 0) cls.push('selected');
    if (o === 0 && st.powerHold) cls.push('holding'); if (/^open/.test(pw.effect.kind)) cls.push('awake'); // full of charges: the Domain is waiting
    if (el.classList.contains('upgraded')) cls.push('upgraded');
    if (P.powerUsed && !el.classList.contains('used') && el.firstChild) sfx.powerFlip && sfx.powerFlip();
    setClass(el, cls.join(' '));
    setHTML(el, `<div class="pw-flip"><div class="pw-face"><img src="${cardArtImg(pw)}" alt=""></div><div class="pw-back" aria-hidden="true"><svg viewBox="0 0 80 80"><path d="M40 9l9 22 22 9-22 9-9 22-9-22-22-9 22-9z"/><circle cx="40" cy="40" r="7"/></svg></div></div>${H.costGem(pw.cost)}<div class="pw-name">${pw.name}</div>`);
  }
  function renderBoard(g, st, o, active) {
    const P = g.players[o];
    reconcile($('#board-' + o), P.board.filter((m) => !pendingSummons.has(m.uid)), (m) => m.uid, (m) => { const el = document.createElement('div'); el.dataset.kind = 'minion'; el.dataset.uid = m.uid; el.dataset.owner = o; return el; }, (el, m) => {
      const cls = ['minion']; if (m.golden) cls.push('golden');
      if (m.isLocation) {
        cls.push('is-location');
        if (o === 0 && active && !st.mode && m.durability > 0 && m.cooldown === 0) cls.push('loc-ready'); else if (m.cooldown > 0) cls.push('loc-cd');
        if (st.mode && st.mode.type === 'loc' && st.mode.uid === m.uid) cls.push('selected');
      } else {
        if (H.rarityOf(cards[m.id]) === 'legend') cls.push('is-legend'); if (m.taunt) cls.push('taunt'); if (m.stealth) cls.push('stealth');
        if (cards[m.id].titan) cls.push('titan'); if (E.titanBound(m)) cls.push('titan-bound'); if (o === 0 && active && !st.mode && E.titanReady(g, m)) cls.push('titan-ready');
        if (o === 0 && active && !st.mode && E.minionCanAttack(g, m)) cls.push(m.sick && m.rush && !m.charge ? 'rush-ready' : 'ready');
        if (st.mode && st.mode.type === 'attack' && st.mode.from.uid === m.uid) cls.push('selected');
        if (isT(st, { side: o, kind: 'minion', uid: m.uid })) cls.push('targetable');
      }
      setClass(el, cls.join(' ')); setHTML(el, minionInner(g, m)); windPhase(el);
      // stat bump: a changed Attack / Health badge pops so buffs and debuffs read at a glance
      if (!m.isLocation) {
        for (const [k, v] of [['atk', m.atk], ['hp', Math.max(0, hpOf(m))]]) {
          const prev = el.dataset['p' + k];
          if (prev !== undefined && +prev !== v) { const b = el.querySelector('.badge.' + k); if (b && b.animate) b.animate([{ transform: 'scale(1)' }, { transform: `scale(${v > +prev ? 1.55 : 1.4})`, filter: v > +prev ? 'drop-shadow(0 0 8px #7dff6a)' : 'drop-shadow(0 0 8px #ff4a3a)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: 360 / V.SPEED, easing: 'cubic-bezier(.3,1.6,.5,1)' }); }
          el.dataset['p' + k] = v;
        }
      }
    }, (el, m) => { // drops in from above as a shape of light, hits the board, bends, and its art fades in (LAND_MS = the moment of impact)
      const k = V.landK(m), up = 46 + 26 * k, z = 1.3 + 0.16 * k, T = V.LAND_MS / 0.42, en = V.entryFor(m.id), body = el.querySelector('.m-body');
      if (en.kind !== 'drop') { // its own entrance (stage/entries.js); the light comes from VFX.enter in the same clock
        const f = entryFrames(en.kind, en.hit); el.style.zIndex = '20'; el.animate(f.frames, { duration: f.duration / V.SPEED, fill: 'backwards' }).finished.catch(() => {}).then(() => { el.style.zIndex = ''; });
        if (body) body.animate([{ filter: 'brightness(4) saturate(0)' }, { filter: en.kind === 'burrow' ? 'brightness(.5)' : 'brightness(4) saturate(0)', offset: 0.55 }, { filter: 'none' }], { fill: 'backwards', duration: (en.hit * 1.7) / V.SPEED, easing: 'ease-out' });
        return;
      }
      el.animate([{ transform: `translateY(${-up}px) scale(${z}) rotate(-3deg)`, opacity: 0, easing: 'ease-out' }, { transform: `translateY(${-up * 1.08}px) scale(${z * 1.02}) rotate(-2deg)`, opacity: 1, offset: 0.16, easing: 'cubic-bezier(.7,0,1,.5)' },
        { transform: 'translateY(0) scale(1.05,.9)', opacity: 1, offset: 0.42, easing: 'ease-out' }, { transform: 'translateY(-5px) scale(.98,1.04)', offset: 0.58 }, { transform: 'translateY(0) scale(1)', opacity: 1, offset: 0.76 }, { transform: 'none', opacity: 1 }], { fill: 'backwards', duration: T / V.SPEED });
      if (body) body.animate([{ filter: 'brightness(5) saturate(0)' }, { filter: 'brightness(5) saturate(0)', offset: 0.3 }, { filter: 'brightness(1.9) saturate(.5)', offset: 0.55 }, { filter: 'none' }], { fill: 'backwards', duration: 640 / V.SPEED, easing: 'ease-out' });
    });
  }
  // Hearthstone hand: the fan is laid out at full size in an 800px box at the bottom centre (expanded);
  // docked, the same box is shrunk into the bottom-right corner (CSS transform on #hand)
  // Desktop / large screens: the hand always sits at the bottom centre, ready to play (below the hero, clear of the Hero Power).
  // Small touch screens (phones): docked bottom-right -> tap to expand at the bottom centre.
  const DESK = { scale: 0.76, lift: 33, hover: 2.3, span: 790 }; // lift: the enlarged card ends at the screen edge
 // keep in sync with #hand.desk in classic.css (desktop: bottom centre under the Hero, as in Hearthstone)
  function handLayout(n) {
    if (V.COMPACT_ON) { // phones: Hearthstone's fan (V.HSPAN = its width in card units, set by layoutCompactHand)
      const f = V.handOpen ? HS_HAND.open : HS_HAND.dock, u = CARD_W / f.w, span = V.HSPAN || 800, half = Math.max(0.5, (n - 1) / 2);
      const step = n > 1 ? Math.min(f.step * u, (span - CARD_W) / (n - 1)) : 0, drop = f.drop * u * Math.min(1, (2.5 / half) ** 2), rot = Math.min(f.rot, 42 / Math.max(1, n - 1));
      return (i) => { const off = i - (n - 1) / 2; return { x: span / 2 - CARD_W / 2 + off * step, y: off * off * drop, r: off * rot }; };
    }
    const desk = deskMode(), W = 138, span = desk ? DESK.span : V.HSPAN || 800, step = n > 1 ? Math.min(desk ? 142 : 118, (span - W) / (n - 1)) : 0, total = W + step * Math.max(0, n - 1), sx = span / 2 - total / 2;
    const phoneOpen = V.COMPACT_ON && V.handOpen; // phones, expanded: a gentle Hearthstone arc
    return (i) => { const off = i - (n - 1) / 2; return { x: sx + i * step, y: off * off * (desk ? 0.55 : phoneOpen ? (n > 6 ? 0.5 : 1.3) : n > 6 ? 0.45 : 0.8), r: off * (phoneOpen ? (n > 6 ? 2 : 3.2) : desk ? (n > 6 ? 1.6 : 2.4) : n > 6 ? 1.6 : 2.4) }; };
  }
  V.handOpen = false;
  function setHandOpen(v) {
    const h = $('#hand'); if (!h) return;
    if (deskMode()) { V.handOpen = true; h.classList.add('desk'); h.classList.remove('docked', 'expanded'); return; }
    h.classList.remove('desk');
    v = !!v && !!V.lastG && V.lastG.players[0].hand.length > 0;
    V.handOpen = v; h.classList.toggle('expanded', v); h.classList.toggle('docked', !v);
    if (!v && V.pvEl && V.pvEl.closest('#hand')) hidePreview();
    if (!v) peekOff();
    if (V.COMPACT_ON) { layoutCompactHand(); if (V.lastG) renderHand(V.lastG, V.lastSt || {}, V.lastActive); }
  }
  // what a hand card shows right now: cost, hand buffs, refine, and the spell numbers with Spell Damage in them
  const handFace = (g, c, d, cost) => (d.type === 'weapon' ? { cost, refine: c.refine || 0, bonusAtk: c.bonusAtk || 0, bonusDur: c.bonusDur || 0 } : d.type === 'minion' ? { cost, bonusAtk: c.atkBuff || 0, bonusHp: c.hpBuff || 0 } : { cost, nums: E.liveNumbers(g, 0, d) });
  function renderHand(g, st, active) {
    const P = g.players[0], L = handLayout(P.hand.length);
    if (!P.hand.length && V.handOpen) setHandOpen(false);
    reconcile($('#hand'), P.hand, (c) => c.uid, (c) => { const el = document.createElement('div'); el.dataset.kind = 'hand'; el.dataset.uid = c.uid; return el; }, (el, c, i) => {
      el.style.visibility = pendingDraws.has(String(c.uid)) ? 'hidden' : ''; // not drawn yet (its animation is queued)
      const d = cards[c.id], p = L(i); if (FILM_OF[c.id]) { warm(cardArtImg(d)); if (filmHero(FILM_OF[c.id])) warm(portraitOf(filmHero(FILM_OF[c.id]))); } if (H.rarityOf(d) === 'legend' && ['minion', 'spell'].includes(d.type)) { warm(cardArtImg(d)); } else if (d.type === 'hero') warm(portraitOf(String(c.id).replace(/^job_/, '')));
      const cls = ['card', 'is-' + d.type, 'cls-' + H.cardClassOf(d) + H.skinClass(d)];
      if (d.isSecret) cls.push('is-secret'); if (H.rarityOf(d) === 'legend') cls.push('is-legend'); if (c.golden) cls.push('golden');
      if (active && !st.mode && E.canPlay(g, 0, i)) cls.push('playable');
      if (st.mode && st.mode.type === 'play' && st.mode.hand === i) cls.push('selected');
      const ec = E.effectiveCost(g, 0, c), memOn = E.memoryUpgradeActive(g, 0, c);
      if (d.vfx) needTechniques(); const ready = E.jjkReady(g, 0, c.id) || E.slReady(g, 0, c.id); if (ready) cls.push(E.isCurseKing(g, 0) ? 'jjk-on cur' : 'jjk-on');
      if (memOn) cls.push('mem-on'); if (d.outcast && cls.includes('playable') && E.isOutcast(g.players[0], i)) cls.push('out-on');
      setClass(el, cls.join(' ')); el.dataset.hand = i;
      const memTitle = memOn ? (d.memory ? U(`Memory ${d.memory} upgrade active`, `อัปเกรดความทรงจำ ${d.memory} พร้อมใช้`) : U('Memory upgrade active', 'อัปเกรดความทรงจำพร้อมใช้')) : '';
      setHTML(el, cardInner(d, handFace(g, c, d, ec))); // Memory-ready = the violet-gold glow (no floating pill)
      el.title = memOn ? memTitle : ready ? U('Empowered', 'เสริมพลังแล้ว') : '';
      // --hpx: where the Health badge sits, on the part the next card leaves free
      el.style.setProperty('--hx', p.x + 'px'); el.style.setProperty('--hpx', (P.hand.length > 1 ? Math.max(48, Math.min(102, L(1).x - L(0).x - 39)) : 102) + 'px'); el.style.setProperty('--hy', p.y + 'px');
      el.style.transform = `translate3d(${p.x}px,${p.y}px,0) rotate(${p.r}deg)`; el.style.zIndex = String(10 + i);
    }, (el) => el.animate([{ transform: 'translate3d(1050px,-90px,0) rotate(24deg) scale(.45)', opacity: 0 }, { transform: el.style.transform, opacity: 1 }], { fill: 'backwards', duration: 360, easing: 'ease-out' }));
  }
  function renderEnemyHand(g) {
    const P = g.players[1], n = P.hand.length;
    const step = n > 1 ? Math.min(42, (340 - 68) / (n - 1)) : 0, total = 68 + step * Math.max(0, n - 1), sx = 180 - total / 2;
    reconcile($('#enemyHand'), P.hand, (c) => c.uid, () => { const el = document.createElement('div'); el.className = 'back back-face'; return el; }, (el, c, i) => {
      if (c.revealed && cards[c.id]) { setClass(el, 'back back-face revealed'); setHTML(el, `<img src="${cardArtImg(cards[c.id])}" alt=""><b>${cards[c.id].name}</b>`); el.title = cards[c.id].name; }
      const off = i - (n - 1) / 2; el.style.transform = `translate3d(${sx + i * step}px,${-off * off * 1.3}px,0) rotate(${-off * 3.8}deg)`; el.style.zIndex = String(i + 1);
    }, (el) => el.animate([{ transform: 'translate3d(1100px,60px,0) scale(.55)', opacity: 0 }, { transform: el.style.transform, opacity: 1 }], { fill: 'backwards', duration: 360, easing: 'ease-out' }));
    $('#enemyHandCount').textContent = U(`${n} card${n === 1 ? '' : 's'} in hand`, `การ์ดบนมือ ${n} ใบ`);
  }
  let techAsked = false; const needTechniques = () => { if (techAsked || !VFX.extraSprites) return; techAsked = true; VFX.extraSprites(asset); }; X.needTechniques = needTechniques; let shadowAsked = false; X.needShadow = () => { if (shadowAsked || !VFX.slSprites) return; shadowAsked = true; VFX.slSprites(asset); }; // Jinwoo's painted effects: only when he or one of his cards is there
  setTimeout(() => VFX.roSprites && VFX.roSprites(asset), 3500); /* the RO skill pictures: after the opening, before the first spell */ // the eight painted techniques: only when such a card can be cast
  const memLast = [null, null];
  function renderMemory(g, o) {
    const P = g.players[o], el = $('#mem-' + o); if (!el) return;
    if (!E.isReturner(g, o)) { el.classList.remove('on'); memLast[o] = null; return; }
    const max = E.MEMORY_MAX; let pips = '';
    for (let i = 0; i < max; i++) pips += `<i class="${i < P.memory ? 'full' : ''}"></i>`;
    setHTML(el, `<span class="mem-ico">&#10227;</span><span class="mem-lbl">${U('Memory', 'ความทรงจำ')}</span><b>${P.memory}/${max}</b><span class="mem-pips">${pips}</span>`);
    el.classList.add('on'); el.title = U(`Memory ${P.memory}/${max} · spent this game: ${P.totalMemorySpent}`, `ความทรงจำ ${P.memory}/${max} · ใช้ไปแล้วในเกมนี้: ${P.totalMemorySpent}`);
    if (memLast[o] !== null && memLast[o] !== P.memory) { el.classList.remove('gain', 'spend'); again(el, 'pulse', P.memory > memLast[o] ? 'gain' : 'spend'); }
    memLast[o] = P.memory;
  }
  // the crystals a hovered or dragged card (or the Hero Power) is about to spend, on the desktop bar; phones have their own tray
  let spendN = 0;
  const setSpend = (n) => { if (spendN === n) return; spendN = n; if (V.lastG) renderMana(V.lastG, 0); };
  function spendOf(t) {
    const g = V.lastG, h = t && t.closest && t.closest('#hand .card.playable'), p = t && t.closest && t.closest('#power-0.usable'); if (!g || V.COMPACT_ON) return 0;
    if (h) { const c = g.players[0].hand[+h.dataset.hand]; return c ? E.effectiveCost(g, 0, c) : 0; } return p ? E.heroPower(g, 0).cost : 0;
  }
  stage.addEventListener('pointerover', (e) => { if (!e.buttons) setSpend(spendOf(e.target)); }); stage.addEventListener('pointerleave', () => setSpend(0)); window.addEventListener('pointerup', dropSpend); // while a card is dragged its crystals keep glowing
  function dropSpend() { setSpend(0); }
  // start of a turn: the refilled crystals light up one after another, the new one pops in
  function manaCascade(o) {
    const g = V.lastG, bar = $('#mana-' + o + ' .gems'); if (!g || !bar) return; const P = g.players[o], k = 1 / V.SPEED;
    [...bar.children].slice(0, P.maxMana).forEach((e, i) => e.animate(i === P.maxMana - 1 ? [{ scale: '0', opacity: 0 }, { scale: '1.6', opacity: 1, offset: 0.6 }, { scale: '1', opacity: 1 }] : [{ opacity: 0.25, scale: '.8' }, { opacity: 1, scale: '1.22', offset: 0.5 }, { opacity: 1, scale: '1' }], { duration: (i === P.maxMana - 1 ? 420 : 260) * k, delay: i * 35 * k, fill: 'backwards', easing: 'ease-out' }));
  }
  function renderMana(g, o) {
    renderMemory(g, o);
    const P = g.players[o], on = g.active === o ? P.overloaded || 0 : 0, next = P.overload || 0; let s = '';
    for (let i = 0; i < 10; i++) { const k = i < P.mana ? 'full' : i >= P.maxMana - on && i < P.maxMana ? 'overloaded' : i < P.maxMana ? 'empty' : 'locked', sp = o === 0 && spendN && i < P.mana && i >= P.mana - spendN; s += `<svg class="gem ${k}${sp ? ' spend' : ''}" viewBox="0 0 20 24"><polygon points="10,1 19,8 16,23 4,23 1,8"/></svg>`; }
    setHTML($('#mana-' + o), `<div class="mana-text">${P.mana}/${P.maxMana}</div><div class="gems">${s}</div><div class="mana-hex" aria-hidden="true"><b>${P.mana}/${P.maxMana}</b></div>${next ? `<div class="ovl" title="${U(`Overload: ${next} Mana locked next turn`, `โอเวอร์โหลด: เทิร์นหน้าล็อกมานา ${next}`)}">🔒${next}</div>` : ''}`);
    if (o === 0) renderHudMana(P);
  }
  // Phone (compact) player mana: one hexagonal X/Y crystal above the docked hand that slides open into a
  // Hearthstone vertical tray (fraction at the bottom, crystals stacked upward) while the hand is expanded.
  let trayCost = 0;
  function renderHudMana(P) {
    const el = $('#hudMana'); if (!el) return;
    let gems = ''; const on = V.lastG && V.lastG.active === 0 ? P.overloaded || 0 : 0;
    for (let i = 0; i < 10; i++) { const k = i < P.mana ? 'full' : i >= P.maxMana - on && i < P.maxMana ? 'overloaded' : i < P.maxMana ? 'empty' : 'locked'; const spend = trayCost > 0 && i < P.mana && i >= P.mana - trayCost; gems += `<i class="hm-gem ${k}${spend ? ' spend' : ''}"></i>`; }
    setHTML(el, `<div class="hm-hex"><b>${P.mana}/${P.maxMana}</b>${P.overload ? `<i class="ovl">🔒${P.overload}</i>` : ''}</div><div class="hm-tray"><div class="hm-gems">${gems}</div><div class="hm-frac">${P.mana}/${P.maxMana}</div></div>`);
    el.title = U(`Mana ${P.mana}/${P.maxMana}`, `มานา ${P.mana}/${P.maxMana}`);
  }
  function setTrayCost(n) { if (trayCost === n) return; trayCost = n; if (V.lastG) renderHudMana(V.lastG.players[0]); }
  function renderDeck(g, o) {
    const n = g.players[o].deck.length, thick = n ? Math.max(3, Math.min(36, Math.round(n * 1.15))) : 0, el = $('#deck-' + o); // the pile gets thinner card by card
    el.classList.toggle('low', n <= 5); el.classList.toggle('empty', n === 0);
    setHTML(el, `<div class="deck-pile" style="--thick:${thick}px"><i class="deck-side"></i><i class="back-face stack"></i></div><div class="count">${n}</div><div class="deck-tip">${n ? `${U('Deck', 'เด็ค')}: <b>${n}</b> &middot; ${U('Hand', 'มือ')}: <b>${g.players[o].hand.length}/10</b>` : U(`Empty: the next draw deals ${E.nextFatigue(g, o)} damage`, `เด็คหมด: จั่วครั้งต่อไปรับดาเมจ ${E.nextFatigue(g, o)}`)}</div>`);
  }
  let lastEnv = '';
  function activeLoc(g, o) { const b = g.players[o].board; for (let i = b.length - 1; i >= 0; i--) if (b[i].isLocation && b[i].hp > 0 && LOCS[b[i].id]) return b[i].id; return null; }
  function applyEnvHalf(el, id) {
    if (!id) { el.classList.remove('on'); return; }
    const L = LOCS[id]; el.classList.add('on');
    const art = el.querySelector('.env-art'), tint = el.querySelector('.env-tint'), bdg = el.querySelector('.env-badge');
    if (art.dataset.loc !== id) { art.dataset.loc = id; art.style.backgroundImage = `url("${asset('/assets/' + L.art + '.webp')}")`; }
    tint.style.background = LOC_TINT[id];
    bdg.innerHTML = `${L.icon} ${L.name}`; bdg.style.borderColor = L.border; bdg.classList.add('show');
  }
  function renderEnv(g) {
    const layer = $('#envLayer'), top = activeLoc(g, 1), bot = activeLoc(g, 0), sig = `${top || ''}|${bot || ''}`;
    if (sig === lastEnv) return; lastEnv = sig;
    if (!top && !bot) { layer.classList.remove('on', 'full', 'split'); $('#envTop').classList.remove('on'); $('#envBot').classList.remove('on'); return; }
    layer.classList.add('on');
    if (top && bot) { layer.classList.remove('full'); layer.classList.add('split'); applyEnvHalf($('#envTop'), top); applyEnvHalf($('#envBot'), bot); VFX.realmShift(bot, true); }
    else { const solo = bot || top; layer.classList.remove('split'); layer.classList.add('full'); $('#envTop').classList.remove('on'); applyEnvHalf($('#envBot'), solo); VFX.realmShift(solo, false); }
  }
  const combatLogPart = mountCombatLog(X); Object.assign(X, combatLogPart);
  const { setLogToggleLabel, renderLog } = combatLogPart;
  function playerHasMoves(g) {
    const P = g.players[0];
    return P.hand.some((c, i) => E.canPlay(g, 0, i) || (cards[c.id].type === 'weapon' && P.mana >= 1 && (c.refine || 0) < 10)) || P.board.some((m) => (m.isLocation ? m.durability > 0 && m.cooldown === 0 : E.minionCanAttack(g, m) || E.titanReady(g, m))) || E.canHeroAttack(g, 0) || E.powerUsable(g, 0);
  }
  let queuedSel = ''; // who has been told to act next, while the last action still plays (match/input.js)
  function markQueued(sel) { if (queuedSel) stage.querySelectorAll('.queued').forEach((e) => e.classList.remove('queued')); queuedSel = sel || ''; const e = queuedSel && $(queuedSel); if (e) e.classList.add('queued'); }
  V.lastG = null; V.lastSt = null; V.lastActive = false; let modeInit = false;
  let lastTurnSide = null;
  function render(g, st) {
    V.lastG = g; V.lastSt = st;
    if (lastTurnSide !== null && g.active !== lastTurnSide) { hidePreview(); peekOff(); } // nothing stays stuck across turns
    lastTurnSide = g.active;
    if (!modeInit) { modeInit = true; setHandOpen(false); }
    if (g.active !== 0 || g.over) fuse(null);
    if (S.animating) ghostDeparted(g);
    // 'active' = your input is accepted right now: no glow (playable / ready / Rush) while the last action still animates
    const active = g.active === 0 && !g.over && !st.busy && !g.pending && !st.mull && !st.pendingFx;
    if (!S.holdEnv) renderEnv(g);
    for (const o of [0, 1]) { renderHero(g, st, o, active); renderWeapon(g, st, o, active); renderQuest(g, o); renderRes(g, o); renderPower(g, st, o, active); renderBoard(g, st, o, active); renderMana(g, o); renderDeck(g, o); }
    applyHold(); if (!S.animating) X.syncDomain(g); if (!techAsked && (E.isJjk(g, 0) || E.isJjk(g, 1))) needTechniques(); if (E.isShadowMonarch(g, 0) || E.isShadowMonarch(g, 1)) X.needShadow();
    if (queuedSel) { const e = $(queuedSel); if (e) e.classList.add('queued'); }
    V.lastActive = active; renderHand(g, st, active); renderEnemyHand(g); renderLog(g);
    for (const o of [0, 1]) $('#grave-' + o).innerHTML = `&#9760; ${g.players[o].graveyard.length}`;
    const et = $('#endTurn'); et.disabled = !active; { const mine = g.active === 0 || g.over; setHTML(et, `<span class="et-in"><span class="et-face f">${g.over ? U('GAME OVER', 'จบเกม') : U('END TURN', 'จบเทิร์น')}</span><span class="et-face b">${U('ENEMY TURN', 'เทิร์นศัตรู')}</span></span>`); et.classList.toggle('foe', !mine); et.classList.toggle('wait', mine && !active); }
    et.classList.toggle('nomoves', active && !playerHasMoves(g));
    $('#board-0').classList.toggle('dropzone', false);
    $('#turnInfo').innerHTML = `${g.turn ? `${U('Turn', 'เทิร์น')} ${Math.ceil(g.turn / 2)} &middot; ${g.active === 0 ? U('Your Move', 'ตาของคุณ') : g.players[1].name + U(' thinking…', ' กำลังคิด…')}` : ''}<span id="timerPill">${g.active === 0 && !g.over && st.timer ? '&#9201; ' + st.left : ''}</span>`;
    const ab = $('#autoBtn'); if (ab) { ab.classList.toggle('on', !!st.auto); ab.classList.toggle('active', !!st.auto); }
  }

  // ---------- FX playback ----------
  const elOfRef = (ref) => !ref ? null : ref.kind === 'hero' ? $(`#hero-${ref.side} .hero-frame`) : $(`.minion[data-uid="${ref.uid}"]`);
  const ptOfRef = (ref) => { const e = elOfRef(ref); return e ? centerOf(e) : null; };
  function snapshot(g) { const m = {}; for (const o of [0, 1]) for (const mi of g.players[o].board) { const e = $(`.minion[data-uid="${mi.uid}"]`); if (e) m[mi.uid] = Object.assign(centerOf(e), { id: mi.id, dr: !!mi.dr, sh: !!mi.shield, atk: mi.atk, hp: mi.hp, maxHp: mi.maxHp }); } Object.defineProperty(m, 'armor', { value: g.players.map((p) => p.armor || 0), enumerable: false }); Object.defineProperty(m, 'weapons', { value: g.players.map((p) => (p.weapon ? p.weapon.id : null)), enumerable: false }); return m; }
  // floating combat text: what is said about one unit within ~0.7s stacks upward by its size (numbers.js stackStep), so a barrage, Thorns and '-4 WEAK!' never collide;
  // duration follows the 1x / 2x speed
  const floatStack = new Map();
  const refKey = (r) => (r.kind === 'hero' ? 'h' + r.side : 'm' + r.uid);
  function floatText(ref, text, cls, at, amt = 0, num = null) {
    const p = at || ptOfRef(ref); if (!p) return;
    const k = refKey(ref), now = performance.now(), st = floatStack.get(k);
    const z = V.COMPACT_ON ? 1.4 : 1, pos = stackStep(st && now - st.t < 700 / V.SPEED ? st : null, amt ? sizeOfNumber(amt) : 34, z); floatStack.set(k, { ...pos, t: now }); const at2 = { x: p.x + pos.x, y: Math.max(54, p.y - pos.y) };
    if (amt) { damageNumber($('#fx'), at2, text, { amt, look: num ? num.look : 'stone', cut: !!(num && num.cut), speed: V.SPEED, res: Math.min(3, Math.max(1, V.SCALE * (window.devicePixelRatio || 1) * 1.15)), calm: calmMQ.matches, slam: numberSlam, k: V.COMPACT_ON ? 1.4 : 1, stay: (num && num.stay) || 0 }); return; }
    const life = 1150 / V.SPEED;
    const f = document.createElement('div'); f.className = 'float ' + (cls || ''); f.textContent = text;
    f.style.left = at2.x + 'px'; f.style.top = at2.y + 'px'; f.style.animationDuration = life + 'ms';
    $('#fx').appendChild(f); setTimeout(() => f.remove(), life + 60);
  }
  const calmMQ = matchMedia('(prefers-reduced-motion: reduce)');
  // a heavy number hits the board: 5+ thuds, 8+ cracks it
  function numberSlam(p, w) { VFX.numberSlam && VFX.numberSlam({ x: p.x, y: p.y + 26 }, w); if (w === 3) { triggerShake(12); sfx.cue && sfx.cue('slam', { rate: 0.85, vol: 0.9, gap: 0.12 }); } else sfx.cue && sfx.cue('thud', { rate: 1.1, vol: 0.55, gap: 0.12 }); }
  async function banner(text, cls) { const b = $('#banner'); b.textContent = text; b.className = ''; again(b, 'show', ...(cls ? [cls] : [])); clearTimeout(banner._t); banner._t = setTimeout(() => { b.className = ''; }, 1150); await pace(480); } // it fades while the next thing already begins
  // what was asked for cannot be done: the thing itself shakes, the reason stands above it for a moment, and what is in the way lights up
  function refuse(el, text, point = '') {
    sfx.error && sfx.error(); if (el && el.animate) el.animate([{ translate: '0 0' }, { translate: '-7px 0' }, { translate: '6px 0' }, { translate: '-4px 0' }, { translate: '2px 0' }, { translate: '0 0' }], { duration: 260, easing: 'ease-out' });
    const old = $('#deny'); if (old) old.remove(); const d = document.createElement('div'), p = el ? centerOf(el) : { x: 800, y: 450 }, h = el ? el.getBoundingClientRect().height / V.SCALE : 0; d.id = 'deny'; d.setAttribute('role', 'status'); d.textContent = text;
    d.style.left = Math.max(170, Math.min(1430, p.x)) + 'px'; d.style.top = Math.max(60, p.y - h / 2 - 26) + 'px'; $('#fx').appendChild(d); setTimeout(() => d.remove(), 1300);
    const glow = (e, n) => { if (e && e.animate) e.animate([{ filter: 'none' }, { filter: 'brightness(1.7) drop-shadow(0 0 12px #ffe08a)', offset: 0.3 }, { filter: 'none' }], { duration: 420, iterations: n }); };
    if (point === 'mana') { glow($('#mana-0'), 2); glow($('#hudMana'), 2); } if (point === 'taunt') stage.querySelectorAll('#board-1 .minion.taunt').forEach((e) => glow(e, 2));
  }
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), 1600); }
  function reveal(id) {
    const d = cards[id]; if (!d) return; const r = $('#reveal');
    r.innerHTML = `<div class="card is-${d.type} cls-${H.cardClassOf(d)}${H.skinClass(d)}">${cardInner(d, { cost: d.cost })}</div>`; r.className = ''; again(r, 'show');
  }
  const LUNGE_END_SCALE = 1.16;
  // each row is its own layer (the enemy row under yours), so the attacker's whole row comes up: it flies over minions, Locations and heroes
  const striking = new Map(); // row -> who is in the air. One minion may be raised twice (it strikes and is answered at once): it comes down when both are over
  function raiseRow(el, up) {
    if (!el) return; if (up) { el._up = (el._up || 0) + 1; if (el._up > 1) return; el._row = el.closest && el.closest('.board'); } else { if (!el._up || --el._up) return; }
    const row = el._row; if (!row) return; const s = striking.get(row) || new Set(); striking.set(row, s); if (up) s.add(el); else { s.delete(el); el._row = null; } row.classList.toggle('striking', s.size > 0);
  }
  // when a chain is over everybody is down again, whatever interrupted a flight
  function settleRows() { setTimeout(() => { if (S.animating) return; for (const [row, s] of striking) { for (const el of s) { el._up = 0; el._row = null; } s.clear(); row.classList.remove('striking'); } }, 700 / V.SPEED); }
  // kind: the way this attacker fights (melee.js): a swing, a thrust, a leap, a bite... it lifts off, gathers, holds for a breath, then strikes in a few frames
  async function lunge(aEl, tEl, power = 2, fatal = false, kind = null) {
    if (!aEl || !tEl || !aEl.animate) return null;
    const a = centerOf(aEl), b = centerOf(tEl), fl = meleeFlight(kind, b.x - a.x, b.y - a.y, Math.min(8, power), LUNGE_END_SCALE), T = fl.ms, dx = (b.x - a.x) * fl.reach, dy = (b.y - a.y) * fl.reach; aEl.style.zIndex = '50'; raiseRow(aEl, true);
    sfx.lunge && sfx.lunge(T / 1000 / V.SPEED, power, fatal);
    const an = track(aEl.animate(fl.frames, { duration: T / V.SPEED, fill: 'forwards' }));
    await an.finished.catch(() => {}); return { an, dx, dy };
  }
  // a shooter stays where it stands: it rises, takes aim, and is kicked back by its own shot
  async function takeAim(aEl, tp) {
    if (!aEl || !aEl.animate) return;
    const a = centerOf(aEl), l = Math.hypot(tp.x - a.x, tp.y - a.y) || 1, ux = (tp.x - a.x) / l, uy = (tp.y - a.y) / l, tilt = Math.max(-5, Math.min(5, (tp.x - a.x) / 70)); aEl.style.zIndex = '50'; raiseRow(aEl, true);
    const T = 520 / V.SPEED, an = aEl.animate([{ transform: 'none', easing: 'cubic-bezier(.2,.7,.3,1)' }, { transform: `translate3d(${ux * 6}px,${uy * 6 - 6}px,0) scale(1.13) rotate(${tilt}deg)`, offset: 0.38, easing: 'linear' }, { transform: `translate3d(${ux * 6}px,${uy * 6 - 6}px,0) scale(1.13) rotate(${tilt}deg)`, offset: 0.46, easing: 'cubic-bezier(0,.8,.3,1)' }, { transform: `translate3d(${-ux * 20}px,${-uy * 20 - 4}px,0) scale(1.09) rotate(${-tilt * 1.6}deg)`, offset: 0.6, easing: 'cubic-bezier(.3,0,.3,1)' }, { transform: 'none' }], { duration: T });
    an.finished.catch(() => {}).then(() => { aEl.style.zIndex = ''; raiseRow(aEl, false); }); await sleep(T * 0.46);
  }
  // the attacker rebounds from its blow and hangs in the air halfway: room for the answer. lungeBack then starts from there
  function standOff(aEl, lg) {
    if (!aEl || !lg) return; const to = { dx: lg.dx * 0.3, dy: lg.dy * 0.3 }, s = LUNGE_END_SCALE, an = aEl.animate([{ transform: `translate3d(${lg.dx}px,${lg.dy}px,0) scale(${s})`, easing: 'cubic-bezier(.1,.7,.3,1)' }, { transform: `translate3d(${to.dx}px,${to.dy - 5}px,0) scale(${s})` }], { duration: 170 / V.SPEED, fill: 'forwards' });
    lg.an.cancel(); Object.assign(lg, { an, dx: to.dx, dy: to.dy - 5 });
  }
  // a shooter that was struck: it staggers, levels its weapon at the one before it, and the shot kicks. Resolves at the moment of the shot
  async function snapShot(el, at) {
    if (!el || !el.animate) return; const a = centerOf(el), l = Math.hypot(at.x - a.x, at.y - a.y) || 1, x = (at.x - a.x) / l, y = (at.y - a.y) / l, r = (at.x < a.x ? 1 : -1) * 6, T = 520 / V.SPEED;
    el.animate([{ transform: 'none', easing: 'cubic-bezier(.1,.8,.3,1)' }, { transform: `translate(${-x * 24}px,${-y * 24}px) rotate(${r}deg) scale(.95)`, offset: 0.26, easing: 'cubic-bezier(.5,0,.3,1)' }, { transform: `translate(${-x * 10}px,${-y * 10}px) rotate(${-r * 0.6}deg) scale(1.1)`, offset: 0.46 }, { transform: `translate(${-x * 10}px,${-y * 10}px) rotate(${-r * 0.6}deg) scale(1.1)`, offset: 0.52, easing: 'cubic-bezier(0,.8,.3,1)' }, { transform: `translate(${-x * 30}px,${-y * 30}px) rotate(${r * 0.8}deg) scale(1.04)`, offset: 0.66, easing: 'cubic-bezier(.3,0,.3,1)' }, { transform: 'none' }], { duration: T }); await sleep(T * 0.52);
  }
  // heft 0 .. 1: a light one springs back, a giant takes its time and lands so that the board feels it. thrown: it does not go, it is flung back
  V.heftOf = (id, atk = 0) => { const d = cards[id] || {}; return Math.max(0, Math.min(1, (Math.max(d.cost || 0, atk, d.titan || d.mvpDrop ? 8 : 0) - 1) / 7)); };
  async function lungeBack(aEl, lg, thrown = false, heft = 0.3) {
    if (!aEl) return;
    try {
      if (!lg) return;
      // starts exactly where lunge() ended (same translate + scale), so the return has no pop
      const r = lg.dx > 0 ? -1 : 1, start = { transform: `translate3d(${lg.dx}px,${lg.dy}px,0) scale(${LUNGE_END_SCALE})` }, end = { transform: 'translate3d(0,0,0) scale(1)' };
      const s = heft, go = { ...start, easing: s > 0.6 ? 'cubic-bezier(.45,0,.55,1)' : 'cubic-bezier(.2,.7,.3,1)' }, down = 0.72, land = [{ transform: 'translate3d(0,0,0) scale(1)', offset: down, easing: 'ease-out' }, { transform: `translate3d(0,${(1 + 3 * s).toFixed(1)}px,0) scale(${(1.015 + 0.035 * s).toFixed(3)},${(0.985 - 0.055 * s).toFixed(3)})`, offset: down + 0.12, easing: 'ease-out' }];
      if (!thrown && s > 0.7 && VFX.land) setTimeout(() => { if (aEl.isConnected) triggerShake(3); }, ((230 + 190 * s) * down) / V.SPEED);
      const back = track(aEl.animate(thrown ? [{ ...start, filter: 'brightness(2.2)', easing: 'cubic-bezier(.1,.7,.4,1)' }, { transform: `translate3d(${-lg.dx * 0.32}px,${-lg.dy * 0.32}px,0) rotate(${r * 15}deg) scale(1.05)`, filter: 'none', offset: 0.55, easing: 'cubic-bezier(.4,0,.3,1)' }, { transform: `translate3d(0,0,0) rotate(${-r * 4}deg) scale(1)`, offset: 0.8 }, end] : [go, ...land, end], { fill: 'backwards', duration: (thrown ? 400 : 230 + 190 * s) / V.SPEED, easing: 'linear' }));
      lg.an.cancel(); await back.finished.catch(() => {});
    } finally { aEl.style.zIndex = ''; raiseRow(aEl, false); } // reset even if the node was re-rendered or the animation interrupted
  }
  const flashRef = (ref) => { const e = elOfRef(ref); if (e && e.animate) e.animate([{ filter: 'brightness(2.3) saturate(0.2)' }, { filter: 'none' }], { duration: 280 / V.SPEED }); };
  const heroPt = (side) => ptOfRef({ side, kind: 'hero' }) || { x: 800, y: side === 0 ? 700 : 150 };

  // ---------- pacing (UI only: the engine has already resolved everything instantly) ----------
  V.LAND_MS = 200; // from the start of a landing to the moment it hits the board
  V.entryFor = (id) => entryOf(cards[id], !!cards[id] && H.rarityOf(cards[id]) === 'legend', cards[id] && E.elementOf(cards[id]));
  V.landK = (m) => { const d = cards[m && m.id] || {}; return Math.min(2, 0.55 + (d.cost || 0) * 0.16); }; // how heavy a landing is
  V.SPEED = 1; try { V.SPEED = localStorage.getItem('ro_duel_speed_v2') === '2' ? 2 : 1; } catch {}
  const pace = (ms) => sleep(ms / V.SPEED);
  const spdBtn = $('#speedBtn');
  // frame meter: what the board was doing when a frame came late is the name of the event being played
  const fps = mountFpsMeter({ parent: rootEl, U, info: () => { const s = VFX.stats(); return { parts: s.quads + s.particles, quality: s.level }; }, now: () => (rootEl.classList.contains('ended') ? ['result'] : S.animating ? V.doing || ['play'] : V.COMPACT_ON && V.handOpen ? ['hand'] : ['idle']) });
  const fpsBtn = $('#fpsBtn'), syncFps = () => { fpsBtn.classList.toggle('fast', fps.isOn()); fpsBtn.title = U('Show FPS', 'แสดง FPS'); };
  syncFps(); fpsBtn.onclick = () => { fps.toggle(); syncFps(); };
  const syncSpeed = () => { spdBtn.textContent = V.SPEED + 'x'; spdBtn.title = U('Game speed (1x / 2x)', 'ความเร็วเกม (1x / 2x)'); spdBtn.classList.toggle('fast', V.SPEED === 2); };
  { const tb = $('#timerBtn'), syncT = () => { tb.classList.toggle('fast', S.timerOn()); tb.title = S.timerOn() ? U('Turn timer: on', 'จับเวลาเทิร์น: เปิด') : U('Turn timer: off', 'จับเวลาเทิร์น: ปิด'); tb.setAttribute('aria-pressed', String(S.timerOn())); }; let on = false; try { on = localStorage.getItem('ro_turn_timer_v1') === '1'; } catch {} S.timerOn = () => on; S.syncTimer = syncT; syncT();
    tb.onclick = () => { on = !on; try { localStorage.setItem('ro_turn_timer_v1', on ? '1' : '0'); } catch {} syncT(); S.onTimer && S.onTimer(on); }; }
  syncSpeed(); spdBtn.onclick = () => { V.SPEED = V.SPEED === 2 ? 1 : 2; try { localStorage.setItem('ro_duel_speed_v2', String(V.SPEED)); } catch {} syncSpeed(); };

  let fuse = () => {}; // the burning rope (stage/rope.js)

  // ---------- arrow while targeting (stage coords, 1600x900) ----------
  const arrow = {
    set(from, to) {
      const layer = $('#arrowLayer'), tip = $('#arrowTip'), line = (d) => { for (const id of ['#arrowRim', '#arrowPath']) $(id).setAttribute('d', d); };
      if (!from || !to) { layer.classList.remove('on'); tip.classList.remove('valid'); line(''); tip.setAttribute('cx', -100); tip.setAttribute('cy', -100); return; }
      if (!layer.classList.contains('on')) { layer.classList.add('on'); X.hidePreview(); } // aiming: nothing may cover the target
      // the shaft bows sideways and upwards, so it stays a curve even straight up, and always ends pointing at the target
      const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1, bend = Math.min(64, len * 0.12) * (dx < -1 ? 1 : -1), c = { x: (from.x + to.x) / 2 - (dy / len) * bend, y: (from.y + to.y) / 2 + (dx / len) * bend };
      const ang = Math.atan2(to.y - c.y, to.x - c.x), cut = Math.min(44, len * 0.6); // the shaft stops inside the head
      line(len < 30 ? '' : `M${from.x},${from.y} Q${c.x.toFixed(1)},${c.y.toFixed(1)} ${(to.x - Math.cos(ang) * cut).toFixed(1)},${(to.y - Math.sin(ang) * cut).toFixed(1)}`);
      const fade = $('#arrowFade'); fade.setAttribute('x1', from.x); fade.setAttribute('y1', from.y); fade.setAttribute('x2', to.x + 0.1); fade.setAttribute('y2', to.y + 0.1); $('#arrowFull').setAttribute('offset', Math.min(0.6, 150 / len).toFixed(3)); // it comes out of the caster: faint there, full further on
      $('#arrowHead').setAttribute('transform', `translate(${to.x.toFixed(1)} ${to.y.toFixed(1)}) rotate(${((ang * 180) / Math.PI).toFixed(1)}) scale(${V.COMPACT_ON ? 1.25 : 1})`);
      tip.setAttribute('cx', to.x); tip.setAttribute('cy', to.y);
    },
    valid(v) { $('#arrowTip').classList.toggle('valid', !!v); }
  };

  // ---------- lethal preview: skull over every ref that would die ----------
  const SKULL_SVG = '<svg viewBox="0 0 64 64"><path d="M32 4C17 4 7 14.5 7 28c0 8 3.6 14.2 9 18v8.5c0 2 1.6 3.5 3.5 3.5H24v-6h4v6h8v-6h4v6h4.5c1.9 0 3.5-1.5 3.5-3.5V46c5.4-3.8 9-10 9-18C57 14.5 47 4 32 4z" fill="#f4efe6" stroke="#2a0d0d" stroke-width="3" stroke-linejoin="round"/><ellipse cx="22" cy="29" rx="7" ry="8" fill="#2a0d0d"/><ellipse cx="42" cy="29" rx="7" ry="8" fill="#2a0d0d"/><circle cx="22" cy="30" r="2.4" fill="#ff3b2e"/><circle cx="42" cy="30" r="2.4" fill="#ff3b2e"/><path d="M32 36l-4.5 7h9z" fill="#2a0d0d"/></svg>';
  let lethalKey = '';
  function lethal(refs) {
    const layer = $('#skullLayer'), list = (refs || []).filter(Boolean);
    const key = list.map((r) => r.kind + r.side + (r.uid || '')).join(',');
    if (key === lethalKey) return; lethalKey = key;
    layer.innerHTML = list.map((r) => { const e = elOfRef(r); if (!e) return ''; const p = centerOf(e); return `<div class="lethal-skull" style="left:${p.x}px;top:${p.y}px">${SKULL_SVG}</div>`; }).join('');
  }

  // ---------- element advantage badges while aiming (multiplier comes from the engine's dealDamage) ----------
  // says WHO beats WHOM and what it does to the damage: green on what you hit harder, red on your own unit when it is hit harder back
  const elemName = (k) => (isTH() ? ELEM_LABEL_TH[k] || H.ELEM_META[k].label : H.ELEM_META[k].label);
  let elemKey = '';
  function elemBadges(list, from = null) {
    list = (list || []).filter((a) => a && a.ref); const key = list.map((a) => refKey(a.ref) + a.amt).join(',');
    if (key === elemKey) return; elemKey = key;
    $('#elemBadgeLayer').innerHTML = list.map((a) => {
      const e = elOfRef(a.ref); if (!e) return ''; const rc = rectOfEl(e), back = !!(from && refKey(from) === refKey(a.ref)), left = rc.r > 1130, m = (k) => `<span class="ea-el e-${k}">${H.ELEM_META[k].icon}<b>${elemName(k)}</b></span>`;
      return `<div class="elem-adv ${back ? 'mine' : 'foe'}${left ? ' left' : ''}" style="left:${left ? rc.l - 6 : rc.r + 6}px;top:${(rc.t + rc.b) / 2}px"><div class="ea-top">${back ? U('ELEMENT DISADVANTAGE', 'แพ้ธาตุ!') : U('ELEMENT ADVANTAGE', 'ชนะธาตุ!')}</div>` +
        `<div class="ea-row">${m(a.ae)}<i>${U('beats', 'ชนะ')}</i>${m(a.te)}</div><div class="ea-dmg"><s>${a.base}</s><u></u><strong>${a.amt}</strong><em>${a.base === 1 ? '+1' : '&times;1.5'}</em></div><small>${back ? U('damage you take back', 'ดาเมจที่โดนสวน') : U('damage you deal', 'ดาเมจที่ทำได้')}</small></div>`;
    }).join('');
  }
  // Health after the hit: the number on the badge blinks between now and then (red = loses, green = gains)
  let hpMarks = [];
  function hpPreview(list) {
    for (const b of hpMarks) { b.classList.remove('pv', 'pv-up'); b.removeAttribute('data-pv'); } hpMarks = [];
    for (const { ref, hp, armor } of list || []) {
      const root = ref.kind === 'hero' ? $(`#hero-${ref.side}`) : elOfRef(ref); if (!root) continue;
      for (const [k, v] of [['hp', hp], ['armor', armor]]) { const b = root.querySelector(`.badge.${k}`), n = b && +b.querySelector('b').textContent; if (!b || n === v) continue; b.dataset.pv = v; b.classList.add('pv'); b.classList.toggle('pv-up', v > n); hpMarks.push(b); }
    }
  }
  let hintKey = '';
  function elemHints(refs) { // small marks on every target your element beats
    const key = refs.map(refKey).join(','); if (key === hintKey) return; hintKey = key;
    $('#elemHintLayer').innerHTML = refs.map((r) => { const e = elOfRef(r); if (!e) return ''; const rc = rectOfEl(e); return `<div class="elem-hint" style="left:${(rc.l + rc.r) / 2}px;top:${rc.t + 2}px">&#9650; &times;1.5</div>`; }).join('');
  }
  const rectOfEl = (el) => { const r = el.getBoundingClientRect(), a = stagePt(r.left, r.top), b = stagePt(r.right, r.bottom); return { l: a.x, t: a.y, r: b.x, b: b.y }; };
  // element chart in the top bar
  const EB = $('#elemBtn');
  const ELEM_ROWS = Object.entries(E.ELEMENT_ADVANTAGE); // the engine's own table
  function syncElemChart() {
    const nm = (k) => `${H.ELEM_META[k].icon} ${isTH() ? (ELEM_LABEL_TH[k] || H.ELEM_META[k].label) : H.ELEM_META[k].label}`;
    $('#elemChart').innerHTML = `<b>${U('Element advantage', 'ความได้เปรียบธาตุ')}</b>` + ELEM_ROWS.map(([a, b]) => `<div class="ec-row"><span>${nm(a)}</span><span class="ec-arrow">&#9654;</span><span>${nm(b)}</span></div>`).join('') +
      `<small>${U('Attacker beats target: damage x1.5, rounded up, at least +1. No damage penalty for the weaker side. Neutral has no element.', 'ธาตุผู้โจมตีชนะทาง: ดาเมจ x1.5 ปัดขึ้น อย่างน้อย +1 ฝั่งที่แพ้ทางไม่ถูกลดดาเมจ ไม่มีธาตุ = Neutral')}</small>`;
    EB.title = U('Element chart', 'ผังธาตุ');
  }
  syncElemChart(); const offLang = onLang(syncElemChart); // unsubscribed in destroy()

  // ---------- modal ----------
  const cardEl = (id, extra = '', o = {}) => { const d = cards[id]; return `<div class="card mc is-${d.type} cls-${H.cardClassOf(d)}${H.skinClass(d)} ${H.rarityOf(d) === 'legend' ? 'is-legend' : ''}" ${extra}>${cardInner(d, o)}</div>`; };
  let endT = 0;
  const setModal = (html) => {
    const m = $('#clsModal'); if (m._h === html) return;
    m.innerHTML = html ? `<div class="overlay">${html}</div>` : ''; m._h = html;
    // the result screen is opaque: once it has faded in, the board behind it stops being drawn at all
    const end = !!html && html.includes('class="endscreen'); clearTimeout(endT);
    if (end) endT = setTimeout(() => rootEl.classList.add('ended'), 420); else rootEl.classList.remove('ended');
  };

  // topbar
  const lb = $('#langBtn'); const syncLb = () => { lb.textContent = isTH() ? 'ไทย' : 'EN'; }; syncLb(); lb.onclick = () => { toggleLang(); syncLb(); };
  const bb = $('#bgmBtn'); const setBgm = (on) => { bb.innerHTML = `<svg viewBox="0 0 24 24"><path d="M9 18V6l10-2v12" stroke="${on ? '#7cffb0' : '#f0dcae'}" stroke-width="2" fill="none"/><circle cx="7" cy="18" r="2.5" fill="${on ? '#7cffb0' : '#f0dcae'}"/><circle cx="17" cy="16" r="2.5" fill="${on ? '#7cffb0' : '#f0dcae'}"/></svg>`; }; 
  const wheel = $('#emoteWheel');
  function emoteWheel(on, list) { if (!on) { wheel.classList.remove('on'); return; } wheel.innerHTML = list.map((t, i) => { const a = Math.PI + (i / (list.length - 1)) * Math.PI; return `<button class="emote-btn" data-emote="${i}" style="left:${Math.cos(a) * 190}px;top:${Math.sin(a) * 120 - 40}px">${t}</button>`; }).join(''); wheel.classList.add('on'); }
  function say(side, text) { const p = ptOfRef({ side, kind: 'hero' }); if (!p) return; const b = document.createElement('div'); b.className = 'float info'; b.style.cssText = `left:${p.x + 90}px;top:${p.y - 70}px;background:#fff8e4;color:#2a1a08;-webkit-text-stroke:0;border:2px solid #c69f59;border-radius:14px;padding:8px 14px;font:700 17px Georgia,'Noto Sans Thai',serif;white-space:nowrap`; b.textContent = text; $('#fx').appendChild(b); setTimeout(() => b.remove(), 2600); }
  const mb = $('#muteBtn'); const setMute = (m) => { mb.innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z" fill="#f0dcae"/>${m ? '<path d="M16 9l5 6M21 9l-5 6" stroke="#ff7a5a" stroke-width="2"/>' : '<path d="M16 8c2 2 2 6 0 8M18.5 5.5c4 4 4 9 0 13" stroke="#f0dcae" stroke-width="2" fill="none"/>'}</svg>`; };
  const fsb = $('#fsBtn'); if (fsb) fsb.onclick = () => { try { if (document.fullscreenElement) { document.exitFullscreen(); return; } const pr = document.documentElement.requestFullscreen({ navigationUI: 'hide' }); const lock = () => { try { screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {}); } catch {} }; pr && pr.then ? pr.then(lock, () => {}) : lock(); } catch {} };
  // full log is folded by default so the history tiles show; it opens over them (choice is remembered)
  try { if (localStorage.getItem('ro_duel_log_open_v2') !== '1') $('#logPanel').classList.add('collapsed'); } catch { $('#logPanel').classList.add('collapsed'); }
  const syncLogState = () => stage.classList.toggle('log-open', !$('#logPanel').classList.contains('collapsed'));
  setLogToggleLabel(); syncLogState();
  $('#logToggle').onclick = () => {
    if (V.COMPACT_ON) { setLogSheet(false); return; }
    const ol = $('#log'), collapsed = $('#logPanel').classList.toggle('collapsed');
    try { localStorage.setItem('ro_duel_log_open_v2', collapsed ? '0' : '1'); } catch {}
    setLogToggleLabel(); syncLogState();
    if (!collapsed) ol.scrollTop = ol.scrollHeight;
  };

  // ---------- the other parts of the stage (each takes X and returns what the rest needs) ----------
  Object.assign(X, { CARD_H, CARD_W, CM, DESK, HS_HAND, VFX, banner, cardArtImg, cardInner, centerOf, deskMode, elOfRef, flashRef,
    floatText, handFace, heroPt, lunge, lungeBack, raiseRow, settleRows, snapShot, standOff, takeAim, impactFrame, recoil, cutIn, minionInner, cardSrc: CM.cardSrc, pace, pendingBleed, pendingDraws, pendingFreeze, pendingSummons, portraitOf, ptOfRef, refKey, renderEnv, renderHand,
    setHandOpen, setTrayCost, shown, sleep, stagePt, syncLogState, triggerShake });
  X.manaCascade = manaCascade; X.asset = asset; X.sfx = sfx; X.$ = $; toysPart = mountBoardToys(X); toysPart.setToys(BOARD); wreck = mountWreck(X); wreck.setBoard(BOARD); X.wreck = wreck; S.wreckState = wreck.state; Object.assign(X, mountDomain(X)); air = mountAmbient(X); air.setAir(BOARD); S.airState = air.airState; fuse = mountRope(X); startCardTilt();
  const { playIntro, waitLoading } = mountIntro(X);
  const previewPart = mountPreview(X); Object.assign(X, previewPart);
  const historyPart = mountHistory(X); Object.assign(X, historyPart);
  const corpsesPart = mountCorpses(X); Object.assign(X, corpsesPart);
  Object.assign(X, { calm, oldFace }); Object.assign(X, mountImpact(X)); Object.assign(X, mountTrap(X)); Object.assign(X, mountDuel(X)); Object.assign(X, mountSpectacle(X)); { const cast = mountCast(X); Object.assign(X, cast); Object.assign(S, { castAim: cast.castAim, castAimEnd: cast.castAimEnd, castHeld: cast.castHeld }); } Object.assign(X, mountFinish(X));
  const drawFxPart = mountDrawFx(X); Object.assign(X, drawFxPart);
  Object.assign(X, mountFilm(X));
  const playbackPart = mountPlayback(X); Object.assign(X, playbackPart);
  const compactHudPart = mountCompactHud(X); Object.assign(X, compactHudPart);
  const { hidePreview } = previewPart;
  const { pushHistory } = historyPart;
  const { ghostDeparted, applyHold } = corpsesPart;
  const { playEvents, playLocationCutscene } = playbackPart;
  const { setLogSheet, layoutCompactHand, peekAt, peekOff, destroyHud } = compactHudPart;

  // ---------- teardown ----------
  function destroy() { fuse(null); air.stopAir(); window.removeEventListener('pointerup', dropSpend); window.removeEventListener('resize', fit); offLang(); destroyHud(); VFX.destroy(); fps.destroy(); clearTimeout(V.ifT); clearTimeout(endT); rootEl.remove(); styleEl.remove(); }
  return Object.assign(S, { peeked: compactHudPart.peeked, setHandOpen, handOpen: () => V.handOpen, setMastery: (m) => { MASTERY = { golden: !!m.golden }; }, elemBadges, elemHints, hpPreview, getSpeed: () => V.SPEED, pushHistory, lethal, stagePt, hidePreview, setBoard, board: () => BOARD, peekAt, peekOff, isCompact: () => V.COMPACT_ON, fuse: (n, held) => fuse(n, held), refuse, markQueued, floatText, waitLoading, playIntro, playLocationCutscene, setBgm, emoteWheel, say, $, root: rootEl, stage, render, playEvents, snapshot, destroy, setModal, cardEl, cardInner, arrow, banner, toast, centerOf, ptOfRef, elOfRef, setMute, VFX, portraitOf, cardArtImg });
}
