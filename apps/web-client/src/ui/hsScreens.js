// Hearthstone-style meta screens: "Choose Your Deck" (play screen) and the Collection book + deck builder.
import cards from '@shared/cards.json';
import heroesData from '@shared/heroes.json';
import manifest from '@shared/assets-manifest.json';
import { getCardRarity } from '@shared/economy.js';
import { isTH, thCardText } from '../classic/i18n.js';
import { elementOf } from '@engine/index.js';
import { makeCardMarkup, ensureMetaCardCss, CARD_W } from '../classic/cardMarkup.js';
import { openInspect } from './inspect.js';
import { ic } from './icons.js';
import { preloadImages, dropPending } from '../match/images.js';
import { IS_IOS } from '../platform.js';
import { SFX, primeAudio } from '../match/sound.js';
import { startCardTilt } from '../classic/stage/cardTilt.js';
import { ensureMetaTheme, entering, exportModal, importModal, isTouch, journalSeen, topbar, wireTopbar } from './metaKit.js';
import { heroMastery } from './mastery.js';
import {
  loadEcon, loadDecks, saveDeck, deleteDeck, selectDeck, createDeck, tryAddCard, autoFillDeck, deckCount,
  markSeen, setMetaRerender, MAX_DECKS, DECKS_PER_PAGE, DECK_SIZE, isStarterDeck, createStarterDeck, loadStarterInto, deckStyle, styleName, RECOMMENDED
} from './meta.js';

