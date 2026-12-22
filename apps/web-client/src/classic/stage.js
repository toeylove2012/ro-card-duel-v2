// Classic-look duel stage: 1600x900 scaled stage, parchment board, hero portraits, fanned hands, canvas VFX.
// Pure view layer: reads engine state `g` and UI state `st`, never mutates game rules.
import cssText from './classic.css?raw';
import { STAGE_INNER } from './stageHtml.js';
import { createVFX } from './vfx.js';
import * as H from './helpers.js';
import { makeCardMarkup, frameCss } from './cardMarkup.js';
import { RO_LOCATION_LORE } from './lore.js';
import { versionLabel } from '../version.js';
import { checkForUpdate } from '../pwa.js';
import { isTH, thCardText, trMsg, TRIBE_TH, ELEM_LABEL_TH, onLang, toggleLang, LANG } from './i18n.js';
import { TH_KEYWORDS } from './i18n_data.js';
const U = (e, t) => (isTH() ? t : e);

const LOCS = {
  loc_prontera: { name: 'Prontera Sanctuary', icon: '&#9962;', border: '#ffe58f', motes: ['#fff5b8', '#ffd15c'], art: 'env_prontera' },
  loc_geffen: { name: 'Geffen Tower', icon: '&#10022;', border: '#c49cff', motes: ['#d8b4ff', '#7ec8ff'], art: 'board_geffen' },
  loc_morroc: { name: 'Morroc Pyramid', icon: '&#9650;', border: '#ffba70', motes: ['#ffd08a', '#ff8642'], art: 'board_morroc' },
  loc_payon: { name: 'Payon Forest', icon: '&#127807;', border: '#8ef5b4', motes: ['#9effbe', '#ffb8d9'], art: 'board_payon' },
  loc_juperos: { name: 'Juperos Ruins', icon: '&#9889;', border: '#7ef2ff', motes: ['#8ef7ff', '#60b8ff'], art: 'board_juperos' }
};
const LOC_TINT = {
  loc_prontera: 'radial-gradient(ellipse 85% 90% at 50% 50%,rgba(255,236,155,.55),rgba(255,196,70,.24) 55%,rgba(30,22,8,.18) 100%)',
  loc_geffen: 'radial-gradient(ellipse 85% 90% at 50% 50%,rgba(166,110,255,.52),rgba(86,120,255,.26) 55%,rgba(14,10,36,.22) 100%)',
  loc_morroc: 'radial-gradient(ellipse 85% 90% at 50% 50%,rgba(255,168,72,.52),rgba(210,88,36,.28) 55%,rgba(38,16,8,.22) 100%)',
  loc_payon: 'radial-gradient(ellipse 85% 90% at 50% 50%,rgba(92,235,148,.48),rgba(255,168,205,.24) 58%,rgba(10,32,20,.2) 100%)',
  loc_juperos: 'radial-gradient(ellipse 85% 90% at 50% 50%,rgba(74,235,255,.5),rgba(42,135,230,.28) 55%,rgba(8,22,36,.22) 100%)'
};
const EXTRA_CSS = `
#clsRoot{position:fixed;inset:0;z-index:9000;background:#06080e;overflow:hidden}
#clsModal .mrow{display:flex;gap:18px;justify-content:center;flex-wrap:wrap;margin:14px 0}
#clsModal .card.mc{position:relative;left:auto;top:auto;transform:none;cursor:pointer;flex:none}
#clsModal .card.mc:hover{transform:scale(1.08)}
#clsModal .card.mc.marked{box-shadow:0 0 0 4px #ff6a3d,0 0 26px 8px #ff6a3d88;opacity:.55}
#clsModal .panel{max-width:1280px;max-height:840px;overflow:auto}
#clsModal .pickb{display:inline-block;width:230px;margin:8px;padding:14px;border-radius:14px;border:2px solid #d9b46a;background:linear-gradient(#3c2a16,#1b1208);color:#f3e1b6;cursor:pointer;text-align:left;font-size:14px}
#clsModal .pickb:hover{filter:brightness(1.2)}
#clsModal .forge{display:flex;gap:14px;justify-content:center;margin:12px 0}
#clsModal .forge .tipbox{background:#0b0e16f2;border:1.5px solid #d9b46a88;border-radius:10px;padding:10px 14px;min-width:230px;text-align:left;font-size:14px}
#clsModal .grave{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}
#timerPill{margin-left:6px}
#topbar #autoBtn.on{border-color:#6dff9a;color:#bfffd2;box-shadow:0 0 12px #3bff7a88}
#clsRoot .hero.targetable,#clsRoot .minion.targetable{cursor:crosshair}
`;

