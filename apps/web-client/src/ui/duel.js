// The Hub: main menu, class select and the way into a duel (the duel itself lives in ../match).
import manifest from '@shared/assets-manifest.json';
import cardsData from '@shared/cards.json';
import { DECK_STYLES } from '@shared/starterDecks.js';
import { GAME_RULES } from '@engine/rules.js';
import { loadUnifiedStore } from '../store/useGameStore.js';
import { errorCount, errorReport } from '../errorLog.js';
import { watchLang, toggleLang, isTH, thCardText } from '../classic/i18n.js';
import { mountMeta, RECOMMENDED, styleName, getActiveDeck, loadEcon, setMetaRerender, deckIds, loadDecks, towerRunInfo, startTowerRun, setTowerRunInMatch, recoverTowerRun, savedRunFits, endTowerRun, createStarterDeck, createDeck } from './meta.js';
import { mountPlayScreen, mountCollectionBook } from './hsScreens.js';
import { mountTowerScreen } from './tower.js';
import { canInstall, promptInstall, onInstallChange, checkForUpdate, canOfflineArt, offlineArt, setOfflineArt } from '../pwa.js';
import { versionLabel } from '../version.js';
import { heroMastery, PREVIEW } from './mastery.js';
import { HEROES, L, asset, portrait, esc, patchStore } from '../match/shared.js';
import { isMuted, toggleMuted, isBgmOn, toggleBgm, bgmPlay } from '../match/sound.js';
import { preloadImages } from '../match/images.js';
import { startMatch as openMatch } from '../match/match.js';
import { clearMatch, readMatch } from '../match/savedMatch.js';
import { TUTORIAL } from '../match/tutorial.js';
import { ic } from './icons.js';
import { copyText, ensureMetaTheme, entering, journalSeen, modal, pill, toast, topbar, wireTopbar } from './metaKit.js';

const clsName = (h) => (h && h.className ? L(h.className, h.classNameTH || h.className) : (h && h.name) || ''); // e.g. Returner (hero: Subaru Natsuki)

