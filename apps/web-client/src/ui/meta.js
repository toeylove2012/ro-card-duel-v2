// Meta-game screens: Shop, Pack opening, Journal (daily quests), Collection + Arcane Dust, Deck builder.
import cards from '@shared/cards.json';
import heroesData from '@shared/heroes.json';
import manifest from '@shared/assets-manifest.json';
import { PACK_COST_GOLD, THREE_WIN_GOLD, DAILY_WIN_GOLD_CAP, ARCANE_DUST, getCardRarity, rollHearthstonePack, rollMvpCardDrop } from '@shared/economy.js';
import { loadUnifiedStore, saveUnifiedStore } from '../store/useGameStore.js';
import { isTH, thCardText, toggleLang, onLang } from '../classic/i18n.js';
import packCss from './packs.css?raw';
import { rarityLabel } from '../classic/helpers.js';
import { elementOf } from '@engine/index.js';
import { GAME_RULES } from '@engine/rules.js';
import { buildStarterRecipes, grantStarterCollection, isStarterOriginal, starterCopies } from '@shared/starterDecks.js';
import { makeCardMarkup, ensureMetaCardCss } from '../classic/cardMarkup.js';

// Pack screen styles: Classic pack rules + full-bleed overrides (no frame, blurred backdrop).
const PACK_FULLBLEED = `
#packModal.pk-full{position:fixed;inset:0;z-index:900;display:block;overflow:hidden;background:#05070d}
#packModal.pk-full::before{content:'';position:absolute;inset:-40px;background:url('${(import.meta.env.BASE_URL || './')}assets/arena.webp') center/cover no-repeat;filter:blur(16px) brightness(.42) saturate(1.15);z-index:0}
#packModal.pk-full .pk-shell{position:relative;z-index:1;width:100vw;height:100vh;max-width:none;max-height:none;border:none;border-radius:0;box-shadow:none;background:transparent;display:grid;grid-template-columns:240px 1fr;grid-template-rows:1fr 44px;overflow:hidden}
#packModal.pk-full .pk-side{background:linear-gradient(90deg,rgba(6,8,16,.55),transparent);border:none;box-shadow:none}
#packModal.pk-full .pk-arena{border:none;box-shadow:none;background:transparent;padding-top:max(16px,env(safe-area-inset-top))}
#packModal.pk-full .pk-plaque{top:max(14px,env(safe-area-inset-top));border-top:3px solid #8a6b48;border-radius:12px}
#packModal.pk-full .pk-count-pill{top:10px;right:10px}
#packModal.pk-full .pk-stone-bg{opacity:.55;border:none;box-shadow:none}
#packModal.pk-full .pk-bottom-bar{background:rgba(0,0,0,.38);border:none;color:#f5ebd6}
#packModal.pk-full .pk-gold{font:900 15px system-ui,'Noto Sans Thai',sans-serif;color:#ffe699}
#packModal.pk-full .pk-act{cursor:pointer;padding:10px 26px;border-radius:10px;border:2px solid #c99d56;background:linear-gradient(#3a2e17,#241b0c);color:#fde68a;font:800 15px Georgia,'Noto Sans Thai',serif}
#packModal.pk-full .hidden{display:none!important}
#packModal.pk-full .pk-drag-ghost{display:none;z-index:950}
/* --- the pack itself (no square frame): cut-out art with its own shadow + glow --- */
#packModal.pk-full .pk-stack-wrap{background:none!important;border:none!important;box-shadow:none!important}
#packModal.pk-full .pk-stack{touch-action:none} /* touch drags must not turn into page panning (pointercancel) */
#packModal.pk-full .pk-stack-card{border:none!important;background:none!important;box-shadow:none!important;border-radius:0!important;overflow:visible!important}
#packModal.pk-full .pk-stack-card img{object-fit:contain;filter:drop-shadow(0 12px 16px rgba(0,0,0,.85))}
#packModal.pk-full .pk-stack-card.layer-0 img{filter:drop-shadow(0 14px 18px rgba(0,0,0,.85)) drop-shadow(0 0 14px rgba(96,165,250,.55))}
#packModal.pk-full .pk-stack:not(.empty):hover .pk-stack-card.layer-0{box-shadow:none!important}
#packModal.pk-full .pk-stack:not(.empty):hover .pk-stack-card.layer-0 img{filter:drop-shadow(0 18px 22px rgba(0,0,0,.85)) drop-shadow(0 0 22px rgba(251,191,36,.7))}
#packModal.pk-full .pk-drag-ghost{border:none!important;border-radius:0!important;box-shadow:none!important;background:none!important;overflow:visible!important}
#packModal.pk-full .pk-drag-ghost img{object-fit:contain;filter:drop-shadow(0 22px 26px rgba(0,0,0,.85)) drop-shadow(0 0 26px rgba(96,165,250,.8))}
#packModal.pk-full .pk-altar-pack{border:none!important;border-radius:0!important;box-shadow:none!important;background:none!important;overflow:visible!important;width:150px;height:286px}
#packModal.pk-full .pk-altar-pack img{object-fit:contain;filter:drop-shadow(0 16px 22px rgba(0,0,0,.85)) drop-shadow(0 0 26px rgba(96,165,250,.85))}
/* beat 1: the pack lands; blue runes flare and race round the altar (0.45s) */
#packModal.pk-full .pk-altar.placed .pk-altar-pack{display:block;animation:pkLand .3s cubic-bezier(.2,1.4,.4,1)}
#packModal.pk-full .pk-altar.placed .pk-stone-socket{display:none}
#packModal.pk-full .pk-runes{position:absolute;inset:-10px;border-radius:50%;pointer-events:none;opacity:.35;transition:opacity .3s}
#packModal.pk-full .pk-runes i{position:absolute;left:50%;top:50%;font:700 15px/1 serif;font-style:normal;color:#7dd3fc;text-shadow:0 0 8px #38bdf8;transform:translate(-50%,-50%) rotate(var(--a)) translateY(-176px)}
#packModal.pk-full .pk-runes::before{content:'';position:absolute;inset:6px;border-radius:50%;opacity:0;background:conic-gradient(from 0deg,transparent 0 70%,rgba(125,211,252,.0) 70%,rgba(125,211,252,.95) 92%,#fff 100%);-webkit-mask:radial-gradient(circle,transparent 62%,#000 64%,#000 74%,transparent 76%);mask:radial-gradient(circle,transparent 62%,#000 64%,#000 74%,transparent 76%)}
#packModal.pk-full .pk-altar.surge .pk-runes,#packModal.pk-full .pk-altar.charging .pk-runes{opacity:1}
#packModal.pk-full .pk-altar.surge .pk-runes i{animation:pkRuneFlare .45s ease-out both;animation-delay:var(--d)}
#packModal.pk-full .pk-altar.surge .pk-runes::before{animation:pkRuneSweep .45s linear}
#packModal.pk-full .pk-altar.surge{box-shadow:0 0 70px rgba(56,189,248,.75),inset 0 0 50px rgba(56,189,248,.55)}
/* beat 2: the pack floats up, shakes harder and harder, gold-purple cracks + sparks (0.55s) */
#packModal.pk-full .pk-altar.charging{animation:none!important;transform:none!important}
#packModal.pk-full .pk-altar.charging .pk-stone-socket{display:none}
#packModal.pk-full .pk-altar.charging .pk-altar-pack{display:block;animation:pkFloatShake .55s ease-in forwards}
#packModal.pk-full .pk-cracks{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:0}
#packModal.pk-full .pk-cracks path{fill:none;stroke:url(#pkCrackG);stroke-width:2.4;stroke-linecap:round;stroke-dasharray:240;stroke-dashoffset:240;filter:drop-shadow(0 0 3px #fff3b0) drop-shadow(0 0 6px #c06bff)}
#packModal.pk-full .pk-altar.charging .pk-cracks{opacity:1}
#packModal.pk-full .pk-altar.charging .pk-cracks path{animation:pkCrack .5s ease-in forwards}
#packModal.pk-full .pk-altar.charging .pk-cracks path:nth-child(n+3){animation-delay:.12s}
#packModal.pk-full .pk-altar.charging .pk-cracks path:nth-child(n+5){animation-delay:.24s}
#packModal.pk-full .pk-sparks{position:absolute;left:50%;top:50%;width:0;height:0}
#packModal.pk-full .pk-sparks i{position:absolute;width:5px;height:5px;border-radius:50%;opacity:0;box-shadow:0 0 10px currentColor}
#packModal.pk-full .pk-altar.charging .pk-sparks i{animation:pkSpark .38s ease-out infinite}
/* beat 3: the 5 cards burst out of the altar centre to a wide 3 + 2 layout */
#packModal.pk-full .pk-stage{max-width:none;width:min(1500px,100%);height:min(760px,calc(100vh - 150px))}
#packModal.pk-full .pk-slot{left:50%!important;top:50%!important;transform:translate(-50%,-50%) scale(.1) rotate(-8deg);opacity:0;transition:left .55s cubic-bezier(.16,1.2,.3,1),top .55s cubic-bezier(.16,1.2,.3,1),transform .55s cubic-bezier(.16,1.2,.3,1),opacity .2s}
#packModal.pk-full .pk-slot.dealt{opacity:1;transform:translate(-50%,-50%) scale(var(--s,1))}
#packModal.pk-full .pk-slot.dealt[data-idx="0"]{left:20%!important;top:28%!important}
#packModal.pk-full .pk-slot.dealt[data-idx="1"]{left:50%!important;top:26%!important}
#packModal.pk-full .pk-slot.dealt[data-idx="2"]{left:80%!important;top:28%!important}
#packModal.pk-full .pk-slot.dealt[data-idx="3"]{left:35%!important;top:74%!important}
#packModal.pk-full .pk-slot.dealt[data-idx="4"]{left:65%!important;top:74%!important}
#packModal.pk-full .pk-slot.revealed .pk-vortex,#packModal.pk-full .pk-slot.dealt .pk-vortex{inset:-38px}
#packModal.pk-full .pk-slot.revealed:not([data-rar="common"]) .pk-vortex{opacity:.62;transform:scale(1);filter:blur(10px)}
#packModal.pk-full .pk-slot.revealed[data-rar="rare"] .pk-vortex{animation:pkVortexSpin 3s linear infinite}
#packModal.pk-full .pk-slot.revealed[data-rar="epic"] .pk-vortex{animation:pkVortexSpin 2.4s linear infinite}
#packModal.pk-full .pk-slot.revealed[data-rar="legend"] .pk-vortex{animation:pkVortexSpin 1.8s linear infinite;opacity:.8}
@keyframes pkLand{0%{transform:translateY(-60px) scale(1.15);opacity:.4}70%{transform:translateY(4px) scale(.97);opacity:1}100%{transform:none}}
@keyframes pkRuneFlare{0%{color:#7dd3fc;text-shadow:0 0 8px #38bdf8}40%{color:#fff;text-shadow:0 0 14px #fff,0 0 26px #38bdf8,0 0 40px #0ea5e9}100%{color:#bae6fd;text-shadow:0 0 12px #38bdf8,0 0 22px #0ea5e9}}
@keyframes pkRuneSweep{0%{opacity:1;transform:rotate(0)}100%{opacity:.2;transform:rotate(360deg)}}
@keyframes pkFloatShake{0%{transform:translateY(0)}20%{transform:translate(-2px,-10px) rotate(-1deg)}40%{transform:translate(4px,-16px) rotate(1.5deg)}55%{transform:translate(-6px,-20px) rotate(-2.5deg)}70%{transform:translate(8px,-22px) rotate(3deg) scale(1.03)}85%{transform:translate(-10px,-24px) rotate(-4deg) scale(1.06)}100%{transform:translate(0,-26px) scale(1.12);filter:brightness(2.2)}}
@keyframes pkCrack{to{stroke-dashoffset:0}}
@keyframes pkSpark{0%{opacity:1;transform:translate(0,0) scale(1)}100%{opacity:0;transform:translate(var(--dx),var(--dy)) scale(.3)}}
@media (max-width:820px){#packModal.pk-full .pk-shell{grid-template-columns:1fr;grid-template-rows:auto 1fr 40px}}
#packModal.pk-full .pk-stage.row5 .pk-slot.dealt{top:46%!important}
#packModal.pk-full .pk-stage.row5 .pk-slot.dealt[data-idx="0"]{left:10%!important}#packModal.pk-full .pk-stage.row5 .pk-slot.dealt[data-idx="1"]{left:30%!important}#packModal.pk-full .pk-stage.row5 .pk-slot.dealt[data-idx="2"]{left:50%!important}#packModal.pk-full .pk-stage.row5 .pk-slot.dealt[data-idx="3"]{left:70%!important}#packModal.pk-full .pk-stage.row5 .pk-slot.dealt[data-idx="4"]{left:90%!important}
@media (max-width:1000px),(max-height:560px){#packModal.pk-full.revealing .pk-side{display:none}#packModal.pk-full.revealing .pk-shell{grid-template-columns:1fr;grid-template-rows:1fr 40px}#packModal.pk-full.revealing .pk-stage{height:calc(100vh - 110px)}#packModal.pk-full.revealing .pk-plaque{display:none}#packModal.pk-full.revealing .pk-top-bar{top:4px!important}}
`;
function ensurePackCss() { if (document.getElementById('pack-css')) return; const st = document.createElement('style'); st.id = 'pack-css'; st.textContent = packCss + PACK_FULLBLEED; document.head.appendChild(st); }