export function mountStage({ parent, E, cards, heroes, quests, asset, manifest, sfx, onTopbar }) {
  const styleEl = document.createElement('style'); styleEl.id = 'cls-css'; styleEl.textContent = cssText + EXTRA_CSS + frameCss; document.head.appendChild(styleEl);
  const rootEl = document.createElement('div'); rootEl.id = 'clsRoot';
  rootEl.innerHTML = `<div id="stageBackdrop" aria-hidden="true"></div><div id="stage">${STAGE_INNER}</div>`; parent.appendChild(rootEl);
  const $ = (s) => rootEl.querySelector(s);
  // full-screen layers live OUTSIDE the scaled 1600x900 #stage, as viewport-level siblings: on 21:9 phones the stage
  // is letterboxed by its transform, and anything inside it stopped at the 16:9 box. Their content is zoomed by --sc.
  for (const sel of ['#trapReveal', '#locCutscene', '#refineModal', '#clsModal']) { const el = rootEl.querySelector('#stage ' + sel); if (el) rootEl.appendChild(el); }
  const stage = $('#stage');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let SCALE = 1, LEFT = 0, TOP = 0;
  let COMPACT_ON = false, HSPAN = 0; // compact (phone) mode + the hand fan width in card units (0 = default 800)
  const HAND_DOCK_W = 96, HAND_OPEN_W = 142, CARD_W = 138, CARD_H = 194; // phone hand: on-screen card widths
  function fit() {
    const W = window.innerWidth, Hh = window.innerHeight;
    // the play area is 1600x900; the 21:9 board art (2100x900) extends 250 units past each side, so 16:9 screens
    // trim its outer props and 19.5:9 - 21:9 phones show it edge to edge with no vertical crop and no side bars
    SCALE = Math.min(W / 1600, Hh / 900); LEFT = (W - 1600 * SCALE) / 2; TOP = (Hh - 900 * SCALE) / 2;
    stage.style.transform = `scale(${SCALE})`; stage.style.left = LEFT + 'px'; stage.style.top = TOP + 'px';
    rootEl.style.setProperty('--sc', String(SCALE)); rootEl.style.setProperty('--stage-left', LEFT + 'px'); // viewport overlays scale their content with this
    rootEl.style.setProperty('--inv', String(1 / SCALE)); // stage units per screen px (phone badges are designed in screen px)
    // phones: stats stay readable — minion / weapon badges >= 30px, hero Health >= 36px on screen (used by compact CSS)
    rootEl.style.setProperty('--bk', String(Math.max(1, 30 / (38 * SCALE)))); rootEl.style.setProperty('--hbk', String(Math.max(1, 36 / (56 * SCALE))));
    rootEl.style.setProperty('--et-k', String(Math.max(1, 46 / (60 * SCALE)))); // END TURN stays >= 46px tall on phones
  }
  fit(); window.addEventListener('resize', fit);
  stage.addEventListener('scroll', () => { stage.scrollTop = 0; stage.scrollLeft = 0; });
  $('#shaker').addEventListener('scroll', (e) => { e.target.scrollTop = 0; e.target.scrollLeft = 0; });
  // 21:9 battlefield boards (Prontera duel, Endless Tower, Lugunica for Returner matches)
  let BOARD = '';
  function setBoard(key) {
    const k = manifest.BOARDS && manifest.BOARDS[key] ? key : 'prontera'; if (k === BOARD) return; BOARD = k;
    const url = `url("${asset(manifest.BOARDS ? manifest.BOARDS[k] : '/assets/board_prontera.webp')}")`;
    stage.dataset.board = k; $('#bg').style.backgroundImage = url; $('#stageBackdrop').style.backgroundImage = url;
  }
  setBoard('prontera');
  const stagePt = (cx, cy) => ({ x: (cx - LEFT) / SCALE, y: (cy - TOP) / SCALE });
  const centerOf = (el) => { const r = el.getBoundingClientRect(); return stagePt(r.left + r.width / 2, r.top + r.height / 2); };

  // ---------- art helpers ----------
  const CA = manifest.CARD_ARTS, PO = manifest.PORTRAITS;
  const artUrl = (k) => (CA[k] ? asset(CA[k]) : '');
  const CM = makeCardMarkup({ elementOf: (d) => E.elementOf(d), manifest, asset });
  const cardArtImg = CM.cardArtImg;
  const portraitOf = (heroId) => asset(PO[heroId] || PO[heroes[heroId]?.power?.artKey] || PO.swordsman);
  const dArt = (d) => d.art || { icon: 'sprite', c1: '#ffe49c', c2: '#3a2810' };

  // ---------- VFX ----------
  const triggerShake = (px = 8) => { $('#shaker').animate([{ transform: 'translate3d(0,0,0)' }, { transform: `translate3d(${-px}px,${px * 0.5}px,0)` }, { transform: `translate3d(${px * 0.85}px,${-px * 0.55}px,0)` }, { transform: `translate3d(${-px * 0.55}px,${-px * 0.35}px,0)` }, { transform: 'translate3d(0,0,0)' }], { duration: 260 + px * 14, easing: 'ease-out' }); };
  const S = {};
  let MASTERY = { golden: false };
  const VFX = createVFX({ $, SFX: sfx, triggerShake, sleep, centerOf });
  VFX.start(); S.VFX = VFX; // (QA reads VFX.stats())

  // ---------- reconcile helpers ----------
  const setClass = (el, c) => { if (el.className !== c) el.className = c; };
  const setHTML = (el, h) => { if (el._html !== h) { el.innerHTML = h; el._html = h; } };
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
  // small status icons drawn under a minion's frame (no text)
  const MI = {
    poison: '<svg viewBox="0 0 24 24"><path d="M9 2h6v2h-1v4.2l4.6 7.9A4 4 0 0 1 15.1 22H8.9a4 4 0 0 1-3.5-5.9L10 8.2V4H9z" fill="#5fe04a" stroke="#0d2a07" stroke-width="1.4"/><circle cx="10.5" cy="16" r="1.6" fill="#d8ffcc"/><circle cx="14" cy="18.4" r="1" fill="#d8ffcc"/></svg>',
    heart: '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.4-9.2C1.2 8.3 3.4 4.5 7.2 4.5c2 0 3.5 1.1 4.8 2.8 1.3-1.7 2.8-2.8 4.8-2.8 3.8 0 6 3.8 4.6 7.3C19.5 16.4 12 21 12 21z" fill="#ff3b5c" stroke="#4a0712" stroke-width="1.4"/></svg>',
    wind: '<svg viewBox="0 0 24 24"><path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h7" fill="none" stroke="#ffe27a" stroke-width="2.4" stroke-linecap="round"/></svg>',
    cleave: '<svg viewBox="0 0 24 24"><path d="M4 18c5-1 10-6 14-14l2 2c-4 8-9 13-14 14z" fill="#ffb49a" stroke="#4a160a" stroke-width="1.2"/><path d="M4 18l-1 3 3-1" fill="#ffb49a"/></svg>',
    counter: '<svg viewBox="0 0 24 24"><path d="M12 2l8 3v6c0 5-3.4 9.3-8 11-4.6-1.7-8-6-8-11V5z" fill="#c8d4e8" stroke="#1e293b" stroke-width="1.4"/><path d="M8 12l3-3v2h5v2h-5v2z" fill="#1e293b"/></svg>',
    spark: '<svg viewBox="0 0 24 24"><path d="M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z" fill="#9fdcff" stroke="#0b2a4a" stroke-width="1.2"/></svg>',
    skull: '<svg viewBox="0 0 24 24"><path d="M12 2.5c-5 0-8.5 3.4-8.5 8 0 2.7 1.3 4.8 3.2 6v3c0 .8.6 1.5 1.5 1.5h1.4v-2h1.4v2h2v-2h1.4v2h1.4c.9 0 1.5-.7 1.5-1.5v-3c1.9-1.2 3.2-3.3 3.2-6 0-4.6-3.5-8-8.5-8z" fill="#c690f5" stroke="#2a0d3e" stroke-width="1.3"/><circle cx="8.8" cy="11" r="2.1" fill="#2a0d3e"/><circle cx="15.2" cy="11" r="2.1" fill="#2a0d3e"/></svg>',
    ice: '<svg viewBox="0 0 100 120" preserveAspectRatio="none"><path d="M10 34l12-20 10 22 14-30 10 28 14-24 10 26 12-14v40l-10 12 8 16-14 4-6 14-12-8-14 10-8-14-16 4 2-16-14-8 8-14z" fill="#dff7ff" fill-opacity=".38" stroke="#bdf3ff" stroke-width="2"/></svg>',
    silence: '<svg viewBox="0 0 100 100"><g stroke="#ff3a3a" stroke-width="11" stroke-linecap="round" opacity=".82"><path d="M18 18L82 82"/><path d="M82 18L18 82"/></g><g fill="none" stroke="#ffb0b0" stroke-width="3" stroke-dasharray="7 5" opacity=".7"><path d="M8 30C30 42 70 42 92 30"/><path d="M8 70C30 58 70 58 92 70"/></g></svg>'
  };
  function minionInner(g, m) {
    const d = cards[m.id];
    if (m.isLocation) {
      const tag = m.cooldown > 0 ? `<div class="loc-tag cd">${U('CD', 'คูลดาวน์')} ${m.cooldown}</div>` : `<div class="loc-tag open">&#127963; ${U('USE', 'ใช้')}</div>`;
      return tag + `<div class="m-body"><img src="${cardArtImg(d)}" alt=""></div>` + H.elemPipHTML(E.elementOf(d)) + H.badge('dur', Math.max(0, m.durability), m.durability < (d.durability || 3) ? 'damaged' : '');
    }
    const icons = [];
    if (!m.silenced) {
      if (m.poison) icons.push(`<i class="mi mi-poison" title="Poisonous">${MI.poison}</i>`);
      if (m.lifesteal) icons.push(`<i class="mi mi-life" title="Lifesteal">${MI.heart}</i>`);
      if (m.cleave) icons.push(`<i class="mi mi-cleave" title="Cleave">${MI.cleave}</i>`);
      if (m.counter > 0) icons.push(`<i class="mi mi-counter" title="Counter">${MI.counter}</i>`);
      if (m.spellDmg > 0) icons.push(`<i class="mi mi-spell" title="Spell Damage">${MI.spark}</i>`);
      if (m.dr) icons.push(`<i class="mi mi-dr" title="Last Breath">${MI.skull}</i>`);
    }
    const refBadge = m.refine > 0 ? `<div class="refine-badge${m.refine >= 7 ? ' high' : ''}">+${m.refine}</div>` : '';
    return (m.taunt ? '<div class="taunt-plate"></div>' : '') + refBadge +
      `<div class="m-body"><img src="${cardArtImg(d)}" alt=""></div>` + H.elemPipHTML(E.elementOf(d)) +
      (m.windfury && !m.silenced ? `<div class="m-wind" title="${U('Windfury', 'ตีเบิ้ล')}"></div>` : '') + (m.shield ? '<div class="m-shield"></div>' : '') + (m.frozen ? `<div class="m-frozen">${MI.ice}</div>` : '') + (m.stealth ? '<div class="m-stealth"></div>' : '') +
      (m.silenced ? `<div class="m-silence">${MI.silence}</div>` : '') +
      (icons.length ? `<div class="m-icons">${icons.join('')}</div>` : '') +
      ((m.sick && !m.charge && !m.rush && !m.frozen) ? '<div class="zzz">z</div>' : '') +
      H.badge('atk', m.atk, m.atk > d.atk ? 'buffed' : '') + H.badge('hp', Math.max(0, m.hp), m.hp < m.maxHp ? 'damaged' : (m.maxHp > d.hp ? 'buffed' : ''));
  }

  // ---------- section renderers ----------
  const isT = (st, ref) => !!(st.mode && st.mode.targets.some((t) => E.sameRef(t, ref)));
  function renderHero(g, st, o, active) {
    const P = g.players[o], h = heroes[P.heroId], el = $('#hero-' + o);
    const cls = ['hero', 'tier-' + (h.tier || 1)];
    if (o === 0 && MASTERY.golden) cls.push('golden-hero');
    if (isT(st, { side: o, kind: 'hero' })) cls.push('targetable');
    if (P.hp <= 0) cls.push('dead');
    if (P.enraged) cls.push('enraged');
    if (o === 0 && active && !st.mode && E.canHeroAttack(g, 0)) cls.push('weapon-ready');
    const tierLabel = h.className ? U(h.className, h.classNameTH || h.className) : h.boss ? (P.enraged ? `&#9888; ${h.etFloorLabel || 'ET'} &middot; ${U('P2', 'เฟส 2')}` : `&#128508; ${h.etFloorLabel || 'ET'} &middot; MVP`) : (h.tier === 1 ? U('1st Class', 'คลาส 1') : h.tier === 2 ? U('2nd Class', 'คลาส 2') : U('Transcendent', 'คลาส 3'));
    setClass(el, cls.join(' '));
    let sec = '';
    if (P.secrets.length) {
      const L = { 1: [[0, 14]], 2: [[-24, 17], [24, 17]], 3: [[-30, 19], [0, 14], [30, 19]], 4: [[-45, 24], [-16, 15], [16, 15], [45, 24]], 5: [[-54, 26], [-28, 17], [0, 14], [28, 17], [54, 26]] };
      const act = P.secrets.slice(0, 5), pts = L[act.length] || L[5];
      sec = `<div class="secret-arc">${act.map((s, i) => { const cd = cards[s.id]; const col = (cd && cd.secret && cd.secret.color) || 'emerald'; const tip = o === 0 && cd ? `${U('Trap', 'กับดัก')}: ${cd.name}` : U('Enemy Secret Trap (?)', 'กับดักลับของศัตรู (?)'); return `<div class="secret-orb c-${col}${o === 1 ? ' enemy-orb' : ''}" data-kind="secret" data-owner="${o}" title="${tip}" style="left:${pts[i][0]}px;top:${pts[i][1]}px">?</div>`; }).join('')}</div>`;
    }
    setHTML(el, `${sec}<div class="hero-tier t${h.tier || 1}">${tierLabel}</div><div class="hero-frame"><img src="${portraitOf(P.heroId)}" alt=""></div>${H.elemPipHTML(h.elem)}<div class="hero-name">${P.name}</div>${H.badge('hp', Math.max(0, P.hp), P.hp < P.maxHp ? 'damaged' : '')}${P.armor > 0 ? H.badge('armor', P.armor) : ''}`);
  }
  function renderWeapon(g, st, o, active) {
    const P = g.players[o], el = $('#weapon-' + o), w = P.weapon;
    if (!w) { el.className = 'weapon-slot'; setHTML(el, ''); return; }
    const cls = ['weapon-slot', 'on'];
    if (o === 0 && active && !st.mode && E.canHeroAttack(g, 0)) cls.push('ready'); else if (g.active !== o) cls.push('sheathed');
    setClass(el, cls.join(' '));
    const d = cards[w.id] || { artKey: 'knight', name: w.name };
    setHTML(el, `${w.refine > 0 ? `<div class="refine-badge${w.refine >= 7 ? ' high' : ''}">+${w.refine}</div>` : ''}<div class="weapon-art"><img src="${cardArtImg(d)}" alt=""></div><div class="wpn-atk">${w.atk}</div><div class="wpn-dur">${w.durability}</div>`);
  }
  function renderRes(g, o) {
    const P = g.players[o], el = $('#res-' + o);
    const sd = P.board.reduce((s, m) => s + (m.hp > 0 ? m.spellDmg || 0 : 0), 0);
    const isM = P.baseHeroId === 'merchant' || P.zeny > 0, isG = P.baseHeroId === 'gunslinger' || P.coins > 0, parts = [];
    if (isM) parts.push(`&#128176; Zeny: <b>${P.zeny}</b>`);
    if (isG) parts.push(`&#129689; Coins: <b>${P.coins}</b>`);
    if (sd > 0) parts.push(`&#10024; Spell Dmg: <b>+${sd}</b>`);
    if (!parts.length) { el.classList.remove('on'); return; }
    el.className = 'res-badge on' + (isG && !isM ? ' coins' : ''); setHTML(el, parts.join(' &middot; '));
  }
  function renderQuest(g, o) {
    const P = g.players[o], el = $('#quest-' + o);
    if (!P.quest) { el.classList.remove('on'); return; }
    const q = quests[P.quest.id]; if (!q) { el.classList.remove('on'); return; }
    const pct = Math.min(100, Math.round(100 * P.quest.progress / q.goal));
    el.classList.add('on');
    setHTML(el, `<div class="qb-top"><span>&#9733; ${U('RO QUEST', 'เควสต์ RO')}</span><span>${P.quest.progress}/${q.goal}</span></div><div class="qb-name">${q.name}</div><div class="qb-bar"><div class="qb-fill" style="width:${pct}%"></div></div>`);
  }
  function renderPower(g, st, o, active) {
    const P = g.players[o], pw = E.heroPower(g, o), el = $('#power-' + o);
    const cls = ['power']; if (o === 0 && MASTERY.golden) cls.push('golden-power');
    if (P.powerUsed) cls.push('used'); else if (o === 0 && active && !st.mode && E.powerUsable(g, 0)) cls.push('usable');
    if (st.mode && st.mode.type === 'power' && o === 0) cls.push('selected');
    if (o === 0 && st.powerHold) cls.push('holding');
    if (el.classList.contains('upgraded')) cls.push('upgraded');
    setClass(el, cls.join(' '));
    setHTML(el, `<div class="pw-face"><img src="${cardArtImg(pw)}" alt=""></div>${H.costGem(pw.cost)}<div class="pw-name">${pw.name}</div>`);
  }
  function renderBoard(g, st, o, active) {
    const P = g.players[o];
    reconcile($('#board-' + o), P.board, (m) => m.uid, (m) => { const el = document.createElement('div'); el.dataset.kind = 'minion'; el.dataset.uid = m.uid; el.dataset.owner = o; return el; }, (el, m) => {
      const cls = ['minion']; if (m.golden) cls.push('golden');
      if (m.isLocation) {
        cls.push('is-location');
        if (o === 0 && active && !st.mode && m.durability > 0 && m.cooldown === 0) cls.push('loc-ready'); else if (m.cooldown > 0) cls.push('loc-cd');
        if (st.mode && st.mode.type === 'loc' && st.mode.uid === m.uid) cls.push('selected');
      } else {
        if (m.taunt) cls.push('taunt'); if (m.stealth) cls.push('stealth');
        if (o === 0 && active && !st.mode && E.minionCanAttack(g, m)) cls.push(m.sick && m.rush && !m.charge ? 'rush-ready' : 'ready');
        if (st.mode && st.mode.type === 'attack' && st.mode.from.uid === m.uid) cls.push('selected');
        if (isT(st, { side: o, kind: 'minion', uid: m.uid })) cls.push('targetable');
      }
      setClass(el, cls.join(' ')); setHTML(el, minionInner(g, m));
      // stat bump: a changed Attack / Health badge pops so buffs and debuffs read at a glance
      if (!m.isLocation) {
        for (const [k, v] of [['atk', m.atk], ['hp', Math.max(0, m.hp)]]) {
          const prev = el.dataset['p' + k];
          if (prev !== undefined && +prev !== v) { const b = el.querySelector('.badge.' + k); if (b && b.animate) b.animate([{ transform: 'scale(1)' }, { transform: `scale(${v > +prev ? 1.55 : 1.4})`, filter: v > +prev ? 'drop-shadow(0 0 8px #7dff6a)' : 'drop-shadow(0 0 8px #ff4a3a)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: 360 / SPEED, easing: 'cubic-bezier(.3,1.6,.5,1)' }); }
          el.dataset['p' + k] = v;
        }
      }
    }, (el) => el.animate([ // summon slam: drops in big from above, lands hard, tiny squash
      { transform: 'translateY(-18px) scale(1.38)', opacity: 0 }, { opacity: 1, offset: 0.3 },
      { transform: 'translateY(0) scale(1)', opacity: 1, offset: 0.72, easing: 'ease-out' }, { transform: 'translateY(0) scale(.965,1.025)', offset: 0.86 }, { transform: 'translateY(0) scale(1)', opacity: 1 }],
      { duration: 300 / SPEED, easing: 'cubic-bezier(.55,0,.9,.45)' }));
  }
  // Hearthstone hand: the fan is laid out at full size in an 800px box at the bottom centre (expanded);
  // docked, the same box is shrunk into the bottom-right corner (CSS transform on #hand)
  // Desktop / large screens: the hand always sits at the bottom centre, ready to play (below the hero, clear of the Hero Power).
  // Small touch screens (phones): docked bottom-right -> tap to expand at the bottom centre.
  const deskMode = () => !((window.matchMedia && matchMedia('(pointer:coarse)').matches) || window.innerWidth <= 1000 || window.innerHeight <= 560);
  const DESK = { scale: 0.92, lift: 30, hover: 1.9, span: 511 }; // keep in sync with #hand.desk in classic.css (desktop: right of the Hero Power)
  function handLayout(n) {
    const desk = deskMode(), W = 138, span = desk ? DESK.span : HSPAN || 800, step = n > 1 ? Math.min(118, (span - W) / (n - 1)) : 0, total = W + step * Math.max(0, n - 1), sx = span / 2 - total / 2;
    const phoneOpen = COMPACT_ON && handOpen; // phones, expanded: a gentle Hearthstone arc
    return (i) => { const off = i - (n - 1) / 2; return { x: sx + i * step, y: off * off * (desk ? 0.25 : phoneOpen ? (n > 6 ? 0.5 : 1.3) : n > 6 ? 0.45 : 0.8), r: off * (phoneOpen ? (n > 6 ? 2 : 3.2) : n > 6 ? 1.6 : 2.4) }; };
  }
  let handOpen = false;
  function setHandOpen(v) {
    const h = $('#hand'); if (!h) return;
    if (deskMode()) { handOpen = true; h.classList.add('desk'); h.classList.remove('docked', 'expanded'); return; }
    h.classList.remove('desk');
    v = !!v && !!lastG && lastG.players[0].hand.length > 0;
    handOpen = v; h.classList.toggle('expanded', v); h.classList.toggle('docked', !v);
    if (!v && pvEl && pvEl.closest('#hand')) hidePreview();
    if (!v) peekOff();
    if (COMPACT_ON) { layoutCompactHand(); if (lastG) renderHand(lastG, lastSt || {}, lastActive); }
  }
  function renderHand(g, st, active) {
    const P = g.players[0], L = handLayout(P.hand.length);
    if (!P.hand.length && handOpen) setHandOpen(false);
    reconcile($('#hand'), P.hand, (c) => c.uid, (c) => { const el = document.createElement('div'); el.dataset.kind = 'hand'; el.dataset.uid = c.uid; return el; }, (el, c, i) => {
      el.style.visibility = pendingDraws.has(String(c.uid)) ? 'hidden' : ''; // not drawn yet (its animation is queued)
      const d = cards[c.id], p = L(i), cls = ['card', 'is-' + d.type, 'cls-' + H.cardClassOf(d)];
      if (d.isSecret) cls.push('is-secret'); if (H.rarityOf(d) === 'legend') cls.push('is-legend'); if (c.golden) cls.push('golden');
      if (active && !st.mode && E.canPlay(g, 0, i)) cls.push('playable');
      if (st.mode && st.mode.type === 'play' && st.mode.hand === i) cls.push('selected');
      const ec = E.effectiveCost(g, 0, c), memOn = E.memoryUpgradeActive(g, 0, c);
      if (memOn) cls.push('mem-on');
      setClass(el, cls.join(' ')); el.dataset.hand = i;
      const memTitle = memOn ? (d.memory ? U(`Memory ${d.memory} upgrade active`, `อัปเกรดความทรงจำ ${d.memory} พร้อมใช้`) : U('Memory upgrade active', 'อัปเกรดความทรงจำพร้อมใช้')) : '';
      setHTML(el, cardInner(d, d.type === 'weapon' ? { cost: ec, refine: c.refine || 0, bonusAtk: c.bonusAtk || 0, bonusDur: c.bonusDur || 0 } : { cost: ec })); // Memory-ready = the violet-gold glow (no floating pill)
      el.title = memOn ? memTitle : '';
      el.style.setProperty('--hx', p.x + 'px'); el.style.setProperty('--hy', p.y + 'px');
      el.style.transform = `translate3d(${p.x}px,${p.y}px,0) rotate(${p.r}deg)`; el.style.zIndex = String(10 + i);
    }, (el) => el.animate([{ transform: 'translate3d(1050px,-90px,0) rotate(24deg) scale(.45)', opacity: 0 }, { transform: el.style.transform, opacity: 1 }], { duration: 360, easing: 'ease-out' }));
  }
  function renderEnemyHand(g) {
    const P = g.players[1], n = P.hand.length;
    const step = n > 1 ? Math.min(42, (340 - 68) / (n - 1)) : 0, total = 68 + step * Math.max(0, n - 1), sx = 180 - total / 2;
    reconcile($('#enemyHand'), P.hand, (c) => c.uid, () => { const el = document.createElement('div'); el.className = 'back back-face'; return el; }, (el, c, i) => {
      if (c.revealed && cards[c.id]) { setClass(el, 'back back-face revealed'); setHTML(el, `<img src="${cardArtImg(cards[c.id])}" alt=""><b>${cards[c.id].name}</b>`); el.title = cards[c.id].name; }
      const off = i - (n - 1) / 2; el.style.transform = `translate3d(${sx + i * step}px,${-off * off * 1.3}px,0) rotate(${-off * 3.8}deg)`; el.style.zIndex = String(i + 1);
    }, (el) => el.animate([{ transform: 'translate3d(1100px,60px,0) scale(.55)', opacity: 0 }, { transform: el.style.transform, opacity: 1 }], { duration: 360, easing: 'ease-out' }));
    $('#enemyHandCount').textContent = U(`${n} card${n === 1 ? '' : 's'} in hand`, `การ์ดบนมือ ${n} ใบ`);
  }
  const memLast = [null, null];
  function renderMemory(g, o) {
    const P = g.players[o], el = $('#mem-' + o); if (!el) return;
    if (!E.isReturner(g, o)) { el.classList.remove('on'); memLast[o] = null; return; }
    const max = E.MEMORY_MAX; let pips = '';
    for (let i = 0; i < max; i++) pips += `<i class="${i < P.memory ? 'full' : ''}"></i>`;
    setHTML(el, `<span class="mem-ico">&#10227;</span><span class="mem-lbl">${U('Memory', 'ความทรงจำ')}</span><b>${P.memory}/${max}</b><span class="mem-pips">${pips}</span>`);
    el.classList.add('on'); el.title = U(`Memory ${P.memory}/${max} · spent this game: ${P.totalMemorySpent}`, `ความทรงจำ ${P.memory}/${max} · ใช้ไปแล้วในเกมนี้: ${P.totalMemorySpent}`);
    if (memLast[o] !== null && memLast[o] !== P.memory) { el.classList.remove('pulse', 'gain', 'spend'); void el.offsetWidth; el.classList.add('pulse', P.memory > memLast[o] ? 'gain' : 'spend'); }
    memLast[o] = P.memory;
  }
  function renderMana(g, o) {
    renderMemory(g, o);
    const P = g.players[o]; let s = '';
    for (let i = 0; i < 10; i++) { const k = i < P.mana ? 'full' : i < P.maxMana ? 'empty' : 'locked'; s += `<svg class="gem ${k}" viewBox="0 0 20 24"><polygon points="10,1 19,8 16,23 4,23 1,8"/></svg>`; }
    setHTML($('#mana-' + o), `<div class="mana-text">${P.mana}/${P.maxMana}</div><div class="gems">${s}</div><div class="mana-hex" aria-hidden="true"><b>${P.mana}/${P.maxMana}</b></div>`);
    if (o === 0) renderHudMana(P);
  }
  // Phone (compact) player mana: one hexagonal X/Y crystal above the docked hand that slides open into a
  // Hearthstone vertical tray (fraction at the bottom, crystals stacked upward) while the hand is expanded.
  let trayCost = 0;
  function renderHudMana(P) {
    const el = $('#hudMana'); if (!el) return;
    let gems = '';
    for (let i = 0; i < 10; i++) { const k = i < P.mana ? 'full' : i < P.maxMana ? 'empty' : 'locked'; const spend = trayCost > 0 && i < P.mana && i >= P.mana - trayCost; gems += `<i class="hm-gem ${k}${spend ? ' spend' : ''}"></i>`; }
    setHTML(el, `<div class="hm-hex"><b>${P.mana}/${P.maxMana}</b></div><div class="hm-tray"><div class="hm-gems">${gems}</div><div class="hm-frac">${P.mana}/${P.maxMana}</div></div>`);
    el.title = U(`Mana ${P.mana}/${P.maxMana}`, `มานา ${P.mana}/${P.maxMana}`);
  }
  function setTrayCost(n) { if (trayCost === n) return; trayCost = n; if (lastG) renderHudMana(lastG.players[0]); }
  function renderDeck(g, o) {
    const n = g.players[o].deck.length, thick = n ? Math.max(4, Math.min(16, Math.round(n * 0.55))) : 0, el = $('#deck-' + o);
    el.classList.toggle('low', n <= 5); el.classList.toggle('empty', n === 0);
    setHTML(el, `<div class="deck-pocket" style="--thick:${thick}px"><div class="deck-edge"></div><div class="back-face stack" style="${n ? '' : 'opacity:.18;filter:grayscale(1)'}"></div></div><div class="count">${n}</div>`);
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
    if (!top && !bot) { layer.classList.remove('on', 'full', 'split'); $('#envTop').classList.remove('on'); $('#envBot').classList.remove('on'); VFX.setEnvThemes(null, null); return; }
    layer.classList.add('on');
    if (top && bot) { layer.classList.remove('full'); layer.classList.add('split'); applyEnvHalf($('#envTop'), top); applyEnvHalf($('#envBot'), bot); VFX.setEnvThemes(LOCS[top].motes, LOCS[bot].motes); VFX.realmShift(bot, true); }
    else { const solo = bot || top; layer.classList.remove('split'); layer.classList.add('full'); $('#envTop').classList.remove('on'); applyEnvHalf($('#envBot'), solo); VFX.setEnvThemes(LOCS[solo].motes, LOCS[solo].motes); VFX.realmShift(solo, false); }
  }
  let logN = 0, logLang = '';
  const LANGNOW = () => (isTH() ? 'th' : 'en');
  // Combat log: newest at the bottom, line types (turn/sys/quest), you/foe and card-name highlights.
  const LOG_TURN = /^(Your turn · Turn \d+|.+'s turn)$/;
  const LOG_QUEST = /^(JOB CHANGE!|Quest |QUEST )/;
  const LOG_SYS = /^(The duel begins!|MVP BOSS ENCOUNTER!|The board is full\.|\(effect |⚠|TRAP ACTIVATED!|Refine (SUCCESS|FAILED)!)|is out of cards!|hand is full —|arms a Secret Trap!|mulligans \d+ card/;
  const reEsc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let logRx = null, logRxKey = '';
  function logMatcher(g) {
    const p0 = g.players[0].name, p1 = g.players[1].name;
    const pw0 = E.heroPower(g, 0)?.name || '', pw1 = E.heroPower(g, 1)?.name || '';
    const key = [p0, p1, pw0, pw1].join('|');
    if (logRx && logRxKey === key) return logRx;
    const cls = new Map();
    for (const id in cards) { const n = cards[id] && cards[id].name; if (n && n.length > 2) cls.set(n, 'log-card'); }
    for (const n of [pw0, pw1]) if (n) cls.set(n, 'log-card');
    if (p1) cls.set(p1, 'foe');
    if (p0) cls.set(p0, 'you');
    const names = [...cls.keys()].sort((a, b) => b.length - a.length);
    logRxKey = key;
    logRx = { rx: new RegExp(`(?<![A-Za-z0-9_])(?:${names.map(reEsc).join('|')})(?![A-Za-z0-9_])`, 'g'), cls }; // whole names only
    return logRx;
  }
  function logLine(g, raw) {
    const text = String(raw).replace(/<[^>]+>/g, '');
    const type = LOG_TURN.test(text) ? 'turn' : LOG_QUEST.test(text) ? 'quest' : LOG_SYS.test(text) ? 'sys' : '';
    const m = logMatcher(g);
    const body = trMsg(text).replace(m.rx, (n) => `<span class="${m.cls.get(n)}">${n}</span>`);
    return `<li${type ? ` class="${type}"` : ''}>${body}</li>`;
  }
  function setLogToggleLabel() {
    const open = !$('#logPanel').classList.contains('collapsed');
    $('#logToggle').innerHTML = (open ? '&#9662; ' : '&#9656; ') + U('Combat Log', 'บันทึกการต่อสู้');
    $('#logToggle').setAttribute('aria-expanded', String(open));
  }
  function renderLog(g) {
    const ol = $('#log'); const lines = g.log;
    const langChanged = logLang !== LANGNOW();
    if (logN === lines.length && ol.children.length && !langChanged) return;
    if (langChanged) setLogToggleLabel();
    // stick to the bottom unless the reader scrolled up on purpose
    const stick = ol.scrollHeight - ol.scrollTop - ol.clientHeight < 24 || !ol.children.length;
    logLang = LANGNOW(); logN = lines.length;
    ol.innerHTML = lines.slice(-80).map((l) => logLine(g, l)).join('');
    if (stick) ol.scrollTop = ol.scrollHeight;
  }

  function playerHasMoves(g) {
    const P = g.players[0];
    return P.hand.some((c, i) => E.canPlay(g, 0, i) || (cards[c.id].type === 'weapon' && P.mana >= 1 && (c.refine || 0) < 10)) || P.board.some((m) => (m.isLocation ? m.durability > 0 && m.cooldown === 0 : E.minionCanAttack(g, m))) || E.canHeroAttack(g, 0) || E.powerUsable(g, 0);
  }
  let lastG = null, lastSt = null, lastActive = false, modeInit = false;
  let lastTurnSide = null;
  function render(g, st) {
    lastG = g; lastSt = st;
    if (lastTurnSide !== null && g.active !== lastTurnSide) { hidePreview(); peekOff(); } // nothing stays stuck across turns
    lastTurnSide = g.active;
    if (!modeInit) { modeInit = true; setHandOpen(false); }
    if (g.active !== 0 || g.over) fuse(null);
    if (S.animating) ghostDeparted(g);
    // 'active' = your input is accepted right now: no glow (playable / ready / Rush) while the last action still animates
    const active = g.active === 0 && !g.over && !st.busy && !g.pending && !st.mull && !st.pendingFx;
    if (!S.holdEnv) renderEnv(g);
    for (const o of [0, 1]) { renderHero(g, st, o, active); renderWeapon(g, st, o, active); renderQuest(g, o); renderRes(g, o); renderPower(g, st, o, active); renderBoard(g, st, o, active); renderMana(g, o); renderDeck(g, o); }
    applyHold();
    lastActive = active; renderHand(g, st, active); renderEnemyHand(g); renderLog(g);
    for (const o of [0, 1]) $('#grave-' + o).innerHTML = `&#9760; ${g.players[o].graveyard.length}`;
    const et = $('#endTurn'); et.disabled = !active; et.textContent = g.over ? U('GAME OVER', 'จบเกม') : g.active === 0 ? U('END TURN', 'จบเทิร์น') : U('ENEMY TURN', 'เทิร์นศัตรู');
    et.classList.toggle('nomoves', active && !playerHasMoves(g));
    $('#board-0').classList.toggle('dropzone', false);
    $('#turnInfo').innerHTML = `${g.turn ? `${U('Turn', 'เทิร์น')} ${Math.ceil(g.turn / 2)} &middot; ${g.active === 0 ? U('Your Move', 'ตาของคุณ') : g.players[1].name + U(' thinking…', ' กำลังคิด…')}` : ''}<span id="timerPill">${g.active === 0 && !g.over ? '&#9201; ' + st.left : ''}</span>`;
    const ab = $('#autoBtn'); if (ab) { ab.classList.toggle('on', !!st.auto); ab.classList.toggle('active', !!st.auto); }
  }

  // ---------- FX playback ----------
  const elOfRef = (ref) => !ref ? null : ref.kind === 'hero' ? $(`#hero-${ref.side} .hero-frame`) : $(`.minion[data-uid="${ref.uid}"]`);
  const ptOfRef = (ref) => { const e = elOfRef(ref); return e ? centerOf(e) : null; };
  function snapshot(g) { const m = {}; for (const o of [0, 1]) for (const mi of g.players[o].board) { const e = $(`.minion[data-uid="${mi.uid}"]`); if (e) m[mi.uid] = Object.assign(centerOf(e), { id: mi.id, dr: !!mi.dr }); } return m; }
  // floating combat text: texts on the same unit within ~0.7s stack upward (28px each) so '-4' and 'WEAK!' never collide;
  // duration follows the 1x / 2x speed
  const floatStack = new Map();
  const refKey = (r) => (r.kind === 'hero' ? 'h' + r.side : 'm' + r.uid);
  function floatText(ref, text, cls) {
    const p = ptOfRef(ref); if (!p) return;
    const k = refKey(ref), now = performance.now(), st = floatStack.get(k);
    const n = st && now - st.t < 700 / SPEED ? st.n + 1 : 0; floatStack.set(k, { n, t: now });
    const life = 1150 / SPEED;
    const f = document.createElement('div'); f.className = 'float ' + (cls || ''); f.textContent = text;
    f.style.left = p.x + 'px'; f.style.top = (p.y - n * 28) + 'px'; f.style.animationDuration = life + 'ms';
    $('#fx').appendChild(f); setTimeout(() => f.remove(), life + 60);
  }
  async function banner(text, cls) { const b = $('#banner'); b.textContent = text; b.className = ''; void b.offsetWidth; b.className = 'show ' + (cls || ''); await pace(1100); b.className = ''; }
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), 1600); }
  function reveal(id) {
    const d = cards[id]; if (!d) return; const r = $('#reveal');
    r.innerHTML = `<div class="card is-${d.type} cls-${H.cardClassOf(d)}">${cardInner(d, { cost: d.cost })}</div>`; r.className = ''; void r.offsetWidth; r.className = 'show';
  }
  const LUNGE_END_SCALE = 1.16;
  async function lunge(aEl, tEl) {
    if (!aEl || !tEl || !aEl.animate) return null;
    const a = centerOf(aEl), b = centerOf(tEl), dx = (b.x - a.x) * 0.78, dy = (b.y - a.y) * 0.78; aEl.style.zIndex = '50';
    const an = aEl.animate([{ transform: 'translate3d(0,0,0) scale(1)' }, { transform: `translate3d(${-dx * 0.1}px,${-dy * 0.1}px,0) scale(1.08)`, offset: 0.28 }, { transform: `translate3d(${dx}px,${dy}px,0) scale(${LUNGE_END_SCALE})` }], { duration: 220 / SPEED, easing: 'cubic-bezier(.55,0,.92,.4)', fill: 'forwards' });
    await an.finished.catch(() => {}); return { an, dx, dy };
  }
  async function lungeBack(aEl, lg) {
    if (!aEl) return;
    try {
      if (!lg) return;
      // starts exactly where lunge() ended (same translate + scale), so the return has no pop
      const back = aEl.animate([{ transform: `translate3d(${lg.dx}px,${lg.dy}px,0) scale(${LUNGE_END_SCALE})` }, { transform: 'translate3d(0,0,0) scale(1)' }], { duration: 190 / SPEED, easing: 'ease-out' });
      lg.an.cancel(); await back.finished.catch(() => {});
    } finally { aEl.style.zIndex = ''; } // reset even if the node was re-rendered or the animation interrupted
  }
  const flashRef = (ref) => { const e = elOfRef(ref); if (e && e.animate) e.animate([{ filter: 'brightness(2.3) saturate(0.2)' }, { filter: 'none' }], { duration: 280 / SPEED }); };
  const heroPt = (side) => ptOfRef({ side, kind: 'hero' }) || { x: 800, y: side === 0 ? 700 : 150 };

  // ---------- pacing (UI only: the engine has already resolved everything instantly) ----------
  let SPEED = 1; try { SPEED = localStorage.getItem('ro_duel_speed_v2') === '2' ? 2 : 1; } catch {}
  const pace = (ms) => sleep(ms / SPEED);
  const spdBtn = $('#speedBtn');
  const syncSpeed = () => { spdBtn.textContent = SPEED + 'x'; spdBtn.title = U('Game speed (1x / 2x)', 'ความเร็วเกม (1x / 2x)'); spdBtn.classList.toggle('fast', SPEED === 2); };
  syncSpeed(); spdBtn.onclick = () => { SPEED = SPEED === 2 ? 1 : 2; try { localStorage.setItem('ro_duel_speed_v2', String(SPEED)); } catch {} syncSpeed(); };

  // ---------- corpses: a dying minion stays on screen until its death animation has played ----------
  const corpses = new Map();
  function ghostDeparted(g) {
    const alive = new Set(); for (const o of [0, 1]) for (const m of g.players[o].board) if (m.hp > 0) alive.add(m.uid);
    for (const el of stage.querySelectorAll('#board-0 .minion, #board-1 .minion')) {
      const uid = +el.dataset.uid; if (alive.has(uid) || corpses.has(uid)) continue;
      if (!flipHold) flipHold = boardRects(); // whichever event removes it (dmg, die, destroy), survivors are pinned from here
      // exact rendered rect: the clone is centred on it and scaled by (rendered width / layout width), so the
      // phone 'scale:1.25' (or any hover lift) is matched pixel for pixel and nothing jumps when the corpse appears
      const r = el.getBoundingClientRect(), w = el.offsetWidth || 116, h = el.offsetHeight || 146;
      const mid = stagePt((r.left + r.right) / 2, (r.top + r.bottom) / 2), k = r.width / SCALE / w || 1;
      const c = el.cloneNode(true); c.classList.add('corpse'); c.classList.remove('targetable', 'can-attack', 'playable', 'attacking');
      c.style.cssText = `position:absolute;left:${mid.x - w / 2}px;top:${mid.y - h / 2}px;width:${w}px;height:${h}px;margin:0;flex:none;transform:none;translate:none;rotate:none;scale:${k.toFixed(4)};transition:none;animation:none`;
      $('#corpseLayer').appendChild(c); corpses.set(uid, c);
    }
  }
  let snap0 = null; // the snapshot of the event chain being played (set by playEvents2)
  async function killCorpse(uid, fallbackPt) {
    const c = corpses.get(uid);
    const p = c ? centerOf(c) : fallbackPt;
    sfx.die();
    // Deathrattle / Last Breath minions get the purple rune + ring in their death puff
    const sn = fallbackPt && fallbackPt.id ? fallbackPt : snap0 && snap0[uid], dc = sn && cards[sn.id];
    const hasDR = sn && 'dr' in sn ? sn.dr : !!(dc && dc.deathrattle); // live state (a Silenced minion lost it)
    if (!c) { if (p) VFX.deathPuff(p, hasDR); return pace(300); }
    corpses.delete(uid);
    // in place (no tilt, no bounce): a white crack flash, the crack lines spread, then the card dissolves to ash
    const crack = document.createElement('i'); crack.className = 'corpse-crack'; c.appendChild(crack);
    const dur = 500 / SPEED;
    crack.animate([{ opacity: 0, clipPath: 'circle(0% at 50% 45%)' }, { opacity: 1, clipPath: 'circle(30% at 50% 45%)', offset: 0.25 }, { opacity: 1, clipPath: 'circle(75% at 50% 45%)' }], { duration: dur * 0.55, easing: 'ease-out', fill: 'forwards' });
    const an = c.animate([{ filter: 'none', opacity: 1 }, { filter: 'brightness(1.9) saturate(.35)', opacity: 1, offset: 0.16 }, { filter: 'grayscale(1) brightness(.85)', opacity: 1, offset: 0.5 },
      { filter: 'grayscale(1) brightness(.5) blur(3px)', opacity: 0 }], { duration: dur, easing: 'ease-in', fill: 'forwards' });
    if (p) setTimeout(() => VFX.deathPuff(p, hasDR), dur * 0.5); // shards burst as it dissolves
    await an.finished.catch(() => {}); c.remove();
  }
  // FLIP hold: from the first render that drops a dead minion (often the 'dmg' refresh, before 'die' runs) the survivors
  // are pinned at their old spots with an inline translate; they stay still while the corpse dissolves, then glide once.
  let flipHold = null; // Map uid -> old screen {x, y}
  function boardRects() { const m = new Map(); for (const el of stage.querySelectorAll('#board-0 .minion, #board-1 .minion')) { const r = el.getBoundingClientRect(); m.set(el.dataset.uid, { x: r.left, y: r.top }); } return m; }
  function applyHold() { // after every render while held: re-pin (renderBoard may re-create or re-order the nodes)
    if (!flipHold) return;
    for (const el of stage.querySelectorAll('#board-0 .minion, #board-1 .minion')) {
      const b = flipHold.get(el.dataset.uid); if (!b) { el.style.translate = ''; continue; }
      el.style.translate = ''; const r = el.getBoundingClientRect();
      const dx = (b.x - r.left) / SCALE, dy = (b.y - r.top) / SCALE;
      if (Math.abs(dx) >= 0.5 || Math.abs(dy) >= 0.5) el.style.translate = `${dx.toFixed(2)}px ${dy.toFixed(2)}px`;
    }
  }
  async function releaseHold() { // glide the pinned survivors into their new slots
    if (!flipHold) return; flipHold = null; const out = [];
    for (const el of stage.querySelectorAll('#board-0 .minion, #board-1 .minion')) {
      const t = el.style.translate; if (!t) continue; el.style.translate = '';
      out.push(el.animate([{ translate: t }, { translate: '0px 0px' }], { duration: 300 / SPEED, easing: 'cubic-bezier(.3,.7,.3,1)' }).finished.catch(() => {}));
    }
    await Promise.all(out);
  }
  function clearCorpses() { for (const c of corpses.values()) c.remove(); corpses.clear(); flipHold = null; for (const el of stage.querySelectorAll('#board-0 .minion, #board-1 .minion')) el.style.translate = ''; }

  // ---------- combat history tiles (Hearthstone / Classic side strip) ----------
  const HISTORY = [];
  const HKIND_ICO = { attack: '&#9876;', weapon: '&#128481;', secret: '?', secret_trigger: '&#9889;', power: '&#9733;', location: '&#127963;', spell: '&#10022;', minion: '&#10022;' };
  function pushHistory(h) { HISTORY.unshift(h); if (HISTORY.length > 8) HISTORY.pop(); renderHistory(); return h; }
  function renderHistory() {
    $('#historyBar').innerHTML = HISTORY.map((h) => {
      const rows = [h.detail, h.dmg ? `<span class="h-pop-dmg">${U('Total damage', 'ดาเมจรวม')}: ${h.dmg}</span>` : '', h.heal ? `<span class="h-pop-heal">${U('Healed', 'ฟื้นฟู')}: ${h.heal}</span>` : '',
        h.kills && h.kills.length ? `&#9760; ${U('Destroyed', 'ทำลาย')}: <b>${h.kills.join(', ')}</b>` : ''].filter(Boolean);
      let card = h.card ? `<div class="h-card">${cardBox(h.card, h.card.type === 'power' ? {} : { cost: h.card.cost })}</div>` : '';
      if (h.tgt) { // Hearthstone pair: [actor] -> [target] with the damage it took and a red X when it died
        const actor = h.card ? cardBox(h.card, h.card.type === 'power' ? {} : { cost: h.card.cost }) : `<div class="h-hero"><img src="${h.img}" alt=""><span>${h.title}</span></div>`;
        const tgt = h.tgt.card ? cardBox(h.tgt.card, { cost: h.tgt.card.cost }) : `<div class="h-hero"><img src="${h.tgt.img}" alt=""><span>${h.tgt.name}</span></div>`;
        const marks = (h.tgtDmg ? `<b class="h-dmg">-${h.tgtDmg}</b>` : '') + (h.tgtHeal ? `<b class="h-dmg heal">+${h.tgtHeal}</b>` : '') + (h.tgtKilled ? '<i class="h-x"></i>' : '');
        card = `<div class="h-pair"><div class="h-card pair">${actor}</div><div class="h-arrow">&#10148;</div><div class="h-card pair tgt">${tgt}${marks}</div></div>`;
      }
      return `<div class="h-tile ${h.owner === 1 ? 'foe' : ''}${h.kind === 'secret_trigger' ? ' secret-trig' : ''}"><div class="h-img"><img src="${h.img}" alt=""></div><div class="h-ico">${HKIND_ICO[h.kind] || '&#10022;'}</div>` +
        `<div class="h-pop${card ? ' has-card' : ''}${h.tgt ? ' has-pair' : ''}">${card}<div class="h-info"><div class="h-pop-title"><span>${h.title}</span><span>${h.owner === 0 ? U('YOU', 'คุณ') : U('FOE', 'ศัตรู')}</span></div>${rows.map((r) => `<div class="h-pop-row">${r}</div>`).join('')}</div></div></div>`;
    }).join('');
  }
  const refLabel = (g, ref, snap) => {
    if (!ref) return '';
    if (ref.kind === 'hero') return g.players[ref.side].name;
    const f = E.findMinion(g, ref.uid); const id = f ? f.m.id : snap && snap[ref.uid] && snap[ref.uid].id;
    return id && cards[id] ? cards[id].name : '?';
  };
  // what an action was aimed at, kept on the History entry (minion card, or hero portrait + name)
  const tgtOf = (g, ref, snap) => {
    if (!ref) return null;
    if (ref.kind === 'hero') return { ref, img: portraitOf(g.players[ref.side].heroId), name: g.players[ref.side].name };
    const f = E.findMinion(g, ref.uid), id = f ? f.m.id : snap && snap[ref.uid] && snap[ref.uid].id;
    return id && cards[id] ? { ref, card: cards[id], name: cards[id].name } : null;
  };
  const sameRef = (a, b) => !!(a && b && a.kind === b.kind && (a.kind === 'hero' ? a.side === b.side : a.uid === b.uid));
  const cardTextOf = (d) => (isTH() && d.textTH ? d.textTH : thCardText(d.text || '')); // rewritten TH text wins over auto-translation
  const HIDDEN_SECRET = { name: 'Secret Trap', type: 'spell', isSecret: true, cost: '?', artKey: 'art_trap_bomb', text: 'Hidden enemy trap!', art: { icon: 'seed', c1: '#86ffae', c2: '#0d3a1e' } };

  // Enemy plays: a big readable card on the LEFT side for ~1.4s (size set by --rv-k / --rv-left, see syncReveal)
  function showReveal(d) {
    const r = $('#reveal');
    r.innerHTML = `<div class="card is-${d.type}${d.isSecret ? ' is-secret' : ''} cls-${H.cardClassOf(d)}">${cardInner(d, d.type === 'power' ? { syncArt: true } : { cost: d.cost, syncArt: true })}</div>`;
    r.className = ''; void r.offsetWidth; r.className = 'show';
  }

  // ---------- draw / shuffle / burn / fatigue on #drawLayer (stage units; durations follow the 1x/2x speed) ----------
  const DLAY = () => $('#drawLayer');
  const dlT = (p, k, ry = 0) => `translate(${p.x - CARD_W / 2}px,${p.y - CARD_H / 2}px) scale(${k}) rotateY(${ry}deg)`;
  const showSpot = (side) => { // where a drawn / burned / shuffled card is shown to be read: right of the board centre
    const k = COMPACT_ON ? (0.52 * window.innerHeight) / (CARD_H * SCALE) : 1.55;
    return { x: COMPACT_ON ? 1120 : 1180, y: side === 1 ? 330 : 450, k: side === 1 ? k * 0.8 : k };
  };
  function dlCard(d, faceUp) {
    const el = document.createElement('div'); el.className = 'dl-card';
    el.innerHTML = (d ? `<div class="dl-face dl-front">${cardBox(d, { cost: d.cost, syncArt: true })}</div>` : '') + '<div class="dl-face dl-backf back-face"></div>';
    if (!faceUp) el.classList.add('back-only');
    DLAY().appendChild(el); return el;
  }
  const dlAnim = (el, frames, ms, easing = 'cubic-bezier(.2,.8,.3,1)') => el.animate(frames, { duration: ms / SPEED, easing, fill: 'forwards' }).finished.catch(() => {});
  const deckPulse = (o) => { const dk = $('#deck-' + o); if (!dk) return; dk.classList.remove('dl-pulse'); void dk.offsetWidth; dk.classList.add('dl-pulse'); setTimeout(() => dk.classList.remove('dl-pulse'), 900); };
  // your draw: back at the deck -> flips while flying to the showcase -> held to read -> glides into the hand
  async function animDrawMine(id, uid) {
    const d = cards[id]; if (!d) { pendingDraws.delete(String(uid)); return; }
    const inHand = uid != null ? $(`#hand .card[data-uid="${uid}"]`) : null;
    if (inHand) inHand.style.visibility = 'hidden';
    const el = dlCard(d, true), from = centerOf($('#deck-0')), sp = showSpot(0);
    try {
      await dlAnim(el, [{ transform: dlT(from, 0.42, 180), opacity: 0 }, { transform: dlT(from, 0.5, 180), opacity: 1, offset: 0.15 }, { transform: dlT(sp, sp.k, 0), opacity: 1 }], 360);
      await pace(300); // read hold
      const tgt = inHand || $('#hand'), to = centerOf(tgt), tk = inHand ? Math.max(0.3, inHand.getBoundingClientRect().width / (CARD_W * SCALE)) : 0.5;
      await dlAnim(el, [{ transform: dlT(sp, sp.k, 0) }, { transform: dlT({ x: (sp.x + to.x) / 2, y: Math.max(to.y, sp.y) - 40 }, (sp.k + tk) / 2, 0), offset: 0.5 }, { transform: dlT(to, tk, 0) }], 280, 'ease-in');
    } finally {
      el.remove(); pendingDraws.delete(String(uid));
      const now = uid != null ? $(`#hand .card[data-uid="${uid}"]`) : null; // the node may have been re-created meanwhile
      if (now) now.style.visibility = ''; if (inHand && inHand !== now) inHand.style.visibility = '';
    }
  }
  // the enemy's draw: a card back from its deck into its hand
  async function animDrawFoe() {
    const el = dlCard(null, false), from = centerOf($('#deck-1')), eh = $('#enemyHand').getBoundingClientRect(), to = stagePt(eh.left + eh.width * 0.75, eh.top + eh.height * 0.6);
    try { await dlAnim(el, [{ transform: dlT(from, 0.55, 180), opacity: 0 }, { transform: dlT(from, 0.55, 180), opacity: 1, offset: 0.12 }, { transform: dlT(to, 0.45, 180), opacity: 1 }], 420); } finally { el.remove(); }
  }
  // shuffled / added into a deck: pops up, then shrinks and arcs into the deck (+ gold pulse)
  async function animShuffle(side, id, count) {
    const sp = showSpot(side), d = id ? cards[id] : null, to = centerOf($('#deck-' + side)), els = [];
    // phones: 65 real px apart, desktop ~98 stage units
    const n = Math.min(3, count || 1), gap = COMPACT_ON ? 65 / SCALE : 98, TILT = [-8, 0, 8];
    for (let i = 0; i < n; i++) els.push(dlCard(d, !!d));
    // a readable fan: ~98px apart (65 on phones), tilted -8 / 0 / +8 degrees
    const spot = (i) => ({ x: sp.x + (i - (n - 1) / 2) * gap, y: sp.y + (n > 1 && i !== (n - 1) / 2 ? 8 : 0) });
    const rot = (i) => (n === 1 ? 0 : n === 2 ? (i ? 6 : -6) : TILT[i]);
    const k0 = d ? 1 : 0.8, ry = d ? 0 : 180;
    const T = (p, k, r, y) => `${dlT(p, k, y)} rotate(${r}deg)`;
    try {
      await Promise.all(els.map((el, i) => dlAnim(el, [{ transform: T(spot(i), 0.3, 0, ry), opacity: 0 }, { transform: T(spot(i), k0, rot(i), ry), opacity: 1 }], 380 + i * 60)));
      if (d) await pace(340);
      // one after another (~125ms apart) each card arcs into the deck, and the deck pulses as it lands
      await Promise.all(els.map(async (el, i) => {
        await pace(i * 125);
        sfx.play && sfx.play();
        const p = spot(i);
        await dlAnim(el, [{ transform: T(p, k0, rot(i), ry), opacity: 1 }, { transform: T({ x: (p.x + to.x) / 2, y: Math.min(p.y, to.y) - 90 }, 0.5, rot(i) / 2, 180), opacity: 1, offset: 0.55 }, { transform: T(to, 0.25, 0, 180), opacity: 0 }], 420, 'cubic-bezier(.45,0,.6,1)');
        deckPulse(side);
      }));
    } finally { els.forEach((el) => el.remove()); }
  }
  // hand full: the card is shown, then burns away
  async function animBurn(side, id) {
    const d = cards[id]; if (!d) return;
    const el = dlCard(d, true), sp = showSpot(side), from = centerOf($('#deck-' + side));
    pushHistory({ owner: side, kind: 'spell', img: cardArtImg(d), card: d, title: `${U('Burned', 'ไหม้ทิ้ง')}: ${d.name}`, detail: U('Hand full (10 cards)', 'มือเต็ม (10 ใบ)') });
    try {
      await dlAnim(el, [{ transform: dlT(from, 0.45, 180), opacity: 0 }, { transform: dlT(sp, sp.k * 0.85, 0), opacity: 1 }], 420);
      el.classList.add('dl-burn'); sfx.fire && sfx.fire();
      await dlAnim(el, [{ transform: dlT(sp, sp.k * 0.85, 0), opacity: 1, filter: 'none' }, { transform: dlT({ x: sp.x, y: sp.y - 10 }, sp.k * 0.9, 0), opacity: 1, filter: 'sepia(.8) saturate(2.4) brightness(1.25)', offset: 0.35 }, { transform: dlT({ x: sp.x, y: sp.y - 40 }, sp.k * 0.7, 0), opacity: 0, filter: 'sepia(1) saturate(3) brightness(.4) blur(2px)' }], 750, 'ease-in');
      const p = { x: sp.x, y: sp.y }; VFX.deathPuff(p, false);
    } finally { el.remove(); }
  }
  // empty deck: a Fatigue card pops out of the deck with its damage, shakes, then the hero is hit
  async function animFatigue(side, dmg) {
    const el = document.createElement('div'); el.className = 'dl-card dl-fatigue';
    el.innerHTML = `<div class="dl-fat-in"><b>${U('Fatigue', 'หมดเด็ค')}</b><span>-${dmg}</span><small>${U('Your deck is empty', 'เด็คหมดแล้ว')}</small></div>`;
    DLAY().appendChild(el);
    const from = centerOf($('#deck-' + side)), sp = showSpot(side), hp = heroPt(side);
    try {
      const fk = sp.k * 0.7;
      await dlAnim(el, [{ transform: dlT(from, 0.3), opacity: 0 }, { transform: dlT(sp, fk), opacity: 1 }], 380);
      await dlAnim(el, [0, -10, 10, -8, 8, 0].map((dx) => ({ transform: dlT({ x: sp.x + dx, y: sp.y }, fk) })), 360, 'linear');
      await dlAnim(el, [{ transform: dlT(sp, fk), opacity: 1 }, { transform: dlT(hp, 0.4), opacity: 0.1 }], 320, 'ease-in');
    } finally { el.remove(); }
  }
  // Hero defeated: shake + burst on the portrait before the result screen
  async function animDefeat(side) {
    const h = $(`#hero-${side} .hero-frame`); const p = heroPt(side);
    if (h && h.animate) h.animate([0, -12, 12, -9, 9, -5, 0].map((dx) => ({ transform: `translateX(${dx}px)`, filter: dx ? 'brightness(1.6) saturate(.4)' : 'none' })), { duration: 550 / SPEED });
    VFX.critBurst ? VFX.critBurst(p, U('DEFEATED', 'พ่ายแพ้')) : VFX.deathPuff(p, false); triggerShake(10);
    await pace(560);
  }
  // Replays engine events as a paced animation queue. `refresh` re-renders the (already final) state at the
  // right moments; minions that died are kept as corpses until their own death animation.
  // cards you are about to draw are already in g.players[0].hand (the engine resolved instantly): keep them hidden in
  // every hand render until their own draw animation lands them, so nothing appears in hand before it is drawn
  const pendingDraws = new Set();
  // called synchronously when events are queued (before any other render can show the drawn cards)
  S.markPendingDraws = (evs) => { for (const e of evs) if (e.type === 'draw' && e.side === 0 && e.uid != null) pendingDraws.add(String(e.uid)); };
  async function playEvents(g, evs, snap, refresh = () => {}) {
    S.animating = true;
    S.markPendingDraws(evs);
    const mine = evs.filter((e) => e.type === 'draw' && e.side === 0 && e.uid != null).map((e) => String(e.uid));
    try { await playEvents2(g, evs, snap || {}, refresh); }
    finally { S.animating = false; for (const u of mine) { pendingDraws.delete(u); const el = rootEl.querySelector(`#hand .card[data-uid="${u}"]`); if (el) el.style.visibility = ''; } /* only this chain's draws: a queued chain keeps its own hidden */ clearCorpses(); stage.classList.remove('slowmo'); if (S.holdEnv) { S.holdEnv = false; renderEnv(g); } }
  }
  async function playEvents2(g, evs, snap, refresh) {
    let castStyle = null, castSide = 0, castCard = null, cur = null, acted = false; const drawQ = []; snap0 = snap;
    let lsFrom = null, lsOn = false; // Lifesteal: where the last hit landed, and whether its source has Lifesteal
    // the events one action produced: up to the next play / attack / power / turn
    const groupEnd = (i) => { let k = i + 1; while (k < evs.length && !['play', 'attack', 'power', 'turn'].includes(evs[k].type)) k++; return k; };
    // how a spell's damage is shown: 'single' (projectile per hit), 'aoe' (one sweep over the hit sides, hits land together),
    // 'barrage' (random multi-hit like Final Loop: brisk ~140ms missiles)
    let hitMode = 'single', hitLast = -1, aoeSides = null, hitSrc = null;
    // ONE classifier for every action that deals damage (spell, minion Battlecry / Arrival, Deathrattle, Secret, Hero Power):
    // style + origin point + how its hits are shown. `stops` = event types that end this action's damage group.
    const STOP_ACT = ['play', 'attack', 'power', 'turn'];
    const styleOf = (d, fb = 'arcane') => { try { return (d && H.vfxStyleOf(d)) || fb; } catch { return fb; } };
    function classifyHits(i, style, src, stops = STOP_ACT) {
      let k = i + 1; while (k < evs.length && !stops.includes(evs[k].type)) k++;
      const dmgs = []; hitLast = -1;
      for (let j = i + 1; j < k; j++) if (evs[j].type === 'dmg') { dmgs.push(evs[j]); hitLast = j; }
      if (!dmgs.length) { hitMode = 'single'; aoeSides = null; return false; }
      const uniq = new Set(dmgs.map((x) => refKey(x.ref)));
      hitMode = dmgs.length >= 2 && uniq.size === dmgs.length ? 'aoe' : dmgs.length >= 3 ? 'barrage' : 'single';
      aoeSides = hitMode === 'aoe' ? [...new Set(dmgs.map((x) => x.ref.side))] : null;
      castStyle = style; hitSrc = src; return true;
    }
    // origin of a minion's Battlecry / Arrival: the minion itself once it is on the board (found via this action's summon event)
    const minionSrc = (i, side) => () => {
      const k = groupEnd(i); for (let j = i + 1; j < k; j++) if (evs[j].type === 'summon') { const el = $(`.minion[data-uid="${evs[j].uid}"]`); if (el) return centerOf(el); }
      return heroPt(side);
    };
    const artOfId = (id) => (cards[id] ? cardArtImg(cards[id]) : portraitOf(g.players[0].heroId));
    for (let i = 0; i < evs.length; i++) {
      const e = evs[i];
      if (e.type === 'play') {
        // an enemy Secret arrives with no id (hidden in the event stream too): show it as '?' until it triggers
        const hidden = !!e.hidden || !!(cards[e.id] && cards[e.id].isSecret && e.side === 1);
        const d = hidden ? HIDDEN_SECRET : cards[e.id]; castSide = e.side; castCard = d; acted = true; hitMode = 'single'; aoeSides = null;
        lsOn = !!(d && !hidden && d.lifesteal); lsFrom = null;
        const isSpell = d && d.type === 'spell';
        castStyle = isSpell && !d.isSecret ? H.vfxStyleOf(d) : null;
        if (e.side === 1 && d) { showReveal(d); await pace(600); } // what the AI just played (a hidden trap stays '?')
        refresh(); sfx.play();
        if (d && d.type === 'location') await playLocationCutscene(e.id);
        const tgt = !hidden && e.target ? tgtOf(g, e.target, snap) : null;
        cur = pushHistory({ owner: e.side, kind: !d ? 'spell' : d.isSecret ? 'secret' : d.type, img: hidden ? portraitOf(g.players[1].heroId) : artOfId(e.id), card: d || null, tgt,
          title: hidden ? U('Set a Secret (?)', 'วางกับดักลับ (?)') : d ? d.name : '?',
          detail: hidden ? U('Set a hidden Secret Trap', 'วางกับดักลับที่ซ่อนอยู่') : d && d.type === 'minion' ? U('Played a minion', 'ลงมินเนี่ยน') : d && d.type === 'weapon' ? U('Equipped a weapon', 'สวมอาวุธ') : d && d.isSecret ? U('Armed a Secret Trap', 'วางกับดักลับ') : U('Cast a spell', 'ร่ายเวท') });
        if (isSpell) { // wind-up at the caster for EVERY spell (secrets included), then the effect resolves
          const style = castStyle || (d.isSecret ? 'shadow' : 'arcane');
          VFX.castWindup(heroPt(e.side), style);
          if ((d.cost || 0) >= 6 || H.rarityOf(d) === 'legend') VFX.stageDim(0.22, 0.7); // big spells: Hearthstone-style board dim
          await pace(420);
          const k = groupEnd(i), grp = evs.slice(i + 1, k);
          const hasDmg = classifyHits(i, castStyle || style, () => heroPt(e.side));
          if (!hasDmg) {
            // a spell with no damage still lands visibly, in its own colour: Freeze / Silence / Poison show their own
            // burst on their status events; heals glow green; everything else (buffs, draws, summons) is a gold aura
            const tp = (e.target && ptOfRef(e.target)) || heroPt(e.side);
            if (!grp.some((x) => x.type === 'freeze' || x.type === 'silence' || x.type === 'poison')) {
              VFX.buffAura(tp, grp.some((x) => x.type === 'heal') || style === 'heal'); await pace(260);
            }
          }
        } else {
          // minion Battlecry / Arrival or weapon: its damage comes from the minion (or hero) in the card's style
          castStyle = null; hitSrc = null;
          if (d && !hidden) classifyHits(i, styleOf(d, d.type === 'weapon' ? 'physical' : 'arcane'), d.type === 'minion' ? minionSrc(i, e.side) : () => heroPt(e.side));
          await pace(d && d.type === 'minion' ? 450 : 480);
        }
      } else if (e.type === 'power') {
        const pw = E.heroPower(g, e.side); castSide = e.side; castCard = null; castStyle = null; hitSrc = null; acted = true; lsOn = false; lsFrom = null;
        if (e.side === 1 && pw) { showReveal(Object.assign({}, pw, { type: 'power' })); await pace(700); }
        sfx.play();
        const pp = centerOf($('#power-' + e.side));
        if (pp) VFX.buffAura(pp, false);
        if (pp && e.target) { // aimed Hero Power: a styled bolt from the button to its target
          const tp = ptOfRef(e.target); let st = 'arcane'; try { st = H.vfxStyleOf(pw) || 'arcane'; } catch {}
          if (tp) await VFX.castProjectile(pp, tp, st);
        } else if (pp) classifyHits(i, styleOf(pw), () => pp); // untargeted damaging power (e.g. hits all): shown like a spell
        cur = pushHistory({ owner: e.side, kind: 'power', img: cardArtImg(pw), card: Object.assign({}, pw, { type: 'power' }), tgt: tgtOf(g, e.target, snap), title: pw.name, detail: e.target ? `&rarr; <b>${refLabel(g, e.target, snap)}</b>` : U('Hero Power', 'สกิลฮีโร่') });
        await pace(420);
      } else if (e.type === 'attack') {
        acted = true;
        const aEl = e.from.kind === 'hero' ? $(`#hero-${e.from.side} .hero-frame`) : $(`.minion[data-uid="${e.from.uid}"]`);
        const tEl = elOfRef(e.to);
        const aName = refLabel(g, e.from, snap), aId = e.from.kind === 'minion' ? ((E.findMinion(g, e.from.uid) || {}).m || {}).id || (snap[e.from.uid] || {}).id : null;
        cur = pushHistory({ owner: e.from.side, kind: e.from.kind === 'hero' ? 'weapon' : 'attack', img: aId ? artOfId(aId) : portraitOf(g.players[e.from.side].heroId), card: aId && cards[aId] ? cards[aId] : null, tgt: tgtOf(g, e.to, snap), title: aName, detail: `${U('Attacked', 'โจมตี')} <b>${refLabel(g, e.to, snap)}</b>` });
        { const am = e.from.kind === 'minion' ? (E.findMinion(g, e.from.uid) || {}).m : null, wp = e.from.kind === 'hero' ? g.players[e.from.side].weapon : null;
          lsOn = !!((am && am.lifesteal) || (wp && (wp.lifesteal || (cards[wp.id] && cards[wp.id].lifesteal)))); lsFrom = null; }
        const lg = await lunge(aEl, tEl);
        const tp = tEl ? centerOf(tEl) : null;
        if (tp) VFX.addSlash(tp.x, tp.y, aId && cards[aId] ? H.vfxStyleOf(cards[aId]) : 'physical', null, false);
        sfx.hit();
        if (lg) await pace(65); // hit-stop: hold the frame of impact so the blow has weight
        lungeBack(aEl, lg); castStyle = null; hitSrc = null;
      } else if (e.type === 'dmg') {
        const tp = ptOfRef(e.ref), spellHit = !!(castStyle && hitSrc && i <= hitLast), from = spellHit ? hitSrc() : null;
        if (spellHit) { const fs = S.fxStats || (S.fxStats = { aoe: 0, proj: 0 }); if (hitMode === 'aoe') { if (aoeSides) fs.aoe++; } else fs.proj++; } // counted for QA
        if (spellHit && hitMode === 'aoe') { if (aoeSides) { const sides = aoeSides; aoeSides = null; await Promise.all(sides.map((sd) => VFX.castAoE(sd, castStyle))); } if (tp) VFX.hitSpark(tp, castStyle); }
        else if (spellHit && hitMode === 'barrage' && tp) { VFX.castProjectile(from, tp, castStyle); await pace(140); VFX.hitSpark(tp, castStyle); }
        else if (spellHit && tp) { await VFX.castProjectile(from, tp, castStyle); VFX.hitSpark(tp, castStyle); }
        const burst = !!(tp && !castStyle && e.amt >= 4 && VFX.critBurst);
        if (burst) VFX.critBurst(tp, e.weak ? 'WEAK!' : 'CRITICAL!', SPEED);
        flashRef(e.ref); sfx.hit(); floatText(e.ref, `-${e.amt}`, e.weak ? 'weak' : '');
        if (e.weak && !burst) floatText(e.ref, 'WEAK!', 'weak'); // one WEAK! label: the burst already says it
        if (tp) lsFrom = tp;
        triggerShake(Math.min(12, 4 + e.amt));
        if (cur) { cur.dmg = (cur.dmg || 0) + e.amt; if (cur.tgt && sameRef(cur.tgt.ref, e.ref)) cur.tgtDmg = (cur.tgtDmg || 0) + e.amt; renderHistory(); }
        refresh();
        // an AoE lands together (tiny stagger) and a barrage keeps its missile cadence; both breathe once after the last hit
        await pace(spellHit && hitMode !== 'single' && i !== hitLast ? (hitMode === 'aoe' ? 45 : 0) : 380);
      } else if (e.type === 'draw') {
        // several draws in one effect start ~260ms apart so each can be read; the chain waits for the last one
        drawQ.push(e.side === 0 && e.id ? animDrawMine(e.id, e.uid) : animDrawFoe());
        const nx = evs[i + 1];
        if (nx && nx.type === 'draw') await pace(200); else { await Promise.all(drawQ); drawQ.length = 0; }
      } else if (e.type === 'shuffle') {
        await animShuffle(e.side, e.id, e.count);
      } else if (e.type === 'burn') {
        await animBurn(e.side, e.id);
      } else if (e.type === 'fatigue') {
        await animFatigue(e.side, e.dmg);
      } else if (e.type === 'freeze') {
        const p = ptOfRef(e.ref); if (p) VFX.freezeBurst(p); sfx.ice && sfx.ice(); await pace(180);
      } else if (e.type === 'silence') {
        const p = ptOfRef(e.ref); if (p) VFX.silenceWave(p); await pace(160);
      } else if (e.type === 'poison') {
        const p = ptOfRef(e.ref) || (snap[e.ref.uid] || null); if (p) { VFX.poisonBurst(p); await pace(180); }
      } else if (e.type === 'coin') {
        const p = e.side === 0 && $('#res-0') && $('#res-0').offsetParent ? centerOf($('#res-0')) : heroPt(e.side); VFX.coinBurst(p); sfx.coin && sfx.coin();
      } else if (e.type === 'exile') {
        const c = corpses.get(e.uid), p = c ? centerOf(c) : snap[e.uid];
        if (p) VFX.silenceWave(p);
        if (c) { corpses.delete(e.uid); await c.animate([{ filter: 'none', opacity: 1 }, { filter: 'hue-rotate(250deg) saturate(2) brightness(1.6)', opacity: 1, offset: 0.3 }, { filter: 'hue-rotate(260deg) saturate(1.4) brightness(.7) blur(3px)', opacity: 0 }], { duration: 500 / SPEED, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {}); c.remove(); } // in place, like a death: no spin, no jump
      } else if (e.type === 'memory') {
        const m = $('#mem-' + e.side); if (m && m.classList.contains('on')) { const p = centerOf(m); if (e.delta > 0) { VFX.summonPop(p, '#b08bff'); await pace(240); } }
      } else if (e.type === 'predict') {
        const dk = $('#deck-' + e.side); if (dk) { dk.classList.remove('dl-shimmer'); void dk.offsetWidth; dk.classList.add('dl-shimmer'); setTimeout(() => dk.classList.remove('dl-shimmer'), 1100); await pace(320); }
      } else if (e.type === 'weaponbreak') {
        const w = $('#weapon-' + e.side); if (w && VFX.weaponBreak) VFX.weaponBreak(centerOf(w)); await pace(200);
      } else if (e.type === 'over') {
        refresh();
        for (const o of e.winner === -1 ? [0, 1] : [e.winner === 0 ? 1 : 0]) await animDefeat(o);
      } else if (e.type === 'pop') {
        const ref = { kind: 'minion', uid: e.uid, side: 0 }; flashRef(ref); { const p = ptOfRef(ref); if (p) VFX.shieldBreak(p); } floatText(ref, U('SHIELD!', 'โล่แตก!'), 'info'); refresh(); await pace(200);
      } else if (e.type === 'heal') {
        const tp = ptOfRef(e.ref);
        // Lifesteal: the pink bolt flies from the damaged target to the healed hero
        if (lsOn && lsFrom && tp && e.ref.kind === 'hero') { VFX.lifesteal(lsFrom, tp); await pace(260); lsFrom = null; }
        if (tp) VFX.buffAura(tp, true); sfx.heal(); floatText(e.ref, `+${e.amt}`, 'heal');
        if (cur) { cur.heal = (cur.heal || 0) + e.amt; if (cur.tgt && sameRef(cur.tgt.ref, e.ref)) cur.tgtHeal = (cur.tgtHeal || 0) + e.amt; renderHistory(); } refresh(); await pace(280);
      } else if (e.type === 'summon') {
        await releaseHold(); refresh();
        const el = $(`.minion[data-uid="${e.uid}"]`); const m = (E.findMinion(g, e.uid) || {}).m; const c = m && cards[m.id];
        if (el) VFX.summonPop(centerOf(el), (c && c.art && c.art.c1) || '#98c4f0'); sfx.play();
        if (el && c && H.rarityOf(c) === 'legend') { await pace(150); VFX.legendSlam(centerOf(el)); await pace(330); } // heavier Legendary landing
        else await pace(350);
      } else if (e.type === 'die') {
        const id = (snap[e.uid] || {}).id; if (cur && id && cards[id]) { (cur.kills = cur.kills || []).push(cards[id].name); if (cur.tgt && cur.tgt.ref.kind === 'minion' && cur.tgt.ref.uid === e.uid) cur.tgtKilled = true; renderHistory(); }
        // several deaths in one resolution dissolve together; the survivors glide once, after the last one
        refresh(); // if a 'dmg' refresh already dropped it, the survivors have been pinned since then
        const dying = [killCorpse(e.uid, snap[e.uid])];
        while (evs[i + 1] && evs[i + 1].type === 'die') { const n = evs[++i]; const nid = (snap[n.uid] || {}).id; if (cur && nid && cards[nid]) { (cur.kills = cur.kills || []).push(cards[nid].name); if (cur.tgt && cur.tgt.ref.kind === 'minion' && cur.tgt.ref.uid === n.uid) cur.tgtKilled = true; renderHistory(); } dying.push(killCorpse(n.uid, snap[n.uid])); }
        await Promise.all(dying); // survivors hold still for the whole ~500ms dissolve...
        await releaseHold(); // ...then glide together once
        // Deathrattle damage (not already part of the action that caused the death): flies from where the minion died
        if (!(hitSrc && i < hitLast)) {
          const firstDie = i - dying.length + 1;
          for (let j = firstDie; j <= i; j++) {
            const sn = snap[evs[j].uid], dc = sn && cards[sn.id];
            if (dc && dc.deathrattle) { const at = { x: sn.x, y: sn.y }; if (classifyHits(i, styleOf(dc, 'shadow'), () => at, [...STOP_ACT, 'die'])) break; }
          }
        }
      } else if (e.type === 'secret') {
        acted = true; const d = cards[e.id]; lsOn = false;
        stage.classList.add('slowmo'); VFX.secretPop(heroPt(e.side));
        cur = pushHistory({ owner: e.side, kind: 'secret_trigger', img: artOfId(e.id), card: d || null, title: `${U('Trap', 'กับดัก')}: ${d ? d.name : '?'}`, detail: d ? cardTextOf(d).replace(/<[^>]+>/g, '') : '' });
        await showTrapReveal(e.side, e.id);
        stage.classList.remove('slowmo');
        // the trap's own damage flies from its owner's hero (it ends at the next action, or at the next damage source)
        castCard = d || null; castSide = e.side; castStyle = null; hitSrc = null;
        if (d) classifyHits(i, styleOf(d, 'shadow'), () => heroPt(e.side), [...STOP_ACT, 'secret', 'summon']);
      } else if (e.type === 'questdone') {
        refresh(); sfx.quest && sfx.quest(); const d = cards[e.id];
        pushHistory({ owner: e.side, kind: 'power', img: d ? cardArtImg(d) : portraitOf(g.players[e.side].heroId), card: d || null, title: U('Quest complete!', 'เควสต์สำเร็จ!'), detail: d ? `${U('Job Card', 'การ์ดอาชีพ')}: <b>${d.name}</b>` : '' });
        await banner(U('QUEST COMPLETE!', 'เควสต์สำเร็จ!'), 'job');
      } else if (e.type === 'jobchange') {
        refresh(); VFX.jobChange(heroPt(e.side), (heroes[e.to] && heroes[e.to].tier) || 2); await banner(U('JOB CHANGE!', 'เปลี่ยนอาชีพ!'), 'job');
      } else if (e.type === 'phase2') {
        refresh(); await banner(U('PHASE 2!', 'เฟส 2!'), 'foe');
      } else if (e.type === 'turn') {
        refresh(); sfx.turn(); await banner(e.side === 0 ? U('YOUR TURN', 'ตาของคุณ!') : U('ENEMY TURN', 'เทิร์นศัตรู'), e.side === 0 ? '' : 'foe');
      }
    }
    await releaseHold(); // never leave survivors pinned after the queue
    if (acted) await pace(260); // breathing room so each action can be read
  }

  // ---------- location cutscene / trap reveal / turn fuse ----------
  const sx = sfx;
  async function playLocationCutscene(locId) {
    const el = $('#locCutscene'); if (!el) return;
    const d = cards[locId] || {}; const meta = RO_LOCATION_LORE[locId] || RO_LOCATION_LORE.loc_prontera;
    const envLayer = $('#envLayer'), cutBg = $('#lcCutinBg');
    const bgImg = LOCS[locId] ? asset('/assets/' + LOCS[locId].art + '.webp') : cardArtImg(d);
    el.style.setProperty('--lc-color', meta.color); el.style.setProperty('--lc-glow', meta.glow);
    if (cutBg) cutBg.style.backgroundImage = bgImg ? `url("${bgImg}")` : 'none';
    $('#lcKicker').innerHTML = `&#10022; ${U('TERRITORY LIBERATION', 'ปลดปล่อยดินแดน')} &middot; ${meta.region.replace('FIELD SHIFT · ', '')} &#10022;`;
    $('#lcTitle').textContent = (d.name || 'LOCATION').toUpperCase();
    $('#lcLore').textContent = isTH() ? meta.loreTh : meta.loreEn;
    let skipped = false; const onSkip = () => { skipped = true; }; el.addEventListener('click', onSkip, { once: true });
    const waitS = async (ms) => { let t = 0; while (t < ms && !skipped) { await sleep(40); t += 40; } };
    stage.classList.remove('ult-settle'); stage.classList.add('ult-zoom'); el.className = 'on phase-inhale'; sx.ultInhale && sx.ultInhale(); await waitS(560);
    if (!skipped) { el.className = 'on phase-slowmo'; await waitS(1720); }
    if (!skipped) { el.className = 'on phase-impact'; await sleep(160); }
    sx.ultBoom && sx.ultBoom();
    if (envLayer) { envLayer.classList.remove('field-shifting'); void envLayer.offsetWidth; envLayer.classList.add('field-shifting'); }
    S.holdEnv = false; renderEnv(lastG);
    el.className = 'on phase-shatter'; stage.classList.remove('ult-zoom'); stage.classList.add('ult-settle');
    await sleep(skipped ? 420 : 1240);
    el.removeEventListener('click', onSkip); el.className = ''; if (envLayer) envLayer.classList.remove('field-shifting'); stage.classList.remove('ult-zoom', 'ult-settle');
  }
  async function showTrapReveal(side, id) {
    const el = $('#trapReveal'), d = cards[id]; if (!el || !d) return;
    const mine = side === 0;
    $('#trBanner').innerHTML = (mine ? '&#10022; ' : '&#9888; ') + U('TRAP TRIGGERED!', 'กับดักทำงาน!') + `<small>${mine ? U('YOUR TRAP', 'กับดักของคุณ') : U('ENEMY TRAP', 'กับดักศัตรู')}</small>`;
    $('#trCardWrap').innerHTML = `<div class="card is-spell cls-${H.cardClassOf(d)}">${cardInner(d, { syncArt: true })}</div>`;
    $('#trSub').textContent = cardTextOf(d).replace(/<[^>]+>/g, '');
    el.className = mine ? 'is-player' : ''; void el.offsetWidth; el.className = (mine ? 'is-player ' : '') + 'on'; sx.trapTrigger && sx.trapTrigger();
    await pace(1200); el.className = mine ? 'is-player' : ''; await pace(200); $('#trCardWrap').innerHTML = '';
  }
  function fuse(left, warn = 15) {
    const f = $('#turnFuse'), bar = $('#tfBar'), pill = $('#turnTimerPill');
    if (left === null || left > warn) { f.className = ''; pill.className = ''; return; }
    const sec = Math.ceil(left), urgent = sec <= 5;
    f.className = urgent ? 'on urgent' : 'on'; bar.style.width = Math.max(0, (left / warn) * 100) + '%'; pill.className = urgent ? 'on urgent' : 'on'; pill.innerHTML = `&#9203; ${sec}s`;
  }

  // ---------- arrow while targeting (stage coords, 1600x900) ----------
  const arrow = {
    set(from, to) {
      const layer = $('#arrowLayer'), path = $('#arrowPath'), glow = $('#arrowGlow'), tip = $('#arrowTip');
      if (!from || !to) { layer.classList.remove('on'); tip.classList.remove('valid'); path.setAttribute('d', ''); glow.setAttribute('d', ''); tip.setAttribute('cx', -100); tip.setAttribute('cy', -100); return; }
      const mx = (from.x + to.x) / 2, my = Math.min(from.y, to.y) - 90, d = `M${from.x},${from.y} Q${mx},${my} ${to.x},${to.y}`;
      path.setAttribute('d', d); glow.setAttribute('d', d); tip.setAttribute('cx', to.x); tip.setAttribute('cy', to.y);
      layer.classList.add('on');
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
  let elemKey = '';
  function elemBadges(refs) {
    const list = (refs || []).filter(Boolean), key = list.map((r) => r.kind + r.side + (r.uid || '')).join(',');
    if (key === elemKey) return; elemKey = key;
    $('#elemBadgeLayer').innerHTML = list.map((r) => { const e = elOfRef(r); if (!e) return ''; const rc = rectOfEl(e);
      return `<div class="elem-adv ${r.side === 0 ? 'mine' : 'foe'}" style="left:${rc.r - 18}px;top:${rc.t + 16}px" title="${U('Element advantage: +50% damage (at least +1)', 'ได้เปรียบธาตุ: ดาเมจ +50% (อย่างน้อย +1)')}">&#9650; x1.5</div>`; }).join('');
  }
  const rectOfEl = (el) => { const r = el.getBoundingClientRect(), a = stagePt(r.left, r.top), b = stagePt(r.right, r.bottom); return { l: a.x, t: a.y, r: b.x, b: b.y }; };
  // element chart in the top bar
  const EB = $('#elemBtn');
  const ELEM_ROWS = [['fire', 'wind'], ['wind', 'water'], ['water', 'fire'], ['holy', 'shadow'], ['shadow', 'holy']];
  function syncElemChart() {
    const nm = (k) => `${H.ELEM_META[k].icon} ${isTH() ? (ELEM_LABEL_TH[k] || H.ELEM_META[k].label) : H.ELEM_META[k].label}`;
    $('#elemChart').innerHTML = `<b>${U('Element advantage', 'ความได้เปรียบธาตุ')}</b>` + ELEM_ROWS.map(([a, b]) => `<div class="ec-row"><span>${nm(a)}</span><span class="ec-arrow">&#9654;</span><span>${nm(b)}</span></div>`).join('') +
      `<small>${U('Attacker beats target: damage x1.5, rounded up, at least +1. No damage penalty for the weaker side. Neutral has no element.', 'ธาตุผู้โจมตีชนะทาง: ดาเมจ x1.5 ปัดขึ้น อย่างน้อย +1 ฝั่งที่แพ้ทางไม่ถูกลดดาเมจ ไม่มีธาตุ = Neutral')}</small>`;
    EB.title = U('Element chart', 'ผังธาตุ');
  }
  syncElemChart(); const offLang = onLang(syncElemChart); // unsubscribed in destroy()

  // ---------- hover / long-press tooltips (Hero Power, minions, hand, quests, tokens & rewards) ----------
  const KW_EN = {
    taunt: ['Taunt', 'Enemies must attack this minion first.'], shield: ['Divine Shield', 'Ignores the first damage taken.'],
    charge: ['Charge', 'Can attack immediately on the turn played.'], battlecry: ['Arrival', 'Triggers when played from your hand.'],
    deathrattle: ['Last Breath', 'Triggers when this minion dies.'], quest: ['RO Job Quest', 'Play to track your class trial and evolve mid-game!'],
    cleave: ['Cleave', 'Also damages minions adjacent to the target when attacking.'], counter: ['Counter', 'Deals bonus retaliation damage when attacked.'],
    poison: ['Poisonous', 'Destroys any minion it deals damage to.'], stealth: ['Stealth', 'Cannot be targeted by enemies until it attacks.'],
    windfury: ['Windfury', 'Can attack TWICE each turn.'], combo: ['Combo', 'Triggers a stronger bonus if you played another card earlier this turn.'],
    spellDmg: ['Spell Damage', 'Increases the damage of all your Spells.'], spellGrow: ['Spell Growth', 'Gains +1/+1 every time you cast a Spell.'],
    frozen: ['Frozen', 'Skips its next attack.'], secret: ['Secret Trap', 'Hidden above your Hero until an enemy triggers it!'],
    location: ['RO Location', 'Activate on your turn for 0 Mana (-1 Durability, 1-turn cooldown). Cannot be attacked.'],
    rush: ['Rush', 'Can attack enemy minions immediately on the turn played (not Heroes).'], lifesteal: ['Lifesteal', 'Damage dealt also restores that much Health to your Hero.'],
    weapon: ['RO Weapon', 'Equips to your Hero so they can attack directly (-1 Durability per swing).'], discover: ['Discover', 'Choose 1 of 3 cards to add to your hand.'],
    forge: ['Forge', 'Hold-drag to the RO Forge on the right to refine (1 Mana).'],
    memory: ['Memory', 'Returner resource (0–5). Memory (X): if you have at least X Memory when you play the card, its upgraded effect happens and X Memory is spent.'],
    predict: ['Predict', 'Predict X: look at the top X cards of your deck, put 1 on top and the rest on the bottom.'],
    contract: ['Contract', 'A price you pay when the card is played (take damage, your opponent draws…) for a stronger effect.']
  };
  Object.assign(KW_EN, { silence: ['Silence', 'Removes all card text, buffs and keywords from a minion.'], freeze: ['Freeze', 'A Frozen character skips its next attack.'],
    hero: ['Job Card', 'Play it to change job: new hero portrait and Hero Power. Not a spell.'] });
  const KW_TH_EXTRA = { forge: ['ตีบวก (Forge)', 'กดค้างแล้วลากไปที่เตาตีบวก RO ทางขวาเพื่อตีบวก (1 มานา)'],
    silence: ['ใบ้ (Silence)', 'ลบข้อความ ความสามารถ บัฟ และคีย์เวิร์ดทั้งหมดของมินเนี่ยน'], freeze: ['แช่แข็ง (Freeze)', 'ตัวที่ถูกแช่แข็งจะข้ามการโจมตีครั้งถัดไป'],
    hero: ['การ์ดอาชีพ (Job Card)', 'ร่ายเพื่อเปลี่ยนอาชีพ: เปลี่ยนรูปฮีโร่และสกิลฮีโร่ใหม่ ไม่นับเป็นการ์ดเวท'] };
  const kwTip = (k, struck) => { const p = isTH() ? (KW_TH_EXTRA[k] || TH_KEYWORDS[k] || KW_EN[k]) : KW_EN[k]; return p ? `<div${struck ? ' class="kw-struck"' : ''}><b>${p[0]}</b>: ${p[1]}</div>` : ''; };
  // canonical keyword detection: never from translated text
  const TEXT_KW = [['Taunt', 'taunt'], ['Divine Shield', 'shield'], ['Charge', 'charge'], ['Rush', 'rush'], ['Stealth', 'stealth'], ['Poisonous', 'poison'], ['Lifesteal', 'lifesteal'],
    ['Freeze', 'freeze'], ['Frozen', 'freeze'], ['Windfury', 'windfury'], ['Last Breath', 'deathrattle'], ['Arrival', 'battlecry'], ['Discover', 'discover'], ['Secret Trap', 'secret'],
    ['Silence', 'silence'], ['Combo', 'combo'], ['Cleave', 'cleave'], ['RO Quest', 'quest'], ['Spell Damage', 'spellDmg'], ['Counter', 'counter'],
    ['Memory', 'memory'], ['Predict', 'predict'], ['Contract', 'contract']];
  function effectKws(e, out) {
    if (!e || typeof e !== 'object') return;
    if (e.kind === 'silence' || e.silence || e.silenceAll) out.add('silence');
    if (e.kind === 'freezeEnemy' || e.kind === 'freezeAttackerAndArmor' || e.freeze) out.add('freeze');
    if (e.kind === 'discover') out.add('discover');
  }
  function cardKeywords(d) {
    const out = new Set(KW_KEYS.filter((k) => d[k]));
    if (d.freezeAttacker) out.add('freeze');
    if (d.memory || d.rzSpentReq) out.add('memory'); if (d.predict) out.add('predict'); if (d.contract) out.add('contract');
    if (d.isSecret) out.add('secret'); if (d.type === 'quest') out.add('quest'); if (d.type === 'hero') out.add('hero');
    [d.effect, d.battlecry, d.deathrattle, d.onEquip, d.secret && d.secret.effect].forEach((e) => effectKws(e, out));
    const raw = String(d.text || '').replace(/<[^>]+>/g, ' ');
    for (const [w, k] of TEXT_KW) if (new RegExp(`\\b${w}\\b`).test(raw)) out.add(k);
    return [...out];
  }
  const KW_KEYS = ['taunt', 'shield', 'charge', 'rush', 'lifesteal', 'cleave', 'counter', 'poison', 'stealth', 'windfury', 'combo', 'spellDmg', 'spellGrow', 'frozen', 'battlecry', 'deathrattle'];
  const kwOf = (o) => KW_KEYS.filter((k) => o[k]);
  // live minion state flags: these override the printed card (a popped Divine Shield, a granted Taunt, ...)
  const LIVE_KEYS = ['taunt', 'shield', 'charge', 'rush', 'lifesteal', 'cleave', 'counter', 'poison', 'stealth', 'windfury', 'spellDmg', 'spellGrow'];
  // one extractor for hand + board: printed keywords, then the minion's current state on top
  function minionKeywords(m, d) {
    const out = new Set(m.silenced ? [] : cardKeywords(d));
    for (const k of LIVE_KEYS) { if (m[k]) out.add(k); else out.delete(k); }
    if (m.freezeAttacker) out.add('freeze');
    if (m.dr) out.add('deathrattle'); else if (m.silenced || m.drSilenced) out.delete('deathrattle');
    if (m.frozen) out.add('freeze');
    return [...out].filter((k) => !['quest', 'hero', 'secret'].includes(k));
  }
  const cardBox = (d, o = {}, extraCls = '') => `<div class="card is-${d.type} cls-${H.cardClassOf(d)}${H.rarityOf(d) === 'legend' ? ' is-legend' : ''}${extraCls}">${cardInner(d, o)}</div>`;
  const tokenOf = (d) => (d.effect && (d.effect.token || d.effect.card || d.effect.addCard)) || (d.battlecry && (d.battlecry.token || d.battlecry.card)) ||
    (d.deathrattle && (d.deathrattle.token || d.deathrattle.card)) || (d.secret && d.secret.effect && d.secret.effect.token) || (d.onEquip && (d.onEquip.token || d.onEquip.card)) || (d.locEffect && d.locEffect.token) || d.relatedCard;
  const questCardOf = (qid) => { for (const id in cards) if (cards[id].type === 'quest' && cards[id].questId === qid) return cards[id]; return null; };
  // Hearthstone-style side cards: generated token, quest reward token, evolved hero + upgraded Hero Power
  function sideCards(d) {
    const out = [];
    const tok = tokenOf(d);
    if (tok && cards[tok]) out.push({ tag: cards[tok].type === 'minion' ? U('SUMMONS', 'อัญเชิญ') : U('GIVES', 'ได้รับ'), html: cardBox(cards[tok]) });
    if (d.type === 'quest' && quests[d.questId]) {
      const q = quests[d.questId];
      const rt = q.reward && q.reward.token;
      if (rt && cards[rt]) out.push({ tag: U('REWARD', 'รางวัล'), html: cardBox(cards[rt]) });
      const paths = (q.branches && q.branches.length >= 2 ? q.branches.map((b) => b.evolveTo) : [q.evolveTo]).filter((k) => cards['job_' + k]);
      for (const k of paths) out.push({ tag: paths.length > 1 ? U('JOB CARD (PICK 1)', 'การ์ดอาชีพ (เลือก 1)') : U('JOB CARD', 'การ์ดอาชีพ'), html: cardBox(cards['job_' + k]) });
    }
    return out.slice(0, 3);
  }
  const elemTip = (d) => { const el = d && E.elementOf(d); const m = el && H.ELEM_META[el]; return m ? `<div><b>${isTH() ? (ELEM_LABEL_TH[el] || m.label) : m.label}</b> ${U('element', 'ธาตุ')}</div>` : ''; };
  function previewContent(g, el) {
    const handEl = el.closest('#hand .card[data-hand]'), minEl = el.closest('.minion'), pwEl = el.closest('.power'), qEl = el.closest('.quest-badge');
    if (handEl) {
      const inst = g.players[0].hand[+handEl.dataset.hand]; if (!inst) return null; const d = cards[inst.id];
      const kws = cardKeywords(d); if (d.type === 'weapon') kws.push('weapon', 'forge');
      const cost = E.effectiveCost(g, 0, inst);
      return { d, main: cardBox(d, d.type === 'weapon' ? { cost, refine: inst.refine || 0, bonusAtk: inst.bonusAtk || 0, bonusDur: inst.bonusDur || 0 } : { cost }), tips: elemTip(d) + kws.map((k) => kwTip(k)).join('') };
    }
    if (minEl) {
      const f = E.findMinion(g, +minEl.dataset.uid); if (!f) return null; const m = f.m, d = cards[m.id];
      if (m.isLocation) {
        const stx = m.cooldown >= 2 ? U('Used this turn', 'ใช้ไปแล้วเทิร์นนี้') : m.cooldown === 1 ? U('Recharging (ready next turn)', 'กำลังชาร์จ (พร้อมเทิร์นหน้า)') : U('Ready (0 Mana)', 'พร้อมใช้ (0 มานา)');
        return { d, main: cardBox(d, { durability: m.durability }), tips: `<div><b>${U('Durability', 'ความทนทาน')} ${m.durability}</b> · ${stx}</div>` + kwTip('location') };
      }
      const st = [];
      if (m.atk !== d.atk) st.push(`${U('Attack', 'พลังโจมตี')} <b>${m.atk}</b> (${U('base', 'ฐาน')} ${d.atk}, ${m.atk > d.atk ? '+' : ''}${m.atk - d.atk})`);
      if (m.maxHp !== d.hp) st.push(`${U('Max Health', 'พลังชีวิตสูงสุด')} <b>${m.maxHp}</b> (${U('base', 'ฐาน')} ${d.hp}, ${m.maxHp > d.hp ? '+' : ''}${m.maxHp - d.hp})`);
      if (m.hp < m.maxHp) st.push(`${U('Damaged', 'บาดเจ็บ')}: <b>${Math.max(0, m.hp)}/${m.maxHp}</b>`);
      if (m.refine > 0) st.push(`${U('Refine', 'ตีบวก')} <b>+${m.refine}</b>`);
      if (m.sick && !m.charge && !m.rush && m.side === 0) st.push(U('Summoning sickness: can attack next turn', 'เพิ่งลงสนาม: โจมตีได้เทิร์นหน้า'));
      else if (m.sick && m.rush && !m.charge && m.side === 0) st.push(U('Rush: can attack enemy minions this turn', 'จู่โจมไว: โจมตีมินเนี่ยนศัตรูได้ทันทีในเทิร์นนี้'));
      if (m.side === 0 && g.active === 0 && m.attacks > 0 && !m.sick) st.push(U(`Attacks left: ${m.attacks}`, `โจมตีได้อีก ${m.attacks} ครั้ง`));
      const tr = H.tribeOf(d);
      const info = `<div><b>${H.rarityLabel(H.rarityOf(d))}</b>${tr ? ' · ' + (isTH() ? (TRIBE_TH[tr] || tr) : tr) : ''}</div>`;
      // buff / debuff chips (both sides)
      const chips = [];
      const da = m.atk - d.atk, dh = m.maxHp - d.hp;
      if (da || dh) chips.push(`<span class="chip ${da < 0 || dh < 0 ? 'bad' : 'good'}">${da >= 0 ? '+' : ''}${da}/${dh >= 0 ? '+' : ''}${dh}</span>`);
      if (m.silenced) chips.push(`<span class="chip bad">${U('Silenced', 'โดนใบ้')}</span>`);
      if (m.frozen) chips.push(`<span class="chip bad">${U('Frozen', 'ถูกแช่แข็ง')}</span>`);
      if (m.shield) chips.push(`<span class="chip good">${U('Divine Shield', 'โล่ศักดิ์สิทธิ์')}</span>`);
      if (m.stealth) chips.push(`<span class="chip good">${U('Stealth', 'พรางตัว')}</span>`);
      if (m.hp < m.maxHp) chips.push(`<span class="chip bad">${U('Damaged', 'บาดเจ็บ')} ${Math.max(0, m.hp)}/${m.maxHp}</span>`);
      const strip = chips.length ? `<div class="pv-chips">${chips.join('')}</div>` : '';
      const live = minionKeywords(m, d);
      let kwHtml = live.map((k) => kwTip(k)).join('');
      if (m.silenced) { // show what Silence removed (anything printed that is not live any more)
        const lost = cardKeywords(d).filter((k) => !['quest', 'hero', 'secret'].includes(k) && !live.includes(k));
        kwHtml = kwTip('silence') + kwHtml + `<div class="kw-struck-text"><b>${U('Removed', 'ถูกลบ')}:</b> <s>${isTH() ? (d.textTH || thCardText(d.text || '')) : (d.text || '')}</s></div>` + lost.map((k) => kwTip(k, true)).join('');
      }
      return { d, main: cardBox(d, { atk: m.atk, hp: Math.max(0, m.hp) }), tips: strip + (st.length ? `<div class="pv-status">${st.join('<br>')}</div>` : '') + info + elemTip(d) + kwHtml };
    }
    if (pwEl) {
      const o = pwEl.id === 'power-1' ? 1 : 0, P = g.players[o], pw = E.heroPower(g, o);
      const dmg = E.effectDamagePreview(g, o, pw.effect, !!(pw.effect && pw.effect.isSpell));
      const stx = o === 1 ? U('Enemy Hero Power', 'สกิลฮีโร่ของศัตรู') : P.powerUsed ? U('Used this turn', 'ใช้ไปแล้วเทิร์นนี้') : P.mana < pw.cost ? U(`Needs ${pw.cost} Mana`, `ต้องใช้ ${pw.cost} มานา`) : U('Ready to use', 'พร้อมใช้งาน');
      const how = o === 0 ? (pw.target ? U('Hold-drag onto a target, or click then pick a target.', 'กดค้างลากไปที่เป้า หรือคลิกแล้วเลือกเป้า') : U('Click, or drag onto the board.', 'คลิก หรือลากขึ้นไปบนบอร์ด')) : '';
      const tips = `<div class="pv-power"><b>${pw.name}</b> · ${U('Cost', 'ค่าร่าย')} <b>${pw.cost}</b> ${U('Mana', 'มานา')}<br>${isTH() && pw.textTH ? pw.textTH : thCardText(pw.text)}</div>` +
        (dmg !== null ? `<div>${U('Net damage', 'ดาเมจสุทธิ')}: <b>${dmg}</b>${pw.effect.kind === 'aoe' ? U(' to each enemy minion', ' ใส่มินเนี่ยนศัตรูทุกตัว') : ''}<br><small>${U('+50% (min +1) vs a weaker element · Armor absorbs damage first', '+50% (อย่างน้อย +1) เมื่อชนะทางธาตุ · เกราะรับดาเมจก่อน')}</small></div>` : '') +
        `<div>${stx}${how ? '<br><small>' + how + '</small>' : ''}</div>`;
      return { d: null, main: cardBox(Object.assign({}, pw, { type: 'power' })), tips };
    }
    if (qEl) {
      const o = qEl.id === 'quest-1' ? 1 : 0, P = g.players[o]; if (!P.quest) return null;
      const q = quests[P.quest.id], d = questCardOf(P.quest.id); if (!q || !d) return null;
      return { d, main: cardBox(d), tips: `<div><b>${U('Progress', 'ความคืบหน้า')}: ${P.quest.progress}/${q.goal}</b></div>` + kwTip('quest') };
    }
    return null;
  }
  let pvEl = null;
  const rectOf = (el) => { const r = el.getBoundingClientRect(), a = stagePt(r.left, r.top), b = stagePt(r.right, r.bottom); return { l: a.x, t: a.y, r: b.x, b: b.y, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; };
  // One group: [main card][reward / token cards][keyword box]. Reward cards sit to the RIGHT of the main card;
  // the group flips (row-reverse) only when it would not fit inside the right edge.
  function showPreview(el) {
    const g = lastG; if (!g || !el) return hidePreview();
    const c = previewContent(g, el); if (!c) return hidePreview();
    const isHand = !!el.closest('#hand');
    if (isHand && !handOpen) return hidePreview(); // docked hand: tap/click opens the hand first
    if (isHand && (COMPACT_ON || !deskMode())) return hidePreview(); // touch layouts: the giant Peek (peekAt) shows hand cards
    const side = c.d ? sideCards(c.d) : [];
    // a hovered hand card is already enlarged in place: never draw it twice
    if (isHand && !side.length && !c.tips) return hidePreview();
    pvEl = el;
    if (COMPACT_ON) return showBigPreview(el, c, side);
    const pv = $('#preview');
    pv.className = 'pv2' + (isHand ? ' pv-hand' : '');
    pv.innerHTML = (isHand ? '' : `<div class="pv-main">${c.main}</div>`) + side.map((x) => `<div class="pv-side"><div class="pv-ghost-tag">${x.tag}</div>${x.html}</div>`).join('') + (c.tips ? `<div class="pv-tips">${c.tips}</div>` : '');
    pv.classList.add('on');
    const W = pv.offsetWidth, Hh = pv.offsetHeight, R = rectOf(el), GAP = 16;
    let x, y;
    if (isHand) { // desktop: beside the lifted card (right, or left with .flip near the right edge), below the minion lanes
      const hr = rectOf($('#hand')), k = DESK.scale, wl = CARD_W * k * DESK.hover, hl = CARD_H * k * DESK.hover;
      const liftBottom = hr.t + (+el.style.getPropertyValue('--hy').replace('px', '') || 0) * k + (CARD_H - DESK.lift) * k, liftTop = liftBottom - hl;
      x = R.cx + wl / 2 + GAP;
      if (x + W > 1588) { x = R.cx - wl / 2 - GAP - W; pv.classList.add('flip'); }
      const lanes = rectOf($('#board-0'));
      y = Math.max(liftTop, lanes.b + 8);
    } else {
      x = R.r + GAP; if (x + W > 1588) x = R.l - GAP - W;
      if (x < 12) { x = Math.max(12, Math.min(1588 - W, R.cx - W / 2)); }
      y = R.cy - Hh / 2;
    }
    pv.style.left = Math.max(12, Math.min(1588 - W, x)) + 'px';
    pv.style.top = Math.max(12, Math.min(888 - Hh, y)) + 'px';
  }
  function hidePreview() { pvEl = null; const pv = $('#preview'); pv.classList.remove('on'); const b = $('#pvBig'); if (b) { b.classList.remove('on'); b.innerHTML = ''; } }
  // phones: the stage is scaled to ~0.45, so an inspected minion / Hero Power / quest is drawn in real screen px —
  // the card at ~60% of the screen height, its reward/token cards smaller beside it, readable keyword notes
  function showBigPreview(el, c, side) {
    const b = $('#pvBig'), vw = window.innerWidth, vh = window.innerHeight, k = (0.6 * vh) / CARD_H, ks = k * 0.62;
    b.innerHTML = `<div class="pb-card" style="--pk:${k.toFixed(3)};width:${(CARD_W * k).toFixed(0)}px;height:${(CARD_H * k).toFixed(0)}px">${c.main}</div>` +
      side.map((x) => `<div class="pb-card pb-side" style="--pk:${ks.toFixed(3)};width:${(CARD_W * ks).toFixed(0)}px;height:${(CARD_H * ks).toFixed(0)}px"><div class="pv-ghost-tag">${x.tag}</div>${x.html}</div>`).join('') +
      (c.tips ? `<div class="pb-tips">${c.tips}</div>` : '');
    b.classList.add('on');
    const W = b.offsetWidth, Hh = b.offsetHeight, r = el.getBoundingClientRect(), GAP = 12;
    let x = r.right + GAP; if (x + W > vw - 8) x = r.left - GAP - W; if (x < 8) x = Math.max(8, Math.min(vw - W - 8, r.left + r.width / 2 - W / 2));
    b.style.left = x + 'px'; b.style.top = Math.max(8, Math.min(vh - Hh - 8, r.top + r.height / 2 - Hh / 2)) + 'px';
  }
  const PV_SEL = '#hand .card[data-hand], .minion, .power, .quest-badge.on';
  let pvTouchT = 0;
  stage.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const el = e.target.closest(PV_SEL);
    if (el && el !== pvEl) return showPreview(el);
    // a hovered hand card lifts out from under the pointer: keep its preview while still inside the hand area
    if (!el && pvEl && !(pvEl.closest('#hand') && e.target.closest('#hand'))) hidePreview();
  });
  stage.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hidePreview(); }); // a lifted finger also 'leaves'
  stage.addEventListener('pointerdown', (e) => {
    hidePreview(); clearTimeout(pvTouchT);
    if (e.pointerType === 'mouse') return;
    const el = e.target.closest(PV_SEL); if (!el) return;
    const x0 = e.clientX, y0 = e.clientY;
    let shown = false;
    const stop = () => { clearTimeout(pvTouchT); window.removeEventListener('pointermove', mv); };
    const mv = (ev) => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 10) stop(); };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', () => { stop(); if (shown) { S.noClickUntil = Date.now() + 350; if (!COMPACT_ON) setTimeout(hidePreview, 1400); } }, { once: true }); // phones: stays until the next tap
    pvTouchT = setTimeout(() => { shown = true; showPreview(el); }, 450); // long-press on touch = inspect, not play
  });

  // ---------- modal ----------
  const cardEl = (id, extra = '', o = {}) => { const d = cards[id]; return `<div class="card mc is-${d.type} cls-${H.cardClassOf(d)} ${H.rarityOf(d) === 'legend' ? 'is-legend' : ''}" ${extra}>${cardInner(d, o)}</div>`; };
  const setModal = (html) => { const m = $('#clsModal'); if (m._h !== html) { m.innerHTML = html ? `<div class="overlay">${html}</div>` : ''; m._h = html; } };

  // topbar
  const tb = $('#topbar');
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
    if (COMPACT_ON) { setLogSheet(false); return; }
    const ol = $('#log'), collapsed = $('#logPanel').classList.toggle('collapsed');
    try { localStorage.setItem('ro_duel_log_open_v2', collapsed ? '0' : '1'); } catch {}
    setLogToggleLabel(); syncLogState();
    if (!collapsed) ol.scrollTop = ol.scrollHeight;
  };

  // ---------- compact (phone landscape) HUD ----------
  // #stage is scaled to ~0.42 on a 844x390 / 667x375 phone, which would shrink every control to ~20px.
  // In compact mode the controls move (the same DOM nodes, so every handler keeps working) into #hudLayer,
  // a viewport-sized layer outside the scaled stage: a ☰ drawer (sound, music, fullscreen, language,
  // element chart, combat log, home), quick 1x/AUTO toggles top-right, END TURN and the graveyards on the
  // right edge — all >= 44px. Hero Powers are counter-scaled inside the stage to stay >= 52px.
  const hudLayer = document.createElement('div'); hudLayer.id = 'hudLayer';
  hudLayer.innerHTML = `<div id="hudRail"></div><div id="hudInfo"></div>
    <div id="hudTR"><span id="hudQuick"></span><button id="hudMenuBtn" type="button" aria-haspopup="true" aria-expanded="false">&#9881;</button></div>
    <div id="hudMenu" role="menu"></div><div id="hudLog"></div><div id="hudGrave1" class="hud-grave"></div><div id="hudEnd"></div>
    <div id="hudGrave0" class="hud-grave"></div><div id="hudMem"></div><div id="hudMana" role="img"></div>`;
  rootEl.appendChild(hudLayer);
  const pvBig = document.createElement('div'); pvBig.id = 'pvBig'; pvBig.setAttribute('aria-hidden', 'true'); rootEl.appendChild(pvBig);
  rootEl.addEventListener('pointerdown', (e) => { if (pvBig.classList.contains('on') && !e.target.closest('#stage')) hidePreview(); }, true);
  // phones: the element chart opens as a centred popover (inside the ⚙ drawer it was clipped by the scroll box)
  const elemPop = document.createElement('div'); elemPop.id = 'elemPop'; elemPop.setAttribute('role', 'dialog'); rootEl.appendChild(elemPop);
  function setElemPop(open) {
    if (!open) { elemPop.classList.remove('on'); elemPop.innerHTML = ''; return; }
    elemPop.innerHTML = `<div class="ep-box">${$('#elemChart').innerHTML}<div class="ep-hint">${U('Tap anywhere to close', 'แตะที่ใดก็ได้เพื่อปิด')}</div></div>`; elemPop.classList.add('on');
  }
  elemPop.addEventListener('click', (e) => { e.stopPropagation(); setElemPop(false); });
  const peekEl = document.createElement('div'); peekEl.id = 'handPeek'; peekEl.setAttribute('aria-hidden', 'true'); rootEl.appendChild(peekEl);
  const H$ = (sel) => hudLayer.querySelector(sel);
  const MENU_ITEMS = [['muteBtn', 'Sound', 'เสียงเอฟเฟกต์'], ['bgmBtn', 'Music', 'เพลง'], ['fsBtn', 'Fullscreen', 'เต็มจอ'], ['langBtn', 'Language', 'ภาษา'], ['elemWrap', 'Element chart', 'ผังธาตุ'], ['__log', 'Combat log (text)', 'บันทึกการต่อสู้ (ข้อความ)'], ['__update', 'Check for updates', 'ตรวจหาอัปเดต'], ['homeBtn', 'Main menu', 'เมนูหลัก']];
  for (const [id, en, th] of MENU_ITEMS) {
    const row = document.createElement('div'); row.className = 'hud-row'; row.dataset.for = id;
    const slot = id === '__log' ? '<button id="hudLogBtn" class="icon-btn" type="button" aria-label="Combat log">&#128220;</button>' : id === '__update' ? '<button id="hudUpdBtn" class="icon-btn" type="button" aria-label="Check for updates">&#10227;</button>' : '';
    row.innerHTML = `<span class="hud-slot">${slot}</span><span class="hud-lbl" data-en="${en}" data-th="${th}"></span>${id === '__update' ? `<small class="hud-ver">${versionLabel(true)}</small>` : ''}`;
    row.addEventListener('click', (e) => {
      if (id === '__log') { setMenu(false); setLogSheet(true); return; }
      if (id === '__update') { setMenu(false); checkForUpdate(); return; }
      if (id === 'elemWrap') { e.preventDefault(); e.stopPropagation(); setMenu(false); setElemPop(true); return; }
      if (!e.target.closest('button')) { const b = $('#' + id); const btn = b && (b.matches('button') ? b : b.querySelector('button')); if (btn) btn.click(); }
    });
    H$('#hudMenu').appendChild(row);
  }
  const syncHudLabels = () => { hudLayer.querySelectorAll('.hud-lbl').forEach((l) => { l.textContent = isTH() ? l.dataset.th : l.dataset.en; }); H$('#hudMenuBtn').title = U('Menu', 'เมนู'); H$('#hudMenuBtn').setAttribute('aria-label', U('Menu', 'เมนู')); };
  syncHudLabels(); const offHudLang = onLang(syncHudLabels);
  const marks = new Map();
  const park = (el, to) => { if (!el || marks.has(el)) return; const m = document.createComment('hud:' + el.id); el.parentNode.insertBefore(m, el); marks.set(el, m); to.appendChild(el); };
  const unpark = () => { for (const [el, m] of marks) { if (m.parentNode) m.parentNode.replaceChild(el, m); } marks.clear(); };
  const setMenu = (open) => { hudLayer.classList.toggle('menu-open', open); H$('#hudMenuBtn').setAttribute('aria-expanded', String(open)); };
  // the full text log is a sheet opened from the ⚙ menu (the board itself shows the History tiles)
  function setLogSheet(open) {
    hudLayer.classList.toggle('log-open', open);
    const lp = $('#logPanel'); if (!lp) return;
    lp.classList.toggle('collapsed', !open); setLogToggleLabel(); syncLogState();
    if (open) { const ol = $('#log'); ol.scrollTop = ol.scrollHeight; }
  }
  H$('#hudMenuBtn').addEventListener('click', (e) => { e.stopPropagation(); setLogSheet(false); setMenu(!hudLayer.classList.contains('menu-open')); });
  rootEl.addEventListener('click', (e) => {
    if (hudLayer.classList.contains('menu-open') && !e.target.closest('#hudMenu,#hudMenuBtn')) setMenu(false);
    if (hudLayer.classList.contains('log-open') && !e.target.closest('#hudLog,#hudMenu')) setLogSheet(false);
  }, true);
  // Broken art never stays a black box: an <img> that fails is retried once with a cache-bust (?_r=1, which also makes
  // the service worker refetch and replace a bad cached copy), then falls back to the manifest's default art.
  // Capture phase: 'error' does not bubble. Installed once on the document so the Hub / Collection are covered too.
  if (!window.__roImgFix) {
    window.__roImgFix = true;
    const FB = CM.fallbackArt();
    document.addEventListener('error', (ev) => {
      const im = ev.target; if (!im || im.tagName !== 'IMG') return;
      const src = im.getAttribute('src') || ''; if (!src || src.startsWith('data:')) return;
      if (!im.dataset.artRetry) { im.dataset.artRetry = '1'; im.src = src + (src.includes('?') ? '&' : '?') + '_r=1'; return; }
      if (!im.dataset.artFb && FB && !src.split('?')[0].endsWith(FB.split('?')[0])) { im.dataset.artFb = '1'; im.src = FB; return; }
      im.style.visibility = 'hidden'; // even the fallback failed (offline + uncached): show the frame's tint, not a black hole
    }, true);
  }
  // History tiles: hover (mouse) or tap / tap-hold (touch) opens the card; tapping anywhere else closes it
  rootEl.addEventListener('pointerdown', (e) => {
    const t = e.target.closest('.h-tile');
    for (const o of rootEl.querySelectorAll('.h-tile.open')) if (o !== t) o.classList.remove('open');
    if (t) { hidePreview(); peekOff(); } // the History card is the only popover while it is open
    if (t && e.pointerType !== 'mouse') { t.classList.toggle('open'); S.noClickUntil = Date.now() + 300; }
  }, true);
  rootEl.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse' && e.target.closest && e.target.closest('.h-tile')) hidePreview(); }, true);
  let COMPACT = null;
  function syncReveal() {
    // desktop: ~2.1x card beside the History rail; phones: ~62% of the screen height, just right of the rail
    const k = COMPACT_ON ? (0.62 * window.innerHeight) / (CARD_H * SCALE) : 2.1;
    const left = COMPACT_ON ? Math.max(6, (62 - LEFT) / SCALE) : 84; // just right of the History rail
    rootEl.style.setProperty('--rv-k', k.toFixed(3)); rootEl.style.setProperty('--rv-left', left.toFixed(0) + 'px');
    rootEl.style.setProperty('--mk', (COMPACT_ON ? Math.min((0.55 * window.innerHeight) / (CARD_H * SCALE), 1500 / 4 / CARD_W) : 1).toFixed(3)); // Mulligan / Predict cards ~55% of the screen
    rootEl.style.setProperty('--hk', (COMPACT_ON ? (0.56 * window.innerHeight) / CARD_H : 1.5).toFixed(3)); // History pop card size
  }
  function applyCompact() {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const want = window.innerHeight <= 520 || (coarse && SCALE < 0.75);
    // counter-scale factors (used by CSS): Hero Power >= 54px visually, graveyard/HUD sizes are in real px
    rootEl.style.setProperty('--pw-k', String(Math.max(1, 56 / (86 * SCALE))));
    if (want === COMPACT) { syncReveal(); if (COMPACT) { layoutCompactHand(); if (lastG) renderHand(lastG, lastSt || {}, lastActive); } return; }
    COMPACT = want; COMPACT_ON = want; rootEl.classList.toggle('compact', want); setMenu(false); setLogSheet(false); peekOff();
    if (want) {
      for (const [id] of MENU_ITEMS) if (id !== '__log') park($('#' + id), hudLayer.querySelector(`.hud-row[data-for="${id}"] .hud-slot`));
      park($('#turnInfo'), H$('#hudInfo')); park($('#speedBtn'), H$('#hudQuick')); park($('#autoBtn'), H$('#hudQuick'));
      park($('#logPanel'), H$('#hudLog')); park($('#historyBar'), H$('#hudRail'));
      park($('#grave-1'), H$('#hudGrave1')); park($('#grave-0'), H$('#hudGrave0'));
    } else {
      unpark();
      try { if (localStorage.getItem('ro_duel_log_open_v2') === '1') { $('#logPanel').classList.remove('collapsed'); setLogToggleLabel(); syncLogState(); } } catch {}
    }
    syncReveal(); layoutCompactHand(); if (lastG) renderHand(lastG, lastSt || {}, lastActive);
  }
  // hide the HUD while a modal (mulligan, discover, game over, graveyard, Forge, MVP drop) covers the board
  const syncModalOpen = () => { const on = !!($('#clsModal').firstChild || !$('#refineModal').classList.contains('hidden') || rootEl.querySelector('#mvpDrop')); rootEl.classList.toggle('modal-open', on); if (on) { hidePreview(); peekOff(); setElemPop(false); } };
  const modalObs = new MutationObserver(syncModalOpen);
  modalObs.observe($('#clsModal'), { childList: true }); modalObs.observe($('#refineModal'), { attributes: true, attributeFilter: ['class'] }); modalObs.observe(stage, { childList: true }); modalObs.observe(rootEl, { childList: true });
  // Phone hand, three states (stage.js + duel.js):
  //  A docked   — ~96px cards fanned bottom-right between the Hero Power and the right HUD column; mana is one X/Y crystal
  //  B expanded — ~142px cards across the bottom; the crystal slides open into the vertical mana tray on the right edge
  //  C peek     — touch-hold / slide over a card shows it at ~74% of the screen height and lights the crystals it costs
  // The stage is scaled to ~0.45 on a phone, so all of this is sized in real screen px.
  function layoutCompactHand() {
    const h = $('#hand'); if (!h) return;
    const open = h.classList.contains('expanded');
    rootEl.classList.toggle('hand-open', COMPACT_ON && open);
    H$('#hudMana').classList.toggle('open', COMPACT_ON && open);
    if (!COMPACT_ON) { h.style.transform = ''; HSPAN = 0; return; }
    const vw = window.innerWidth, vh = window.innerHeight, rx = (el) => (el && el.offsetParent !== null ? el.getBoundingClientRect() : null);
    // vertical tray: crystals fill the right column from the bottom up to just under END TURN (moved to the top while open)
    const gh = Math.max(14, Math.min(24, (vh - 6 - 112 - 40) / 10 - 4));
    H$('#hudMana').style.setProperty('--gh', gh.toFixed(1) + 'px');
    const cw = open ? HAND_OPEN_W : HAND_DOCK_W, unit = cw / CARD_W, k = unit / SCALE; // container px -> screen px = unit
    const bottom = vh - 4, topV = bottom - (CARD_H + 12) * unit;                       // 12 units of fan curve
    let left, right = vw;
    if (open) {
      const tray = rx(H$('#hudMana'));
      left = 52; right = Math.min(right, tray ? tray.left : vw);
    } else {
      const pw = rx($('#power-0')); left = pw ? pw.right + 14 : vw * 0.6;
      // anything in the bottom-right that reaches down into the hand's band pushes its right edge in
      for (const el of [$('#deck-0'), $('#grave-0'), H$('#hudMana'), $('#mem-0.on')]) { const r = rx(el); if (r && r.width && r.bottom > topV && r.left > left) right = Math.min(right, r.left); }
    }
    right -= 6;
    const tilt = open ? 15 : 8; // tilted corners of the end cards stick out this many card units (the open fan is steeper)
    HSPAN = Math.max(CARD_W, (right - left) / unit - 2 * tilt);
    const padL = tilt * unit;
    const tx = (left + padL - LEFT) / SCALE - 400, ty = (topV - TOP) / SCALE - 680; // #hand sits at stage (400, 680)
    h.style.transform = `translate(${tx}px,${ty}px) scale(${k})`;
  }
  // C: giant peek of the hand card under the finger (pointer-events: none, so the drag underneath keeps working)
  let peekIdx = -1;
  function peekAt(cx, cy) {
    if (!handOpen || !lastG || deskMode()) return false;
    const u = document.elementFromPoint(cx, cy), el = u && u.closest('#hand .card[data-hand]');
    if (!el) return peekIdx >= 0;
    const i = +el.dataset.hand; if (i === peekIdx && peekEl.classList.contains('on')) return true;
    const c = lastG.players[0].hand[i]; if (!c) return false;
    peekIdx = i;
    const vw = window.innerWidth, vh = window.innerHeight, hgt = 0.74 * vh, k = hgt / CARD_H, w = CARD_W * k, r = el.getBoundingClientRect();
    const pc = previewContent(lastG, el), side = pc && pc.d ? sideCards(pc.d) : [], ks = k * 0.6;
    peekEl.innerHTML = `<div class="pk-card" style="--pk:${k.toFixed(3)};width:${w.toFixed(0)}px;height:${hgt.toFixed(0)}px"><div class="${el.className.replace(/\b(selected|dragging)\b/g, '')}">${el.innerHTML}</div></div>` +
      (side.length || (pc && pc.tips) ? `<div class="pk-aside">${side.slice(0, 1).map((x) => `<div class="pb-card pb-side" style="--pk:${ks.toFixed(3)};width:${(CARD_W * ks).toFixed(0)}px;height:${(CARD_H * ks).toFixed(0)}px"><div class="pv-ghost-tag">${x.tag}</div>${x.html}</div>`).join('')}${pc && pc.tips ? `<div class="peek-tips">${pc.tips}</div>` : ''}</div>` : '');
    peekEl.classList.add('on');
    // the group [card][notes] (or [notes][card]) stays between the History rail and the mana column
    const aside = peekEl.querySelector('.pk-aside'), aw = aside ? aside.offsetWidth : 0, GAPX = 10, L = 52, Rb = vw - 66;
    const right = r.left + r.width / 2 < vw / 2, total = w + (aw ? GAPX + aw : 0);
    let gl = (right ? r.left + r.width / 2 - w / 2 : r.left + r.width / 2 - w / 2 - (aw ? aw + GAPX : 0));
    gl = Math.max(L, Math.min(Rb - total, gl));
    const cardL = right || !aw ? gl : gl + aw + GAPX, top = Math.max(8 + 16 * k, vh - hgt - 8);
    const pkc = peekEl.querySelector('.pk-card'); pkc.style.left = cardL + 'px'; pkc.style.top = top + 'px';
    if (aside) { aside.style.left = (right ? cardL + w + GAPX : gl) + 'px'; aside.style.top = Math.max(8, Math.min(vh - aside.offsetHeight - 8, top)) + 'px'; aside.style.maxHeight = (vh - 16) + 'px'; }

    const playable = lastActive && !(lastSt && lastSt.mode) && E.canPlay(lastG, 0, i);
    const cost = Math.max(0, E.effectiveCost(lastG, 0, c)); peekEl.dataset.cost = String(cost); peekEl.dataset.playable = playable ? '1' : '0';
    setTrayCost(playable ? cost : 0);
    return true;
  }
  function peekOff() { peekIdx = -1; peekEl.classList.remove('on'); peekEl.innerHTML = ''; setTrayCost(0); }
  applyCompact(); window.addEventListener('resize', applyCompact);
  const onHandMode = () => { const was = handOpen; setHandOpen(was); if (lastG) renderHand(lastG, lastSt || {}, lastActive); };
  window.addEventListener('resize', onHandMode);
  function destroy() { window.removeEventListener('resize', fit); window.removeEventListener('resize', onHandMode); window.removeEventListener('resize', applyCompact); offLang(); offHudLang(); modalObs.disconnect(); rootEl.remove(); styleEl.remove(); }
  return Object.assign(S, { setHandOpen, handOpen: () => handOpen, setMastery: (m) => { MASTERY = { golden: !!m.golden }; }, elemBadges, getSpeed: () => SPEED, pushHistory, lethal, stagePt, hidePreview, setBoard, board: () => BOARD, peekAt, peekOff, isCompact: () => COMPACT_ON, fuse, playLocationCutscene, setBgm, emoteWheel, say, $, root: rootEl, stage, render, playEvents, snapshot, destroy, setModal, cardEl, cardInner, arrow, banner, toast, centerOf, ptOfRef, elOfRef, setMute, VFX, portraitOf, cardArtImg });
}