const CSS = `
.cs-screen{position:fixed;inset:0;z-index:20;overflow-x:hidden;overflow-y:auto;padding:14px 18px 90px;color:#fbe9c8;background:radial-gradient(ellipse at 50% 40%,#7a1424 0%,#4c0a14 46%,#22040a 78%,#0d0104 100%);box-shadow:inset 0 0 160px 40px #000c}
.cs-screen::before{content:'';position:absolute;inset:0;pointer-events:none;opacity:.22;background:repeating-radial-gradient(circle at 30% 30%,rgba(255,255,255,.05) 0 1px,transparent 1px 3px)}
.cs-head{position:relative;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
.cs-head h2{color:#ffe7a8!important;text-shadow:0 2px 0 #3a0610,0 0 14px #ffb54a66}
.cs-body{position:relative;display:grid;grid-template-columns:1fr 300px;gap:18px;align-items:start;margin-top:10px}
.cs-grid{--w:148px;--gx:18px;display:flex;flex-wrap:wrap;justify-content:center;gap:22px var(--gx);padding:12px 4px;margin:0 auto;max-width:calc(var(--per,5) * var(--w) + (var(--per,5) - 1) * var(--gx))}
.dz .cs-arch{all:unset;box-sizing:border-box;position:relative;width:148px;cursor:pointer;display:flex;flex-direction:column;align-items:center;transition:transform .2s;outline:none}
.cs-arch .cs-frame{position:relative;width:148px;height:184px;border-radius:74px 74px 12px 12px;overflow:hidden;padding:6px;background:linear-gradient(180deg,#fff1b0,#d6a33c 30%,#8a5a14 62%,#f5d27a 100%);box-shadow:0 0 0 2px #3a0610,0 10px 22px #000c,inset 0 2px 0 #fff8d0,inset 0 -2px 0 #5a3408}
.cs-arch .cs-frame img{display:block;width:100%;height:100%;object-fit:cover;object-position:center 32%;border-radius:68px 68px 8px 8px;box-shadow:inset 0 0 22px #000}
.cs-arch .cs-frame::after{content:'';position:absolute;inset:6px;border-radius:68px 68px 8px 8px;box-shadow:inset 0 0 24px 6px #000b;pointer-events:none}
.cs-arch .cs-name{margin-top:-4px;z-index:2;min-width:120px;padding:5px 10px;text-align:center;font:900 14px/1.1 Georgia,'Noto Sans Thai',serif;letter-spacing:.5px;color:#fff;background:linear-gradient(180deg,#2b0610,#14020a);border:2px solid #d6a33c;border-radius:6px;text-shadow:0 1px 2px #000;box-shadow:0 4px 10px #000a}
.cs-arch .cs-prog{margin-top:4px;font:700 11px system-ui,'Noto Sans Thai',sans-serif;color:#ffd79a;text-shadow:0 1px 2px #000}
.cs-arch .cs-medal{position:absolute;left:-8px;top:146px;z-index:3;width:42px;height:42px;border-radius:50%;overflow:hidden;border:3px solid #e8b94a;box-shadow:0 0 0 2px #3a0610,0 4px 10px #000c;background:radial-gradient(circle at 40% 35%,#ffe9a8,#b8862c 55%,#4a2a08)}
.cs-arch .cs-medal img{width:100%;height:100%;object-fit:cover}
.cs-arch:hover,.cs-arch.sel{transform:translateY(-8px)}
.cs-arch:hover .cs-frame,.cs-arch.sel .cs-frame{box-shadow:0 0 0 2px #3a0610,0 0 22px 6px #ffcf5acc,0 14px 26px #000c,inset 0 2px 0 #fff8d0}
.cs-arch.sel .cs-name{border-color:#ffe58a;box-shadow:0 0 14px #ffcf5a}
.cs-arch:focus-visible .cs-frame{box-shadow:0 0 0 3px #fff,0 0 22px 6px #ffcf5acc}
.cs-arch.golden .cs-frame{background:linear-gradient(115deg,transparent 0 46%,rgba(255,250,224,.95) 48%,rgba(255,231,150,.45) 49%,transparent 50.5%) -160% 0/260% 100% no-repeat,linear-gradient(180deg,#fff3b8 0%,#f7d56b 10%,#c88f22 30%,#6b4208 52%,#4a2c04 62%,#c88f22 78%,#f7d56b 92%,#a8721a 100%);box-shadow:0 0 0 2px #2a1802,inset 0 0 0 1.5px #fff3b8,0 0 18px 4px rgba(200,143,34,.6),0 10px 22px #000c;animation:csGoldSweep 7.5s cubic-bezier(.5,0,.4,1) infinite}
@keyframes csGoldSweep{0%,72%{background-position:-160% 0,0 0}100%{background-position:260% 0,0 0}}
@media (prefers-reduced-motion:reduce){.cs-arch.golden .cs-frame{animation:none}}
@keyframes csAura{from{transform:rotate(0)}to{transform:rotate(360deg)}}
.cs-detail{position:sticky;top:10px;min-height:260px;padding:14px;border-radius:14px;background:linear-gradient(180deg,#2a0610ee,#12020aee);border:2px solid #b8862c;box-shadow:0 10px 26px #000c;font-family:system-ui,'Noto Sans Thai',sans-serif;font-size:13px;line-height:1.4}
.cs-detail h3{margin:0 0 8px;font:900 20px Georgia,'Noto Sans Thai',serif;color:#ffe7a8}
.cs-detail .cs-sec{margin-top:10px;padding-top:8px;border-top:1px solid #ffffff1c}
.cs-detail .cs-sec>b{display:block;color:#ffcf6a;font-size:11.5px;letter-spacing:.8px;text-transform:uppercase;margin-bottom:3px}
.cs-detail small{color:#e0c9a8}
.cs-pw{display:flex;gap:8px;align-items:center}.cs-pw img{width:44px;height:44px;border-radius:50%;object-fit:cover;border:2px solid #d6a33c}
.cs-bar{height:8px;margin:6px 0 4px;border-radius:99px;background:#00000066;overflow:hidden}.cs-bar i{display:block;height:100%;background:linear-gradient(90deg,#ffcf5a,#fff1b0)}
.cs-foot{position:fixed;left:0;right:0;bottom:0;z-index:5;display:flex;justify-content:center;padding:12px;background:linear-gradient(0deg,#0d0104f2,transparent)}
.dz .cs-go{padding:12px 46px;font-size:18px;background:linear-gradient(180deg,#ffd76a,#c98a12);color:#2a1402;border:2px solid #fff1b0;box-shadow:0 0 18px #ffb02e88}
.cs-foot{gap:12px;flex-wrap:wrap}
.dz .cs-go.cs-starter,.dz .cs-go.cs-scratch{padding:10px 24px;font-size:16px;min-height:46px}
.dz .cs-go.cs-scratch{background:linear-gradient(180deg,#4a3420,#24170b);color:#ffe7a8;border-color:#c99d56;box-shadow:none}
.dz .cs-go:disabled{filter:grayscale(.7) brightness(.7);cursor:default}
.dz .cs-go:disabled{opacity:.45;box-shadow:none}
@media (max-width:820px){.cs-body{grid-template-columns:1fr}.cs-detail{position:static}.cs-grid{--w:104px;--gx:10px;gap:16px 10px}.dz .cs-arch{width:104px}.cs-arch .cs-frame{width:104px;height:130px;border-radius:52px 52px 10px 10px;padding:4px}.cs-arch .cs-frame img,.cs-arch .cs-frame::after{border-radius:48px 48px 7px 7px}.cs-arch .cs-frame::after{inset:4px}.cs-arch .cs-name{min-width:0;width:104px;font-size:11.5px;padding:4px}.cs-arch .cs-medal{width:32px;height:32px;top:100px;left:-6px}.cs-screen{padding:10px 8px 84px}}
button,input,textarea,select{font-family:inherit}
#roRotate{display:none;position:fixed;inset:0;z-index:2147483000;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center;background:radial-gradient(ellipse at 50% 40%,#2a1a08,#070d1c 70%);color:#ffe7a8;font:800 15px system-ui,'Noto Sans Thai',sans-serif}
#roRotate b{font:900 24px Georgia,'Noto Sans Thai',serif;color:#fff1c8}
#roRotate span{color:#e0c9a8;max-width:300px}
#roRotate button{margin-top:10px;padding:10px 22px;border-radius:12px;border:2px solid #c99d56;background:linear-gradient(#3a2e17,#241b0c);color:#fde68a;font:800 14px inherit}
#roRotate .rh-phone{width:64px;height:108px;border:5px solid #ffd76a;border-radius:14px;position:relative;animation:rhTurn 2.2s ease-in-out infinite;box-shadow:0 0 22px #ffb02e88}
#roRotate .rh-phone i{position:absolute;left:50%;bottom:6px;width:14px;height:4px;margin-left:-7px;border-radius:2px;background:#ffd76a}
@keyframes rhTurn{0%,20%{transform:rotate(0)}55%,80%{transform:rotate(-90deg)}100%{transform:rotate(-90deg)}}
@media (orientation:portrait) and (pointer:coarse){body.in-duel #roRotate:not(.dismissed){display:flex}}
.mull-loading{display:flex;gap:10px;justify-content:center;padding:18px}
.mull-loading i{width:60px;height:84px;border-radius:8px;background:linear-gradient(110deg,#1a2036 30%,#3a4a7a 50%,#1a2036 70%);background-size:220% 100%;animation:mlShim 1.1s linear infinite;border:2px solid #3a4a7a}
@keyframes mlShim{from{background-position:120% 0}to{background-position:-120% 0}}
.dz{max-width:1120px;margin:0 auto;padding:8px;user-select:none;color:#f7efe0;font-family:Georgia,'Times New Roman','Noto Sans Thai',serif}
.dz h2{margin:6px 0;color:#fde68a}
.dz button{cursor:pointer;border:1px solid #c99d56;background:linear-gradient(#3a2e17,#241b0c);color:#fde68a;border-radius:8px;padding:8px 14px;font-weight:bold;font-family:inherit}
.dz button:hover:not(:disabled){filter:brightness(1.25)}
.dz button:disabled{opacity:.4;cursor:default}
.dz .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px}
.dz .pick{background:#141926;border:2px solid #3a3f55;border-radius:12px;padding:8px;text-align:center;cursor:pointer}
.dz .pick:hover{border-color:#c99d56}
.dz .pick img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;background:radial-gradient(circle at 50% 40%,#3a4a7a,#141926 70%)}
.dz img{background-color:#1a1f30}
.dz .pick small{color:#93c5fd;display:block;font-size:11px}
.dz .pick.done{border-color:#22c55e}
.dz .row{display:flex;gap:6px;justify-content:center;align-items:center;min-height:128px;flex-wrap:wrap}
.dz .hero{width:200px;background:#141926;border:2px solid #3a3f55;border-radius:12px;padding:4px;text-align:center;position:relative;font-size:12px}
.dz .hero img{width:60px;height:60px;border-radius:50%;object-fit:cover}
.dz .hero.t{border-color:#ef4444;cursor:crosshair;box-shadow:0 0 14px #ef4444}
.dz .hero.boss{border-color:#a855f7}
.dz .bar{display:flex;gap:10px;justify-content:center;align-items:center;font-size:13px;flex-wrap:wrap;margin:2px 0}
.dz .card{width:92px;height:128px;border-radius:10px;border:2px solid #6b5a33;background:#141926;position:relative;overflow:hidden;cursor:pointer;font-size:10px;flex:none}
.dz .card img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.92}
.dz .card .n{position:absolute;left:0;right:0;bottom:0;background:#000b;padding:2px;text-align:center;font-size:10px;line-height:1.1}
.dz .card .cost{position:absolute;top:2px;left:2px;background:#2563eb;border-radius:50%;width:20px;height:20px;text-align:center;line-height:20px;font-weight:bold;font-size:12px}
.dz .card .a{position:absolute;bottom:24px;left:2px;background:#d97706;border-radius:50%;width:20px;height:20px;text-align:center;line-height:20px;font-weight:bold;font-size:12px}
.dz .card .h{position:absolute;bottom:24px;right:2px;background:#dc2626;border-radius:50%;width:20px;height:20px;text-align:center;line-height:20px;font-weight:bold;font-size:12px}
.dz .card .el{position:absolute;top:2px;right:2px;font-size:12px}
.dz .card .kw{position:absolute;top:24px;left:2px;font-size:10px;text-shadow:0 0 3px #000}
.dz .card.ok{border-color:#22c55e;box-shadow:0 0 10px #22c55e}
.dz .card.sel{border-color:#fde047;box-shadow:0 0 14px #fde047;transform:translateY(-6px)}
.dz .card.t{border-color:#ef4444;box-shadow:0 0 14px #ef4444;cursor:crosshair}
.dz .card.taunt{outline:3px solid #9ca3af}
.dz .card.shield{box-shadow:0 0 0 3px #fde68a inset}
.dz .card.frozen{filter:saturate(.4) brightness(1.2) hue-rotate(160deg)}
.dz .card.loc{width:100px;border-color:#38bdf8;border-radius:50px 50px 10px 10px}
.dz .card.quest{border-color:#fbbf24}
.dz .flash{animation:fl .35s}@keyframes fl{0%{filter:brightness(2.5)}100%{filter:none}}
.dz .log{height:90px;overflow:auto;background:#0b0f1a;border-radius:8px;padding:6px;font-size:12px;color:#cbd5e1;margin-top:6px;font-family:system-ui,'Noto Sans Thai',sans-serif}
.dz .tip{min-height:30px;background:#141926;border-radius:8px;padding:6px;font-size:12px;color:#fde68a;margin:4px 0;font-family:system-ui,'Noto Sans Thai',sans-serif}
.dz .modal{position:fixed;inset:0;background:#000c;display:flex;flex-direction:column;gap:14px;align-items:center;justify-content:center;z-index:9;padding:12px;text-align:center}
.dz .modal .cards{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}
.dz .modal .card{width:130px;height:180px}
.dz .big{font-size:34px}
.dz .tag{display:inline-block;background:#1e293b;border-radius:10px;padding:1px 7px;margin:0 2px}
`;