const HEROES = heroesData.HEROES;
const BASE = import.meta.env.BASE_URL;
const asset = (p) => (p ? BASE + p.replace(/^\//, '') : '');
const portrait = (id) => asset(manifest.PORTRAITS[id] || manifest.PORTRAITS.swordsman);
const powerArt = (id) => asset(manifest.CARD_ARTS[HEROES[id]?.power?.artKey] || manifest.PORTRAITS[id]);
const esc = (s) => String(s ?? '').replace(/&(?!(amp|lt|gt|quot|#\d+);)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const L = (en, th) => (isTH() ? th : en);
const CLASSES = () => Object.keys(HEROES).filter((k) => HEROES[k].selectable);
const CLASS_COLOR = { swordsman: '#a3312c', magician: '#3e46b8', thief: '#4f6b2a', archer: '#2f8045', acolyte: '#b89a3e', merchant: '#a8682a', novice: '#a2588a', taekwon: '#c25220', ninja: '#30365e', gunslinger: '#6e4222', returner: '#5a3fb0', limitless: '#1f7ea8', curseking: '#8a1230', shadowmonarch: '#4a1d8f' };
const classColor = (k) => CLASS_COLOR[k] || `hsl(${[...k].reduce((a, c) => a + c.charCodeAt(0), 0) % 360} 45% 38%)`;
const mastery = (w) => heroMastery(w); // shared with duel.js (and the ?preview= owner preview)
const CM = makeCardMarkup({ elementOf, manifest, asset });
// scale every shared-frame card (.rfx) to the width of its slot
export function fitCards(root) { root.querySelectorAll('.rfx[data-fit]').forEach((el) => { const w = el.parentElement.clientWidth; if (w) el.style.setProperty('--z', (w / CARD_W).toFixed(4)); }); }
// cards from any class's Starter deck are always usable, so the book shows them as "Starter" instead of "Not owned"
// (display only: they are not added to the collection, so they cannot be disenchanted for dust)
const STARTER = new Set(Object.values(RECOMMENDED).flatMap((r) => Object.values(r).flatMap((d) => Object.keys(d))));

function ensureCss() {
  ensureMetaCardCss(); ensureMetaTheme();
  if (document.getElementById('hs-css')) return;
  const st = document.createElement('style'); st.id = 'hs-css'; st.textContent = CSS; document.head.appendChild(st);
}

function towerSummary(s) {
  const list = [...heroesData.MVP_BOSSES].sort((a, b) => (HEROES[a].etFloor || 0) - (HEROES[b].etFloor || 0));
  const done = s.etCleared || {}, cleared = list.filter((k) => done[k]).length, next = list.find((k) => !done[k]);
  const nb = next && HEROES[next];
  return `<div class="hp-tower"><div class="hp-tw-row"><b>${ic('tower')} ${L('Cleared', 'ผ่านแล้ว')}</b><span>${cleared} / ${list.length}</span></div>
    <div class="hp-tw-bar"><i style="width:${(100 * cleared) / list.length}%"></i></div>
    ${nb ? `<div class="hp-tw-next"><img src="${portrait(next)}" alt=""><div><small>${L('Next boss', 'บอสชั้นถัดไป')}</small><b>${esc(nb.etFloorLabel || nb.etFloor + 'F')} · ${esc(nb.name)}</b></div></div>` : `<div class="hp-tw-next done">★ ${L('All 23 MVPs cleared!', 'ปราบ Overlord ครบทั้ง 23 ตัวแล้ว!')}</div>`}</div>`;
}

// =====================================================================================
// Choose Your Deck / Play screen
// ctx: { mode: 'duel' | 'tower', onPlay(deck, mode), onBack(), openCollection(), openJournal() }
// =====================================================================================
export function mountPlayScreen(box, ctx) {
  ensureCss();
  let mode = ctx.mode === 'tower' ? 'tower' : 'duel', page = 0;
  setMetaRerender(() => { if (box.isConnected && box.querySelector('.hp-screen')) render(); });
  render();
  function render() {
    const s = loadDecks(), list = s.deckList, wins = s.classWins || {};
    const pages = Math.max(1, Math.ceil(list.length / DECKS_PER_PAGE));
    const selIdx = list.findIndex((d) => d.id === s.selectedDeckId);
    if (selIdx >= 0 && page === 0 && selIdx >= DECKS_PER_PAGE && !render.moved) page = Math.floor(selIdx / DECKS_PER_PAGE);
    page = Math.min(page, pages - 1);
    const sel = list[selIdx] || list[0];
    const shown = list.slice(page * DECKS_PER_PAGE, (page + 1) * DECKS_PER_PAGE);
    const slot = (d) => { const n = deckCount(d), ok = n === DECK_SIZE;
      return `<button type="button" class="hp-deck${d.id === (sel && sel.id) ? ' sel' : ''}${ok ? '' : ' warn'}" data-deck="${d.id}" style="--cc:${classColor(d.classId)}">
        <span class="hp-banner"><img src="${portrait(d.classId)}" alt=""></span><span class="hp-dname">${esc(d.name)}</span>
        <span class="hp-medal"><img src="${powerArt(d.classId)}" alt=""></span>${deckStyle(d) ? `<span class="hp-starter ds-${deckStyle(d)}">${styleName(deckStyle(d))}</span>` : ''}${ok ? '' : `<span class="hp-warn" title="${L('Deck is not complete', 'เด็คยังไม่ครบ')}">!</span>`}<span class="hp-count">${n}/${DECK_SIZE}</span><span class="hp-edit" data-editdeck="${d.id}" role="button" title="${L('Edit deck', 'แก้ไขเด็ค')}">${ic('craft')}</span></button>`; };
    const empties = Math.max(0, DECKS_PER_PAGE - shown.length);
    const w = sel ? wins[sel.classId] || 0 : 0, m = mastery(w), h = sel && HEROES[sel.classId], ready = sel && deckCount(sel) === DECK_SIZE;
    box.innerHTML = `<div class="hp-screen hs-wood meta-stage bg-hub${entering(box, '.hp-screen')}">${topbar({ title: L('Choose Your Deck', 'เลือกเด็คของคุณ'), icon: 'sword', s: loadEcon(), back: 'hpBack', lang: 'hpLang', gear: true })}
      <section class="hp-left">
        <div class="hp-grid">${shown.map(slot).join('')}${Array.from({ length: empties }, (_, i) => list.length < MAX_DECKS && i === 0 && ctx.newDeck ? `<button type="button" class="hp-deck empty new" data-newslot="1" aria-label="${L('New Deck', 'เด็คใหม่')}"><span class="hp-slotin"></span><span class="hp-plus">＋ ${L('New Deck', 'เด็คใหม่')}</span></button>` : '<div class="hp-deck empty" aria-hidden="true"><span class="hp-slotin"></span></div>').join('')}</div>
        <div class="hp-pager">${pages > 1 ? `<button id="hpPrev" class="hs-arrow" ${page ? '' : 'disabled'} aria-label="${L('Previous page', 'หน้าก่อน')}">&#9664;</button><span>${L('Page', 'หน้า')} ${page + 1} / ${pages}</span><button id="hpNext" class="hs-arrow" ${page < pages - 1 ? '' : 'disabled'} aria-label="${L('Next page', 'หน้าถัดไป')}">&#9654;</button>` : ''}</div>
        <div class="hp-leftfoot"><button id="hpCollection" class="hs-btn">${ic('book')} ${L('My Collection', 'คลังการ์ดของฉัน')}</button><button id="hpQuests" class="hs-btn icon" title="${L('Quests', 'เควสต์')}" aria-label="${L('Quests', 'เควสต์')}">${ic('quest')}${!journalSeen() && loadEcon().quests.some((q) => !q.done) ? '<i class="hs-dot"></i>' : ''}</button></div>
      </section>
      <section class="hp-right">
        <div class="hp-modes"><button class="hp-mode${mode === 'duel' ? ' on' : ''}" data-mode="duel">${ic('sword')} ${L('Duel VS AI', 'ดวลกับ AI')}</button><button class="hp-mode${mode === 'tower' ? ' on' : ''}" data-mode="tower">${ic('tower')} ${L('The Long Stair', 'หอคอยไร้สิ้นสุด')}</button></div>
        <div class="hp-mid">${sel ? `<div class="hp-hero${m.golden ? ' golden' : ''}"><span class="hp-arch"><img src="${portrait(sel.classId)}" alt=""></span>
          <span class="hp-pw" title="${esc(h.power?.name || '')}"><img src="${powerArt(sel.classId)}" alt=""></span></div>
          <div class="hp-deckname">${esc(sel.name)}</div><div class="hp-sub">${esc(h.className ? `${h.name} · ${L(h.className, h.classNameTH || h.className)}` : h.name)} · ${L('Wins', 'ชนะ')}: ${w}${m.golden ? ' · ★ ' + L('Golden', 'ทอง') : ''}</div>
          ${mode === 'tower' ? towerSummary(s) : ''}
          ${ready ? '' : `<div class="hp-note">${L(`This deck has ${deckCount(sel)}/${DECK_SIZE} cards. Finish it in My Collection.`, `เด็คนี้มี ${deckCount(sel)}/${DECK_SIZE} ใบ จัดให้ครบในคลังการ์ด`)}</div>`}` : ''}
        ${mode === 'duel' && ctx.getDiff ? `<button id="hpDiff" class="hp-diff${ctx.getDiff() === 'mvp' ? ' hard' : ''}" type="button" title="${L('AI difficulty — click to switch', 'ความยาก AI — คลิกเพื่อสลับ')}">${ic('robot')} AI: <b>${ctx.getDiff() === 'mvp' ? L('Overlord (Hard)', 'Overlord (โหด)') : L('Normal', 'ปกติ')}</b> <u aria-hidden="true">&#8644;</u></button>` : ''}</div>
        <button id="hpPlay" class="hp-play" ${ready ? '' : 'disabled'}>${L('Play', 'เล่น')}</button>
      </section></div>`;
    box.querySelectorAll('.hp-deck[data-deck]').forEach((el) => {
      el.onclick = () => { selectDeck(el.dataset.deck); render(); };
      el.ondblclick = () => { selectDeck(el.dataset.deck); const d = loadDecks().deckList.find((x) => x.id === el.dataset.deck); if (d && deckCount(d) === DECK_SIZE) { setMetaRerender(null); ctx.onPlay(d, mode); } };
    });
    box.querySelectorAll('[data-editdeck]').forEach((el) => (el.onclick = (e) => { e.stopPropagation(); setMetaRerender(null); selectDeck(el.dataset.editdeck); ctx.openCollection(el.dataset.editdeck); }));
    box.querySelectorAll('.hp-mode').forEach((el) => (el.onclick = () => { mode = el.dataset.mode; render(); }));
    box.querySelectorAll('[data-newslot]').forEach((el) => (el.onclick = () => { setMetaRerender(null); ctx.newDeck(mode); }));
    const pv = box.querySelector('#hpPrev'), nx = box.querySelector('#hpNext');
    if (pv) pv.onclick = () => { page--; render.moved = true; render(); };
    if (nx) nx.onclick = () => { page++; render.moved = true; render(); };
    wireTopbar(box, { back: 'hpBack', lang: 'hpLang', onGear: () => ctx.openSettings(render), onBack: () => { setMetaRerender(null); ctx.onBack(); } });
    box.querySelector('#hpCollection').onclick = () => { setMetaRerender(null); ctx.openCollection(null); };
    box.querySelector('#hpQuests').onclick = () => { setMetaRerender(null); ctx.openJournal(); };
    const df = box.querySelector('#hpDiff'); if (df) df.onclick = () => { ctx.setDiff(ctx.getDiff() === 'mvp' ? 'normal' : 'mvp'); render(); };
    box.querySelector('#hpPlay').onclick = () => { if (!sel || deckCount(sel) !== DECK_SIZE) return; setMetaRerender(null); ctx.onPlay(sel, mode); };
  }
}

// =====================================================================================
// Collection book (parchment, 4x2 pages) + My Decks / Deck Builder panel
// ctx: { onBack(), pickClass(cb), editDeckId? }
// =====================================================================================
export function mountCollectionBook(box, ctx) {
  ensureCss(); startCardTilt(); primeAudio();
  const st = { tab: null, page: 0, mana: 'all', q: '', craft: false, editId: ctx.editDeckId || null, msg: '', del: false };
  const PER = 8; // two rows of four on every screen, phones too
  setMetaRerender(() => { if (box.isConnected && box.querySelector('.hb-screen')) render(); });
  const onResize = () => { if (!box.isConnected || !box.querySelector('.hb-screen')) return window.removeEventListener('resize', onResize); fitCards(box); };
  window.addEventListener('resize', onResize);

  function editing() { return st.editId ? loadDecks().deckList.find((d) => d.id === st.editId) || null : null; }
  function tabs() { const d = editing(); return d ? [d.classId, 'neutral'] : [...CLASSES(), 'neutral']; }
  const tabName = (k) => (k === 'neutral' ? L('Neutral', 'ทั่วไป') : HEROES[k].className ? L(HEROES[k].className, HEROES[k].classNameTH || HEROES[k].className) : HEROES[k].name);
  const poolFor = (tab) => Object.keys(cards).filter((id) => { const c = cards[id]; if (!c || c.token || c.type === 'quest' || id.startsWith('tok_') || id.startsWith('sig_')) return false; return (c.cardClass || 'neutral') === tab; })
    .sort((a, b) => cards[a].cost - cards[b].cost || cards[a].name.localeCompare(cards[b].name));
  function filtered(tab) {
    const q = st.q.trim().toLowerCase();
    return poolFor(tab).filter((id) => { const c = cards[id];
      if (st.mana !== 'all' && (st.mana === '7' ? c.cost < 7 : c.cost !== +st.mana)) return false;
      if (q && !(`${c.name} ${String(c.text || '').replace(/<[^>]+>/g, '')} ${isTH() ? `${c.nameTH || ''} ${String(c.textTH || thCardText(c.text || '')).replace(/<[^>]+>/g, '')}` : ''}`.toLowerCase().includes(q))) return false;
      return true; });
  }
  function cardHTML(id, s) {
    const c = cards[id], r = getCardRarity(c), own = s.collection[id] || { normal: 0, golden: 0 }, n = own.normal + own.golden, isNew = s.newCards && s.newCards[id];
    const d = editing(), inDeck = d ? d.cards[id] || 0 : 0;
    const starter = !n && STARTER.has(id);
    return `<button type="button" class="hb-card${n || starter ? '' : ' missing'}${starter ? ' starter' : ''}${own.golden ? ' golden' : ''}${isNew ? ' new' : ''}${inDeck ? ' indeck' : ''}" data-card="${id}" aria-label="${esc(c.name)}">
      <span class="rfx" data-fit>${CM.cardHTML(c, {}, own.golden && !own.normal ? 'golden' : '')}</span>
      ${isNew ? `<span class="hb-new">${L('NEW!', 'ใหม่!')}</span>` : ''}${inDeck ? `<span class="hb-in">${inDeck}</span>` : ''}
      <span class="hb-own">${n ? `x${n}${own.golden ? ` <b>★${own.golden}</b>` : ''}` : starter ? L('Starter', 'การ์ดเริ่มต้น') : L('Not owned', 'ยังไม่มี')}</span></button>`;
  }
  function render() {
    const s = loadDecks(), T = tabs();
    if (!st.tab || !T.includes(st.tab)) st.tab = T[0];
    const B = bookPage(s);
    const newBy = {}; for (const id of Object.keys(s.newCards || {})) { const k = (cards[id] && (cards[id].cardClass || 'neutral')) || 'neutral'; newBy[k] = (newBy[k] || 0) + 1; }
    const d = editing();
    box.innerHTML = `<div class="hb-screen hs-wood meta-stage bg-collection${entering(box, '.hb-screen')}">${topbar({ title: d ? L('Deck Builder', 'จัดเด็ค') : L('My Collection', 'คลังการ์ดของฉัน'), icon: 'book', s, back: 'hbBack', lang: 'hbLang', show: ['gold', 'packs'] })}
      <section class="hb-book">
        <div class="hb-tabwrap"><button type="button" class="hb-tabgo l" aria-label="${L('Previous classes', 'คลาสก่อนหน้า')}">&#8249;</button><div class="hb-tabs">${T.map((k) => `<button type="button" class="hb-tab${k === st.tab ? ' on' : ''}" data-tab="${k}" title="${esc(tabName(k))}">${k === 'neutral' ? '' : `<img src="${portrait(k)}" alt="">`}<span>${esc(tabName(k))}</span>${newBy[k] ? `<i class="hb-tabnew">${newBy[k]}</i>` : ''}</button>`).join('')}</div><button type="button" class="hb-tabgo r" aria-label="${L('More classes', 'คลาสอื่น')}">&#8250;</button></div>
        <div class="hb-page"><button id="hbPrev" class="hs-arrow side" ${B.prevOk ? '' : 'disabled'} aria-label="${L('Previous page', 'หน้าก่อน')}">&#9664;</button>
          <div class="hb-cards${st.turn ? ` turn${st.turn < 0 ? ' back' : ''}` : ''}">${B.cards}</div>
          <button id="hbNext" class="hs-arrow side" ${B.nextOk ? '' : 'disabled'} aria-label="${L('Next page', 'หน้าถัดไป')}">&#9654;</button></div>
        <div class="hb-pageno">${B.pageno}</div>
        <div class="hb-filters"><div class="hb-mana">${['all', '0', '1', '2', '3', '4', '5', '6', '7'].map((v) => `<button type="button" class="hb-mgem${st.mana === v ? ' on' : ''}" data-mana="${v}">${v === 'all' ? L('ALL', 'ทั้งหมด') : v === '7' ? '7+' : v}</button>`).join('')}</div>
          <label class="hb-find">${ic('search')}<input id="hbSearch" class="hb-search" type="search" placeholder="${L('Search', 'ค้นหา')}" value="${esc(st.q)}"></label>
          <button id="hbCraft" class="hs-btn${st.craft ? ' on' : ''}">${ic('craft')} ${L('Crafting', 'คราฟต์')}</button><span class="hb-dust">${ic('dust')} <b>${s.dust || 0}</b> <small>Arcane Dust</small></span></div>
      </section>
      <aside class="hb-side">${d ? editPanel(d) : decksPanel(s)}</aside></div>`;
    st.turn = 0; fitCards(box); wire(B.ids); loadPage(B.ids);
  }
  // one page of the book; always PER slots so the grid keeps the same height on short pages
  function bookPage(s) {
    const T = tabs(), list = filtered(st.tab), pages = Math.max(1, Math.ceil(list.length / PER));
    st.page = Math.min(st.page, pages - 1);
    const ids = list.slice(st.page * PER, (st.page + 1) * PER), ti = T.indexOf(st.tab);
    const pad = Array.from({ length: PER - ids.length }, () => '<span class="hb-card hb-ph" aria-hidden="true"></span>').join('');
    return {
      ids, prevOk: st.page > 0 || ti > 0, nextOk: st.page < pages - 1 || ti < T.length - 1,
      cards: ids.map((id) => cardHTML(id, s)).join('') + pad + (ids.length ? '' : `<div class="hb-empty">${L('No cards match these filters.', 'ไม่มีการ์ดที่ตรงกับตัวกรอง')}</div>`),
      pageno: `${esc(tabName(st.tab))} · <span class="pn-w">${L('Page', 'หน้า')} </span>${st.page + 1} / ${pages}${st.craft ? ` · <b class="hb-craftlbl">${isTouch() ? L('Crafting: tap a card', 'โหมดคราฟต์: แตะการ์ด') : L('Crafting mode: click a card to craft or disenchant', 'โหมดคราฟต์: คลิกการ์ดเพื่อคราฟต์หรือย่อยเป็น Dust')}</b>` : editing() && isTouch() ? ` · <span class="hb-how">${L('Tap: add · Hold: read', 'แตะ = ใส่เด็ค · กดค้าง = อ่านการ์ด')}</span>` : ''}`
    };
  }
  // refresh only the cards / page number / arrows (the search box keeps focus and an in-progress Thai IME word)
  function refreshBook() {
    const s = loadDecks(), B = bookPage(s), q = (x) => box.querySelector(x);
    const C = q('.hb-cards'); C.innerHTML = B.cards; C.className = 'hb-cards'; if (st.turn) { void C.offsetWidth; C.className = `hb-cards turn${st.turn < 0 ? ' back' : ''}`; st.turn = 0; } q('.hb-pageno').innerHTML = B.pageno;
    q('#hbPrev').disabled = !B.prevOk; q('#hbNext').disabled = !B.nextOk;
    box.querySelectorAll('.hb-tab').forEach((e) => { const on = e.dataset.tab === st.tab; if (on !== e.classList.contains('on')) { e.classList.toggle('on', on); if (on) e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } });
    fitCards(box); wireCards(); loadPage(B.ids);
  }
  // A card whose picture has not arrived shows its back, and turns up as a whole card. The pages around this one load once the
  // reader stops on a page; pages flipped past stop loading, so fast flipping always leaves the connection to the page on screen.
  const srcOf = (id) => CM.cardSrc(cards[id]);
  let asked = [], idle = 0;
  function loadPage(ids) {
    const here = ids.map(srcOf); dropPending(asked.filter((u) => !here.includes(u))); asked = here; clearTimeout(idle);
    let late = 0;
    for (const id of ids) {
      const el = box.querySelector(`.hb-card[data-card="${id}"]`), im = el && el.querySelector('.c-art img'); if (!im || im.complete) { preloadImages([srcOf(id)], 0); continue; }
      late++; el.classList.add('late'); const back = Object.assign(new Image(), { src: asset('/assets/cardback_stair.webp'), className: 'hb-back', alt: '', decoding: 'sync' }); el.querySelector('.card').append(back); preloadImages([srcOf(id)], 0, true); im.decode().catch(() => {}).then(() => { back.remove(); el.classList.remove('late'); el.classList.add('came'); });
    }
    idle = setTimeout(() => { if (!box.isConnected || !box.querySelector('.hb-screen')) return; const near = around(); preloadImages(near, 0).then(() => { asked = [...here, ...near]; }); }, late ? 400 : 120);
  }
  // the next two pages, the one before, and the first page of the classes next door
  function around() {
    const T = tabs(), ti = T.indexOf(st.tab), list = filtered(st.tab), at = (k) => (k < 0 ? [] : list.slice(k * PER, (k + 1) * PER)), last = Math.ceil(list.length / PER) - 1, out = [...at(st.page + 1), ...at(st.page - 1)];
    if (!IS_IOS) out.push(...at(st.page + 2)); if (st.page >= last - 1 && T[ti + 1]) out.push(...filtered(T[ti + 1]).slice(0, PER));
    if (!st.page && ti > 0) { const p = filtered(T[ti - 1]); out.push(...p.slice(Math.floor((p.length - 1) / PER) * PER)); }
    return out.map(srcOf);
  }
  // paging runs across class tabs: past the last page of a class -> page 1 of the next class (and back)
  function turnPage(dir) {
    st.turn = dir; SFX.page && SFX.page();
    const T = tabs(), pages = Math.max(1, Math.ceil(filtered(st.tab).length / PER)), ti = T.indexOf(st.tab);
    if (dir > 0) { if (st.page < pages - 1) st.page++; else if (ti < T.length - 1) { st.tab = T[ti + 1]; st.page = 0; } }
    else if (st.page > 0) st.page--; else if (ti > 0) { st.tab = T[ti - 1]; st.page = Math.max(0, Math.ceil(filtered(st.tab).length / PER) - 1); }
    refreshBook();
  }
  function decksPanel(s) {
    const list = s.deckList;
    return `<div class="hb-sidehead">${L('My Decks', 'เด็คของฉัน')}</div><div class="hb-decks">
      ${list.map((d) => { const n = deckCount(d); return `<button type="button" class="hb-deckrow" data-edit="${d.id}" style="--cc:${classColor(d.classId)}"><img src="${portrait(d.classId)}" alt=""><span class="hb-dn"><em>${esc(d.name)}</em>${deckStyle(d) ? ` <i class="hb-starter ds-${deckStyle(d)}">${styleName(deckStyle(d))}</i>` : ''}</span><span class="hb-dc${n === DECK_SIZE ? '' : ' warn'}">${n}/${DECK_SIZE}</span></button>`; }).join('')}
      ${list.length < MAX_DECKS ? `<button type="button" id="hbNew" class="hb-newdeck">＋ ${L('New Deck', 'เด็คใหม่')}</button>` : ''}
      ${Array.from({ length: Math.max(0, 3 - list.length) }, () => '<div class="hb-slot"></div>').join('')}</div>
      <div class="hb-sidefoot"><span>${list.length}/${MAX_DECKS} ${L('Decks', 'เด็ค')}</span></div>`;
  }
  const MSG = () => ({ full: L('Deck is full (30/30)', 'เด็คเต็ม 30/30 แล้ว'), legendMax: L('Only 1 copy of a Legendary', 'Legendary ใส่ได้ 1 ใบ'), copyMax: L('Max 2 copies per card', 'ใส่ได้ 2 ใบต่อการ์ด'),
    class: L('That card is not for this class', 'การ์ดนี้ใช้กับคลาสนี้ไม่ได้'), mvpLocked: L('Overlord cards must drop from the Tower (0.01%) first', 'การ์ด Overlord ต้องดรอปจากหอคอย (0.01%) ก่อน'),
    importFail: L('Import failed: invalid code, wrong class or not 30 cards', 'Import ไม่สำเร็จ: โค้ดผิด คนละคลาส หรือไม่ครบ 30 ใบ'),
    filled: L('Auto-filled', 'เติมการ์ดให้ครบแล้ว'), starter: L('Starter Original loaded (30/30)', 'โหลดเด็คต้นฉบับแล้ว (30/30)') });
  // cards per Mana cost, 0 to 7+
  function curve(rows) {
    const n = Array(8).fill(0); rows.forEach(([id, q]) => { n[Math.min(7, cards[id].cost)] += q; }); const top = Math.max(1, ...n);
    return `<div class="hb-curve" role="img" aria-label="${L('Mana curve', 'กราฟมานา')}: ${n.join(', ')}">${n.map((v, i) => `<span><em>${v || ''}</em><i style="height:${Math.round((100 * v) / top)}%"></i><b>${i === 7 ? '7+' : i}</b></span>`).join('')}</div>`;
  }
  function editPanel(d) {
    const n = deckCount(d), rows = Object.entries(d.cards).filter(([id, q]) => q > 0 && cards[id]).sort((a, b) => cards[a[0]].cost - cards[b[0]].cost || cards[a[0]].name.localeCompare(cards[b[0]].name));
    return `<div class="hb-edithead" style="--cc:${classColor(d.classId)}"><img src="${portrait(d.classId)}" alt=""><input id="hbName" class="hb-nameinput" maxlength="28" value="${esc(d.name)}" aria-label="${L('Deck name', 'ชื่อเด็ค')}"></div>
      <div class="hb-count${n === DECK_SIZE ? ' ok' : ''}"><i style="width:${(100 * n) / DECK_SIZE}%"></i><span>${n}/${DECK_SIZE}</span></div>
      ${st.msg ? `<div class="hb-msg">${esc(MSG()[st.msg] || st.msg)}</div>` : ''}
      <div class="hb-list">${rows.map(([id, q]) => `<button type="button" class="hb-li" data-rm="${id}"><img class="hb-la" src="${srcOf(id)}" alt="" loading="lazy" decoding="async"><span class="hb-lc">${cards[id].cost}</span><span class="hb-ln">${esc(cards[id].name)}</span><span class="hb-lq">${q > 1 ? 'x' + q : ''}</span></button>`).join('') || `<div class="hb-hint">${L('Click cards in the book to add them.', 'คลิกการ์ดในสมุดเพื่อใส่ลงเด็ค')}</div>`}</div>
      ${curve(rows)}
      <div class="hb-editbtns"><button id="hbMore" class="hs-btn sm" aria-label="${L('More options', 'ตัวเลือกเพิ่ม')}" onclick="this.closest('.hb-side').classList.toggle('more')">&#8943;</button><button id="hbStarter" class="hs-btn sm starter"${isStarterDeck(d) ? ' disabled' : ''}>${st.ld ? L('Replace all cards?', 'แทนที่การ์ดทั้งหมด?') : L('Load Starter Original', 'โหลดเด็คต้นฉบับ')}</button><button id="hbAuto" class="hs-btn sm">${L('Auto-fill', 'เติมให้ครบ')}</button><button id="hbImport" class="hs-btn sm">${L('Import', 'นำเข้า')}</button><button id="hbExport" class="hs-btn sm">${L('Export', 'ส่งออก')}</button>
        <button id="hbDelete" class="hs-btn sm danger">${st.del ? L('Confirm delete?', 'ยืนยันลบ?') : L('Delete', 'ลบ')}</button><button id="hbDone" class="hs-btn done">${L('Done', 'เสร็จสิ้น')}</button></div>`;
  }
  const exportCode = (d) => 'RO1-' + btoa(unescape(encodeURIComponent(`${d.classId}|${Object.entries(d.cards).filter(([, q]) => q > 0).map(([id, q]) => `${id}:${q}`).join(',')}`))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); // safe inside a link or a chat
  function importCode(d, code) {
    try {
      const raw = decodeURIComponent(escape(atob(code.replace(/\s+/g, '').replace(/^RO1-/, '').replace(/-/g, '+').replace(/_/g, '/')))); const [k, rest] = raw.split('|'); if (k !== d.classId) return false;
      const test = { ...d, cards: {} };
      for (const part of rest.split(',')) { const [id, q] = part.split(':'); for (let i = 0; i < parseInt(q, 10); i++) if (tryAddCard(test, id)) return false; }
      if (deckCount(test) !== DECK_SIZE) return false; d.cards = test.cards; return true;
    } catch { return false; }
  }
  function wire(pageIds) {
    const $ = (q) => box.querySelector(q);
    box.querySelectorAll('[data-tab]').forEach((el) => (el.onclick = () => { st.turn = tabs().indexOf(el.dataset.tab) < tabs().indexOf(st.tab) ? -1 : 1; SFX.page && SFX.page(); st.tab = el.dataset.tab; st.page = 0; refreshBook(); }));
    box.querySelectorAll('[data-mana]').forEach((el) => (el.onclick = () => { st.mana = el.dataset.mana; st.page = 0; box.querySelectorAll('[data-mana]').forEach((e) => e.classList.toggle('on', e === el)); refreshBook(); }));
    $('#hbPrev').onclick = () => turnPage(-1); $('#hbNext').onclick = () => turnPage(1);
    const sb = $('#hbSearch'); sb.oninput = () => {
      st.q = sb.value; st.page = 0;
      if (st.q.trim() && !filtered(st.tab).length) { const k = tabs().find((t) => filtered(t).length); if (k) { st.tab = k; box.querySelectorAll('.hb-tab').forEach((e) => { const on = e.dataset.tab === k; e.classList.toggle('on', on); if (on) e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }); } } // the card is in another class: go there
      refreshBook();
    };
    { const on = box.querySelector('.hb-tab.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' }); } // tab strip scrolls to the open class
    { const row = box.querySelector('.hb-tabs'), wrap = row && row.parentElement; if (row) { const ends = () => { wrap.classList.toggle('more-l', row.scrollLeft > 6); wrap.classList.toggle('more-r', row.scrollLeft + row.clientWidth < row.scrollWidth - 6); }; // a mouse has no finger to slide the strip: arrows and the wheel do it
      row.addEventListener('scroll', ends, { passive: true }); row.addEventListener('wheel', (e) => { if (row.scrollWidth > row.clientWidth + 6 && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); row.scrollLeft += e.deltaY; } }, { passive: false });
      wrap.querySelectorAll('.hb-tabgo').forEach((b) => (b.onclick = () => row.scrollBy({ left: (b.classList.contains('r') ? 0.7 : -0.7) * row.clientWidth, behavior: 'smooth' }))); ends(); } }
    $('#hbCraft').onclick = () => { st.craft = !st.craft; render(); };
    wireCards(); wireRest();
  }
  function wireCards() {
    box.querySelectorAll('.hb-card:not(.hb-ph)').forEach((el) => {
      el.onmouseenter = () => { if (el.classList.contains('new')) { markSeen([el.dataset.card]); el.classList.remove('new'); const t = el.querySelector('.hb-new'); if (t) t.remove(); } };
      // hold a card to read it: the only way on an iPhone, which has no context menu for a page
      let held = 0, from = null; const drop = () => { clearTimeout(held); held = 0; };
      el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; from = [e.clientX, e.clientY]; drop(); held = setTimeout(() => { held = 0; el.dataset.held = '1'; openInspect(box, el.dataset.card, { onClose: render, held: true }); }, 420); });
      el.addEventListener('pointermove', (e) => { if (held && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 12) drop(); }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(t, drop);
      el.onclick = () => {
        if (el.dataset.held) { delete el.dataset.held; return; }
        const id = el.dataset.card, d = editing();
        if (st.craft || !d) return openInspect(box, id, { onClose: render });
        const r = tryAddCard(d, id); st.msg = r; if (!r) saveDeck(d); render();
      };
      el.oncontextmenu = (ev) => { ev.preventDefault(); if (el.dataset.held || held) return; openInspect(box, el.dataset.card, { onClose: render }); };
    });
  }
  function wireRest() {
    const $ = (q) => box.querySelector(q);
    if ($('#hbNew')) $('#hbNew').onclick = () => { setMetaRerender(null); ctx.pickClass((classId, how) => { const d = how !== 'scratch' ? createStarterDeck(classId, how) : createDeck(classId, L(`Custom ${HEROES[classId].name}`, `เด็ค ${HEROES[classId].name}`)); mountCollectionBook(box, { ...ctx, editDeckId: d && d.id }); }); };
    box.querySelectorAll('[data-edit]').forEach((el) => (el.onclick = () => { st.editId = el.dataset.edit; selectDeck(st.editId); st.msg = ''; st.del = false; st.ld = false; st.tab = null; render(); }));
    wireTopbar(box, { back: 'hbBack', lang: 'hbLang', onBack: () => { if (editing()) { $('#hbDone').click(); return; } setMetaRerender(null); ctx.onBack(); } });
    const d = editing(); if (!d) return;
    $('#hbName').onchange = () => { d.name = $('#hbName').value.trim() || d.name; saveDeck(d); };
    box.querySelectorAll('[data-rm]').forEach((el) => (el.onclick = () => { const id = el.dataset.rm; d.cards[id]--; if (!d.cards[id]) delete d.cards[id]; st.msg = ''; saveDeck(d); render(); }));
    $('#hbAuto').onclick = () => { autoFillDeck(d); saveDeck(d); st.msg = 'filled'; render(); };
    // Starter Original: asks once before replacing a deck that already has cards
    $('#hbStarter').onclick = () => { if (deckCount(d) && !st.ld) { st.ld = true; render(); return; } st.ld = false; loadStarterInto(d); saveDeck(d); st.msg = 'starter'; render(); };
    $('#hbExport').onclick = () => exportModal(L('Export deck', 'ส่งออกเด็ค'), exportCode(d), L('Anyone can paste this code into Import.', 'ส่งโค้ดนี้ให้เพื่อน แล้วกดนำเข้าเพื่อใช้เด็คเดียวกัน'));
    $('#hbImport').onclick = () => importModal(L('Import deck', 'นำเข้าเด็ค'), L('Replaces the cards of this deck. The code must be for the same class.', 'แทนที่การ์ดในเด็คนี้ โค้ดต้องเป็นคลาสเดียวกัน'), (code) => { if (!importCode(d, code)) return MSG().importFail; saveDeck(d); st.msg = ''; render(); return ''; });
    $('#hbDelete').onclick = () => { if (!st.del) { st.del = true; render(); return; } deleteDeck(d.id); st.editId = null; st.del = false; st.msg = ''; st.tab = null; render(); };
    $('#hbDone').onclick = () => { const nm = $('#hbName'); if (nm) { d.name = nm.value.trim() || d.name; } saveDeck(d); st.editId = null; st.msg = ''; st.del = false; st.tab = null; render(); };
  }
  render(); // after every helper above is initialised
}

const CSS = `
.hs-wood{position:fixed;inset:0;z-index:20;overflow-x:hidden;overflow-y:auto;padding:12px;display:grid;gap:12px;background:linear-gradient(180deg,#5a3a1c,#3a230e);box-shadow:inset 0 0 0 6px #2a1708,inset 0 0 0 9px #b8862c,inset 0 0 60px #000a;color:#f6e7c8;font-family:Georgia,'Times New Roman','Noto Sans Thai',serif}
.hs-wood .hs-btn{cursor:pointer;border:2px solid #c99d56;background:linear-gradient(180deg,#5a3d18,#2e1e08);color:#ffe7a8;border-radius:10px;padding:9px 16px;font:800 14px Georgia,'Noto Sans Thai',serif;box-shadow:0 3px 0 #1a0f04,0 4px 10px #0008}
.hs-wood .hs-btn:hover:not(:disabled){filter:brightness(1.18)}.hs-wood .hs-btn:disabled{opacity:.45;cursor:default}
.hs-wood .hs-btn.sm{padding:6px 10px;font-size:12.5px}.hs-wood .hs-btn.on{background:linear-gradient(180deg,#2d6fb5,#163a66);border-color:#9fd2ff;color:#fff}
.hs-wood .hs-btn.icon{position:relative;font-size:20px;padding:6px 12px}.hs-wood .hs-btn.danger{border-color:#e06a5a;color:#ffd0c8}.hs-wood .hs-btn.done{background:linear-gradient(180deg,#ffd76a,#c98a12);color:#2a1402;border-color:#fff1b0}
.hs-wood .hs-dot{position:absolute;top:-4px;right:-4px;width:12px;height:12px;border-radius:50%;background:#ff4a3a;border:2px solid #fff}
.hs-wood .hs-arrow{cursor:pointer;width:40px;height:40px;border-radius:50%;border:2px solid #c99d56;background:radial-gradient(circle at 40% 35%,#6a4a1e,#2a1a08);color:#ffe7a8;font-size:16px;box-shadow:0 3px 8px #000a}
.hs-wood .hs-arrow:disabled{opacity:.3;cursor:default}
.hs-wood .hs-titlebar{display:flex;justify-content:space-between;align-items:center;gap:8px}
.hs-wood .hs-titlebar h2{margin:0;color:#ffe7a8;font:900 26px Georgia,'Noto Sans Thai',serif;text-shadow:0 2px 0 #3a0610,0 0 14px #ffb54a55}
.hs-wood .hs-gold{font:900 16px system-ui,'Noto Sans Thai',sans-serif;color:#ffe699;text-shadow:0 1px 2px #000}
/* ---- Choose Your Deck ---- */
.hp-screen{grid-template-columns:minmax(0,1.35fr) minmax(0,1fr)}
.hs-wood .hp-left{border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:10px;background:radial-gradient(ellipse at 50% 35%,#7a1424,#4a0a14 60%,#22040a);border:3px solid #b8862c;box-shadow:inset 0 0 50px #000b}
.hs-wood .hp-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;flex:1}
.hs-wood .hp-deck{all:unset;box-sizing:border-box;position:relative;cursor:pointer;min-height:118px;border-radius:10px 10px 4px 4px;background:linear-gradient(180deg,var(--cc),#1a0508);border:2px solid #d6a33c;box-shadow:0 4px 10px #000a;display:flex;flex-direction:column;align-items:center;overflow:visible;transition:transform .15s}
.hs-wood .hp-deck.empty{cursor:default;background:#00000033;border:2px dashed #b8862c55;box-shadow:none}
.hs-wood .hp-deck:not(.empty):hover{transform:translateY(-3px)}
.hs-wood .hp-deck .hp-banner{width:100%;flex:1 1 auto;min-height:62px;overflow:hidden;border-radius:8px 8px 0 0;clip-path:polygon(0 0,100% 0,100% 94%,50% 100%,0 94%)}
.hs-wood .hp-deck .hp-banner img{width:100%;height:100%;object-fit:cover;object-position:center 24%}
.hs-wood .hp-deck .hp-dname{flex:none}
.hs-wood .hp-deck .hp-dname{margin:6px 8px 20px;text-align:center;font:800 13px/1.15 Georgia,'Noto Sans Thai',serif;color:#fff;text-shadow:0 1px 2px #000;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.hs-wood .hp-deck .hp-medal{position:absolute;bottom:-12px;left:50%;transform:translateX(-50%);width:30px;height:30px;border-radius:50%;overflow:hidden;border:2px solid #e8b94a;background:#1a0408;box-shadow:0 2px 6px #000}
.hs-wood .hp-deck .hp-medal img{width:100%;height:100%;object-fit:cover}
.hs-wood .hp-deck .hp-count{position:absolute;top:4px;right:6px;font:800 10.5px system-ui,'Noto Sans Thai',sans-serif;color:#fff;background:#000a;border-radius:6px;padding:1px 5px}
.hs-wood .hp-deck .hp-warn{position:absolute;top:-8px;left:-8px;width:22px;height:22px;border-radius:50%;background:#e0a020;color:#2a1402;font:900 14px/22px system-ui;text-align:center;border:2px solid #fff3c4}
.hs-wood .hp-deck.sel{border-color:#9fe6ff;box-shadow:0 0 0 2px #1a5a8a,0 0 22px 6px #5cc8ffcc}
.hs-wood .hp-pager{display:flex;justify-content:center;align-items:center;gap:12px;min-height:40px;font:700 13px system-ui,'Noto Sans Thai',sans-serif}
.hs-wood .hp-leftfoot{display:flex;justify-content:space-between;gap:10px}
.hs-wood .hp-right{border-radius:14px;padding:14px;display:flex;flex-direction:column;align-items:center;gap:10px;background:linear-gradient(180deg,#4a2e12,#2a1808);border:3px solid #b8862c;box-shadow:inset 0 0 40px #000a}
.hs-wood .hp-modes{display:flex;gap:6px;background:#00000055;border-radius:12px;padding:4px}
.hs-wood .hp-mode{cursor:pointer;border:none;border-radius:9px;padding:8px 14px;background:transparent;color:#e7d3a8;font:800 13px Georgia,'Noto Sans Thai',serif}
.hs-wood .hp-mode.on{background:linear-gradient(180deg,#2d6fb5,#163a66);color:#fff;box-shadow:0 0 12px #5cc8ff88}
.hs-wood .hp-hero{position:relative;margin-top:6px}
.hs-wood .hp-arch{display:block;width:210px;height:262px;border-radius:105px 105px 14px 14px;overflow:hidden;padding:7px;background:linear-gradient(180deg,#fff1b0,#d6a33c 30%,#8a5a14 62%,#f5d27a);box-shadow:0 0 0 2px #2a1708,0 12px 26px #000c}
.hs-wood .hp-arch img{width:100%;height:100%;object-fit:cover;object-position:center 32%;border-radius:98px 98px 9px 9px;display:block}
.hs-wood .hp-hero.golden .hp-arch{background:linear-gradient(115deg,transparent 0 46%,rgba(255,250,224,.95) 48%,rgba(255,231,150,.45) 49%,transparent 50.5%) -160% 0/260% 100% no-repeat,linear-gradient(180deg,#fff3b8 0%,#f7d56b 10%,#c88f22 30%,#6b4208 52%,#4a2c04 62%,#c88f22 78%,#f7d56b 92%,#a8721a 100%);box-shadow:0 0 0 2px #2a1708,inset 0 0 0 1.5px #fff3b8,0 0 24px 6px rgba(200,143,34,.6),0 12px 26px #000c;animation:hsGoldSweep 7.5s cubic-bezier(.5,0,.4,1) infinite}
@keyframes hsGoldSweep{0%,72%{background-position:-160% 0,0 0}100%{background-position:260% 0,0 0}}
@media (prefers-reduced-motion:reduce){.hs-wood .hp-hero.golden .hp-arch{animation:none}}
@keyframes hsAura{from{transform:rotate(0)}to{transform:rotate(360deg)}}
.hs-wood .hp-pw{position:absolute;right:-26px;bottom:34px;width:60px;height:60px;border-radius:50%;overflow:hidden;border:3px solid #e8b94a;box-shadow:0 0 0 2px #2a1708,0 4px 10px #000c;background:#1a0408}
.hs-wood .hp-pw img{width:100%;height:100%;object-fit:cover}
.hs-wood .hp-deckname{font:900 20px Georgia,'Noto Sans Thai',serif;color:#fff;text-shadow:0 2px 2px #000;text-align:center}
.hs-wood .hp-sub{font:700 13px system-ui,'Noto Sans Thai',sans-serif;color:#ffd79a}
.hs-wood .hp-tower{width:min(300px,100%);padding:8px 10px;border-radius:10px;background:#00000055;border:1.5px solid #b8862c88;font:700 13px system-ui,'Noto Sans Thai',sans-serif}
.hs-wood .hp-tw-row{display:flex;justify-content:space-between;color:#ffe7a8}
.hs-wood .hp-tw-bar{height:7px;margin:5px 0 7px;border-radius:9px;background:#0008;overflow:hidden}.hs-wood .hp-tw-bar i{display:block;height:100%;background:linear-gradient(90deg,#c98a12,#ffd76a)}
.hs-wood .hp-tw-next{display:flex;gap:8px;align-items:center}.hs-wood .hp-tw-next img{width:40px;height:40px;border-radius:50%;object-fit:cover;border:2px solid #d6a33c}
.hs-wood .hp-tw-next small{display:block;color:#e0c9a8;font-weight:600}.hs-wood .hp-tw-next b{color:#fff}
.hs-wood .hp-note{font:600 12px system-ui,'Noto Sans Thai',sans-serif;color:#ffcf8a;text-align:center;max-width:260px}
.hs-wood .hp-play{cursor:pointer;margin-top:auto;width:150px;height:150px;border-radius:50%;border:5px solid #d6a33c;background:radial-gradient(circle at 40% 30%,#bff0ff,#2a9ce0 42%,#0b4a8a 78%);color:#fff;font:900 34px Georgia,'Noto Sans Thai',serif;text-shadow:0 2px 4px #003;box-shadow:0 0 0 3px #2a1708,0 0 30px 10px #49bfff99,0 10px 20px #000c;animation:hpGlow 2s ease-in-out infinite}
.hs-wood .hp-play:disabled{cursor:default;filter:grayscale(.8) brightness(.7);animation:none}
@keyframes hpGlow{0%,100%{box-shadow:0 0 0 3px #2a1708,0 0 24px 6px #49bfff88,0 10px 20px #000c}50%{box-shadow:0 0 0 3px #2a1708,0 0 40px 14px #7ad4ffcc,0 10px 20px #000c}}
.hs-wood .hp-diff{cursor:pointer;border:2px solid #c99d56;border-radius:999px;padding:7px 16px;background:linear-gradient(180deg,#3a5a2a,#1e3414);color:#e8ffd8;font:800 14px Georgia,'Noto Sans Thai',serif;box-shadow:0 3px 8px #000a}
.hs-wood .hp-diff.hard{background:linear-gradient(180deg,#8a2a1a,#4a0f08);color:#ffe0d0;border-color:#ff9a6a}
.hs-wood .hp-diff:hover{filter:brightness(1.15)}
.hs-wood .hp-rightfoot{width:100%;display:flex;justify-content:space-between;align-items:center}
/* ---- Collection book ---- */
.hb-screen{grid-template-columns:minmax(0,1fr) 300px}
.hs-wood .hb-book{min-width:0;border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:8px;background:linear-gradient(180deg,#f6ead0,#e8d5ab);color:#3a2410;border:3px solid #8a5a24;box-shadow:inset 0 0 40px #b08a5288,0 6px 16px #000a}
.hs-wood .hb-tabs{display:flex;flex-wrap:wrap;justify-content:center;gap:5px;padding:2px 0 4px;overflow:visible}
.hs-wood .hb-tab{position:relative;flex:none;white-space:nowrap;cursor:pointer;display:flex;align-items:center;gap:5px;padding:5px 9px 5px 5px;border-radius:9px 9px 3px 3px;border:2px solid #b08a52;background:linear-gradient(180deg,#e0c890,#c9a866);color:#3a2410;font:800 12px Georgia,'Noto Sans Thai',serif}
.hs-wood .hb-tab img{width:24px;height:24px;border-radius:50%;object-fit:cover;border:1.5px solid #8a5a24}
.hs-wood .hb-tab.on{background:linear-gradient(180deg,#fff6dc,#f0dcaa);border-color:#8a5a24;box-shadow:0 0 10px #ffcf5a}
.hs-wood .hb-tabnew{position:absolute;top:-6px;right:-6px;min-width:18px;height:18px;border-radius:9px;background:#2a9ce0;color:#fff;font:900 10px/18px system-ui;text-align:center;border:1.5px solid #fff;font-style:normal}
.hs-wood .hb-page{display:grid;grid-template-columns:40px minmax(0,1fr) 40px;align-items:center;gap:6px}
.hs-wood .hb-cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:30px 14px;padding-bottom:22px;align-content:start}
.hs-wood .hb-empty{grid-column:1/-1;text-align:center;font-style:italic;padding:40px}
.hs-wood .hb-card{all:unset;box-sizing:border-box;cursor:pointer;position:relative;aspect-ratio:138/194;width:min(100%,calc((100vh - 300px) / 2 * .69));justify-self:center;border-radius:10px;background:linear-gradient(165deg,#5a4329,#322214 52%,#1c120a);border:3px solid #c69f59;box-shadow:0 4px 10px #0008;color:#f7efe0;display:flex;flex-direction:column;align-items:center;transition:transform .15s,box-shadow .15s;overflow:visible}
.hs-wood .hb-card:hover{transform:translateY(-4px) scale(1.04);z-index:2}
.hs-wood .hb-card .hb-art{width:84%;aspect-ratio:1.1;margin-top:8%;border-radius:50% 50% 40% 40%;overflow:hidden;border:2px solid #d6b06a}
.hs-wood .hb-card .hb-art img{width:100%;height:100%;object-fit:cover}
.hs-wood .hb-card .hb-cost{position:absolute;left:-7px;top:-7px;width:28px;height:28px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#7ac0ff,#1a5ab0);border:2px solid #dff3ff;color:#fff;font:900 15px/24px Georgia,'Noto Sans Thai',serif;text-align:center;text-shadow:0 1px 2px #000}
.hs-wood .hb-card .hb-name{margin-top:-6px;z-index:1;width:94%;text-align:center;font:800 11px/1.2 Georgia,'Noto Sans Thai',serif;color:#3a2410;background:linear-gradient(180deg,#fff1c8,#e0c07a);border-radius:4px;padding:2px 2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hs-wood .hb-card .hb-gem{width:9px;height:9px;transform:rotate(45deg);border:1.5px solid #fff;margin:2px 0}
.hs-wood .hb-card .hb-text{flex:1;width:90%;overflow:hidden;text-align:center;font:500 9.5px/1.25 system-ui,'Noto Sans Thai',sans-serif;color:#efe2c6}
.hs-wood .hb-card .hb-atk,.hs-wood .hb-card .hb-hp{position:absolute;bottom:-7px;width:24px;height:24px;border-radius:50%;font:900 13px/22px Georgia,'Noto Sans Thai',serif;text-align:center;border:2px solid #fff3;color:#fff;text-shadow:0 1px 2px #000}
.hs-wood .hb-card .hb-atk{left:-6px;background:radial-gradient(#f2c230,#9a6a08)}.hs-wood .hb-card .hb-hp{right:-6px;background:radial-gradient(#e2483a,#801810)}
.hs-wood .hb-card .hb-own{position:absolute;bottom:-24px;left:50%;transform:translateX(-50%);white-space:nowrap;font:800 11px system-ui,'Noto Sans Thai',sans-serif;color:#3a2410;background:#f0dca8;border:1.5px solid #b08a52;border-radius:8px;padding:0 6px}
.hs-wood .hb-card .hb-own b{color:#a06a00}
.hs-wood .hb-card.starter .hb-own{background:#d9ecff;border-color:#6aa8e0;color:#163a66}
.hs-wood .hb-card.missing{filter:grayscale(.85) brightness(.85);opacity:.72}
.hs-wood .hb-card.golden{border-color:#ffd24a;box-shadow:0 0 0 2px #fff0a8,0 0 14px 3px #ffc93caa}
.hs-wood .hb-card.new{box-shadow:0 0 0 2px #9fe6ff,0 0 18px 6px #49bfffcc}
.hs-wood .hb-card .hb-new{position:absolute;top:6px;right:-8px;background:#2a9ce0;color:#fff;font:900 10px system-ui;padding:2px 6px;border-radius:6px;border:1.5px solid #fff;transform:rotate(8deg)}
.hs-wood .hb-card .hb-in{position:absolute;top:-8px;right:-8px;width:22px;height:22px;border-radius:50%;background:#2f8045;color:#fff;font:900 12px/20px system-ui;text-align:center;border:2px solid #fff}
.hs-wood .hb-pageno{text-align:center;font:700 12px system-ui,'Noto Sans Thai',sans-serif;color:#6a4a20;margin-top:14px}
.hs-wood .hb-craftlbl{color:#1a5ab0}
.hs-wood .hb-filters{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding-top:6px;border-top:2px solid #c9a86655}
.hs-wood .hb-mana{display:flex;flex-wrap:wrap;gap:4px}
.hs-wood .hb-mgem{cursor:pointer;min-width:32px;height:32px;padding:0 6px;border-radius:16px;border:2px solid #dff3ff;background:radial-gradient(circle at 35% 30%,#7ac0ff,#1a5ab0);color:#fff;font:900 13px Georgia,'Noto Sans Thai',serif;text-shadow:0 1px 2px #000}
.hs-wood .hb-mgem.on{box-shadow:0 0 0 2px #2a1708,0 0 12px 3px #ffcf5a;background:radial-gradient(circle at 35% 30%,#ffe58a,#c98a12)}
.hs-wood .hb-search{flex:1;min-width:110px;padding:7px 10px;border-radius:16px;border:2px solid #b08a52;background:#fffaf0;color:#3a2410;font:600 13px system-ui,'Noto Sans Thai',sans-serif}
.hs-wood .hb-dust{margin-left:auto;font:900 15px system-ui,'Noto Sans Thai',sans-serif;color:#5a2ab0}.hs-wood .hb-dust small{font-size:10px;color:#6a4a20}
.hs-wood .hb-side{display:flex;flex-direction:column;gap:8px;padding:10px;border-radius:12px;background:linear-gradient(180deg,#4a2e12,#2a1808);border:3px solid #b8862c;box-shadow:inset 0 0 30px #000a;min-height:0}
.hs-wood .hb-sidehead{font:900 20px Georgia,'Noto Sans Thai',serif;color:#ffe7a8;text-align:center;padding:4px;border-bottom:2px solid #b8862c55}
.hs-wood .hb-decks{display:flex;flex-direction:column;gap:6px;overflow:auto;flex:1}
.hs-wood .hb-deckrow{all:unset;box-sizing:border-box;cursor:pointer;position:relative;height:52px;border-radius:8px;overflow:hidden;border:2px solid #d6a33c;background:var(--cc);display:flex;align-items:center}
.hs-wood .hb-deckrow img{position:absolute;right:0;top:0;width:60%;height:100%;object-fit:cover;object-position:center 24%;-webkit-mask-image:linear-gradient(90deg,transparent,#000 40%);mask-image:linear-gradient(90deg,transparent,#000 40%)}
.hs-wood .hb-deckrow .hb-dn{position:relative;z-index:1;padding-left:10px;font:800 14px Georgia,'Noto Sans Thai',serif;color:#fff;text-shadow:0 1px 3px #000;max-width:70%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.hs-wood .hb-deckrow .hb-dc{position:absolute;right:6px;bottom:4px;z-index:1;font:800 10.5px system-ui;background:#000a;color:#fff;border-radius:6px;padding:0 5px}.hs-wood .hb-dc.warn{color:#ffcf6a}
.hs-wood .hb-deckrow:hover{filter:brightness(1.15)}
.hs-wood .hb-newdeck{all:unset;box-sizing:border-box;cursor:pointer;height:52px;border-radius:8px;border:2px dashed #ffd76a;color:#ffe7a8;font:900 15px Georgia,'Noto Sans Thai',serif;display:flex;align-items:center;justify-content:center;background:#00000033}
.hs-wood .hb-newdeck:hover{background:#ffd76a22}
.hs-wood .hb-slot{height:52px;border-radius:8px;border:2px dashed #b8862c44}
.hs-wood .hb-sidefoot{display:flex;justify-content:space-between;align-items:center;gap:6px;font:700 13px system-ui,'Noto Sans Thai',sans-serif;flex-wrap:wrap}
.hs-wood .hb-edithead{position:relative;height:64px;border-radius:8px;overflow:hidden;border:2px solid #d6a33c;background:var(--cc);display:flex;align-items:flex-end;padding:6px}
.hs-wood .hb-edithead img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 24%;opacity:.55}
.hs-wood .hb-nameinput{position:relative;width:100%;padding:5px 8px;border-radius:6px;border:1.5px solid #ffe7a8;background:#000a;color:#fff;font:800 14px Georgia,'Noto Sans Thai',serif}
.hs-wood .hb-count{position:relative;height:20px;border-radius:10px;background:#00000066;overflow:hidden}
.hs-wood .hb-count i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,#c98a12,#ffd76a)}.hs-wood .hb-count.ok i{background:linear-gradient(90deg,#2f8045,#7bd88a)}
.hs-wood .hb-count span{position:relative;display:block;text-align:center;font:900 12px/20px system-ui;color:#fff;text-shadow:0 1px 2px #000}
.hs-wood .hb-msg{font:700 12px system-ui,'Noto Sans Thai',sans-serif;color:#ffcf8a;text-align:center}
.hs-wood .hb-list{display:flex;flex-direction:column;gap:3px;overflow:auto;flex:1;min-height:120px}
.hs-wood .hb-li{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:6px;padding:4px 6px;border-radius:6px;background:linear-gradient(90deg,#2a1a0c,#4a3218);border:1px solid #b8862c66;font:700 12.5px system-ui,'Noto Sans Thai',sans-serif}
.hs-wood .hb-li:hover{border-color:#ff8a7a}
.hs-wood .hb-lc{width:22px;height:22px;border-radius:50%;background:radial-gradient(#7ac0ff,#1a5ab0);text-align:center;line-height:22px;font-weight:900;color:#fff}
.hs-wood .hb-ln{flex:1;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.hs-wood .hb-lq{color:#ffd76a}
.hs-wood .hb-hint{font:italic 600 12px system-ui;color:#e0c9a8;text-align:center;padding:10px}
.hs-wood .hb-code{width:100%;box-sizing:border-box;background:#0b0f1a;color:#cbd5e1;border-radius:6px;font:12px 'Noto Sans Thai',monospace}
.hs-wood .hb-editbtns{display:flex;flex-wrap:wrap;gap:5px;justify-content:center}
.dz .hb-screen>.modal{z-index:80}
.hs-wood .hb-card{background:none!important;border:none!important;box-shadow:none!important;border-radius:14px;display:block!important;overflow:visible}
.hs-wood .hb-card .rfx{position:absolute;left:0;top:0}
.hs-wood .hb-card.golden .rfx{filter:drop-shadow(0 0 10px rgba(255,205,70,.8))}
.hs-wood .hb-card.new .rfx{filter:drop-shadow(0 0 10px rgba(73,191,255,.95))}
.hs-wood .hb-card.missing{filter:grayscale(.9) brightness(.82);opacity:.7}
.hs-wood .hb-card .hb-own{bottom:-22px;z-index:3}.hs-wood .hb-card .hb-new,.hs-wood .hb-card .hb-in{z-index:3}
.hs-wood .hb-card.hb-ph{visibility:hidden;pointer-events:none}
.hs-wood .hb-cards{position:relative;row-gap:46px!important;padding-bottom:26px}
.hs-wood .hb-cards .hb-empty{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}
.hs-wood .hb-page{grid-template-columns:44px minmax(0,1fr) 44px;column-gap:22px}
@media (max-width:900px){
  .hs-wood{position:fixed;padding:8px;gap:8px}
  .hs-wood.hp-screen,.hs-wood.hb-screen{grid-template-columns:minmax(0,1fr);align-content:start}
  .hs-wood .hp-grid{gap:8px}.hs-wood .hp-deck{min-height:100px}.hs-wood .hp-deck .hp-banner{height:48px}.hs-wood .hp-deck .hp-dname{font-size:11.5px;margin:4px 4px 18px}
  .hs-wood .hp-arch{width:160px;height:200px;border-radius:80px 80px 12px 12px}.hs-wood .hp-arch img{border-radius:74px 74px 8px 8px}
  .hs-wood .hp-play{width:120px;height:120px;font-size:28px;margin-top:6px}
  .hs-wood .hb-cards{grid-template-columns:repeat(2,minmax(0,1fr));min-height:0;gap:30px 14px}.hs-wood .hb-card{width:100%}
  .hs-wood .hb-page{grid-template-columns:32px minmax(0,1fr) 32px;column-gap:14px}.hs-wood .hs-arrow.side{width:32px;height:32px}
  .hs-wood .hb-side{max-height:none;min-height:auto}
  .hs-wood .hb-side .hb-decks{flex:none;overflow:visible}
}
/* phones in landscape: keep the deck sidebar beside the book (it used to collapse under the book and cover "+ New Deck") */
@media (max-width:900px) and (min-width:600px){
  .hs-wood.hb-screen{grid-template-columns:minmax(0,1fr) 196px;align-items:start}
  .hs-wood .hb-cards{grid-template-columns:repeat(4,minmax(0,1fr));gap:24px 8px}
  .hs-wood .hb-side{position:sticky;top:0;max-height:calc(100dvh - 16px);min-height:0;padding:7px;gap:6px}
  .hs-wood .hb-side .hb-decks{flex:1;min-height:0;overflow:auto}
  .hs-wood .hb-sidehead{font-size:15px;padding:2px}
  .hs-wood .hb-deckrow,.hs-wood .hb-newdeck,.hs-wood .hb-slot{height:40px;flex:none}
  .hs-wood .hb-newdeck{font-size:13px}
  .hs-wood .hb-sidefoot{font-size:11px}
}
/* Choose Your Deck: class medal and the "!" badge sit inside the deck card */
.hs-wood .hp-deck .hp-medal{bottom:5px;width:28px;height:28px}
.hs-wood .hp-deck .hp-dname{margin-bottom:38px!important}
.hs-wood .hp-deck .hp-warn{top:4px;left:4px;width:22px;height:22px;box-shadow:0 1px 4px #000a}
.hs-wood .hs-btn.sm,#hpLang{min-height:44px;padding:0 14px}
.hs-wood .hp-pw{right:2px!important}
@media (pointer:coarse){.hs-wood .hs-btn{min-height:44px}.hs-wood .hb-li{min-height:44px}.hs-wood .hb-nameinput{min-height:44px;box-sizing:border-box}.hs-wood .hb-edithead{height:auto;min-height:64px}.hs-wood .hp-mode,.hs-wood .hp-diff{min-height:44px}}
.hs-wood .hb-tabs{min-width:0;max-width:100%}
/* phones in landscape: Choose Your Deck keeps the hero + Play beside the deck grid (no scrolling to find Play) */
@media (max-width:900px) and (min-width:600px),(max-height:520px) and (min-width:600px){
  .hs-wood.hp-screen{grid-template-columns:minmax(0,1fr) 216px;align-items:start}
  .hs-wood .hp-left{padding:8px;gap:6px}
  .hs-wood .hs-titlebar h2{font-size:20px}
  .hs-wood .hp-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
  .hs-wood .hp-deck{min-height:92px}
  .hs-wood .hp-right{position:sticky;top:0;max-height:calc(100dvh - 16px);overflow-y:auto;padding:8px;gap:6px;scrollbar-width:none}
  .hs-wood .hp-modes{width:100%;box-sizing:border-box}.hs-wood .hp-mode{flex:1;min-height:44px;padding:4px 6px;font-size:12px}
  .hs-wood .hp-hero{margin-top:0}
  .hs-wood .hp-arch{width:84px;height:104px;border-radius:42px 42px 8px 8px;padding:4px}.hs-wood .hp-arch img{border-radius:38px 38px 6px 6px}
  .hs-wood .hp-pw{width:40px;height:40px;bottom:4px;right:-8px!important}
  .hs-wood .hp-deckname{font-size:14px}.hs-wood .hp-sub{font-size:11px}
  .hs-wood .hp-note{font-size:11px}
  .hs-wood .hp-diff{min-height:44px}
  .hs-wood .hp-play{width:88px;height:88px;font-size:24px;margin-top:2px;flex:none}
  .hs-wood .hp-rightfoot{width:100%;display:flex;justify-content:space-between;align-items:center;gap:6px}
}
@media (max-width:900px){
  .hs-wood .hb-page{grid-template-columns:44px minmax(0,1fr) 44px!important;column-gap:8px!important}.hs-wood .hs-arrow.side{width:44px!important;height:44px!important}
  .hs-wood .hs-arrow{min-width:44px;min-height:44px}
}
/* === touch usability: one scrollable row of class tabs, >= 44px tap targets, non-overlapping badges === */
.hs-wood .hb-tabs{flex-wrap:nowrap;justify-content:flex-start;overflow-x:auto;overflow-y:visible;scrollbar-width:none;-webkit-overflow-scrolling:touch;scroll-snap-type:x proximity;padding:8px 4px 6px;
  -webkit-mask-image:linear-gradient(90deg,transparent 0,#000 14px,#000 calc(100% - 14px),transparent 100%);mask-image:linear-gradient(90deg,transparent 0,#000 14px,#000 calc(100% - 14px),transparent 100%)}
.hs-wood .hb-tabs::-webkit-scrollbar{display:none}
.hs-wood .hb-tab{min-height:44px;padding:5px 12px 5px 6px;scroll-snap-align:center}
.hs-wood .hb-tab img{width:30px;height:30px}
.hs-wood .hb-tabnew{top:-7px;right:-5px}
/* filter bar: mana pills on their own scrollable row, then Search + Crafting + Arcane Dust */
.hs-wood .hb-filters{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:8px}
.hs-wood .hb-mana{grid-column:1/-1;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;padding:2px}
.hs-wood .hb-mana::-webkit-scrollbar{display:none}
.hs-wood .hb-mgem{flex:none;min-width:44px;height:44px;border-radius:22px;font-size:15px}
.hs-wood .hb-search{min-width:0;height:44px;box-sizing:border-box;font-size:15px;padding:0 14px;border-radius:22px}
.hs-wood #hbCraft{min-height:44px}
.hs-wood .hb-dust{margin-left:0;white-space:nowrap}
/* deck-edit count badge: top-left under the mana gem, never on NEW! / the element icon at the top-right */
.hs-wood .hb-card .hb-in{top:32px;right:auto;left:-9px;width:auto;min-width:24px;height:24px;padding:0 5px;box-sizing:border-box;border-radius:12px;font:900 12px/20px system-ui;box-shadow:0 2px 6px #0009}
@media (max-width:900px){.hs-wood .hb-filters{grid-template-columns:minmax(0,1fr) auto}.hs-wood .hb-dust{grid-column:1/-1;justify-self:end;font-size:13px}}

/* === Choose Your Deck — Hearthstone wooden book: 3x3 horizontal deck banners | hero, Play ================= */
.hs-wood .hp-grid{grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:auto;align-content:start;flex:none;gap:36px 18px;padding:6px 4px 0}
.hs-wood .hp-deck{display:block;min-height:0;aspect-ratio:1.9/1;border-radius:10px;border:3px solid #d6a33c;background:#2a0a10;box-shadow:0 5px 12px #000b,inset 0 0 0 1px #fff3}
.hs-wood .hp-deck .hp-banner{position:absolute;left:0;right:0;top:0;bottom:30px;min-height:0;height:auto;border-radius:7px 7px 0 0;clip-path:none}
.hs-wood .hp-deck .hp-banner img{object-position:center 24%}
.hs-wood .hp-deck .hp-dname{position:absolute;left:0;right:0;bottom:0;height:30px;margin:0!important;padding:0 10px 6px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;
  background:linear-gradient(180deg,#6a1626,#2c0509);border-top:2px solid #d6a33c;border-radius:0 0 7px 7px;font:800 13px/1 Georgia,'Noto Sans Thai',serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;-webkit-line-clamp:unset}
.hs-wood .hp-deck .hp-medal{bottom:-27px;top:auto;left:50%;transform:translateX(-50%);width:32px;height:32px;border:2.5px solid #e8b94a;z-index:2}
.hs-wood .hp-deck .hp-count{top:5px;right:6px}
.hs-wood .hp-deck.sel{border-color:#9fe6ff}
.hs-wood .hp-deck.empty{cursor:default;border:3px solid #3a2410;background:radial-gradient(ellipse at 50% 40%,#4a0c18,#24040a 70%);box-shadow:inset 0 6px 16px #000d,inset 0 0 0 2px #00000080,0 1px 0 #b8862c55}
.hs-wood .hp-deck.empty .hp-slotin{position:absolute;inset:8px;border-radius:6px;box-shadow:inset 0 2px 8px #000b;border:1px solid #ffffff10}
.hs-wood .hp-leftfoot{position:relative;justify-content:center;margin-top:auto}
.hs-wood .hp-leftfoot #hpQuests{position:absolute;right:0;top:0}
.hs-wood .hp-right{gap:8px}
.hs-wood .hp-rightfoot{margin-top:2px}
.hs-wood .hp-play{margin-top:auto;flex:none}
@media (min-width:901px) and (min-height:521px){
  .hs-wood.hp-screen{grid-template-rows:minmax(0,1fr);overflow:hidden}
  .hs-wood .hp-left,.hs-wood .hp-right{min-height:0;overflow-y:auto;scrollbar-width:none}
  .hs-wood .hp-arch{height:min(262px,36vh);width:calc(min(262px,36vh) * .8)}
  .hs-wood .hp-play{width:min(150px,18vh);height:min(150px,18vh);font-size:min(34px,4.2vh)}
}
@media (max-width:900px),(max-height:520px){
  .hs-wood .hp-grid{gap:28px 8px}
  .hs-wood .hp-deck{aspect-ratio:2.4/1}
  .hs-wood .hp-deck .hp-banner{bottom:24px}
  .hs-wood .hp-deck .hp-dname{height:24px;font-size:11px;padding:0 6px 4px}
  .hs-wood .hp-deck .hp-medal{width:26px;height:26px;bottom:-22px}
  .hs-wood .hp-deck .hp-count{font-size:9.5px}
}

.hs-wood .hp-mid{display:flex;flex-direction:column;align-items:center;gap:8px;min-height:0;width:100%}
.hs-wood .hp-deck .hp-count{top:6px;bottom:auto;right:6px;z-index:3}
.hs-wood .hp-deck .hp-dname{padding:0 10px 6px}
/* phones in landscape: the whole book fits 100dvh — scrollable deck grid, Back · Play · gold on one row */
@media (max-width:900px) and (min-width:600px) and (orientation:landscape),(max-height:520px) and (min-width:600px){
  .hs-wood.hp-screen{height:100dvh;box-sizing:border-box;overflow:hidden;grid-template-rows:minmax(0,1fr);align-items:stretch;padding:6px;gap:6px}
  .hs-wood .hp-left{min-height:0;overflow:hidden;padding:6px 8px;gap:4px}
  .hs-wood .hs-titlebar{flex:none}
  .hs-wood .hp-grid{flex:1 1 auto;min-height:0;overflow-y:auto;scrollbar-width:none;padding:4px 4px 26px;gap:26px 8px;grid-auto-rows:max-content;align-content:start}
  .hs-wood .hp-grid::-webkit-scrollbar{display:none}
  .hs-wood .hp-pager{min-height:0;flex:none}
  .hs-wood .hp-pager:empty{display:none}
  .hs-wood .hp-leftfoot{flex:none;margin-top:0}
  .hs-wood .hp-right{position:static;max-height:none;min-height:0;overflow:hidden;display:grid;grid-template-columns:auto 1fr auto;grid-template-rows:auto minmax(0,1fr) auto;
    grid-template-areas:"modes modes modes" "mid mid mid" "back play gold";align-items:center;justify-items:center;gap:4px;padding:6px}
  .hs-wood .hp-modes{grid-area:modes}
  .hs-wood .hp-mid{grid-area:mid;align-self:stretch;overflow-y:auto;scrollbar-width:none;gap:3px;justify-content:center}
  .hs-wood .hp-mid::-webkit-scrollbar{display:none}
  .hs-wood .hp-rightfoot{display:contents}
  .hs-wood #hpBack{grid-area:back;padding:0 10px}
  .hs-wood .hp-play{grid-area:play;width:80px;height:80px;font-size:22px;margin:0;animation:none;box-shadow:0 0 0 3px #2a1708,0 0 16px 4px #49bfff88}
  .hs-wood .hp-rightfoot .hs-gold{grid-area:gold;font-size:12px;white-space:nowrap}
  .hs-wood .hp-arch{width:72px;height:88px;border-radius:36px 36px 8px 8px;padding:3px}.hs-wood .hp-arch img{border-radius:33px 33px 6px 6px}
  .hs-wood .hp-pw{width:34px;height:34px;bottom:0;right:-10px!important}
  .hs-wood .hp-deckname{font-size:13px}
  .hs-wood .hp-sub{font-size:10.5px}
  .hs-wood .hp-diff{min-height:44px;padding:4px 12px;font-size:12px}
  .hs-wood .hp-tower{font-size:11px;padding:5px 8px}
}

/* Starter Original badges + the New Deck slot */
.hs-wood .hp-deck .hp-starter{position:absolute;top:5px;left:6px;z-index:3;padding:1px 7px;border-radius:6px;background:linear-gradient(180deg,#ffe9a8,#d6a33c);color:#3a2205;border:1px solid #fff3c4;font:900 10.5px/1.5 system-ui,'Noto Sans Thai',sans-serif;box-shadow:0 1px 4px #000a}
.hs-wood .hp-deck.empty.new{cursor:pointer}
.hs-wood .hp-deck.empty.new .hp-plus{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#ffe7a8;font:800 14px Georgia,'Noto Sans Thai',serif;text-shadow:0 1px 2px #000}
.hs-wood .hp-deck.empty.new:hover{border-color:#d6a33c}
.hs-wood .hp-deck .hp-starter.ds-aggro,.hs-wood .hb-starter.ds-aggro{background:#d8492f;color:#fff}.hs-wood .hp-deck .hp-starter.ds-control,.hs-wood .hb-starter.ds-control{background:#2f7fd0;color:#fff}
.hs-wood .hb-starter{font-style:normal;display:inline-block;margin-left:4px;padding:0 5px;border-radius:5px;background:#d6a33c;color:#2a1402;font:900 9.5px/1.5 system-ui,'Noto Sans Thai',sans-serif;vertical-align:1px}
.hs-wood .hs-btn.starter{background:linear-gradient(180deg,#f5d27a,#b8862c);color:#2a1402;border-color:#fff1b0}
.hs-wood .hs-btn.starter:disabled{opacity:.55;cursor:default}

`;