const HEROES = heroesData.HEROES;
const BASE = import.meta.env.BASE_URL;
const asset = (p) => (p ? BASE + p.replace(/^\//, '') : '');
const artOf = (c) => asset(manifest.CARD_ARTS[c.artKey]);
const esc = (s) => String(s ?? '').replace(/&(?!(amp|lt|gt|quot|#\d+);)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const plain = (s) => String(s ?? '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&');
const RAR_COLOR = { common: '#9ca3af', rare: '#3b82f6', epic: '#a855f7', legend: '#f59e0b' };
const L = (en, th) => (isTH() ? th : en);
const rarName = (r) => rarityLabel(r);
// daily quests are stored by id; their names are localised at render time (older saves stored Thai names)
const DQ_NAMES = { dq_win2: ['Win 2 matches', 'ชนะ 2 แมตช์'], dq_et1: ['Defeat 1 Endless Tower boss', 'ปราบบอส Endless Tower 1 ตัว'], dq_win5: ['Win 5 matches', 'ชนะ 5 แมตช์'] };
export const questName = (q) => (DQ_NAMES[q.id] ? L(...DQ_NAMES[q.id]) : q.name);
// the open Meta screen re-renders itself when the language changes
let metaRerender = null;
export const setMetaRerender = (fn) => { metaRerender = fn; };
onLang(() => { if (metaRerender) metaRerender(); });

export const BOSS_TO_MVP_CARD = Object.fromEntries(Object.entries(cards).filter(([, c]) => c.mvpBossKey).map(([id, c]) => [c.mvpBossKey, id]));

const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const defaultDailyQuests = () => [
  { id: 'dq_win2', name: 'Win 2 matches', kind: 'win', prog: 0, goal: 2, reward: 50, done: false },
  { id: 'dq_et1', name: 'Defeat 1 Endless Tower boss', kind: 'et_win', prog: 0, goal: 1, reward: 100, done: false },
  { id: 'dq_win5', name: 'Win 5 matches', kind: 'win', prog: 0, goal: 5, reward: 80, done: false }
];

// Card ids that no longer exist (e.g. the 8 craftable MVP-name cards removed in v2) are dropped from old saves:
// collection copies are refunded at full crafting cost, decks simply lose them (the deck shows as incomplete).
const REMOVED_CARD_RARITY = { tk_univ_st: 'epic', nv_steel_b: 'rare', neu_maya: 'epic', tk_star_f: 'rare', neu_osiris: 'legend', th_rolling: 'epic', sw_autocount: 'rare', mg_meteor: 'epic' };
export function pruneRemovedCards(s) {
  for (const [id, e] of Object.entries(s.collection || {})) {
    if (cards[id]) continue;
    const r = REMOVED_CARD_RARITY[id]; if (r && e) s.dust = (s.dust || 0) + (e.normal || 0) * ARCANE_DUST.craft[r].normal + (e.golden || 0) * ARCANE_DUST.craft[r].golden;
    delete s.collection[id];
  }
  if (s.newCards) for (const id of Object.keys(s.newCards)) if (!cards[id]) delete s.newCards[id];
  const clean = (d) => { if (d && d.cards) for (const id of Object.keys(d.cards)) if (!cards[id] || !(d.cards[id] > 0)) delete d.cards[id]; };
  if (Array.isArray(s.deckList)) s.deckList.forEach(clean);
  for (const d of Object.values(s.decks || {})) clean(d);
}
// Starter decks that lost removed cards (e.g. Starter Swordsman had 2x sw_autocount -> 28/30) are topped back
// up to 30 once per repair version: first from the class's current starter list, then like Auto-fill.
const STARTER_REPAIR_VERSION = 1;
export function repairStarterDecks(s) {
  if ((s.starterRepairV || 0) >= STARTER_REPAIR_VERSION || !Array.isArray(s.deckList)) return;
  for (const d of s.deckList) {
    if (!d || !d.starter || !HEROES[d.classId] || deckCount(d) >= DECK_SIZE) continue;
    for (const [id, n] of Object.entries(HEROES[d.classId].deck || {})) {
      while (deckCount(d) < DECK_SIZE && (d.cards[id] || 0) < Math.min(n, maxCopies(cards[id] || {})) && cardAllowedIn(d.classId, id)) d.cards[id] = (d.cards[id] || 0) + 1;
    }
    if (deckCount(d) < DECK_SIZE) autoFillDeck(d);
  }
  s.starterRepairV = STARTER_REPAIR_VERSION;
}
// one free golden Starter card (Peco Peco) for every save, new or old — once (flag starterGoldenClaimed)
export const GOLDEN_STARTER_ID = 'sw_peco';
function grantGoldenStarter(s) {
  if (s.starterGoldenClaimed || !cards[GOLDEN_STARTER_ID]) return;
  const e = s.collection[GOLDEN_STARTER_ID] = s.collection[GOLDEN_STARTER_ID] || { normal: 0, golden: 0 };
  if (e.golden < 1) { if (e.normal + e.golden >= copyCap(GOLDEN_STARTER_ID) && e.normal > 0) e.normal--; e.golden = 1; } // at the copy cap a normal copy is upgraded
  s.newCards = s.newCards || {}; s.newCards[GOLDEN_STARTER_ID] = 1;
  s.starterGoldenClaimed = true;
  saveUnifiedStore(s);
}
export function loadEcon() {
  const s = loadUnifiedStore();
  s.collection = s.collection || {}; s.mvpKills = s.mvpKills || {}; s.decks = s.decks || {};
  s.dust = s.dust || 0; s.winsTowardBonus = s.winsTowardBonus || 0; s.dailyWinGold = s.dailyWinGold || 0;
  pruneRemovedCards(s);
  if (grantStarterCollection(s, STARTER_RECIPES)) saveUnifiedStore(s); // every Starter Original card is owned (new + old saves)
  repairStarterDecks(s);
  grantGoldenStarter(s);
  const td = todayISO();
  if (s.lastDay !== td || !Array.isArray(s.quests) || !s.quests.length) { s.lastDay = td; s.dailyWinGold = 0; s.quests = defaultDailyQuests(); }
  return s;
}
export const saveEcon = (s) => saveUnifiedStore(s);

// copy cap per card in the collection: Legendary 1, everything else 2 (normal + golden together)
export const copyCap = (id) => (getCardRarity(cards[id]) === 'legend' ? 1 : 2);
export const ownedCount = (s, id) => { const e = s.collection[id]; return e ? e.normal + e.golden : 0; };
// add a card but never past the cap: a copy over the cap is turned into Arcane Dust at its disenchant value
export function addCardCapped(s, id, golden) {
  if (ownedCount(s, id) >= copyCap(id)) { const dust = ARCANE_DUST.disenchant[getCardRarity(cards[id])][golden ? 'golden' : 'normal']; s.dust = (s.dust || 0) + dust; return { isNew: false, dust }; }
  return { isNew: addCardToCollection(s, id, golden), dust: 0 };
}
export function addCardToCollection(s, id, golden) {
  const e = (s.collection[id] = s.collection[id] || { normal: 0, golden: 0 });
  const isNew = e.normal + e.golden === 0;
  if (isNew) { s.newCards = s.newCards || {}; s.newCards[id] = 1; }
  if (golden) e.golden++; else e.normal++;
  return isNew;
}

// Called after a match. Returns a structured reward record (format it with formatReward at render time).
export function recordMatchEconomy(won, oppKey, isBoss, ctx = {}) {
  const r = { won, gold: 0, total: 0, items: [], winsTowardBonus: 0, mvpCard: null, practice: !!(isBoss && ctx.practice) };
  if (!won || r.practice) return r; // Tower practice fights give no rewards; only the weekly run does
  const s = loadEcon();
  s.winsTowardBonus++;
  if (s.winsTowardBonus >= 3) {
    s.winsTowardBonus = 0;
    if (s.dailyWinGold < DAILY_WIN_GOLD_CAP) { const add = Math.min(THREE_WIN_GOLD, DAILY_WIN_GOLD_CAP - s.dailyWinGold); s.dailyWinGold += add; r.gold += add; r.items.push({ k: 'threeWin', g: add }); }
    else r.threeWinCapped = true; // the 3rd win still resets the counter; today's bonus gold is already at its cap
  }
  if (isBoss) {
    const prev = s.mvpKills[oppKey] || 0; s.mvpKills[oppKey] = prev + 1;
    const h = HEROES[oppKey] || {}; const milestone = [25, 50, 75, 100, 101].includes(h.etFloor);
    const g = prev === 0 ? (milestone ? 50 : 25) : 5; r.gold += g; r.items.push({ k: 'tower', g });
    s.etCleared = s.etCleared || {}; s.etCleared[oppKey] = (s.etCleared[oppKey] || 0) + 1;
    const cid = BOSS_TO_MVP_CARD[oppKey];
    if (cid && rollMvpCardDrop()) { const a = addCardCapped(s, cid, false); r.mvpCard = cid; r.mvpDust = a.dust; } // saved to the collection right here
  }
  for (const q of s.quests) {
    if (q.done) continue;
    if (q.kind === 'win' || (q.kind === 'et_win' && isBoss)) { q.prog++; if (q.prog >= q.goal) { q.done = true; r.gold += q.reward; r.items.push({ k: 'quest', id: q.id, name: q.name, g: q.reward }); } }
  }
  s.gold += r.gold; saveEcon(s);
  r.total = s.gold; r.winsTowardBonus = s.winsTowardBonus;
  return r;
}
function ensureShopCss() {
  if (document.getElementById('shop-css')) return;
  const st = document.createElement('style'); st.id = 'shop-css';
  st.textContent = `.dz .shop-wrap{min-height:calc(100vh - 150px);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px}
.dz .shop-pick{width:200px;padding:12px 10px 10px}
.dz .shop-pick .sp-stack{position:relative;width:100%;aspect-ratio:1;margin-bottom:8px;overflow:visible}
.dz .shop-pick .sp-stack img{position:absolute;left:calc(6% + var(--i) * 4%);top:calc(10% - var(--i) * 3%);width:76%;height:auto;aspect-ratio:1;object-fit:cover;border-radius:10px;box-shadow:0 6px 14px #000b;transform:rotate(calc((var(--i) - 1) * 5deg))}
.dz .shop-pick .sp-stack.l1 img{left:4%;top:0;width:92%;transform:none}
.dz .shop-pick .sp-stack.l3 img:nth-child(3),.dz .shop-pick .sp-stack.l4 img:nth-child(4){filter:none}
.dz .shop-pick .sp-stack img:not(:last-of-type){filter:brightness(.7)}
.dz .shop-pick .sp-badge{position:absolute;right:-4px;bottom:4px;z-index:5;padding:3px 10px;border-radius:999px;background:linear-gradient(180deg,#ffd76a,#c98a12);color:#2a1402;font:900 18px Georgia,'Noto Sans Thai',serif;border:2px solid #fff1b0;box-shadow:0 3px 10px #000c}`;
  document.head.appendChild(st);
}
export function formatReward(r) {
  if (r && r.practice) return L('Practice fight: no rewards (Gold and MVP card drops come from the Weekly Run).', 'โหมดซ้อม: ไม่มีรางวัล (Gold และการ์ด MVP ได้จากการลงหอคอยประจำสัปดาห์เท่านั้น)');
  if (!r || !r.won) return '';
  const lines = [];
  if (r.gold > 0) {
    const notes = r.items.map((it) => it.k === 'threeWin' ? L(`3-win bonus +${it.g}G`, `โบนัสชนะ 3 ครั้ง +${it.g}G`) : it.k === 'tower' ? L(`Tower reward +${it.g}G`, `รางวัลหอคอย +${it.g}G`)
      : L(`Quest "${questName(it)}" +${it.g}G`, `เควสต์ "${questName(it)}" +${it.g}G`));
    lines.push(`🪙 +${r.gold} Gold (${notes.join(' · ')}) · ${L('Total', 'รวม')} ${r.total}G`);
  } else if (!r.threeWinCapped) lines.push(L(`3-win bonus: ${r.winsTowardBonus}/3 (+${THREE_WIN_GOLD}G)`, `ชนะครบ 3 ครั้ง: ${r.winsTowardBonus}/3 (+${THREE_WIN_GOLD}G)`));
  if (r.threeWinCapped) lines.push(L(`3-win bonus: today's cap of ${DAILY_WIN_GOLD_CAP}G is reached (resets tomorrow)`, `โบนัสชนะ 3 ครั้ง: วันนี้ครบเพดาน ${DAILY_WIN_GOLD_CAP}G แล้ว (รีเซ็ตพรุ่งนี้)`));
  if (r.mvpCard && cards[r.mvpCard] && r.mvpDust > 0) lines.push(L(`🌟 MVP CARD DROP (0.01%)! ${cards[r.mvpCard].name} — already owned (max 1): +${r.mvpDust} Arcane Dust`, `🌟 ดรอปการ์ด MVP (0.01%)! ${cards[r.mvpCard].name} — มีครบแล้ว (สูงสุด 1 ใบ): ได้ +${r.mvpDust} Arcane Dust`));
  else if (r.mvpCard && cards[r.mvpCard]) lines.push(L(`🌟 MVP CARD DROP (0.01%)! ${cards[r.mvpCard].name} added to your collection 🌟`, `🌟 ดรอปการ์ด MVP (0.01%)! ${cards[r.mvpCard].name} เข้าคอลเลกชันแล้ว 🌟`));
  return lines.join('\n');
}

const rarityOfDeck = (d) => getCardRarity(d); // SSOT (economy.js)
const allowedInDeck = (heroKey, c) => { const k = c.cardClass || 'neutral'; return k === heroKey || k === 'neutral'; };

// ---------- Multi-deck storage: s.deckList = [{ id, name, classId, cards: { cardId: n } }] ----------
export const MAX_DECKS = 18, DECKS_PER_PAGE = 9, DECK_SIZE = 30;
export const deckCount = (d) => Object.values((d && d.cards) || {}).reduce((a, b) => a + b, 0);
export const deckIds = (d) => Object.entries(d.cards).flatMap(([id, n]) => Array(n).fill(id));
export const maxCopies = (c) => (rarityOfDeck(c) === 'legend' ? 1 : 2);
export const cardAllowedIn = (classId, id) => { const c = cards[id]; return !!c && !c.token && c.type !== 'quest' && !id.startsWith('tok_') && !id.startsWith('sig_') && allowedInDeck(classId, c); };
const newDeckId = () => 'd' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
// Migrates old saves (one deck per class in s.decks) and guarantees at least one playable deck. Old data is kept.
export function ensureDecks(s) {
  if (Array.isArray(s.deckList) && s.deckList.length) return false;
  const list = [];
  for (const [classId, d] of Object.entries(s.decks || {})) {
    if (!HEROES[classId] || !d || !d.cards || deckCount(d) !== DECK_SIZE) continue;
    list.push({ id: newDeckId(), name: `${HEROES[classId].name} Deck`, classId, cards: { ...d.cards } });
  }
  if (!list.length) for (const k of DEFAULT_STARTERS) if (STARTER_RECIPES[k]) list.push(starterDeckOf(k));
  s.deckList = list.slice(0, MAX_DECKS); s.selectedDeckId = s.deckList[0].id; s.starterDecksV = STARTER_DECKS_VERSION;
  return true;
}
// ---------- Starter Original decks (SSOT: @shared/starterDecks.js, recipes = heroes.json decks) ----------
export const STARTER_RECIPES = buildStarterRecipes(HEROES);
export const STARTER_COPIES = starterCopies(STARTER_RECIPES); // owned copies that can never be disenchanted
export const isStarterDeck = (d) => isStarterOriginal(d, STARTER_RECIPES);
const DEFAULT_STARTERS = ['swordsman', 'returner']; // ready on every save
const STARTER_DECKS_VERSION = 1;
const starterDeckOf = (k) => ({ id: newDeckId(), name: `Starter ${HEROES[k].className || HEROES[k].name}`, classId: k, cards: { ...STARTER_RECIPES[k] }, starter: true });
// old saves get the default Starter Originals they lack (once; a deleted one is not forced back)
function ensureStarterDecks(s) {
  if ((s.starterDecksV || 0) >= STARTER_DECKS_VERSION) return false;
  for (const k of DEFAULT_STARTERS) if (s.deckList.length < MAX_DECKS && !s.deckList.some((d) => d.classId === k && (d.starter || isStarterDeck(d)))) s.deckList.push(starterDeckOf(k));
  s.starterDecksV = STARTER_DECKS_VERSION; return true;
}
// 1-click: a new deck holding the class's Starter Original (selected), or null when all deck slots are used
export function createStarterDeck(classId) {
  const s = loadDecks(); if (s.deckList.length >= MAX_DECKS || !STARTER_RECIPES[classId]) return null;
  const d = starterDeckOf(classId); s.deckList.push(d); s.selectedDeckId = d.id; saveEcon(s); return d;
}
// replaces a deck's cards with its class's Starter Original
export function loadStarterInto(deck) { if (!STARTER_RECIPES[deck.classId]) return false; deck.cards = { ...STARTER_RECIPES[deck.classId] }; return true; }
export function loadDecks() { const s = loadEcon(); const a = ensureDecks(s), b = ensureStarterDecks(s); if (a || b) saveEcon(s); return s; }
export function saveDeck(deck) { const s = loadDecks(); const i = s.deckList.findIndex((d) => d.id === deck.id); if (i >= 0) s.deckList[i] = deck; else if (s.deckList.length < MAX_DECKS) s.deckList.push(deck); else return false; saveEcon(s); return true; }
export function deleteDeck(id) { const s = loadDecks(); s.deckList = s.deckList.filter((d) => d.id !== id); if (s.selectedDeckId === id) s.selectedDeckId = (s.deckList[0] || {}).id || null; if (!s.deckList.length) { delete s.deckList; ensureDecks(s); } saveEcon(s); }
export function selectDeck(id) { const s = loadDecks(); s.selectedDeckId = id; saveEcon(s); }
export function createDeck(classId, name) { const s = loadDecks(); if (s.deckList.length >= MAX_DECKS) return null; const d = { id: newDeckId(), name: name || `Custom ${HEROES[classId].name}`, classId, cards: {} }; s.deckList.push(d); s.selectedDeckId = d.id; saveEcon(s); return d; }
// Adds one copy if the deck rules allow it; returns a message key when it does not.
export function tryAddCard(deck, id) {
  const c = cards[id]; if (!cardAllowedIn(deck.classId, id)) return 'class';
  if (c.mvpDrop) { const o = loadEcon().collection[id]; if (!o || o.normal + o.golden === 0) return 'mvpLocked'; }
  if (deckCount(deck) >= DECK_SIZE) return 'full';
  const cur = deck.cards[id] || 0; if (cur >= maxCopies(c)) return maxCopies(c) === 1 ? 'legendMax' : 'copyMax';
  deck.cards[id] = cur + 1; return '';
}
export function autoFillDeck(deck) {
  const h = HEROES[deck.classId];
  const pool = Object.keys(cards).filter((id) => cardAllowedIn(deck.classId, id) && !cards[id].mvpDrop).sort((a, b) => cards[a].cost - cards[b].cost);
  for (const id of [...Object.keys(h.deck || {}), ...pool]) { while (deckCount(deck) < DECK_SIZE && (deck.cards[id] || 0) < maxCopies(cards[id] || {}) && cardAllowedIn(deck.classId, id)) deck.cards[id] = (deck.cards[id] || 0) + 1; }
}
// Deck used when a class is played without picking a deck (Auto-Farm etc.): selected deck of that class, else its first complete deck.
export function getActiveDeck(heroKey) {
  const s = loadDecks(); const sel = s.deckList.find((d) => d.id === s.selectedDeckId);
  const d = sel && sel.classId === heroKey && deckCount(sel) === DECK_SIZE ? sel : s.deckList.find((x) => x.classId === heroKey && deckCount(x) === DECK_SIZE);
  return d ? deckIds(d) : null;
}
// NEW! markers for cards gained since last viewed
export function markSeen(ids) { const s = loadEcon(); if (!s.newCards) return; let ch = false; for (const id of ids) if (s.newCards[id]) { delete s.newCards[id]; ch = true; } if (ch) saveEcon(s); }

const CMK = makeCardMarkup({ elementOf, manifest, asset });
function cardTile(id, extra = '', cls = '') {
  const c = cards[id]; const r = getCardRarity(c);
  return `<div class="card ${cls}" data-card="${id}" style="border-color:${RAR_COLOR[r]}" title="${esc(c.name)} (${c.type}) — ${esc(plain(c.text))}"><img src="${artOf(c)}" alt=""><span class="cost">${c.cost}</span>${c.type === 'minion' ? `<span class="a">${c.atk}</span><span class="h">${c.hp}</span>` : ''}<div class="n">${esc(c.name)}</div>${extra}</div>`;
}

export function mountMeta(box, screen, back) {
  const head = (title) => { const s = loadEcon(); return `<div class="bar" style="justify-content:space-between"><h2>${title}</h2><span>💰 ${s.gold} G · 🎴 ${s.packs} ${L('packs', 'ซอง')} · ✨ Dust ${s.dust}</span><span><button id="mLang">🌐 ${isTH() ? 'ไทย' : 'EN'}</button> <button id="mBack">← ${L('Back', 'กลับ')}</button></span></div>`; };
  const wireBack = () => { box.querySelector('#mBack').onclick = () => { setMetaRerender(null); back(); }; box.querySelector('#mLang').onclick = () => toggleLang(); };
  const show = (fn, ...args) => { setMetaRerender(() => { if (box.isConnected) fn(...args); }); fn(...args); };
  show({ shop, journal, collection }[screen] || shop);
  if (screen === 'packs') { setMetaRerender(null); packs(); }

  function shop() {
    const s = loadEcon();
    const opt = (n) => `<div class="pick shop-pick"><div class="sp-stack l${n === 1 ? 1 : n === 5 ? 3 : 4}">${Array.from({ length: n === 1 ? 1 : n === 5 ? 3 : 4 }, (_, i) => `<img src="${asset(manifest.CARD_ARTS.ro_booster_pack)}" alt="" style="--i:${i}">`).join('')}${n > 1 ? `<span class="sp-badge">×${n}</span>` : ''}</div><b>${n} ${L(n > 1 ? 'packs' : 'pack', 'ซอง')}</b><div>${n * PACK_COST_GOLD} G</div><button data-buy="${n}" ${s.gold < n * PACK_COST_GOLD ? 'disabled' : ''}>${L('Buy', 'ซื้อ')}</button></div>`;
    ensureShopCss(); box.innerHTML = `${head(L('🧰 RO Card Pack Shop', '🧰 ร้านค้าซองการ์ด RO'))}<div class="shop-wrap"><div class="row" style="gap:22px">${opt(1)}${opt(5)}${opt(10)}</div><p style="text-align:center;color:#93c5fd;font-size:12px">${L('5 cards per pack · Pity Timer: an Epic every 10 packs / a Legendary within your first 10 packs, then every 40 · Golden cards can appear in packs', 'ซองละ 5 ใบ · Pity Timer: Epic ทุก 10 ซอง / Legendary 10 ซองแรก แล้วทุก 40 ซอง · การ์ดทองได้ในซอง')}</p><p style="text-align:center"><button id="toPacks">${L('Open my packs', 'เปิดซองที่มี')} (${s.packs})</button></p></div>`;
    wireBack();
    box.querySelectorAll('[data-buy]').forEach((b) => (b.onclick = () => { const n = +b.dataset.buy; const st = loadEcon(); if (st.gold < n * PACK_COST_GOLD) return; st.gold -= n * PACK_COST_GOLD; st.packs += n; saveEcon(st); shop(); }));
    box.querySelector('#toPacks').onclick = () => { setMetaRerender(null); packs(); };
  }

  // Full-screen pack opening (Classic style, no frame): drag or click the pack onto the altar -> burst -> 5 cards.
  function packs() {
    ensurePackCss(); ensureMetaCardCss();
    document.getElementById('packModal')?.remove();
    const T = (en, th) => (isTH() ? th : en);
    const PACK = asset(manifest.CARD_ARTS.ro_booster_pack_cut || manifest.CARD_ARTS.ro_booster_pack), BACK = asset('/assets/cardback.webp'); // the pack itself, cut out of its square art
    const wrap = document.createElement('div'); wrap.id = 'packModal'; wrap.className = 'pk-full';
    wrap.innerHTML = `<div class="pk-shell">
      <div class="pk-side">
        <div class="pk-stack-wrap">
          <div id="pkStack" class="pk-stack" title="${T('Drag to the altar, click, or press Space', 'ลากไปที่แท่น คลิก หรือกด Space')}">
            <div class="pk-stack-card layer-2"><img src="${PACK}" alt=""></div><div class="pk-stack-card layer-1"><img src="${PACK}" alt=""></div><div class="pk-stack-card layer-0"><img src="${PACK}" alt=""></div>
            <div id="pkCountPill" class="pk-count-pill">0</div>
          </div>
          <div class="pk-drag-hint">${T('Drag the pack onto the altar (Space)', 'ลากซองไปวางบนแท่น (Space)')}</div>
        </div>
        <button id="pkShopOrbBtn" class="pk-shop-orb" type="button"><span style="font-size:32px">&#128176;</span><span>${T('Shop', 'ร้านค้า')}</span></button>
      </div>
      <div class="pk-arena" id="pkArena">
        <div class="pk-stone-bg"></div>
        <div class="pk-plaque">${T('Open Packs', 'เปิดซองการ์ด')}</div>
        <div class="pk-top-bar" style="top:70px"><div></div><div id="pkBanner" class="pk-banner"></div><div></div></div>
        <div id="pkAltar" class="pk-altar">
          <div class="pk-stone-socket"><div class="pk-socket-rune">&#127744;</div><div class="pk-altar-txt" style="font-size:11.5px;color:rgba(214,195,165,.7)">${T('Drop Pack Here', 'วางซองที่นี่')}</div></div>
          <div class="pk-runes" aria-hidden="true">${'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ'.split('').map((r, i) => `<i style="--a:${i * 15}deg;--d:${(i * 0.0125).toFixed(4)}s">${r}</i>`).join('')}</div>
          <div class="pk-altar-pack"><img src="${PACK}" alt="">
            <svg class="pk-cracks" viewBox="0 0 100 190" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="pkCrackG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6c8"/><stop offset=".45" stop-color="#ffcf4a"/><stop offset="1" stop-color="#c06bff"/></linearGradient></defs>
              <path d="M50 4 L44 38 L56 62 L41 96 L58 128 L47 160 L53 186"/><path d="M44 38 L22 52 L8 47"/><path d="M56 62 L78 70 L94 64"/><path d="M41 96 L18 112 L6 132"/><path d="M58 128 L82 140 L95 160"/><path d="M47 160 L28 172"/></svg>
            <div class="pk-sparks"></div></div>
        </div>
        <div id="pkShockwave" class="pk-shockwave"></div><div id="pkFlash" class="pk-flash"></div><div id="pkParticles" class="pk-particles"></div>
        <div id="pkStage" class="pk-stage"></div>
        <div class="pk-foot-bar"><button id="pkRevealAllBtn" class="pk-act hidden" type="button">${T('Reveal All (Space)', 'เปิดทั้งหมด (Space)')}</button><button id="pkDoneBtn" class="pk-act hidden" type="button">${T('Done', 'เสร็จสิ้น')}</button></div>
        <button id="pkCloseBtn" class="pk-back-corner" type="button">${T('Back', 'กลับ')}</button>
      </div>
      <div class="pk-bottom-bar"><div id="pkStats" style="font:700 11.5px/1 system-ui,'Noto Sans Thai',sans-serif;color:#d6d3d1"></div><div class="pk-gold"><span id="pkGoldVal">0</span> G</div></div>
    </div>
    <div id="pkDragGhost" class="pk-drag-ghost"><img src="${PACK}" alt=""></div>`;
    document.body.appendChild(wrap);
    const $ = (q) => wrap.querySelector(q);
    const pk = { opening: false, cards: [], dragging: false, overAltar: false, moved: false, sx: 0, sy: 0 };
    const sync = () => { const s = loadEcon(); $('#pkCountPill').textContent = s.packs; $('#pkStack').classList.toggle('empty', s.packs <= 0); $('#pkGoldVal').textContent = s.gold; $('#pkStats').textContent = `${T('Packs', 'ซอง')}: ${s.packs} · Dust: ${s.dust}`; };
    const muted = () => { try { return localStorage.getItem('ro_duel_mute_v2') === '1'; } catch { return false; } };
    let AC = null;
    const tone = (freq, dur, type = 'sine', vol = 0.14, delay = 0) => {
      if (muted()) return;
      try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const t = AC.currentTime + delay, o = AC.createOscillator(), gn = AC.createGain();
        o.type = type; o.frequency.setValueAtTime(freq, t); gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(vol, t + 0.02); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(gn); gn.connect(AC.destination); o.start(t); o.stop(t + dur + 0.03); } catch {}
    };
    const riseSfx = () => { // charge: pitch climbs over the rune surge + cracks (~1s)
      if (muted()) return;
      try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const t = AC.currentTime, o = AC.createOscillator(), o2 = AC.createOscillator(), gn = AC.createGain();
        o.type = 'sawtooth'; o2.type = 'triangle'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(880, t + 0.98); o2.frequency.setValueAtTime(280, t); o2.frequency.exponentialRampToValueAtTime(1760, t + 0.98);
        gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(0.09, t + 0.12); gn.gain.exponentialRampToValueAtTime(0.16, t + 0.95); gn.gain.exponentialRampToValueAtTime(0.0001, t + 1.02);
        o.connect(gn); o2.connect(gn); gn.connect(AC.destination); o.start(t); o2.start(t); o.stop(t + 1.05); o2.stop(t + 1.05); } catch {}
      [523.25, 659.25, 783.99].forEach((f, i) => tone(f, 0.12, 'sine', 0.06, 0.1 + i * 0.12));
    };
    const boomSfx = () => { // the burst: filtered noise + low thump
      if (muted()) return;
      try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const t = AC.currentTime, n = Math.floor(AC.sampleRate * 0.6), buf = AC.createBuffer(1, n, AC.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.2);
        const src = AC.createBufferSource(), lp = AC.createBiquadFilter(), gn = AC.createGain(); src.buffer = buf; lp.type = 'lowpass'; lp.frequency.setValueAtTime(2400, t); lp.frequency.exponentialRampToValueAtTime(260, t + 0.55);
        gn.gain.setValueAtTime(0.32, t); src.connect(lp); lp.connect(gn); gn.connect(AC.destination); src.start(t); } catch {}
      tone(70, 0.55, 'sawtooth', 0.2); [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.45, 'triangle', 0.13, 0.04 + i * 0.03));
    };
    const explodeSfx = () => { [[110, 0.35, 'sawtooth', 0.12, 0], [220, 0.3, 'triangle', 0.14, 0.08], [440, 0.25, 'sine', 0.12, 0.16], [70, 0.55, 'sawtooth', 0.22, 0.36], [523.25, 0.45, 'triangle', 0.16, 0.38], [659.25, 0.45, 'triangle', 0.14, 0.41], [783.99, 0.55, 'sine', 0.15, 0.44]].forEach((a) => tone(...a)); };
    const raritySfx = (rar, golden) => {
      if (rar === 'legend') { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.75, 'triangle', 0.18, i * 0.07)); tone(261.63, 0.9, 'sawtooth', 0.11, 0.02); }
      else if (rar === 'epic') [440, 554.37, 659.25, 880].forEach((f, i) => tone(f, 0.48, 'triangle', 0.14, i * 0.06));
      else if (rar === 'rare') [392, 493.88, 587.33].forEach((f, i) => tone(f, 0.34, 'sine', 0.13, i * 0.05));
      else tone(golden ? 587.33 : 420, 0.18, 'sine', 0.09);
    };
    function reset() {
      pk.opening = false; pk.cards = []; wrap.classList.remove('revealing');
      const st = $('#pkStage'); st.classList.remove('active'); st.innerHTML = '';
      $('#pkArena').classList.remove('is-revealed'); $('#pkAltar').classList.remove('hidden', 'charging', 'drag-over', 'placed', 'surge');
      $('#pkBanner').className = 'pk-banner'; $('#pkBanner').textContent = '';
      $('#pkRevealAllBtn').classList.add('hidden'); $('#pkDoneBtn').classList.add('hidden'); sync();
    }
    function particles() {
      const box = $('#pkParticles'); box.innerHTML = '';
      const colors = ['#fde047', '#60a5fa', '#ffffff', '#f59e0b', '#c084fc', '#93c5fd'];
      for (let i = 0; i < 38; i++) {
        const pt = document.createElement('div'); pt.className = 'pk-pt';
        const ang = (Math.PI * 2 * i) / 38 + (Math.random() - 0.5) * 0.25, dist = 160 + Math.random() * 280, sz = 5 + Math.random() * 7, col = colors[i % colors.length];
        pt.style.setProperty('--dx', `${Math.cos(ang) * dist}px`); pt.style.setProperty('--dy', `${Math.sin(ang) * dist}px`);
        pt.style.background = col; pt.style.boxShadow = `0 0 12px ${col}`; pt.style.width = sz + 'px'; pt.style.height = sz + 'px'; box.appendChild(pt);
      }
    }
    function open() {
      if (pk.opening || pk.cards.length) return;
      const st = loadEcon(); if (st.packs <= 0) { tone(180, 0.16, 'sawtooth', 0.08); return; }
      st.packs--;
      const rolled = rollHearthstonePack(st, cards).map((p) => { const a = addCardCapped(st, p.id, p.golden); return { ...p, isNew: a.isNew, dust: a.dust, revealed: false }; });
      saveEcon(st); sync();
      pk.opening = true; pk.cards = rolled;
      // 3 beats: 1) rune surge on the altar (0.45s) 2) the pack floats, shakes and cracks gold-purple (0.55s) 3) flash + shockwave, cards burst out
      const altar = $('#pkAltar'), sw = $('#pkShockwave'), fl = $('#pkFlash');
      altar.classList.remove('drag-over'); altar.classList.add('placed', 'surge'); riseSfx();
      setTimeout(() => { altar.classList.remove('surge'); altar.classList.add('charging'); sparks(); }, 450);
      setTimeout(() => {
        altar.classList.remove('charging', 'placed'); altar.classList.add('hidden');
        sw.classList.remove('boom'); fl.classList.remove('boom'); void sw.offsetWidth; sw.classList.add('boom'); fl.classList.add('boom');
        boomSfx(); particles(); deal(); pk.opening = false;
      }, 1000);
    }
    function sparks() {
      const box = $('#pkAltar .pk-sparks'); box.innerHTML = '';
      for (let i = 0; i < 26; i++) {
        const sp = document.createElement('i'), ang = Math.random() * Math.PI * 2, dist = 70 + Math.random() * 150;
        sp.style.setProperty('--dx', `${Math.cos(ang) * dist}px`); sp.style.setProperty('--dy', `${Math.sin(ang) * dist}px`); sp.style.animationDelay = `${Math.random() * 0.4}s`;
        sp.style.background = i % 3 ? '#ffd76a' : '#c06bff'; box.appendChild(sp);
      }
    }
    // the 5 revealed cards scale to the space they have (3 on top, 2 below; never overlapping)
    function fitStage() {
      const st = $('#pkStage'); if (!st) return; const r = st.getBoundingClientRect(); if (!r.width) return;
      const row = r.width / r.height > 2.1; st.classList.toggle('row5', row); // short landscape screens: one row of 5, bigger cards
      const sc = row ? Math.max(0.4, Math.min(1.12, (r.width * 0.18) / 188, (r.height * 0.7) / 262)) : Math.max(0.42, Math.min(1.12, (r.width * 0.26) / 188, (r.height * 0.44) / 262));
      st.style.setProperty('--s', sc.toFixed(3));
    }
    function deal() {
      wrap.classList.add('revealing'); // small screens hide the pack column so the 5 cards get the whole width
      const stage = $('#pkStage'); stage.innerHTML = ''; stage.classList.add('active'); $('#pkArena').classList.add('is-revealed'); fitStage();
      pk.cards.forEach((item, idx) => {
        const c = cards[item.id] || {};
        const slot = document.createElement('div'); slot.className = 'pk-slot'; slot.dataset.idx = String(idx); slot.dataset.rar = item.rarity;
        slot.innerHTML = `<div class="pk-vortex"></div><div class="pk-flipper">
          <div class="pk-face pk-back"><img src="${BACK}" alt=""></div>
          <div class="pk-face pk-front rf-front rar-${item.rarity} ${item.golden ? 'is-golden' : ''}">
            <span class="rfx" style="--z:1.36">${CMK.cardHTML(c, {}, item.golden ? 'golden' : '')}</span>
            ${item.isNew ? `<div class="pk-new-tag">${T('NEW!', 'ใหม่!')}</div>` : ''}${item.golden ? '<div class="pk-gold-tag">GOLDEN</div>' : ''}
            ${item.dust ? `<div class="pk-dust-tag">${T(`Max copies · +${item.dust} Dust`, `ครบเพดาน · +${item.dust} Dust`)}</div>` : ''}
          </div></div>`;
        slot.addEventListener('mouseenter', () => { if (!item.revealed) tone({ common: 330, rare: 440, epic: 554.37, legend: 659.25 }[item.rarity] || 330, 0.14, 'sine', 0.05); });
        slot.addEventListener('click', () => reveal(idx, slot));
        stage.appendChild(slot); setTimeout(() => slot.classList.add('dealt'), 30 + idx * 45); // burst out of the altar centre
      });
      $('#pkRevealAllBtn').classList.remove('hidden');
    }
    function reveal(idx, slot) {
      const item = pk.cards[idx]; if (!item || item.revealed) return;
      item.revealed = true; slot.classList.add('revealed'); raritySfx(item.rarity, item.golden);
      const col = { common: '#e2e8f0', rare: '#3b82f6', epic: '#a855f7', legend: '#fbbf24' }[item.rarity];
      const ring = document.createElement('div'); ring.className = 'pk-burst-ring'; ring.style.border = `4px solid ${col}`; ring.style.boxShadow = `0 0 28px ${col}`; slot.appendChild(ring); setTimeout(() => ring.remove(), 580);
      if (item.rarity !== 'common') {
        const L = isTH() ? { rare: '★ หายาก (RARE)! ★', epic: '✦ มหากาพย์ (EPIC)! ✦', legend: '🌟 ระดับตำนาน (LEGENDARY)! 🌟' } : { rare: '★ RARE! ★', epic: '✦ EPIC! ✦', legend: '🌟 WHOA! LEGENDARY! 🌟' };
        const b = $('#pkBanner'); b.className = `pk-banner show rar-${item.rarity}`; b.textContent = (item.golden ? '✨ GOLDEN ' : '') + L[item.rarity];
      }
      if (pk.cards.every((x) => x.revealed)) { $('#pkRevealAllBtn').classList.add('hidden'); $('#pkDoneBtn').classList.remove('hidden'); }
    }
    const revealAll = () => wrap.querySelectorAll('#pkStage .pk-slot').forEach((slot, i) => setTimeout(() => reveal(i, slot), i * 110));
    // drag the pack onto the altar (a plain click also opens)
    const stack = $('#pkStack'), ghost = $('#pkDragGhost'), altar = $('#pkAltar');
    stack.addEventListener('pointerdown', (e) => {
      if (loadEcon().packs <= 0 || pk.opening || pk.cards.length) return;
      e.preventDefault(); pk.dragging = true; pk.moved = false; pk.sx = e.clientX; pk.sy = e.clientY;
      ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px'; ghost.style.display = 'block';
    });
    const onMove = (e) => {
      if (!pk.dragging) return;
      if (Math.hypot(e.clientX - pk.sx, e.clientY - pk.sy) > 8) pk.moved = true;
      const tilt = Math.max(-18, Math.min(18, (e.movementX || 0) * 1.1));
      ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px'; ghost.style.transform = `translate(-50%,-50%) rotate(${tilt}deg) scale(1.06)`;
      const r = altar.getBoundingClientRect(); pk.overAltar = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) < r.width * 0.78;
      altar.classList.toggle('drag-over', pk.overAltar);
    };
    const onUp = () => {
      if (!pk.dragging) return; pk.dragging = false; ghost.style.display = 'none'; altar.classList.remove('drag-over');
      if (pk.overAltar || !pk.moved) { pk.overAltar = false; open(); }
    };
    const onKey = (e) => {
      if (e.code === 'Escape') return close();
      if (e.code !== 'Space') return; e.preventDefault();
      if (pk.opening) return;
      if (!pk.cards.length) open(); else if (pk.cards.some((x) => !x.revealed)) revealAll(); else { reset(); open(); }
    };
    window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('keydown', onKey); window.addEventListener('resize', fitStage);
    function close(next) {
      window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('keydown', onKey); window.removeEventListener('resize', fitStage);
      wrap.remove(); (next || back)();
    }
    $('#pkRevealAllBtn').onclick = revealAll;
    $('#pkDoneBtn').onclick = reset;
    $('#pkCloseBtn').onclick = () => close();
    $('#pkShopOrbBtn').onclick = () => close(shop);
    reset();
  }

  function journal() {
    const s = loadEcon();
    const mvp = Object.entries(BOSS_TO_MVP_CARD).filter(([, cid]) => s.collection[cid]);
    box.innerHTML = `${head(L('🪶 Daily Quest Journal', '🪶 บันทึกเควสต์ประจำวัน'))}<div style="max-width:560px;margin:0 auto">${s.quests.map((q) => `<div class="tip" style="display:flex;justify-content:space-between"><span>${q.done ? '✅' : '📜'} ${esc(questName(q))}</span><span>${q.prog}/${q.goal} · +${q.reward}G</span></div>`).join('')}
      <div class="tip">${L('3-win bonus', 'ชนะครบ 3 ครั้ง')}: ${s.winsTowardBonus}/3 (+${THREE_WIN_GOLD}G) · ${L('Today', 'วันนี้')} ${s.dailyWinGold}/${DAILY_WIN_GOLD_CAP}G</div>
      <div class="tip">🌟 ${L('MVP cards (0.01% Tower drop)', 'การ์ด MVP (ดรอป 0.01% จากหอคอย)')}: ${mvp.length}/${Object.keys(BOSS_TO_MVP_CARD).length}${mvp.length ? '<br>' + mvp.map(([, cid]) => esc(cards[cid].name)).join(', ') : ''}</div>
      <div class="tip"><button id="exp">Export Save Code</button> <button id="imp">Import</button><br><textarea id="code" rows="3" style="width:100%;margin-top:6px;background:#0b0f1a;color:#cbd5e1"></textarea></div></div>`;
    wireBack();
    box.querySelector('#exp').onclick = () => { box.querySelector('#code').value = btoa(unescape(encodeURIComponent(JSON.stringify(loadEcon())))); };
    box.querySelector('#imp').onclick = () => { try { const p = JSON.parse(decodeURIComponent(escape(atob(box.querySelector('#code').value.trim())))); if (p.schemaVersion !== 2) throw 0; saveUnifiedStore(p); journal(); } catch { alert(L('Invalid save code', 'Save Code ไม่ถูกต้อง')); } };
  }

  function collection(filter = { rar: 'all', owned: 'all' }) {
    const s = loadEcon();
    const ids = Object.keys(cards).filter((id) => { const c = cards[id]; return !c.token && c.type !== 'quest' && !id.startsWith('tok_') && !id.startsWith('sig_'); });
    const list = ids.filter((id) => (filter.rar === 'all' || getCardRarity(cards[id]) === filter.rar) && (filter.owned === 'all' || (filter.owned === 'yes') === !!(s.collection[id] && s.collection[id].normal + s.collection[id].golden > 0)));
    const owned = ids.filter((id) => s.collection[id] && s.collection[id].normal + s.collection[id].golden > 0).length;
    box.innerHTML = `${head(`${L('📚 My Collection', '📚 คลังการ์ด')} (${owned}/${ids.length})`)}<div class="bar">${['all', 'common', 'rare', 'epic', 'legend'].map((r) => `<button data-r="${r}" ${filter.rar === r ? 'style="outline:2px solid #fde047"' : ''}>${r === 'all' ? L('All rarities', 'ทั้งหมด') : rarName(r)}</button>`).join('')}<button data-o="all" ${filter.owned === 'all' ? 'style="outline:2px solid #fde047"' : ''}>${L('All cards', 'ทุกใบ')}</button><button data-o="yes" ${filter.owned === 'yes' ? 'style="outline:2px solid #fde047"' : ''}>${L('Owned', 'มีแล้ว')}</button><button data-o="no" ${filter.owned === 'no' ? 'style="outline:2px solid #fde047"' : ''}>${L('Missing', 'ยังไม่มี')}</button></div>
      <div class="tip">${L('Click a card to disenchant extra copies into Arcane Dust or craft it with Dust', 'คลิกการ์ดเพื่อย่อยใบเกินเป็น Arcane Dust หรือคราฟต์ด้วย Dust')}</div>
      <div class="row">${list.map((id) => { const e = s.collection[id]; const n = e ? e.normal : 0, gd = e ? e.golden : 0; return `<div style="opacity:${n + gd ? 1 : .35}">${cardTile(id, `<span style="position:absolute;top:24px;right:2px;font-size:11px;background:#000a;border-radius:6px;padding:0 3px">x${n}${gd ? ` ★${gd}` : ''}</span>`)}</div>`; }).join('')}</div>`;
    wireBack();
    box.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => show(collection, { ...filter, rar: b.dataset.r })));
    box.querySelectorAll('[data-o]').forEach((b) => (b.onclick = () => show(collection, { ...filter, owned: b.dataset.o })));
    box.querySelectorAll('[data-card]').forEach((el) => (el.onclick = () => dustDialog(el.dataset.card, filter)));
    return;
  }

  function dustDialog(id, filter) { openDustDialog(box, id, () => show(collection, filter)); }

}