let DIFF = 'normal'; try { DIFF = localStorage.getItem('ro_duel_diff_v2') === 'mvp' ? 'mvp' : 'normal'; } catch {}
const store = () => loadUnifiedStore();
const powerArtOf = (id) => asset(manifest.CARD_ARTS[(HEROES[id] && HEROES[id].power && HEROES[id].power.artKey) || ''] || manifest.PORTRAITS[id] || manifest.PORTRAITS.swordsman);
const classImages = () => Object.keys(HEROES).filter((k) => HEROES[k].selectable).flatMap((k) => [portrait(k), powerArtOf(k)]);
// Hero Mastery (thresholds live in GAME_RULES)
const masteryOf = (w) => heroMastery(w); // includes the ?preview=golden owner preview
const masteryLabel = (w) => { const m = masteryOf(w);
  if (m.golden) return L(`★ Golden Hero · ${w} wins`, `★ ฮีโร่ทอง · ชนะ ${w}`);
  return L(`Wins: ${w} / ${GAME_RULES.GOLDEN_HERO_WINS}`, `ชนะ: ${w} / ${GAME_RULES.GOLDEN_HERO_WINS}`); };
// the deck a class plays with (saved custom deck, else the starter deck), with golden copies from the collection
const deckIdsFor = (heroKey) => getActiveDeck(heroKey) || Object.entries(HEROES[heroKey].deck || {}).flatMap(([id, n]) => Array(n).fill(id));
const goldenDeck = (heroKey) => goldenFromIds(deckIdsFor(heroKey));
// golden copies from the collection, up to the owned count (e.g. 2 in deck, 1 golden owned -> 1 golden + 1 normal)
function goldenFromIds(ids) {
  const col = loadEcon().collection || {}, used = {};
  return ids.map((id) => { const have = (col[id] && col[id].golden) || 0; used[id] = used[id] || 0; if (used[id] < have) { used[id]++; return { id, golden: true }; } return id; });
}
const goldenCopies = (ids) => { const col = loadEcon().collection || {}, c = {}; let n = 0; for (const id of ids) { c[id] = (c[id] || 0) + 1; if (c[id] <= ((col[id] && col[id].golden) || 0)) n++; } return n; };

// a save nobody has played on yet (ro_qa_no_tutorial: the browser tests start from fresh saves all the time)
let WELCOMED = false;
const isNewSave = (s) => { try { if (localStorage.getItem('ro_qa_no_tutorial')) return false; } catch {} return !s.tutorialDone && !(s.stats && s.stats.games) && !s.packsOpened && !Object.keys(s.etCleared || {}).length; };
// the match that was closed before it ended, if it can still be played on
function waiting() { const m = readMatch(); if (m && (!HEROES[m.mine] || !HEROES[m.opp] || (m.opts.towerRun && !savedRunFits(m)))) { clearMatch(); return null; } return m; }
let RUN_RECOVERED = false, OFFERED = false; // offered once per visit, and again when a new match is started
let offInstall = null; // Install-pill subscription (one per page)
export function mountHub(root) {
  if (!RUN_RECOVERED) { RUN_RECOVERED = true; recoverTowerRun(waiting()); }
  if (!document.getElementById('dz-css')) { const s = document.createElement('style'); s.id = 'dz-css'; s.textContent = CSS; document.head.appendChild(s); }
  const box = document.createElement('div'); box.className = 'dz'; root.innerHTML = ''; root.appendChild(box);
  ensureMetaTheme();
  watchLang(document.body);
  if (PREVIEW && !document.getElementById('roPreview')) { const pb = document.createElement('div'); pb.id = 'roPreview'; pb.textContent = 'PREVIEW · Golden Hero (not saved)'; pb.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:3000;padding:4px 10px;border-radius:8px;background:rgba(120,80,0,.85);border:1px solid #ffd76a;color:#fff3c8;font:700 12px system-ui,sans-serif;pointer-events:none'; document.body.appendChild(pb); }
  hub();

  // Thai glyphs come from a web font: once it has loaded, redraw the Hub so its buttons never keep fallback-blank text
  // the browser fetches a font only when a page first shows its letters, so ask for the Thai one now (switching language is then instant)
  if (document.fonts && document.fonts.load) for (const w of [400, 700, 900]) document.fonts.load(`${w} 16px "Noto Sans Thai"`, 'ไทย').catch(() => {});
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (box.isConnected && box.querySelector('#bDuel')) hub(); }).catch(() => {});
  function hub() {
    if (!offInstall) offInstall = onInstallChange(() => { if (box.isConnected && box.querySelector('.hwb') && box.style.display !== 'none') hub(); }); // show/hide the Install pill
    preloadImages([...classImages(), asset(manifest.CARD_ARTS.ro_booster_pack), asset('/assets/cardback.webp')], 4000);
    document.body.classList.remove('in-duel');
    const s = store();
    const questsOpen = !journalSeen() && loadEcon().quests.some((q) => !q.done);
    const mode = (id, icon, name, sub, soon) => `<button class="hwb-main${soon ? ' soon' : ''}" id="${id}" type="button"><span class="hwb-ic">${ic(icon)}</span><span class="hwb-tx"><b>${name}</b><small>${sub}</small></span>${soon ? `<i class="hwb-soon">${L('Coming Soon', 'เร็ว ๆ นี้')}</i>` : '<i class="hwb-go" aria-hidden="true"></i>'}</button>`;
    const dock = (id, icon, name, badge = '') => `<button class="hwb-sign" id="${id}" type="button">${ic(icon)}<span>${name}</span>${badge}</button>`;
    // 3 modes on the monolith, 4 screens on the dock under it, resources + sound + language in the corner
    box.innerHTML = `<div class="hwb meta-stage bg-hub${entering(box, '.hwb')}"><div class="meta-embers" aria-hidden="true">${'<i></i>'.repeat(14)}</div>
      <div class="hwb-corner"><button id="bInstall" class="hwb-pill install" type="button" ${canInstall() ? '' : 'hidden'}>${ic('install')}<span>${L('Install', 'ติดตั้งแอป')}</span></button>${pill('gold', `${s.gold} G`, 'Gold', 'hwb-res')}${pill('dust', s.dust || 0, 'Arcane Dust', 'hwb-res dust')}
        <button id="bMute" class="hwb-pill icon" type="button" aria-label="${isMuted() ? L('Sound off', 'ปิดเสียง') : L('Sound on', 'เปิดเสียง')}">${ic(isMuted() ? 'soundOff' : 'soundOn')}</button><button id="bLang" class="hwb-pill" type="button">${ic('globe')}<span>${isTH() ? 'ไทย' : 'EN'}</span></button><button id="bSet" class="hwb-pill icon" type="button" aria-label="${L('Settings', 'ตั้งค่า')}">${ic('gear')}</button></div>
      <div class="hwb-box"><div class="hwb-title"><span>RO CARD DUEL</span></div>
        ${mode('bDuel', 'sword', L('RO Duel', 'ดวลการ์ด RO'), L('Choose your deck and duel the AI', 'เลือกเด็คแล้วดวลกับ AI'))}
        ${mode('bTower', 'tower', L('Endless Tower', 'หอคอยไร้สิ้นสุด'), L('Climb 23 MVP bosses · Weekly Run', 'ไต่ 23 บอส MVP · ลงได้สัปดาห์ละครั้ง'))}
        ${mode('bPvp', 'shield', L('PvP Arena', 'สนาม PvP'), L('Duel other players', 'ดวลกับผู้เล่นคนอื่น'), true)}</div>
      <nav class="hwb-bar">${dock('bCol', 'book', L('My Collection', 'คลังการ์ด'))}${dock('bPacks', 'pack', L('Open Packs', 'เปิดซอง'), s.packs ? `<i class="hwb-count">${s.packs}</i>` : '')}${dock('bShop', 'shop', L('Shop', 'ร้านค้า'))}${dock('bJournal', 'quest', L('Journal', 'เควสต์'), questsOpen ? '<i class="hwb-dot"></i>' : '')}</nav>
      <button id="bVer" class="hwb-ver" type="button" title="${L('Check for updates', 'ตรวจหาอัปเดต')}">${versionLabel()} ${ic('refresh')}</button></div>`;
    setMetaRerender(() => { if (box.isConnected && box.querySelector('#bDuel')) hub(); });
    box.querySelector('#bDuel').onclick = () => playScreen('duel');
    box.querySelector('#bTower').onclick = () => tower();
    box.querySelector('#bPvp').onclick = () => toast(L('PvP Arena is coming in a future update. Stay tuned!', 'สนาม PvP กำลังมาในอัปเดตถัดไป รอติดตามนะ!'));
    box.querySelector('#bLang').onclick = () => toggleLang();
    if (box.querySelector('#bInstall')) box.querySelector('#bInstall').onclick = () => promptInstall();
    box.querySelector('#bVer').onclick = () => checkForUpdate();
    box.querySelector('#bMute').onclick = () => { toggleMuted(); hub(); };
    box.querySelector('#bShop').onclick = () => mountMeta(box, 'shop', hub);
    box.querySelector('#bJournal').onclick = () => mountMeta(box, 'journal', hub);
    box.querySelector('#bPacks').onclick = () => mountMeta(box, 'packs', hub);
    box.querySelector('#bCol').onclick = () => collectionBook();
    box.querySelector('#bSet').onclick = () => settings();
    if (!OFFERED) { OFFERED = true; if (waiting()) return offer(); }
    if (!WELCOMED && !waiting() && isNewSave(s)) { WELCOMED = true; welcome(); }
  }
  // ---------- a match that was closed before it ended ----------
  // instead: what the player was about to start (runs once the old match is given up)
  function offer(instead) {
    const m = waiting(); if (!m) return instead && instead();
    const run = m.opts.towerRun, w = modal({ title: L('Continue your match?', 'เล่นแมตช์ที่ค้างต่อไหม?'),
      body: `<div class="wl-art" aria-hidden="true"><img src="${portrait(m.g.players[0].heroId)}" alt=""><i>VS</i><img src="${portrait(m.g.players[1].heroId)}" alt=""></div><p><b>${esc(HEROES[m.g.players[0].heroId]?.name || '')} VS ${esc(HEROES[m.opp].name)}</b> · ${L('Turn', 'เทิร์น')} ${Math.max(1, Math.ceil(m.g.turn / 2))} · ${L('Health', 'เลือด')} ${m.g.players[0].hp} : ${m.g.players[1].hp}${run ? ` · ${L('Weekly Run', 'หอคอยประจำสัปดาห์')}` : ''}</p>${run ? `<p>${L('Giving up ends your Weekly Run.', 'ถ้ายอมแพ้ การลงหอคอยประจำสัปดาห์จะจบ')}</p>` : ''}
        <div class="mm-row"><button class="mt-btn" data-drop type="button">${L('Give up', 'ยอมแพ้')}</button><button class="mt-btn gold" data-cont type="button">${ic('sword')}<span>${L('Continue', 'เล่นต่อ')}</span></button></div>` });
    w.el.querySelector('[data-drop]').onclick = () => { if (run) endTowerRun(); clearMatch(); w.close(); if (instead && !run) instead(); else hub(); };
    w.el.querySelector('[data-cont]').onclick = () => { w.close(); goOn(); };
  }
  function goOn() {
    const m = waiting(); if (!m) return hub();
    let ok = false; try { ok = play(m.mine, m.opp, m.opts, m); } catch (e) { console.error('saved match', e); clearMatch(); return location.reload(); } // half open: start clean (a Weekly Run keeps its floor)
    if (!ok) { clearMatch(); recoverTowerRun(null); hub(); toast(L('That match could not be continued after the update.', 'เล่นแมตช์นั้นต่อไม่ได้หลังอัปเดต')); }
  }
  // ---------- first duel ----------
  const tutorial = () => startMatch(TUTORIAL.mine, TUTORIAL.foe, { tutorial: true });
  function welcome() {
    let go = false; const m = modal({ title: L('Welcome to RO Card Duel', 'ยินดีต้อนรับสู่ RO Card Duel'), onClose: () => { if (!go) { patchStore((x) => { x.tutorialDone = true; }); toast(L('You can play the tutorial any time in Settings', 'เล่นบทเรียนได้ทุกเมื่อในเมนูตั้งค่า')); } },
      body: `<div class="wl-art" aria-hidden="true"><img src="${portrait(TUTORIAL.mine)}" alt=""><i>VS</i><img src="${portrait(TUTORIAL.foe)}" alt=""></div><p>${L('Win your first duel in about a minute. We will show you each move.', 'ชนะดวลแรกในราว 1 นาที เราจะชี้ให้ดูทีละตา')}</p>
        <div class="mm-row wl-row"><button class="mt-btn" data-lang type="button">${ic('globe')}<span>${isTH() ? 'EN' : 'ไทย'}</span></button><button class="mt-btn" data-skip type="button">${L('Skip', 'ข้าม')}</button><button class="mt-btn gold" data-go type="button">${ic('sword')}<span>${L('Start', 'เริ่มเลย')}</span></button></div>` });
    m.el.querySelector('[data-go]').onclick = () => { go = true; m.close(); tutorial(); }; m.el.querySelector('[data-skip]').onclick = () => m.close(); m.el.querySelector('[data-lang]').onclick = () => { go = true; m.close(); toggleLang(); welcome(); };
  }
  // after: what to redraw when the window closes (the Hub, or the screen it was opened from)
  function settings(after = () => { if (box.isConnected && box.querySelector('#bDuel')) hub(); }) {
    const timer = () => { try { return localStorage.getItem('ro_turn_timer_v1') === '1'; } catch { return false; } }, row = (id, icon, name, on) => `<button class="st-row" data-set="${id}" type="button" ${on == null ? '' : `role="switch" aria-checked="${on}"`}>${ic(icon)}<span>${name}</span>${on == null ? '<em class="st-go" aria-hidden="true"></em>' : `<em class="st-sw${on ? ' on' : ''}" aria-hidden="true"></em>`}</button>`;
    const body = () => `${row('snd', isMuted() ? 'soundOff' : 'soundOn', L('Sound', 'เสียง'), !isMuted())}${row('bgm', 'music', L('Music', 'เพลง'), isBgmOn())}${row('time', 'clock', L('Turn timer in solo duels', 'จับเวลาเทิร์นตอนเล่นคนเดียว'), timer())}${canOfflineArt() ? row('art', 'install', L('Offline art (about 50 MB)', 'ภาพสำหรับเล่นออฟไลน์ (ราว 50 MB)'), !!offlineArt()) : ''}${row('lang', 'globe', L('Language: English', 'ภาษา: ไทย'))}${row('tut', 'sword', L('Replay the tutorial', 'เล่นบทเรียนอีกครั้ง'))}${errorCount() ? row('err', 'copy', L(`Copy error report (${errorCount()})`, `คัดลอกรายงานข้อผิดพลาด (${errorCount()})`)) : ''}`;
    const m = modal({ title: L('Settings', 'ตั้งค่า'), body: `<div class="st-list">${body()}</div>`, onClose: after }), list = m.el.querySelector('.st-list');
    list.onclick = (e) => { const b = e.target.closest('[data-set]'); if (!b) return; const k = b.dataset.set;
      if (k === 'tut') { m.close(); return tutorial(); } if (k === 'err') return copyText(errorReport()); if (k === 'lang') { m.close(); toggleLang(); return settings(after); }
      if (k === 'snd') toggleMuted(); else if (k === 'bgm') { toggleBgm(); bgmPlay(false); } else if (k === 'art') setOfflineArt(!offlineArt()); else { try { localStorage.setItem('ro_turn_timer_v1', timer() ? '0' : '1'); } catch {} } list.innerHTML = body(); list.querySelector(`[data-set="${k}"]`).focus(); };
  }

  // Hearthstone-style class select: crimson velvet backdrop, gold arched portraits, details panel, mastery progress.
  // Choose Your Deck -> Play (Duel VS AI or Endless Tower with the chosen deck)
  function playScreen(mode, towerBoss) {
    mountPlayScreen(box, {
      mode, getDiff: () => DIFF, setDiff: (d) => { DIFF = d === 'mvp' ? 'mvp' : 'normal'; try { localStorage.setItem('ro_duel_diff_v2', DIFF); } catch {} },
      onPlay: (deck, m) => {
        const ids = deckIds(deck);
        if (m === 'tower') return towerBoss ? startMatch(deck.classId, towerBoss, { deckIds: ids, tower: true }) : tower(deck);
        const opps = Object.keys(HEROES).filter((k) => HEROES[k].selectable && k !== deck.classId);
        startMatch(deck.classId, opps[Math.floor(Math.random() * opps.length)], { deckIds: ids });
      },
      openSettings: (redraw) => settings(redraw),
      onBack: towerBoss ? () => tower(null, towerBoss) : hub, openCollection: (id) => collectionBook(id || undefined),
      // empty deck slot: pick a class -> its Starter Original (selected, back here ready to Play) or an empty deck to build
      newDeck: (m) => pickClass((k, how) => { if (how !== 'scratch') { createStarterDeck(k, how); playScreen(m, towerBoss); } else { const d = createDeck(k, L(`Custom ${HEROES[k].name}`, `เด็ค ${HEROES[k].name}`)); collectionBook(d && d.id); } }, ['New Deck — Choose a class', 'เด็คใหม่ — เลือกคลาส'], null, () => playScreen(m, towerBoss), { newDeck: true }), openJournal: () => mountMeta(box, 'journal', () => playScreen(mode, towerBoss))
    });
  }
  function collectionBook(editDeckId) {
    mountCollectionBook(box, { onBack: hub, editDeckId, pickClass: (cb) => pickClass(cb, ['New Deck — Choose a class', 'เด็คใหม่ — เลือกคลาส'], null, () => collectionBook(), { newDeck: true }) });
  }

  // opts.newDeck: one of the three recommended decks (30/30, 1 click) or an empty deck
  const STYLE_INFO = {
    balanced: { say: () => L('A bit of everything', 'ครบทุกทาง'), icon: '<path d="M12 3v17M6 20h12M4 7h16M4 7l-2.5 6h5zM20 7l-2.5 6h5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>' },
    aggro: { say: () => L('Fast, hits the Hero', 'เร็ว ตีฮีโร่'), icon: '<path d="M20 3l-9.5 9.5M20 3h-4.5L8 10.5l5.5 5.5L21 8.5V3zM5 13l6 6M7.5 16.5L3 21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>' },
    control: { say: () => L('Slow, holds the board', 'ช้า คุมกระดาน'), icon: '<path d="M12 3l7.5 3v5.5c0 4.6-3.2 7.9-7.5 9.5-4.3-1.6-7.5-4.9-7.5-9.5V6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' }
  };
  // the worlds the heroes come from, one page each. The signs are our own drawings
  const WORLDS = [
    { id: 'ro', name: 'Ragnarok', icon: '<path d="M4 3l9 9-2 2-9-9V3zM20 3h2v2l-9 9-2-2zM6.500 13.500l4 4-2 2-1.500-1.500L4 21l-1-1 3-3-1.500-1.500zM17.500 13.500l2 2L18 17l3 3-1 1-3-3-1.500 1.500-2-2z"/>' },
    { id: 'rezero', name: 'Re:Zero', icon: '<path d="M12 4a8 8 0 1 1-7.700 5.800l1.900.6A6 6 0 1 0 12 6v3L7 5l5-4zM11 8h2v4l3 2-1 1.700-4-2.500z"/>' },
    { id: 'jjk', name: 'Jujutsu Kaisen', icon: '<path d="M12 5c5 0 9 4 10.500 7C21 15 17 19 12 19S3 15 1.500 12C3 9 7 5 12 5zm0 2.200A4.800 4.800 0 1 0 12 16.800 4.800 4.800 0 0 0 12 7.200zm0 2.300 1 1.700 2 .1-1 1.700.9 1.700-2-.1-.9 1.700-1-1.700-2-.1 1-1.700-.9-1.700 2 .1z"/>' },
    { id: 'sl', name: 'Solo Leveling', icon: '<path d="M3 3l4 5 5-3 5 3 4-5-1 8-3 2v3l-3 5-2-3-2 3-3-5v-3l-3-2zM8 11l3 2-2 1zM16 11l-3 2 2 1z"/>' }
  ];
  let lastWorld = 'ro';
  const PHONE = matchMedia('(orientation:landscape) and (max-height:520px)'); // same query as the phone block of the class picker in metaTheme.css
  function pickClass(cb, title, sel, onBack = hub, opts = {}) {
    setMetaRerender(() => { if (box.isConnected && box.querySelector('.cs-screen')) pickClass(cb, title, chosen, onBack, opts); });
    const all = Object.keys(HEROES).filter((k) => HEROES[k].selectable), facOf = (k) => HEROES[k].faction || 'ro', worlds = WORLDS.filter((w) => all.some((k) => facOf(k) === w.id));
    const st = store(), wins = st.classWins || {};
    const world = sel && all.includes(sel) ? facOf(sel) : lastWorld, ids = all.filter((k) => facOf(k) === (worlds.some((w) => w.id === world) ? world : 'ro')); // one world at a time
    const styleBtn = (s) => `<button type="button"${s === 'balanced' ? ' id="csStarter"' : ''} class="cs-go cs-style st-${s}" data-style="${s}"><svg viewBox="0 0 24 24" aria-hidden="true">${STYLE_INFO[s].icon}</svg><b>${styleName(s)}</b><small></small></button>`;
    let chosen = sel && ids.includes(sel) ? sel : ids[0]; // one is always picked: the panel is never empty and the buttons always work
    const arch = (id) => { const m = masteryOf(wins[id] || 0), h = HEROES[id];
      return `<button type="button" class="cs-arch${m.golden ? ' golden' : ''}${chosen === id ? ' sel' : ''}" data-id="${id}">
        <span class="cs-frame"><img src="${portrait(id)}" alt=""></span>
        <span class="cs-medal"><img src="${powerArtOf(id)}" alt="" decoding="async" onerror="this.onerror=null;this.src='${portrait(id)}'"></span>
        <span class="cs-name">${esc(clsName(h))}</span><span class="cs-prog">${masteryLabel(wins[id] || 0)}</span></button>`; };
    box.innerHTML = `<div class="cs-screen meta-stage bg-hub crimson${entering(box, '.cs-screen')}">${topbar({ title: L(...title), icon: 'crown', s: st, back: 'back', lang: 'csLang' })}
      <div class="cs-body"><div class="cs-grid">${ids.map(arch).join('')}</div>
      <aside class="cs-detail" id="csDetail"></aside></div>
      <div class="cs-foot">${opts.newDeck ? `<div class="cs-styles">${DECK_STYLES.map(styleBtn).join('')}</div><button id="csScratch" class="cs-go cs-scratch">${L('Build from Scratch', 'จัดเองตั้งแต่ต้น')}</button>` : `<button id="csGo" class="cs-go">${L('Choose', 'เลือกคลาสนี้')}</button>`}</div></div>`;
    { const bar = document.createElement('div'); bar.className = 'cs-facs'; bar.setAttribute('role', 'tablist'); bar.innerHTML = worlds.map((w) => `<button type="button" role="tab" class="cs-fac${facOf(chosen) === w.id ? ' on' : ''}" data-fac="${w.id}" aria-selected="${facOf(chosen) === w.id}" title="${w.name}" aria-label="${w.name}"><svg viewBox="0 0 24 24" aria-hidden="true">${w.icon}</svg><span>${w.name}</span></button>`).join('');
      box.querySelector('.cs-screen').firstElementChild.after(bar); bar.querySelectorAll('.cs-fac').forEach((b) => (b.onclick = () => { if (b.classList.contains('on')) return; lastWorld = b.dataset.fac; pickClass(cb, title, all.find((k) => facOf(k) === b.dataset.fac), onBack, opts); })); }
    const detail = (id) => {
      const el = box.querySelector('#csDetail');
      const h = HEROES[id], pw = h.power || {}, w = wins[id] || 0, m = masteryOf(w);
      const custom = getActiveDeck(id), golden = goldenCopies(deckIdsFor(id));
      el.innerHTML = `<h3>${esc(h.name)}${h.className ? ` · <span style="white-space:nowrap">${esc(clsName(h))}</span>` : ''}</h3>
        <div class="cs-sec"><b>${L('Hero Power', 'สกิลฮีโร่')}</b><div class="cs-pw"><img src="${powerArtOf(id)}" alt="" onerror="this.onerror=null;this.src='${portrait(id)}'"><div><b>${esc(pw.name || '')}</b> · ${pw.cost ?? ''} ${L('Mana', 'มานา')}<br><small>${isTH() ? (pw.textTH || thCardText(pw.text || '')) : (pw.text || '')}</small></div></div></div>
        <div class="cs-sec"><b>${L('Job path', 'สายอาชีพ')}</b><div>${esc(h.path || '-')}</div>${(h.tags || []).length ? `<small>${esc(h.tags.join(' · '))}</small>` : ''}</div>
        <div class="cs-sec"><b>${L('Hero Mastery', 'ความชำนาญฮีโร่')}</b><div>${masteryLabel(w)}</div>
          <div class="cs-bar"><i style="width:${Math.min(100, (100 * w) / GAME_RULES.GOLDEN_HERO_WINS)}%"></i></div>
          <small>${m.golden ? L('★ Golden Hero + Golden Hero Power unlocked', '★ ปลดล็อกฮีโร่ทอง + สกิลฮีโร่ทองแล้ว') : L(`Golden Hero at ${GAME_RULES.GOLDEN_HERO_WINS} wins`, `ฮีโร่ทองเมื่อชนะ ${GAME_RULES.GOLDEN_HERO_WINS} ครั้ง`)}</small></div>
        <div class="cs-sec"><b>${L('Deck', 'เด็ค')}</b><div>${custom ? L('Custom deck (30)', 'เด็คที่จัดเอง (30 ใบ)') : L('Starter deck', 'เด็คเริ่มต้น')}${golden ? ` · ${golden} ${L('golden', 'ใบทอง')}` : ''}</div></div>`;
    };
    // each recommended deck says how fast it is for the class being looked at
    const styles = (id) => box.querySelectorAll('.cs-style').forEach((b) => { const r = RECOMMENDED[id][b.dataset.style], avg = Object.entries(r).reduce((a, [c, n]) => a + cardsData[c].cost * n, 0) / 30; b.querySelector('small').textContent = `${STYLE_INFO[b.dataset.style].say()} · ${L('avg', 'เฉลี่ย')} ${avg.toFixed(1)}`; });
    detail(chosen); styles(chosen);
    // symmetric rows for the real class count: the most columns that fit, preferring a count that divides evenly
    const balance = () => { const grid = box.querySelector('.cs-grid'); if (!grid) return;
      if (PHONE.matches) { const n = ids.length, fit = Math.floor((grid.clientWidth - 12 + 7) / 75); grid.style.setProperty('--per', Math.max(3, Math.min(fit, Math.ceil(n / 2)))); return; } // two rows when they fit, else the grid scrolls
      const cs = getComputedStyle(grid), w = parseFloat(cs.getPropertyValue('--w')) || 148, gx = parseFloat(cs.getPropertyValue('--gx')) || 18;
      const avail = grid.parentElement.clientWidth - (window.innerWidth > 820 ? 318 : 0) - 8, fit = Math.max(1, Math.min(7, Math.floor((avail + gx) / (w + gx)))), n = ids.length;
      let per = fit; for (let c = fit; c >= 2; c--) if (n % c === 0) { per = c; break; } if (n % per !== 0) per = Math.ceil(n / Math.ceil(n / fit));
      grid.style.setProperty('--per', per); };
    balance(); window.removeEventListener('resize', window.__csBalance || (() => {})); window.__csBalance = balance; window.addEventListener('resize', balance);
    const go = (how) => { if (!chosen) return; setMetaRerender(null); cb(chosen, how || 'pick'); };
    wireTopbar(box, { back: 'back', lang: 'csLang', onBack: () => { setMetaRerender(null); onBack(); } });
    if (opts.newDeck) { box.querySelectorAll('.cs-style').forEach((b) => (b.onclick = () => go(b.dataset.style))); box.querySelector('#csScratch').onclick = () => go('scratch'); }
    else box.querySelector('#csGo').onclick = () => go();
    box.querySelectorAll('.cs-arch').forEach((el) => {
      el.onmouseenter = () => detail(el.dataset.id);
      el.onmouseleave = () => detail(chosen);
      el.onclick = () => { chosen = el.dataset.id; box.querySelectorAll('.cs-arch').forEach((x) => x.classList.toggle('sel', x === el)); detail(chosen); styles(chosen); };
      el.ondblclick = () => { chosen = el.dataset.id; go(opts.newDeck ? 'balanced' : 'pick'); };
    });
  }

  // Endless Tower as a Hearthstone Solo Adventure: pick a wing + boss, then Battle with the selected deck
  function tower(deck, boss) {
    mountTowerScreen(box, {
      deck, boss,
      onBattle: (k, d) => startMatch(d.classId, k, { deckIds: deckIds(d), practice: true, tower: true }), // practice: no rewards
      onChooseDeck: (k) => playScreen('tower', k),
      onStartRun: (d) => { if (startTowerRun(d.classId, d.id)) runMatch(); else tower(d); },
      onContinueRun: () => runMatch(),
      onBack: hub
    });
  }
  // Endless Tower weekly run: next floor of the active run with the run's deck (falls back to the class starter deck)
  function runMatch(auto) {
    const info = towerRunInfo(); if (info.state !== 'active') return tower();
    if (savedRunFits(readMatch())) return goOn();
    const r = info.run, d = loadDecks().deckList.find((x) => x.id === r.deckId);
    startMatch(r.classId, r.boss, { deckIds: d && d.classId === r.classId ? deckIds(d) : undefined, towerRun: true, tower: true, auto: !!auto });
  }

  function startMatch(mine, opp, opts = {}) { if (opts.tutorial) return play(mine, opp, opts); offer(() => { if (opts.towerRun) setTowerRunInMatch(true); play(mine, opp, opts); }); }
  function play(mine, opp, opts, resume = null) {
    return openMatch({ box, mine, opp, opts, resume, diff: DIFF, deck: opts.deckIds ? goldenFromIds(opts.deckIds) : goldenDeck(mine), mastery: masteryOf((store().classWins || {})[mine] || 0),
      nav: { hub, taken: () => { hub(); toast(L('This match was taken over in another tab', 'แมตช์นี้ถูกเปิดในอีกแท็บแล้ว')); }, play: () => playScreen('duel'), again: () => startMatch(mine, opp, opts), nextFloor: (auto) => runMatch(auto) } });
  }
}