export function openDustDialog(host, id, onDone) {
  const s = loadEcon(); const c = cards[id]; const r = getCardRarity(c); const e = s.collection[id] || { normal: 0, golden: 0 };
  // the copy cap counts normal + golden together (Legendary 1, others 2); extras come off the normal copies first
  const keep = copyCap(id), over = Math.max(0, e.normal + e.golden - keep), extraN = Math.min(e.normal, over), extraG = over - extraN, full = e.normal + e.golden >= keep;
  const d = ARCANE_DUST.disenchant[r], cr = ARCANE_DUST.craft[r];
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class="big">${esc(c.name)}</div><div>${rarName(r)} · ${L('Owned', 'มี')} ${e.normal} ${L('normal', 'ปกติ')} / ${e.golden} ${L('golden', 'ทอง')} · ✨ Dust ${s.dust}</div><div class="bar">
    <button id="de" ${extraN ? '' : 'disabled'}>${L('Disenchant extras', 'ย่อยใบเกิน')} (+${d.normal}✨ x${extraN})</button><button id="deg" ${extraG ? '' : 'disabled'}>${L('Disenchant golden extras', 'ย่อยทองเกิน')} (+${d.golden}✨ x${extraG})</button>
    <button id="cr" ${s.dust >= cr.normal && !c.mvpDrop && !full ? '' : 'disabled'}>${L('Craft', 'คราฟต์')} (${cr.normal}✨)</button><button id="crg" ${s.dust >= cr.golden && !c.mvpDrop && !full ? '' : 'disabled'}>${L('Craft golden', 'คราฟต์ทอง')} (${cr.golden}✨)</button></div>
    ${c.mvpDrop ? `<div class="tip">${L('MVP cards cannot be crafted: they only drop from Endless Tower bosses (0.01%).', 'การ์ด MVP คราฟต์ไม่ได้ ต้องดรอปจากบอส Endless Tower (0.01%) เท่านั้น')}</div>` : ''}
    <div><button id="massde">${L('Disenchant all extras in my collection', 'ย่อยใบเกินทั้งหมดในคลัง')}</button> <button id="x">${L('Close', 'ปิด')}</button></div>`;
  host.appendChild(m);
  const done = () => { m.remove(); onDone && onDone(); };
  m.querySelector('#x').onclick = () => m.remove();
  m.querySelector('#de').onclick = () => { const st = loadEcon(); st.collection[id].normal -= extraN; st.dust += d.normal * extraN; saveEcon(st); done(); };
  m.querySelector('#deg').onclick = () => { const st = loadEcon(); st.collection[id].golden -= extraG; st.dust += d.golden * extraG; saveEcon(st); done(); };
  m.querySelector('#cr').onclick = () => { const st = loadEcon(); st.dust -= cr.normal; addCardToCollection(st, id, false); saveEcon(st); done(); };
  m.querySelector('#crg').onclick = () => { const st = loadEcon(); st.dust -= cr.golden; addCardToCollection(st, id, true); saveEcon(st); done(); };
  m.querySelector('#massde').onclick = () => { const st = loadEcon(); let gain = 0; for (const [cid, en] of Object.entries(st.collection)) { const cc = cards[cid]; if (!cc) continue; const rr = getCardRarity(cc); const k = copyCap(cid); const dd = ARCANE_DUST.disenchant[rr]; const ov = Math.max(0, en.normal + en.golden - k), xn = Math.min(en.normal, ov), xg = ov - xn; en.normal -= xn; en.golden -= xg; gain += xn * dd.normal + xg * dd.golden; } st.dust += gain; saveEcon(st); done(); };
}

// ---------- Deck builder ----------
export function mountDeckBuilder(box, heroKey, back) {
  const h = HEROES[heroKey];
  const saved = loadEcon().decks[heroKey];
  let draft = saved && saved.cards && Object.values(saved.cards).reduce((a, b) => a + b, 0) === 30 ? { ...saved.cards } : { ...h.deck };
  const pool = Object.keys(cards).filter((id) => { const c = cards[id]; return !c.token && c.type !== 'quest' && allowedInDeck(heroKey, c) && !id.startsWith('tok_') && !id.startsWith('sig_'); }).sort((a, b) => cards[a].cost - cards[b].cost || cards[a].name.localeCompare(cards[b].name));
  const total = () => Object.values(draft).reduce((a, b) => a + b, 0);
  let msg = ''; // message key, localised at render time
  const msgText = (k) => ({
    saved: L('✔ Saved — this deck is used whenever you pick this class', '✔ บันทึกแล้ว — จะใช้เด็คนี้เมื่อเลือกคลาสนี้'), reset: L('Reset to the standard deck', 'รีเซ็ตเป็นเด็คมาตรฐานแล้ว'),
    imported: L('✔ Imported', '✔ นำเข้าแล้ว'), mvpLocked: L('MVP cards must drop from the Tower (0.01%) before they can go in a deck', 'การ์ด MVP ต้องดรอปจากหอคอย (0.01%) ก่อนจึงจะใส่เด็คได้'),
    full: L('Deck is full (30/30)', 'เด็คเต็ม 30/30 แล้ว'), legendMax: L('Only 1 copy of a Legendary', 'Legendary ใส่ได้ 1 ใบ'), copyMax: L('Max 2 copies per card', 'ใส่ได้ 2 ใบต่อการ์ด'),
    'importFail:class': L('Import failed: code is for another class', 'Import ไม่สำเร็จ: คนละคลาส'), 'importFail:count': L('Import failed: a deck needs exactly 30 cards', 'Import ไม่สำเร็จ: ต้องครบ 30 ใบ'),
    'importFail:code': L('Import failed: invalid code', 'Import ไม่สำเร็จ: โค้ดไม่ถูกต้อง')
  })[k] || k;
  setMetaRerender(() => { if (box.isConnected && box.querySelector('#dBack')) render(); });
  render();
  function render() {
    const t = total();
    const curve = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => Object.entries(draft).reduce((s, [id, n]) => s + (Math.min(7, cards[id].cost) === c ? n : 0), 0));
    box.innerHTML = `<div class="bar" style="justify-content:space-between"><h2>🛠 ${L('Deck Builder', 'เด็คบิลเดอร์')} — ${esc(h.name)} (${t}/30)</h2><span><button id="mLang">🌐 ${isTH() ? 'ไทย' : 'EN'}</button> <button id="dBack">← ${L('Back', 'กลับ')}</button></span></div>
      <div class="tip">${esc(msg ? msgText(msg) : '') || L('Click a card on the left to add it · click a line on the right to remove it · 2 copies per card (Legendary: 1)', 'คลิกการ์ดด้านซ้ายเพื่อเพิ่ม · คลิกรายการด้านขวาเพื่อลบ · 2 ใบ/การ์ด (Legendary 1 ใบ)')} <span style="float:right">${curve.map((n, i) => `${i === 7 ? '7+' : i}:${n}`).join(' ')}</span></div>
      <div style="display:grid;grid-template-columns:1fr 240px;gap:8px"><div class="row" style="align-content:flex-start">${pool.map((id) => cardTile(id, `<span style="position:absolute;top:24px;right:2px;font-size:11px;background:#000a;border-radius:6px;padding:0 4px">${draft[id] || 0}</span>`, draft[id] ? 'ok' : '')).join('')}</div>
      <div style="background:#0b0f1a;border-radius:8px;padding:6px;max-height:80vh;overflow:auto;font-family:system-ui;font-size:12px">${Object.entries(draft).filter(([, n]) => n > 0).sort((a, b) => cards[a[0]].cost - cards[b[0]].cost).map(([id, n]) => `<div data-rm="${id}" style="cursor:pointer;padding:2px 4px;border-bottom:1px solid #222"><span style="color:#60a5fa">${cards[id].cost}</span> ${esc(cards[id].name)} <b style="float:right">x${n}</b></div>`).join('')}
      <p><button id="save" ${t === 30 ? '' : 'disabled'}>💾 ${L('Save', 'บันทึก')}</button> <button id="reset">${L('Reset', 'รีเซ็ต')}</button> <button id="auto">${L('Auto-fill', 'เติมให้ครบ')}</button></p><p><button id="code">Export Code</button> <button id="imp">Import</button></p><textarea id="codebox" rows="3" style="width:100%;background:#0b0f1a;color:#cbd5e1"></textarea></div></div>`;
    box.querySelector('#dBack').onclick = () => { setMetaRerender(null); back(); };
    box.querySelector('#mLang').onclick = () => toggleLang();
    box.querySelectorAll('[data-card]').forEach((el) => (el.onclick = () => add(el.dataset.card)));
    box.querySelectorAll('[data-rm]').forEach((el) => (el.onclick = () => { const id = el.dataset.rm; draft[id]--; if (!draft[id]) delete draft[id]; msg = ''; render(); }));
    box.querySelector('#save').onclick = () => { const s = loadEcon(); s.decks[heroKey] = { cards: { ...draft } }; saveEcon(s); msg = 'saved'; render(); };
    box.querySelector('#reset').onclick = () => { const s = loadEcon(); delete s.decks[heroKey]; saveEcon(s); draft = { ...h.deck }; msg = 'reset'; render(); };
    box.querySelector('#auto').onclick = () => { for (const id of Object.keys(h.deck)) { while (total() < 30 && (draft[id] || 0) < (rarityOfDeck(cards[id]) === 'legend' ? 1 : 2)) draft[id] = (draft[id] || 0) + 1; } for (const id of pool) { while (total() < 30 && (draft[id] || 0) < (rarityOfDeck(cards[id]) === 'legend' ? 1 : 2)) draft[id] = (draft[id] || 0) + 1; } render(); };
    box.querySelector('#code').onclick = () => { box.querySelector('#codebox').value = 'RO1-' + btoa(unescape(encodeURIComponent(`${heroKey}|${Object.entries(draft).filter(([, q]) => q > 0).map(([id, q]) => `${id}:${q}`).join(',')}`))); };
    box.querySelector('#imp').onclick = () => {
      try {
        const raw = decodeURIComponent(escape(atob(box.querySelector('#codebox').value.trim().replace(/^RO1-/, ''))));
        const [hk, rest] = raw.split('|'); if (hk !== heroKey) throw new Error('class');
        const d = {}; let tot = 0;
        for (const part of rest.split(',')) { const [id, q] = part.split(':'); const c = cards[id], n = parseInt(q, 10); if (!c || c.token || c.type === 'quest' || id.startsWith('tok_') || id.startsWith('sig_') || !allowedInDeck(hk, c) || d[id]) continue; if (c.mvpDrop) { const o = loadEcon().collection[id]; if (!o || o.normal + o.golden === 0) continue; } if (!(n > 0 && n <= (rarityOfDeck(c) === 'legend' ? 1 : 2))) continue; d[id] = n; tot += n; }
        if (tot !== 30) throw new Error('count'); draft = d; msg = 'imported'; render();
      } catch (e) { msg = 'importFail:' + (e && e.message === 'class' ? 'class' : e && e.message === 'count' ? 'count' : 'code'); render(); }
    };
  }
  function add(id) {
    const c = cards[id]; const max = rarityOfDeck(c) === 'legend' ? 1 : 2; const cur = draft[id] || 0;
    const ownedN = c.mvpDrop ? (loadEcon().collection[id] || { normal: 0, golden: 0 }) : null;
    if (c.mvpDrop && (!ownedN || ownedN.normal + ownedN.golden === 0)) msg = 'mvpLocked';
    else if (total() >= 30) msg = 'full'; else if (cur >= max) msg = max === 1 ? 'legendMax' : 'copyMax'; else { draft[id] = cur + 1; msg = ''; }
    render();
  }
}


// ---------- Endless Tower weekly run ----------
// One run every TOWER_RUN_COOLDOWN_DAYS (counted from the run's start): climb floor after floor from the first
// uncleared boss until you lose. Leaving a run match or closing the app mid-match counts as a loss.
export const TOWER_RUN_MS = GAME_RULES.TOWER_RUN_COOLDOWN_DAYS * 86400000;
export function towerOrder() {
  return [...heroesData.MVP_BOSSES].sort((a, b) => (HEROES[a].etFloor || 0) - (HEROES[b].etFloor || 0) || String(HEROES[a].etFloorLabel).localeCompare(String(HEROES[b].etFloorLabel)));
}
export function towerRunInfo(now = Date.now()) {
  const r = loadEcon().etRun || null;
  if (r && r.active) return { state: 'active', run: r, boss: r.boss };
  const nextAt = r && r.startedAt ? r.startedAt + TOWER_RUN_MS : 0;
  return nextAt > now ? { state: 'cooldown', run: r, nextAt } : { state: 'ready', run: r };
}
export function startTowerRun(classId, deckId) {
  const s = loadEcon(), order = towerOrder(), done = s.etCleared || {};
  if (towerRunInfo().state !== 'ready') return null;
  s.etRun = { active: true, startedAt: Date.now(), classId, deckId: deckId || null, boss: order.find((k) => !done[k]) || order[0], wins: 0, inMatch: false };
  saveEcon(s); return s.etRun;
}
const patchRun = (fn) => { const s = loadEcon(); if (s.etRun) { fn(s.etRun); saveEcon(s); } return s.etRun; };
export const setTowerRunInMatch = (v) => patchRun((r) => { r.inMatch = !!v; });
export const towerRunWon = () => patchRun((r) => { const o = towerOrder(); r.wins = (r.wins || 0) + 1; r.boss = o[(o.indexOf(r.boss) + 1) % o.length]; r.inMatch = false; });
export const endTowerRun = () => patchRun((r) => { r.active = false; r.inMatch = false; r.endedAt = Date.now(); });
// app start: a run left "in a match" (tab closed / reloaded mid-fight) is over, so a lost floor cannot be retried
export function recoverTowerRun() { const r = loadEcon().etRun; if (r && r.active && r.inMatch) { endTowerRun(); return true; } return false; }
export function formatCountdown(ms) {
  const m = Math.max(0, Math.ceil(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  return d ? L(`${d}d ${h}h`, `${d} วัน ${h} ชม.`) : h ? L(`${h}h ${mm}m`, `${h} ชม. ${mm} นาที`) : L(`${mm}m`, `${mm} นาที`);
}
