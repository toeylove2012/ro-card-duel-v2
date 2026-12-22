import * as E from '@engine/index.js';
import { GAME_RULES } from '@engine/rules.js';
import cards from '@shared/cards.json';
import heroesData from '@shared/heroes.json';
import questsData from '@shared/quests.json';
import manifest from '@shared/assets-manifest.json';
import { pickBoard } from '../classic/boardPick.js';
import { loadUnifiedStore, saveUnifiedStore } from '../store/useGameStore.js';
import { mountStage } from '../classic/stage.js';
import { watchLang, toggleLang, onLang, isTH, trMsg, thCardText } from '../classic/i18n.js';
import { mountMeta, getActiveDeck, recordMatchEconomy, formatReward, loadEcon, setMetaRerender, deckIds, loadDecks, towerRunInfo, startTowerRun, setTowerRunInMatch, towerRunWon, endTowerRun, recoverTowerRun, formatCountdown, createStarterDeck, createDeck } from './meta.js';
import { mountPlayScreen, mountCollectionBook } from './hsScreens.js';
import { mountTowerScreen } from './tower.js';
import { canInstall, promptInstall, onInstallChange, checkForUpdate } from '../pwa.js';
import { versionLabel } from '../version.js';
import { heroMastery, PREVIEW } from './mastery.js';

const HEROES = heroesData.HEROES;
const CARD_DB = cards;
const L = (en, th) => (isTH() ? th : en);
const clsName = (h) => (h && h.className ? L(h.className, h.classNameTH || h.className) : (h && h.name) || ''); // e.g. Returner (hero: Subaru Natsuki)
const TURN_SECONDS = GAME_RULES.TURN_SECONDS; // SSOT: packages/game-engine/src/rules.js
const BASE = import.meta.env.BASE_URL;
const asset = (p) => (p ? BASE + p.replace(/^\//, '') : '');
const artOf = (c) => asset(manifest.CARD_ARTS[c.artKey]);
const portrait = (id) => asset(manifest.PORTRAITS[id] || manifest.PORTRAITS[HEROES[id]?.power?.artKey] || manifest.PORTRAITS.swordsman);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => String(s ?? '').replace(/&(?!(amp|lt|gt|quot|#\d+);)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const plain = (s) => String(s ?? '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&');
const ELEM_ICON = { fire: '🔥', water: '❄', wind: '⚡', holy: '✨', shadow: '🌑' };

const CSS = `
.cs-screen{position:fixed;inset:0;z-index:20;overflow-x:hidden;overflow-y:auto;padding:14px 18px 90px;color:#fbe9c8;background:radial-gradient(ellipse at 50% 40%,#7a1424 0%,#4c0a14 46%,#22040a 78%,#0d0104 100%);box-shadow:inset 0 0 160px 40px #000c}
.cs-screen::before{content:'';position:absolute;inset:0;pointer-events:none;opacity:.22;background:repeating-radial-gradient(circle at 30% 30%,rgba(255,255,255,.05) 0 1px,transparent 1px 3px)}
.cs-head{position:relative;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
.cs-head h2{color:#ffe7a8!important;text-shadow:0 2px 0 #3a0610,0 0 14px #ffb54a66}
.cs-body{position:relative;display:grid;grid-template-columns:1fr 300px;gap:18px;align-items:start;margin-top:10px}
.cs-grid{--w:148px;--gx:18px;display:flex;flex-wrap:wrap;justify-content:center;gap:22px var(--gx);padding:12px 4px;margin:0 auto;max-width:calc(var(--per,5) * var(--w) + (var(--per,5) - 1) * var(--gx))}
.dz .cs-arch{all:unset;box-sizing:border-box;position:relative;width:148px;cursor:pointer;display:flex;flex-direction:column;align-items:center;transition:transform .2s;outline:none}
.cs-arch .cs-frame{position:relative;width:148px;height:184px;border-radius:74px 74px 12px 12px;overflow:hidden;padding:6px;background:linear-gradient(180deg,#fff1b0,#d6a33c 30%,#8a5a14 62%,#f5d27a 100%);box-shadow:0 0 0 2px #3a0610,0 10px 22px #000c,inset 0 2px 0 #fff8d0,inset 0 -2px 0 #5a3408}
.cs-arch .cs-frame img{display:block;width:100%;height:100%;object-fit:cover;object-position:center 20%;border-radius:68px 68px 8px 8px;box-shadow:inset 0 0 22px #000;filter:saturate(1.05)}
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
.cs-hint{color:#e0c9a8;font-style:italic}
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
#roPillars{display:none}
@media (min-width:1100px){body:not(.in-duel) #roPillars{display:block}}
#roPillars i{position:fixed;top:0;bottom:0;width:clamp(48px,4.6vw,96px);z-index:1;pointer-events:none;
  background:repeating-linear-gradient(180deg,transparent 0 118px,rgba(0,0,0,.5) 118px 122px,rgba(255,222,160,.28) 122px 124px,transparent 124px 236px),
    repeating-linear-gradient(90deg,rgba(0,0,0,.3) 0 3px,transparent 3px 13px,rgba(255,230,180,.08) 13px 14px,transparent 14px 16px),
    linear-gradient(90deg,#241204,#6e4218 16%,#b07636 38%,#d0924a 50%,#9a6228 64%,#4a2a0c 84%,#160a02);
  box-shadow:inset 0 0 0 2px #140a02,inset 0 0 24px #000a,0 0 34px #000d}
#roPillars i::before,#roPillars i::after{content:'';position:absolute;left:-8px;right:-8px;height:46px;border:2px solid #2a1606;border-radius:8px;
  background:radial-gradient(ellipse at 50% 30%,#fff0b8 0,#e8c476 30%,#9c7432 70%,#5a3a10);box-shadow:0 6px 14px #000b,inset 0 -6px 10px #0006}
#roPillars i::before{top:-4px}#roPillars i::after{bottom:-4px}
#roPillars i.l{left:0}#roPillars i.r{right:0}
.hwb{position:fixed;inset:0;z-index:0;overflow-y:auto;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(10px,2.4vh,26px);padding:clamp(54px,8vh,80px) 12px clamp(14px,3vh,30px);box-sizing:border-box;
  background:radial-gradient(ellipse at 50% 40%,#3a2a18 0,#1c120a 55%,#0b0704 100%);font-family:Georgia,'Noto Sans Thai',serif}
.hwb-corner{position:absolute;top:max(10px,env(safe-area-inset-top));right:clamp(10px,6vw,120px);display:flex;align-items:center;gap:8px;z-index:3}
.dz .hwb-ver{position:absolute;left:max(10px,env(safe-area-inset-left));bottom:max(8px,env(safe-area-inset-bottom));z-index:3;min-height:40px;padding:0 12px;border-radius:999px;background:rgba(0,0,0,.45);border:1px solid #8a6a3a;color:#e9d7b0;font:700 12px system-ui,'Noto Sans Thai',sans-serif;cursor:pointer;opacity:.9}
.dz .hwb-ver:hover{opacity:1;border-color:#d6a33c}
.hwb-res{padding:4px 10px;border-radius:999px;background:rgba(0,0,0,.45);border:1px solid #8a6a3a;color:#fde68a;font:700 13px system-ui,'Noto Sans Thai',sans-serif}
.dz .hwb-pill.install{background:linear-gradient(180deg,#ffd76a,#c98a12);color:#2a1708;border-color:#fff0b0;box-shadow:0 0 12px #ffcf5a88}
.dz .hwb-pill{padding:4px 10px;border-radius:999px;background:rgba(0,0,0,.45);border:1px solid #8a6a3a;color:#f3e3c0;font:700 13px system-ui,'Noto Sans Thai',sans-serif;cursor:pointer;min-width:0}
.hwb-box{position:relative;width:min(520px,92vw);padding:clamp(14px,2.6vh,26px) clamp(16px,3vw,30px);border-radius:18px;display:flex;flex-direction:column;gap:clamp(8px,1.6vh,14px);
  background:repeating-linear-gradient(90deg,rgba(0,0,0,.08) 0 2px,transparent 2px 22px),linear-gradient(180deg,#8a5a26,#5a3612 60%,#3e240a);border:5px solid #c99d56;
  box-shadow:0 0 0 3px #2a1606,0 0 0 7px #6b4118,0 22px 50px #000d,inset 0 0 40px #0008}
.hwb-box::before,.hwb-box::after{content:'';position:absolute;width:22px;height:22px;border-radius:50%;top:10px;background:radial-gradient(circle at 35% 30%,#fff1b0,#c99d56 45%,#6b4118);box-shadow:0 2px 4px #000a}
.hwb-box::before{left:10px}.hwb-box::after{right:10px}
.hwb-title{align-self:center;padding:6px 26px;margin-bottom:2px;border-radius:10px;background:#1a1208;border:2px solid #c99d56;color:#ffe7a8;font:900 clamp(18px,2.6vw,28px) Georgia,serif;letter-spacing:3px;text-shadow:0 0 14px #ffb54a88}
.dz .hwb-main{position:relative;display:flex;align-items:center;gap:14px;width:100%;margin:0;padding:clamp(8px,1.6vh,14px) 16px;border-radius:12px;cursor:pointer;text-align:left;
  background:linear-gradient(180deg,#f7e7bd,#c9a867);border:3px solid #6b4118;box-shadow:inset 0 2px 0 #fff8,0 4px 0 #2a1606,0 6px 14px #000a;color:#2a1606}
.dz .hwb-main:hover{filter:brightness(1.07);transform:translateY(-1px)}
.hwb-ic{flex:none;width:clamp(36px,5vh,48px);height:clamp(36px,5vh,48px);border-radius:50%;display:grid;place-items:center;font-size:clamp(18px,2.8vh,24px);background:radial-gradient(circle at 40% 35%,#6a4a1e,#2a1a08);border:2px solid #e8c476}
.hwb-tx{display:flex;flex-direction:column;min-width:0}
.hwb-tx b{font:900 clamp(16px,2.4vh,22px) Georgia,'Noto Sans Thai',serif}
.hwb-tx small{font:600 clamp(11px,1.5vh,13px) system-ui,'Noto Sans Thai',sans-serif;color:#5a3a16;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dz .hwb-main.soon{filter:saturate(.55);background:linear-gradient(180deg,#d8cfb8,#a89a7a)}
.hwb-soon{position:absolute;right:10px;top:50%;transform:translateY(-50%) rotate(-4deg);padding:3px 10px;border-radius:6px;background:#8a2a1a;color:#ffe7c8;border:2px solid #ffcf9a;font:900 12px system-ui,'Noto Sans Thai',sans-serif;font-style:normal;white-space:nowrap}
.hwb-bar{width:min(760px,96vw);display:flex;align-items:center;justify-content:center;gap:clamp(12px,3vw,36px)}
.hwb-coins,.hwb-signs{display:flex;gap:clamp(10px,2vw,20px);align-items:center}
.dz .hwb-coin{position:relative;width:clamp(58px,9vh,78px);height:clamp(58px,9vh,78px);border-radius:50%;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;padding:0;
  background:radial-gradient(circle at 40% 32%,#ffe9a8,#d6a33c 48%,#7a4a10);border:3px solid #3a2408;box-shadow:0 0 0 2px #e8c476,0 6px 14px #000c;color:#2a1606}
.dz .hwb-coin span{font-size:clamp(20px,3.2vh,28px);line-height:1}.dz .hwb-coin small{font:800 clamp(10px,1.4vh,12px) system-ui,'Noto Sans Thai',sans-serif}
.dz .hwb-coin:hover,.dz .hwb-sign:hover{filter:brightness(1.12)}
.hwb-dot{position:absolute;top:-2px;right:-2px;width:20px;height:20px;border-radius:50%;background:#e0281a;color:#fff;font:900 13px/18px system-ui;font-style:normal;text-align:center;border:2px solid #fff;box-shadow:0 0 8px #f33a}
.dz .hwb-sign{position:relative;cursor:pointer;padding:clamp(8px,1.4vh,12px) clamp(14px,2vw,22px);border-radius:8px;white-space:nowrap;
  background:repeating-linear-gradient(0deg,rgba(0,0,0,.1) 0 2px,transparent 2px 9px),linear-gradient(180deg,#a06a2e,#6b4118);border:3px solid #3a2408;box-shadow:0 0 0 2px #c99d56,0 6px 14px #000c;
  color:#ffe7a8;font:900 clamp(13px,1.9vh,17px) Georgia,'Noto Sans Thai',serif;text-shadow:0 2px 2px #000}
.hwb-count{position:absolute;left:50%;bottom:-14px;transform:translateX(-50%);min-width:24px;height:22px;padding:0 7px;border-radius:999px;display:flex;align-items:center;justify-content:center;
  background:linear-gradient(180deg,#3b82f6,#1d4ed8);border:2px solid #fde68a;color:#fff;font:900 12px/1 system-ui;font-style:normal;text-shadow:none}
.hwb-toast{position:absolute;left:50%;bottom:clamp(14px,4vh,40px);transform:translate(-50%,20px);opacity:0;pointer-events:none;padding:10px 18px;border-radius:10px;background:rgba(20,12,4,.92);border:2px solid #c99d56;color:#ffe7a8;font:700 14px system-ui,'Noto Sans Thai',sans-serif;transition:opacity .25s,transform .25s;max-width:90vw;text-align:center}
.hwb-toast.on{opacity:1;transform:translate(-50%,0);animation:hwbToast 2.6s forwards}
@keyframes hwbToast{0%,80%{opacity:1}100%{opacity:0}}
/* touch usability: corner pills >= 44px, Open Packs count pinned to the sign's top-right corner, wrapping bottom bar */
.dz .hwb-pill,.hwb-res{min-height:44px;padding:0 14px;display:inline-flex;align-items:center;justify-content:center;gap:4px;box-sizing:border-box;font-size:14px}
.hwb-res{min-height:40px}
.dz .hwb-sign{min-height:44px;display:inline-flex;align-items:center;gap:6px}
.hwb-count{left:auto;right:-10px;top:-10px;bottom:auto;transform:none}
.hwb-bar{flex-wrap:wrap;max-width:96vw}
.hwb-coins,.hwb-signs{flex-wrap:wrap;justify-content:center}
@media (max-height:520px){.hwb{padding-top:46px;gap:8px}.hwb-title{padding:3px 16px;font-size:17px}.hwb-box{padding:10px 16px;gap:6px}.dz .hwb-main{padding:6px 12px}.hwb-tx small{display:none}.hwb-ic{width:32px;height:32px;font-size:16px}}
@media (max-width:560px){.hwb-bar{flex-direction:column;gap:12px}.hwb-corner{right:8px;left:8px;justify-content:center;flex-wrap:wrap}.hwb{padding-top:72px}.hwb-tx small{white-space:normal}}
.hubwrap{min-height:80vh;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at center,#16305f 0,#070d1c 70%)}
.hubbox{width:min(520px,94vw);border:4px solid #c99d56;border-radius:14px;background:linear-gradient(#7a4a1e,#4b2c10);padding:26px;box-shadow:0 0 40px #000a}
.hubtitle{text-align:center;margin:0 auto 14px;display:table;background:#1a1208;border:2px solid #c99d56;border-radius:20px;padding:4px 18px;font-size:12px;letter-spacing:2px;color:#fde68a}
.hubbtn{display:block;width:100%;margin:10px 0;padding:14px;font-size:18px;background:linear-gradient(#f7e7bd,#c9a867)!important;color:#3a2410!important;border:2px solid #7a5420!important}
.hubrow{display:flex;gap:6px;justify-content:center;margin-top:14px;flex-wrap:nowrap}
.dz .hubrow button{flex:1 1 0;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:8px 4px;font-size:clamp(11px,1.5vw,14px)}
.hubgold{margin-top:12px;text-align:center;color:#fde68a}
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


// ---------- Simple WebAudio SFX ----------
let AC = null, MUTED = false, DIFF = 'normal';
try { DIFF = localStorage.getItem('ro_duel_diff_v2') === 'mvp' ? 'mvp' : 'normal'; } catch {}
try { MUTED = localStorage.getItem('ro_duel_mute_v2') === '1'; } catch {}

// Procedural fantasy BGM (WebAudio): slow pad + arpeggio loop.
let BGM = null;
function bgmToggle(on) {
  if (!on) { if (BGM) { clearInterval(BGM.t); BGM.g.gain.linearRampToValueAtTime(0, BGM.ac.currentTime + 0.4); const b = BGM; setTimeout(() => { try { b.ac.close(); } catch {} }, 600); BGM = null; } return false; }
  if (BGM) return true;
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)(), g = ac.createGain(); g.gain.value = 0.05; g.connect(ac.destination);
    const chords = [[220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.7], [164.8, 207.7, 246.9]];
    let step = 0;
    const note = (f, d, type, vol) => { const o = ac.createOscillator(), e = ac.createGain(); o.type = type; o.frequency.value = f; e.gain.setValueAtTime(0.0001, ac.currentTime); e.gain.linearRampToValueAtTime(vol, ac.currentTime + 0.05); e.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + d); o.connect(e); e.connect(g); o.start(); o.stop(ac.currentTime + d + 0.05); };
    const tick = () => { const ch = chords[Math.floor(step / 8) % 4], i = step % 8; if (i === 0) ch.forEach((f) => note(f / 2, 3.6, 'sine', 0.6)); note(ch[[0, 1, 2, 1, 2, 1, 0, 1][i]] * 2, 0.9, 'triangle', 0.35); step++; };
    tick(); BGM = { ac, g, t: setInterval(tick, 450) };
    return true;
  } catch { return false; }
}
let BGM_ON = false; try { BGM_ON = localStorage.getItem('ro_duel_bgm_v2') === '1'; } catch {}

function tone(f, d = 0.12, type = 'sine', vol = 0.06, slide = 0) {
  if (MUTED) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f;
    if (slide) o.frequency.linearRampToValueAtTime(f + slide, AC.currentTime + d);
    g.gain.value = vol; g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + d);
    o.connect(g); g.connect(AC.destination); o.start(); o.stop(AC.currentTime + d);
  } catch {}
}
// ---- RO-style refine sounds (WebAudio synth; silent when muted) ----
function acx() { if (MUTED) return null; try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); return AC; } catch { return null; } }
function noiseHit(ac, t, dur, freq, q, vol, type = 'bandpass') {
  const n = Math.max(1, Math.floor(ac.sampleRate * dur)), buf = ac.createBuffer(1, n, ac.sampleRate), ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), gn = ac.createGain();
  src.buffer = buf; f.type = type; f.frequency.value = freq; f.Q.value = q; gn.gain.value = vol;
  src.connect(f); f.connect(gn); gn.connect(ac.destination); src.start(t);
}
function partial(ac, t, freq, dur, vol, type = 'sine', slide = 0) {
  const o = ac.createOscillator(), gn = ac.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(vol, t + 0.004); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(gn); gn.connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
}
// hammer on anvil: bright noise crack + inharmonic metal partials + low thump
function anvilClang(ac, t) {
  noiseHit(ac, t, 0.07, 3200, 1.2, 0.35);
  [1180, 1735, 2610, 3480].forEach((f, i) => partial(ac, t, f, 0.55 - i * 0.09, 0.05 / (i + 1), 'triangle'));
  partial(ac, t, 130, 0.16, 0.18, 'sine', -60);
}
function refineSfx(ok) {
  const ac = acx(); if (!ac) return;
  const t = ac.currentTime + 0.02;
  anvilClang(ac, t + 0.18); anvilClang(ac, t + 0.6); // synced to the two hammer strikes of rfHammerDouble (18% / 58% of 1.02s)
  const r = t + 1.06;
  if (ok) { // clear bell + rising fanfare
    [[1318.5, 0], [1568, 0.09], [2093, 0.18], [2637, 0.3]].forEach(([f, d]) => { partial(ac, r + d, f, 0.9, 0.06, 'sine'); partial(ac, r + d, f * 2.01, 0.5, 0.015, 'sine'); });
    partial(ac, r, 523.25, 0.9, 0.04, 'triangle'); partial(ac, r + 0.3, 784, 1.0, 0.035, 'triangle');
  } else { // dull crack + shatter + heavy drop
    noiseHit(ac, r, 0.32, 900, 0.6, 0.45, 'lowpass'); noiseHit(ac, r + 0.03, 0.4, 4200, 0.8, 0.18);
    partial(ac, r, 92, 0.5, 0.22, 'sine', -50); partial(ac, r, 220, 0.45, 0.05, 'sawtooth', -150);
  }
}
function mvpDropSfx() {
  const ac = acx(); if (!ac) return;
  const t = ac.currentTime + 0.05;
  noiseHit(ac, t, 0.5, 6000, 0.7, 0.06, 'highpass'); // rising shimmer of the light pillar
  [[2093, 0.35], [2637, 0.55]].forEach(([f, d]) => { partial(ac, t + d, f, 1.6, 0.06, 'sine'); partial(ac, t + d, f * 2.76, 0.9, 0.012, 'sine'); partial(ac, t + d, f * 5.4, 0.5, 0.006, 'sine'); }); // bell
  [[523.25, 0.95], [659.25, 1.07], [783.99, 1.19], [1046.5, 1.33]].forEach(([f, d]) => partial(ac, t + d, f, 0.42, 0.07, 'triangle')); // fanfare
  [523.25, 659.25, 783.99, 1046.5].forEach((f) => partial(ac, t + 1.55, f, 1.4, 0.045, 'triangle'));
  partial(ac, t + 1.55, 261.63, 1.4, 0.05, 'sawtooth');
}
const SFX = {
  play: () => tone(440, 0.12, 'triangle'), hit: () => tone(140, 0.14, 'sawtooth', 0.07, -60), heal: () => tone(660, 0.18, 'sine', 0.05, 220),
  die: () => tone(180, 0.25, 'square', 0.04, -120), win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.07), i * 130)),
  lose: () => [330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sawtooth', 0.05), i * 160)), turn: () => tone(520, 0.1, 'sine', 0.04), pop: () => tone(900, 0.08, 'square', 0.03),
  ultInhale: () => { tone(140, 0.6, 'sine', 0.06, 340); [293.7, 440, 587.3].forEach((f, i) => setTimeout(() => tone(f, 1.2, 'triangle', 0.03), 350 + i * 70)); }, ultBoom: () => { tone(132, 0.9, 'sine', 0.12, -96); tone(66, 1.0, 'triangle', 0.1, -32); [523.3, 659.3, 784, 1046.5, 1568].forEach((f, i) => setTimeout(() => tone(f, 0.8, 'triangle', 0.04), 40 + i * 45)); }, trapTrigger: () => { tone(190, 0.12, 'sawtooth', 0.07, 480); tone(1180, 0.4, 'triangle', 0.06); },
  refine: (ok) => refineSfx(ok),
  coin: () => tone(1200, 0.1, 'square', 0.04), fire: () => tone(220, 0.25, 'sawtooth', 0.05, 200), ice: () => tone(1000, 0.2, 'triangle', 0.05, -500), lightning: () => tone(300, 0.15, 'square', 0.05, 600), silence: () => tone(200, 0.2, 'sine', 0.04, -100), quest: () => tone(784, 0.2, 'triangle', 0.05, 200)
};
function showFx(box, evs) {
  for (const e of evs) {
    if (e.type === 'play') SFX.play(); else if (e.type === 'die') SFX.die(); else if (e.type === 'turn') SFX.turn(); else if (e.type === 'pop') SFX.pop();
    if (e.type === 'dmg' || e.type === 'heal') {
      (e.type === 'dmg' ? SFX.hit : SFX.heal)();
      const ref = e.ref; const el = ref.kind === 'hero' ? box.querySelector(`.hero[data-side="${ref.side}"]`) : box.querySelector(`.card[data-uid="${ref.uid}"]`);
      if (!el) continue;
      const r = el.getBoundingClientRect(); const f = document.createElement('div');
      f.textContent = (e.type === 'dmg' ? '-' : '+') + e.amt + (e.weak ? ' WEAK!' : '');
      f.style.cssText = `position:fixed;left:${r.left + r.width / 2 - 20}px;top:${r.top + r.height / 3}px;font:bold 22px system-ui;color:${e.type === 'dmg' ? (e.weak ? '#fb923c' : '#f87171') : '#4ade80'};text-shadow:0 0 4px #000;pointer-events:none;z-index:50;transition:all .9s ease-out`;
      document.body.appendChild(f); requestAnimationFrame(() => { f.style.transform = 'translateY(-46px)'; f.style.opacity = '0'; }); setTimeout(() => f.remove(), 950);
    }
    if (e.type === 'attack') {
      const el = e.from.kind === 'hero' ? box.querySelector(`.hero[data-side="${e.from.side}"]`) : box.querySelector(`.card[data-uid="${e.from.uid}"]`);
      if (el && el.animate) el.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${e.from.side === 0 ? -34 : 34}px) scale(1.12)` }, { transform: 'translateY(0)' }], { duration: 260 });
    }
  }
}

const EMOTES = ['Greetings, adventurer!', 'Well played!', 'Thanks!', 'Oops...', 'Prepare yourself!', '/heh almost had you!'];
const EMOTES_AI = ['Hmph.', 'Nice try!', '/swt', 'Good game!'];
const store = () => loadUnifiedStore();
const powerArtOf = (id) => asset(manifest.CARD_ARTS[(HEROES[id] && HEROES[id].power && HEROES[id].power.artKey) || ''] || manifest.PORTRAITS[id] || manifest.PORTRAITS.swordsman);
// Warm the browser cache so arches, medallions, packs and hand cards are ready before they are shown.
// The Image objects are KEPT (strong refs) and decoded, so Chromium keeps the decoded bitmaps warm: a card that
// appears later paints its art on the first frame instead of a dark box.
const imgCache = new Map(); // url -> Image
const preloaded = new Set();
function preloadImages(urls, timeoutMs = 1500) {
  const jobs = [...new Set(urls.filter(Boolean))].map((u) => new Promise((res) => {
    if (preloaded.has(u) || imgCache.has(u)) return res();
    const im = new Image(); im.decoding = 'async'; imgCache.set(u, im);
    im.onload = () => { preloaded.add(u); im.decode ? im.decode().catch(() => {}).then(res) : res(); };
    im.onerror = () => { imgCache.delete(u); res(); };
    im.src = u;
  }));
  return Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, timeoutMs))]);
}
// every card id a card can bring into play (tokens, generated / related cards): any string field that names a card
function relatedIds(d, cards, out = new Set()) {
  const walk = (v) => { if (typeof v === 'string') { if (cards[v] && !out.has(v)) out.add(v); } else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(d); return out;
}
const classImages = () => Object.keys(HEROES).filter((k) => HEROES[k].selectable).flatMap((k) => [portrait(k), powerArtOf(k)]);
// Mobile: fullscreen + landscape lock on Android (needs a user gesture); iOS gets the rotate hint instead.
const isTouch = () => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
function goLandscape() {
  if (!isTouch()) return;
  const lock = () => { try { const o = screen.orientation; if (o && o.lock) o.lock('landscape').catch(() => {}); } catch {} };
  try {
    const el = document.documentElement, rq = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!document.fullscreenElement && !document.webkitFullscreenElement && rq) { const pr = rq.call(el, { navigationUI: 'hide' }); if (pr && pr.then) pr.then(lock, () => {}); else lock(); } else lock();
  } catch {}
}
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
const patchStore = (fn) => { const s = loadUnifiedStore(); fn(s); saveUnifiedStore(s); return s; };

let RUN_RECOVERED = false;
let offInstall = null; // Install-pill subscription (one per page)
export function mountHub(root) {
  if (!RUN_RECOVERED) { RUN_RECOVERED = true; recoverTowerRun(); } // closed mid-fight last time -> that run is lost
  if (!document.getElementById('dz-css')) { const s = document.createElement('style'); s.id = 'dz-css'; s.textContent = CSS; document.head.appendChild(s); }
  const box = document.createElement('div'); box.className = 'dz'; root.innerHTML = ''; root.appendChild(box);
  if (!document.getElementById('roPillars')) { const pl = document.createElement('div'); pl.id = 'roPillars'; pl.setAttribute('aria-hidden', 'true'); pl.innerHTML = '<i class="l"></i><i class="r"></i>'; document.body.appendChild(pl); } // carved tavern pillars beside the menus on wide screens
  watchLang(document.body);
  if (PREVIEW && !document.getElementById('roPreview')) { const pb = document.createElement('div'); pb.id = 'roPreview'; pb.textContent = 'PREVIEW · Golden Hero (not saved)'; pb.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:3000;padding:4px 10px;border-radius:8px;background:rgba(120,80,0,.85);border:1px solid #ffd76a;color:#fff3c8;font:700 12px system-ui,sans-serif;pointer-events:none'; document.body.appendChild(pb); }
  hub();

  // Thai glyphs come from a web font: once it has loaded, redraw the Hub so its buttons never keep fallback-blank text
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (box.isConnected && box.querySelector('#bDuel')) hub(); }).catch(() => {});
  function hub() {
    if (!offInstall) offInstall = onInstallChange(() => { if (box.isConnected && box.querySelector('.hwb') && box.style.display !== 'none') hub(); }); // show/hide the Install pill
    preloadImages([...classImages(), asset(manifest.CARD_ARTS.ro_booster_pack), asset('/assets/cardback.webp')], 4000);
    document.body.classList.remove('in-duel');
    const s = store();
    const questsOpen = loadEcon().quests.some((q) => !q.done);
    // Hearthstone wooden box: 3 main modes in the box, 4 meta buttons on the bar under it, resources + language + sound in the corner
    box.innerHTML = `<div class="hwb">
      <div class="hwb-corner"><span class="hwb-res" title="Gold">💰 <b>${s.gold}</b></span><span class="hwb-res" title="Arcane Dust">✨ <b>${s.dust || 0}</b></span>
        <button id="bLang" class="hwb-pill" type="button">🌐 ${isTH() ? 'ไทย' : 'EN'}</button><button id="bMute" class="hwb-pill" type="button" aria-label="${MUTED ? L('Sound off', 'ปิดเสียง') : L('Sound on', 'เปิดเสียง')}">${MUTED ? '🔇' : '🔊'}</button>${canInstall() ? `<button id="bInstall" class="hwb-pill install" type="button">📲 ${L('Install', 'ติดตั้งแอป')}</button>` : ''}</div>
      <button id="bVer" class="hwb-ver" type="button" title="${L('Check for updates', 'ตรวจหาอัปเดต')}">${versionLabel()} <span aria-hidden="true">⟳</span></button>
      <div class="hwb-box">
        <div class="hwb-title">RO CARD DUEL</div>
        <button class="hwb-main" id="bDuel" type="button"><span class="hwb-ic">⚔️</span><span class="hwb-tx"><b>${L('RO Duel', 'ดวลการ์ด RO')}</b><small>${L('Choose your deck and duel the AI', 'เลือกเด็คแล้วดวลกับ AI')}</small></span></button>
        <button class="hwb-main" id="bTower" type="button"><span class="hwb-ic">🗼</span><span class="hwb-tx"><b>${L('Endless Tower', 'หอคอยไร้สิ้นสุด')}</b><small>${L('Climb 23 MVP bosses · Weekly Run', 'ไต่ 23 บอส MVP · ลงได้สัปดาห์ละครั้ง')}</small></span></button>
        <button class="hwb-main soon" id="bPvp" type="button"><span class="hwb-ic">🛡️</span><span class="hwb-tx"><b>${L('PvP Arena', 'สนาม PvP')}</b><small>${L('Duel other players', 'ดวลกับผู้เล่นคนอื่น')}</small></span><i class="hwb-soon">${L('Coming Soon', 'เร็ว ๆ นี้')}</i></button>
      </div>
      <div class="hwb-bar">
        <div class="hwb-coins"><button class="hwb-coin" id="bShop" type="button"><span>💰</span><small>${L('Shop', 'ร้านค้า')}</small></button>
          <button class="hwb-coin" id="bJournal" type="button"><span>🪶</span><small>${L('Journal', 'เควสต์')}</small>${questsOpen ? '<i class="hwb-dot">!</i>' : ''}</button></div>
        <div class="hwb-signs"><button class="hwb-sign" id="bPacks" type="button">🎴 ${L('Open Packs', 'เปิดซอง')}<i class="hwb-count">${s.packs}</i></button>
          <button class="hwb-sign" id="bCol" type="button">📚 ${L('My Collection', 'คลังการ์ด')}</button></div>
      </div>
      <div id="hubToast" class="hwb-toast" role="status"></div>
    </div>`;
    setMetaRerender(() => { if (box.isConnected && box.querySelector('#bDuel')) hub(); });
    box.querySelector('#bDuel').onclick = () => playScreen('duel');
    box.querySelector('#bTower').onclick = () => tower();
    box.querySelector('#bPvp').onclick = () => { const t = box.querySelector('#hubToast'); t.textContent = L('⚔ PvP Arena is coming in a future update — stay tuned!', '⚔ สนาม PvP กำลังมาในอัปเดตถัดไป รอติดตามนะ!'); t.classList.remove('on'); void t.offsetWidth; t.classList.add('on'); };
    box.querySelector('#bLang').onclick = () => toggleLang();
    if (box.querySelector('#bInstall')) box.querySelector('#bInstall').onclick = () => promptInstall();
    box.querySelector('#bVer').onclick = () => checkForUpdate();
    box.querySelector('#bMute').onclick = () => { MUTED = !MUTED; try { localStorage.setItem('ro_duel_mute_v2', MUTED ? '1' : '0'); } catch {} hub(); };
    box.querySelector('#bShop').onclick = () => mountMeta(box, 'shop', hub);
    box.querySelector('#bJournal').onclick = () => mountMeta(box, 'journal', hub);
    box.querySelector('#bPacks').onclick = () => mountMeta(box, 'packs', hub);
    box.querySelector('#bCol').onclick = () => collectionBook();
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
      onBack: towerBoss ? () => tower(null, towerBoss) : hub, openCollection: collectionBook,
      // empty deck slot: pick a class -> its Starter Original (selected, back here ready to Play) or an empty deck to build
      newDeck: (m) => pickClass((k, how) => { if (how === 'starter') { createStarterDeck(k); playScreen(m, towerBoss); } else { const d = createDeck(k, L(`Custom ${HEROES[k].name}`, `เด็ค ${HEROES[k].name}`)); collectionBook(d && d.id); } }, ['New Deck — Choose a class', 'เด็คใหม่ — เลือกคลาส'], null, () => playScreen(m, towerBoss), { newDeck: true }), openJournal: () => mountMeta(box, 'journal', () => playScreen(mode, towerBoss))
    });
  }
  function collectionBook(editDeckId) {
    mountCollectionBook(box, { onBack: hub, editDeckId, pickClass: (cb) => pickClass(cb, ['New Deck — Choose a class', 'เด็คใหม่ — เลือกคลาส'], null, () => collectionBook(), { newDeck: true }) });
  }

  // opts.newDeck: two ways to start a deck — the class's Starter Original (30/30, 1 click) or an empty deck
  function pickClass(cb, title, sel, onBack = hub, opts = {}) {
    setMetaRerender(() => { if (box.isConnected && box.querySelector('.cs-screen')) pickClass(cb, title, chosen, onBack, opts); });
    const ids = Object.keys(HEROES).filter((k) => HEROES[k].selectable);
    const st = store(), wins = st.classWins || {};
    let chosen = sel && ids.includes(sel) ? sel : null;
    const arch = (id) => { const m = masteryOf(wins[id] || 0), h = HEROES[id];
      return `<button type="button" class="cs-arch${m.golden ? ' golden' : ''}${chosen === id ? ' sel' : ''}" data-id="${id}">
        <span class="cs-frame"><img src="${portrait(id)}" alt=""></span>
        <span class="cs-medal"><img src="${powerArtOf(id)}" alt="" decoding="async" onerror="this.onerror=null;this.src='${portrait(id)}'"></span>
        <span class="cs-name">${esc(clsName(h))}</span><span class="cs-prog">${masteryLabel(wins[id] || 0)}</span></button>`; };
    box.innerHTML = `<div class="cs-screen"><div class="cs-head"><h2>${esc(L(...title))}</h2><span><button id="csLang">🌐 ${isTH() ? 'ไทย' : 'EN'}</button> <button id="back">← ${L('Back', 'กลับ')}</button></span></div>
      <div class="cs-body"><div class="cs-grid">${ids.map(arch).join('')}</div>
      <aside class="cs-detail" id="csDetail"></aside></div>
      <div class="cs-foot">${opts.newDeck ? `<button id="csStarter" class="cs-go cs-starter" ${chosen ? '' : 'disabled'}>${L('Use Starter Original (30/30)', 'ใช้เด็คต้นฉบับ (30/30)')}</button><button id="csScratch" class="cs-go cs-scratch" ${chosen ? '' : 'disabled'}>${L('Build from Scratch', 'จัดเองตั้งแต่ต้น')}</button>` : `<button id="csGo" class="cs-go" ${chosen ? '' : 'disabled'}>${L('Choose', 'เลือกคลาสนี้')}</button>`}</div></div>`;
    const detail = (id) => {
      const el = box.querySelector('#csDetail');
      if (!id) { el.innerHTML = `<div class="cs-hint">${L('Hover or tap a class to see its details. Double-click (or Choose) to start.', 'ชี้หรือแตะคลาสเพื่อดูรายละเอียด ดับเบิลคลิก (หรือกดเลือก) เพื่อเริ่ม')}</div>`; return; }
      const h = HEROES[id], pw = h.power || {}, w = wins[id] || 0, m = masteryOf(w);
      const custom = getActiveDeck(id), golden = goldenCopies(deckIdsFor(id));
      el.innerHTML = `<h3>${esc(h.className ? `${h.name} · ${clsName(h)}` : h.name)}</h3>
        <div class="cs-sec"><b>${L('Hero Power', 'สกิลฮีโร่')}</b><div class="cs-pw"><img src="${powerArtOf(id)}" alt="" onerror="this.onerror=null;this.src='${portrait(id)}'"><div><b>${esc(pw.name || '')}</b> · ${pw.cost ?? ''} ${L('Mana', 'มานา')}<br><small>${isTH() ? (pw.textTH || thCardText(pw.text || '')) : (pw.text || '')}</small></div></div></div>
        <div class="cs-sec"><b>${L('Job path', 'สายอาชีพ')}</b><div>${esc(h.path || '-')}</div>${(h.tags || []).length ? `<small>${esc(h.tags.join(' · '))}</small>` : ''}</div>
        <div class="cs-sec"><b>${L('Hero Mastery', 'ความชำนาญฮีโร่')}</b><div>${masteryLabel(w)}</div>
          <div class="cs-bar"><i style="width:${Math.min(100, (100 * w) / GAME_RULES.GOLDEN_HERO_WINS)}%"></i></div>
          <small>${m.golden ? L('★ Golden Hero + Golden Hero Power unlocked', '★ ปลดล็อกฮีโร่ทอง + สกิลฮีโร่ทองแล้ว') : L(`Golden Hero at ${GAME_RULES.GOLDEN_HERO_WINS} wins`, `ฮีโร่ทองเมื่อชนะ ${GAME_RULES.GOLDEN_HERO_WINS} ครั้ง`)}</small></div>
        <div class="cs-sec"><b>${L('Deck', 'เด็ค')}</b><div>${custom ? L('Custom deck (30)', 'เด็คที่จัดเอง (30 ใบ)') : L('Starter deck', 'เด็คเริ่มต้น')}${golden ? ` · ✨ ${golden} ${L('golden', 'ใบทอง')}` : ''}</div></div>`;
    };
    detail(chosen);
    // symmetric rows for the real class count: the most columns that fit, preferring a count that divides evenly
    const balance = () => { const grid = box.querySelector('.cs-grid'); if (!grid) return; const cs = getComputedStyle(grid), w = parseFloat(cs.getPropertyValue('--w')) || 148, gx = parseFloat(cs.getPropertyValue('--gx')) || 18;
      const avail = grid.parentElement.clientWidth - (window.innerWidth > 820 ? 318 : 0) - 8, fit = Math.max(1, Math.min(6, Math.floor((avail + gx) / (w + gx)))), n = ids.length;
      let per = fit; for (let c = fit; c >= 2; c--) if (n % c === 0) { per = c; break; } if (n % per !== 0) per = Math.ceil(n / Math.ceil(n / fit));
      grid.style.setProperty('--per', per); };
    balance(); window.removeEventListener('resize', window.__csBalance || (() => {})); window.__csBalance = balance; window.addEventListener('resize', balance);
    const go = (how) => { if (!chosen) return; setMetaRerender(null); cb(chosen, how || 'pick'); };
    box.querySelector('#back').onclick = () => { setMetaRerender(null); onBack(); };
    box.querySelector('#csLang').onclick = () => toggleLang();
    if (opts.newDeck) { box.querySelector('#csStarter').onclick = () => go('starter'); box.querySelector('#csScratch').onclick = () => go('scratch'); }
    else box.querySelector('#csGo').onclick = () => go();
    box.querySelectorAll('.cs-arch').forEach((el) => {
      el.onmouseenter = () => detail(el.dataset.id);
      el.onmouseleave = () => detail(chosen);
      el.onclick = () => { chosen = el.dataset.id; box.querySelectorAll('.cs-arch').forEach((x) => x.classList.toggle('sel', x === el)); box.querySelectorAll('#csGo,#csStarter,#csScratch').forEach((b) => { b.disabled = false; }); detail(chosen); };
      el.ondblclick = () => { chosen = el.dataset.id; go(opts.newDeck ? 'starter' : 'pick'); };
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
    const r = info.run, d = loadDecks().deckList.find((x) => x.id === r.deckId);
    setTowerRunInMatch(true);
    startMatch(r.classId, r.boss, { deckIds: d && d.classId === r.classId ? deckIds(d) : undefined, towerRun: true, tower: true, auto: !!auto });
  }

  function startMatch(mine, opp, opts = {}) {
    const g = E.createGame({ cards: CARD_DB, heroes: HEROES, quests: questsData.QUESTS, kafra: questsData.KAFRA_POOLS, hero0: mine, hero1: opp, deck0: opts.deckIds ? goldenFromIds(opts.deckIds) : goldenDeck(mine), seed: (Math.random() * 2 ** 31) | 0, aiDiff: opts.diff || (HEROES[opp].boss ? 'mvp' : DIFF) });
    const st = { mode: null, busy: false, recorded: false, reward: '', auto: !!opts.auto, left: TURN_SECONDS, mull: null, forge: null, grave: false, powerHold: false, aimHold: false, cancelledAim: false, pendingFx: 0, snap: {}, fx: Promise.resolve(), gone: false };
    g.ai0 = st.auto;
    const cards = g.cards; // this match's card set (shared data + generated job cards)
    { const elig = g.players[0].hand.map((c, i) => i).filter((i) => cards[g.players[0].hand[i].id].type !== 'quest'); if (!st.auto && elig.length) st.mull = { marked: new Set() }; }
    // preload hero portraits and every card art the opening hand / deck may show (placeholder until ready)
    // background (non-blocking): the enemy's deck and hand, plus every token / related card either deck can create
    setTimeout(() => {
      const ids = new Set(), both = [...g.players[0].hand, ...g.players[0].deck, ...g.players[1].hand, ...g.players[1].deck].map((c) => c.id);
      for (const id of both) { ids.add(id); if (cards[id]) relatedIds(cards[id], cards, ids); }
      for (const id of [...ids]) if (cards[id]) relatedIds(cards[id], cards, ids); // one more level (a token's own token)
      preloadImages([...ids].map((id) => artOf(cards[id] || {})), 20000);
    }, 400);
    preloadImages([asset(manifest.BOARDS.prontera), asset(manifest.BOARDS.endless_tower), asset(manifest.BOARDS.lugunica), portrait(mine), portrait(opp), ...[...g.players[0].hand, ...g.players[0].deck].map((c) => artOf(cards[c.id] || {}))], 1600).then(() => { st.mullReady = true; if (!st.gone) render(); });
    goLandscape(); document.body.classList.add('in-duel');
    if (!document.getElementById('roRotate')) { // iOS (no orientation lock): a clear rotate-your-phone screen while in a duel
      const rh = document.createElement('div'); rh.id = 'roRotate';
      rh.innerHTML = `<div class="rh-phone"><i></i></div><b id="rhTitle"></b><span id="rhSub"></span><button id="rhGo" type="button"></button>`;
      document.body.appendChild(rh); rh.querySelector('#rhGo').onclick = () => { rh.classList.add('dismissed'); goLandscape(); };
    }
    { const rh = document.getElementById('roRotate'); rh.querySelector('#rhTitle').textContent = L('Rotate your phone', 'หมุนโทรศัพท์เป็นแนวนอน'); rh.querySelector('#rhSub').textContent = L('RO Card Duel plays best in landscape.', 'RO Card Duel เล่นได้ดีที่สุดในแนวนอน'); rh.querySelector('#rhGo').textContent = L('Continue anyway', 'เล่นต่อแบบนี้'); }
    const isBoss = !!HEROES[opp].boss;
    box.style.display = 'none';
    const MAST = masteryOf((store().classWins || {})[mine] || 0);
    g.players[0].goldenHero = !!MAST.golden; // cosmetic: golden Hero Power tokens + golden Job (hero) cards
    const S = mountStage({ parent: document.body, E, cards, heroes: HEROES, quests: questsData.QUESTS, asset, manifest, sfx: SFX });
    S.setMastery(MAST);
    // battlefield board: Endless Tower > Lugunica (either side plays the Returner) > Prontera
    { let qa = null; try { qa = localStorage.getItem('ro_qa_board'); } catch {}
      S.setBoard(pickBoard({ tower: !!(opts.tower || opts.towerRun), returner: E.isReturner(g, 0) || E.isReturner(g, 1), override: qa })); }
    S.setMute(MUTED);
    if (BGM_ON) bgmToggle(true);
    S.setBgm(BGM_ON);
    const isT = (ref) => st.mode && st.mode.targets.some((t) => E.sameRef(t, ref));
    const offLang = onLang(() => { render(); });
    const leave = (fn) => { offLang(); st.gone = true; bgmToggle(false); clearInterval(window.__roTimer); S.destroy(); box.style.display = ''; fn(); };

    function runOverHTML(won) {
      const info = towerRunInfo(), r = info.run || {};
      if (won && info.state === 'active') {
        const nb = HEROES[r.boss] || {};
        return `<div class="modal-sub">${L(`Weekly Run · ${r.wins} floor${r.wins === 1 ? '' : 's'} cleared. Next: ${nb.etFloorLabel || ''} ${nb.name || ''}`, `ลงหอคอยประจำสัปดาห์ · ผ่านแล้ว ${r.wins} ชั้น ถัดไป: ${nb.etFloorLabel || ''} ${nb.name || ''}`)}${st.auto ? L(' — AUTO continues…', ' — AUTO กำลังไปต่อ…') : ''}</div><button class="btn" id="runNext">${L('Next floor', 'ชั้นถัดไป')}</button>`;
      }
      const left = info.nextAt ? formatCountdown(info.nextAt - Date.now()) : '';
      return `<div class="modal-sub">${L(`Weekly Run over · ${r.wins || 0} floor${r.wins === 1 ? '' : 's'} cleared.${left ? ` Next run in ${left}.` : ''}`, `จบการลงหอคอยประจำสัปดาห์ · ผ่าน ${r.wins || 0} ชั้น${left ? ` ลงรอบใหม่ได้อีกใน ${left}` : ''}`)}</div>`;
    }
    function modalHTML() {
      const P0 = g.players[0];
      if (st.mull && !g.over && !st.mullReady) return `<div class="panel"><div class="modal-title">Mulligan</div><div class="modal-sub">${L('Shuffling your deck…', 'กำลังสับเด็ค…')}</div><div class="mull-loading"><i></i><i></i><i></i></div></div>`;
      if (st.mull && !g.over) return `<div class="panel mull-panel"><div class="modal-title">${L('Mulligan', 'เปลี่ยนการ์ดเริ่มต้น')}</div><div class="modal-sub">${L('Choose cards to replace (click to mark)', 'เลือกการ์ดที่จะเปลี่ยน (คลิกเพื่อทำเครื่องหมาย)')}</div><div class="mrow">${P0.hand.map((inst, i) => { const ok = cards[inst.id].type !== 'quest'; return S.cardEl(inst.id, `data-mull="${ok ? i : ''}" style="${ok ? '' : 'opacity:.5;cursor:default'}" ${st.mull.marked.has(i) ? 'data-m="1"' : ''}`).replace('card mc', 'card mc' + (st.mull.marked.has(i) ? ' marked' : '')); }).join('')}</div><button class="btn" id="mullOk">${st.mull.marked.size ? L(`Confirm (replace ${st.mull.marked.size})`, `ยืนยัน (เปลี่ยน ${st.mull.marked.size} ใบ)`) : L('Keep hand', 'เก็บมือนี้')}</button></div>`;
      if (st.grave) { const gs = st.grave === 'foe' ? 1 : 0, GY = g.players[gs].graveyard; return `<div class="panel"><div class="modal-title">&#9760; ${gs ? L('Enemy Graveyard', 'สุสานของศัตรู') : L('Your Graveyard', 'สุสานของคุณ')} (${GY.length})</div><div class="grave">${GY.map((id) => S.cardEl(id)).join('') || `<i>${L('Empty', 'ยังว่าง')}</i>`}</div><button class="btn" id="graveX">${L('Close', 'ปิด')}</button></div>`; }
      if (g.over) {
        if (st.pendingFx) return ''; // the defeated hero's burst plays first
        const won = g.winner === 0;
        if (st.mvpDrop) return ''; // the MVP card drop scene plays first, then this screen
        return `<div class="panel"><div class="modal-title">${won ? L('🏆 Victory!', '🏆 ชนะ!') : g.winner === -1 ? L('Draw', 'เสมอ') : L('💀 Defeat', '💀 แพ้')}</div><div class="modal-sub">${esc(formatReward(st.reward)).replace(/\n/g, '<br>')}</div>${opts.towerRun ? runOverHTML(won) : `<button class="btn" id="again">${L('Play again', 'เล่นอีกครั้ง')}</button>`}<button class="btn ghost" id="menu">${L('Main menu', 'เมนูหลัก')}</button></div>`;
      }
      const pd = g.pending; if (!pd) return '';
      if (pd.type === 'predict') {
        const top = pd.uids.map((u) => P0.deck.find((c) => c.uid === u)).filter(Boolean), hk = pd.hook || {};
        const sub = hk.kind === 'remember' && hk.drawInstead ? L('You draw the chosen card and take 1 damage. The other goes to the bottom of your deck.', 'คุณจั่วใบที่เลือกและรับดาเมจ 1 อีกใบไปไว้ล่างสุดของเด็ค')
          : hk.kind === 'gospel' ? L('The chosen card goes on top and costs (1) less. The others go to the bottom.', 'ใบที่เลือกไปไว้บนสุดและมีค่ามานาลดลง (1) ใบอื่นไปไว้ล่างสุด')
          : L('The chosen card goes on top of your deck. The others go to the bottom.', 'ใบที่เลือกไปไว้บนสุดของเด็ค ใบอื่นไปไว้ล่างสุด');
        return `<div class="panel predict-panel"><div class="modal-title">${L(`Predict ${top.length}`, `มองอนาคต ${top.length}`)}</div><div class="modal-sub">${sub}</div><div class="mrow">${top.map((c, i) => `<div class="pred-slot">${S.cardEl(c.id, `data-pred="${i}"`)}<small>${i === 0 ? L('Top card', 'ใบบนสุด') : L(`Card ${i + 1}`, `ใบที่ ${i + 1}`)}</small></div>`).join('')}</div></div>`;
      }
      if (pd.type === 'discover') return `<div class="panel"><div class="modal-title">${esc(L(pd.title, pd.titleTH || pd.title))}</div><div class="mrow">${pd.choices.map((id) => S.cardEl(id, `data-disc="${id}"`)).join('')}</div></div>`;
      if (pd.type === 'branch') return `<div class="panel"><div class="modal-title">${L('QUEST COMPLETE!', 'เควสต์สำเร็จ!')}</div><div class="modal-sub">${L('Choose your job path. Its Job Card goes to your hand; play it to change job.', 'เลือกสายอาชีพ แล้วรับการ์ดอาชีพสายนั้นขึ้นมือ ร่ายการ์ดเพื่อเปลี่ยนอาชีพ')}</div><div class="mrow">${pd.choices.map((b, i) => `<div class="pickb" data-branch="${i}"><img src="${portrait(b.evolveTo)}" alt="" style="width:84px;height:84px;border-radius:50%;object-fit:cover;border:2px solid #d9b46a"><br><b>${esc(HEROES[b.evolveTo].name)}</b><br><small>${esc(b.path)}</small><br><small>${esc(isTH() && b.tagTH ? b.tagTH : b.tag)}</small></div>`).join('')}</div></div>`;
      return '';
    }
    function render() {
      if (st.gone) return;
      S.render(g, st); S.setModal(modalHTML()); renderForge(); st.snap = S.snapshot(g);
      if (g.over && !st.recorded) { st.recorded = true; recordResult(); if (st.onOver) st.onOver(); }
    }
    // ---------- MVP legendary card drop (Endless Tower) ----------
    function showMvpDrop(cid) {
      const d = cards[cid]; if (!d) { st.mvpDrop = null; return; }
      const sparks = Array.from({ length: 22 }, (_, i) => `<i style="--a:${(i * 360) / 22}deg;--d:${120 + (i % 5) * 26}px;--t:${(i % 7) * 0.17}s"></i>`).join('');
      const ov = document.createElement('div'); ov.id = 'mvpDrop';
      ov.innerHTML = `<div class="md-bg"></div><div class="md-pillar"></div><div class="md-rays"></div>
        <div class="md-banner">${L('MVP CARD DROP!', 'ดรอปการ์ด MVP!')}<small>${esc(HEROES[opp].name)} · 0.01%</small></div>
        <div class="md-card-wrap"><div class="md-aura"></div><div class="md-flip"><div class="md-back"></div><div class="md-front">${S.cardEl(cid)}</div></div><div class="md-sparks">${sparks}</div></div>
        <div class="md-name">${esc(d.name)}<span class="md-gem">${L('LEGENDARY', 'ระดับตำนาน')}</span></div>
        <div class="md-saved">&#10004; ${st.reward && st.reward.mvpDust ? L(`Already owned (max 1): +${st.reward.mvpDust} Arcane Dust`, `มีครบแล้ว (สูงสุด 1 ใบ): ได้ +${st.reward.mvpDust} Arcane Dust`) : L('Saved to your collection', 'บันทึกเข้าคอลเลกชันแล้ว')}</div>
        <button id="mdCollect" class="md-collect">${L('Collect', 'เก็บเข้าคอลเลกชัน')}</button>`;
      S.$('#stage').parentElement.appendChild(ov); // viewport-level (outside the scaled stage): edge to edge on 21:9
      mvpDropSfx();
      ov.querySelector('#mdCollect').onclick = () => {
        ov.classList.add('out'); setTimeout(() => ov.remove(), 380);
        st.mvpDrop = null; render();
        if (st.afterMvp) { const f = st.afterMvp; st.afterMvp = null; f(); }
      };
    }
    function recordResult() {
      const won = g.winner === 0;
      const practice = isBoss && !opts.towerRun;
      patchStore((s) => { s.stats = s.stats || {}; s.stats.games = (s.stats.games || 0) + 1; if (won) { s.stats.wins = (s.stats.wins || 0) + 1; if (!practice) { s.classWins = s.classWins || {}; s.classWins[mine] = (s.classWins[mine] || 0) + 1; } } });
      st.reward = recordMatchEconomy(won, opp, isBoss, { practice });
      if (opts.towerRun) { if (won) towerRunWon(); else endTowerRun(); }
      if (st.reward.mvpCard) { st.mvpDrop = st.reward.mvpCard; showMvpDrop(st.reward.mvpCard); }
      render();
    }
    const cancel = () => { st.mode = null; st.aimHold = false; clearAim(); };
    // run engine events through Classic-style VFX; chained so animations never overlap
    // The engine resolves instantly; the board is re-rendered by the animation queue so every hit,
    // death and trap can be seen in order. Input is locked while the queue plays (the turn timer is not).
    function afterAction() {
      const evs = [...g.events]; g.events.length = 0;
      if (!evs.length) { render(); return st.fx; }
      if (evs.some((e) => e.type === 'play' && cards[e.id] && cards[e.id].type === 'location')) S.holdEnv = true;
      st.pendingFx++; S.animating = true; if (S.markPendingDraws) S.markPendingDraws(evs); // drawn cards stay hidden until their draw animation
      st.fx = st.fx.then(() => (st.gone ? null : S.playEvents(g, evs, st.snap, render))).catch(() => {})
        .then(() => { st.pendingFx--; if (!st.gone) render(); });
      return st.fx;
    }

    function onHand(i) {
      if (g.active !== 0 || st.busy || st.pendingFx || g.over || g.pending || st.mull) return;
      cancel();
      if (!E.canPlay(g, 0, i)) return render();
      const spec = E.needsTarget(g, 0, i);
      S.setHandOpen(false); // fold the hand so the whole board (and your own hero) can be targeted
      if (spec) { st.mode = { type: 'play', hand: i, targets: E.validTargets(g, 0, spec) }; return render(); }
      E.playCard(g, 0, i, null); afterAction();
    }
    function startHeroAttack() { cancel(); st.mode = { type: 'attack', from: { side: 0, kind: 'hero' }, targets: E.attackTargets(g, 0) }; render(); }
    function onBoard(ref, isLoc) {
      if (g.over || st.busy || g.pending || st.mull) return;
      if (st.pendingFx && !(st.mode && isT(ref))) return;
      if (st.mode && isT(ref)) {
        const m = st.mode; cancel();
        if (m.type === 'play') E.playCard(g, 0, m.hand, ref);
        else if (m.type === 'power') E.usePower(g, 0, ref);
        else if (m.type === 'attack') E.attack(g, 0, m.from, ref);
        else if (m.type === 'loc') E.activateLocation(g, 0, m.uid, ref);
        return afterAction();
      }
      if (ref.side === 0 && g.active === 0) {
        if (ref.kind === 'hero') { if (E.canHeroAttack(g, 0)) return startHeroAttack(); }
        else {
          const f = E.findMinion(g, ref.uid); if (!f) { cancel(); return render(); }
          if (isLoc) {
            cancel(); const spec = E.locationTargetSpec(g, f.m);
            if (spec) { const ts = E.validTargets(g, 0, spec); if (ts.length) { st.mode = { type: 'loc', uid: f.m.uid, targets: ts }; return render(); } return; }
            E.activateLocation(g, 0, f.m.uid, null); return afterAction();
          }
          if (E.minionCanAttack(g, f.m)) { cancel(); st.mode = { type: 'attack', from: ref, targets: E.minionTargets(g, f.m) }; return render(); }
        }
      }
      cancel(); render();
    }
    function usePowerClick() {
      if (g.active !== 0 || st.busy || st.pendingFx || g.over || g.pending || st.mull || !E.powerUsable(g, 0)) return;
      const pw = E.heroPower(g, 0); cancel();
      if (pw.target) { const ts = E.validTargets(g, 0, pw.target); if (ts.length) { st.mode = { type: 'power', targets: ts }; return render(); } return; }
      E.usePower(g, 0, null); afterAction();
    }
    let lastPtr = 'mouse'; S.root.addEventListener('pointerdown', (ev) => { lastPtr = ev.pointerType || 'mouse'; }, true);
    S.root.addEventListener('click', (ev) => {
      if (st.noClick || (S.noClickUntil || 0) > Date.now()) return;
      const t = ev.target, c = (s) => t.closest(s);
      let el;
      // Hearthstone hand: a click on the docked hand opens it; any click outside the open hand folds it back
      if (c('#hand') && (S.noHandClickUntil || 0) > Date.now()) return;
      if (c('#hand')) { if (!S.handOpen()) { S.setHandOpen(true); return; } if (lastPtr !== 'mouse' || (S.isCompact && S.isCompact())) return; } // touch: taps never play (see the hand state machine)
      else if (S.handOpen()) S.setHandOpen(false);
      if ((el = c('[data-disc]'))) { E.resolvePending(g, el.dataset.disc); return afterAction(); }
      if ((el = c('[data-branch]'))) { E.resolvePending(g, +el.dataset.branch); return afterAction(); }
      if ((el = c('[data-pred]'))) { E.resolvePending(g, +el.dataset.pred); return afterAction(); }
      if ((el = c('[data-mull]'))) { if (el.dataset.mull === '') return; const i = +el.dataset.mull; st.mull.marked.has(i) ? st.mull.marked.delete(i) : st.mull.marked.add(i); return render(); }
      if (c('#rfOreNormal')) { if (st.forge && !st.forge.busy) { st.forge.enriched = false; st.forge.fx = ''; renderForge(); } return; }
      if (c('#rfOreEnriched')) { if (st.forge && !st.forge.busy) { st.forge.enriched = true; st.forge.fx = ''; renderForge(); } return; }
      if (c('#rfForgeBtn')) { forgeRefine(); return; }
      if (c('#rfEquipBtn')) { const f = st.forge; if (f && !f.busy) { const i = g.players[0].hand.indexOf(f.inst); if (i >= 0 && E.canPlay(g, 0, i)) { st.forge = null; E.playCard(g, 0, i, null); return afterAction(); } } return; }
      if (c('#rfCloseBtn')) return closeForge();
      if (c('#refineModal')) return; // clicks inside the Forge window never fall through to the board
      if (c('#mullOk')) { E.mulligan(g, 0, [...st.mull.marked]); st.mull = null; return afterAction(); }
      if (c('#graveX')) { st.grave = false; return render(); }
      if (c('#again')) return leave(() => startMatch(mine, opp, opts));
      if (c('#runNext')) return leave(() => runMatch(st.auto));
      if (c('#menu') || c('#homeBtn')) {
        if (opts.towerRun && !g.over) { // leaving a run fight = losing it
          if (!window.confirm(L('Leave the fight? Your Weekly Run ends here (counts as a loss).', 'ออกจากการต่อสู้? การลงหอคอยประจำสัปดาห์จะจบทันที (นับเป็นแพ้)'))) return;
          endTowerRun();
        }
        return leave(hub);
      }
      if (c('#grave-0') || c('#grave-1')) { st.grave = c('#grave-1') ? 'foe' : 'me'; return render(); } // 0 = your graveyard, 1 = the enemy's
      if (c('#muteBtn')) { MUTED = !MUTED; try { localStorage.setItem('ro_duel_mute_v2', MUTED ? '1' : '0'); } catch {} return S.setMute(MUTED); }
      if (c('#bgmBtn')) { BGM_ON = !BGM_ON; try { localStorage.setItem('ro_duel_bgm_v2', BGM_ON ? '1' : '0'); } catch {} bgmToggle(BGM_ON); return S.setBgm(BGM_ON); }
      if ((el = c('[data-emote]'))) { S.say(0, EMOTES[+el.dataset.emote]); S.emoteWheel(false); setTimeout(() => { if (!st.gone && Math.random() < 0.6) S.say(1, EMOTES_AI[Math.floor(Math.random() * EMOTES_AI.length)]); }, 1200); return; }
      if (c('#autoBtn')) { st.auto = !st.auto; g.ai0 = st.auto; render(); if (st.auto && g.active === 0 && !st.busy && !g.over) autoLoop(); return; }
      if (c('#endTurn')) { if (g.active === 0 && !st.busy && !st.pendingFx && !g.over && !g.pending && !st.mull) { cancel(); st.forge = null; S.fuse(null); { const tp = S.$('#timerPill'); if (tp) tp.innerHTML = ''; } st.left = TURN_SECONDS; enemyTurn(); } return; }
      if (c('#power-0')) return usePowerClick();
      if (c('#weapon-0')) { if (g.active === 0 && !st.busy && !st.pendingFx && !g.over && !g.pending && !st.mull && E.canHeroAttack(g, 0)) startHeroAttack(); return; }
      if ((el = c('.card[data-hand]'))) { if (el.closest('#hand')) return onHand(+el.dataset.hand); }
      if ((el = c('.minion'))) return onBoard({ side: +el.dataset.owner, kind: 'minion', uid: +el.dataset.uid }, el.classList.contains('is-location'));
      if ((el = c('.hero'))) return onBoard({ side: +el.id.split('-')[1], kind: 'hero' });
      S.emoteWheel(false);
      if (st.mode) { cancel(); render(); }
    });
    S.root.addEventListener('contextmenu', (ev) => {
      if (S.handOpen()) { ev.preventDefault(); S.setHandOpen(false); if (!st.mode) return; }
      if (st.mode) { ev.preventDefault(); st.cancelledAim = !!st.aimHold; cancel(); st.powerHold = false; render(); return; } // right-click = cancel aiming
      if (ev.target.closest('#hero-0')) { ev.preventDefault(); S.emoteWheel(true, EMOTES); }
    });
    const onKey = (ev) => {
      if (st.gone) return window.removeEventListener('keydown', onKey);
      if (ev.key !== 'Escape') return;
      if (S.handOpen()) S.setHandOpen(false);
      if (st.mode && !st.aimHold) { cancel(); render(); }
    };
    window.addEventListener('keydown', onKey);
    S.root.addEventListener('dblclick', (ev) => { if (ev.target.closest('#hero-0') && !st.mode) S.emoteWheel(true, EMOTES); });
    // ---------- aiming: one red-line arrow + lethal skull for every targeting mode ----------
    const stageXY = (cx, cy) => S.stagePt(cx, cy);
    const refUnder = (x, y) => {
      const u = document.elementFromPoint(x, y), tEl = u && u.closest('.minion, .hero');
      if (!tEl) return null;
      return tEl.classList.contains('hero') ? { side: +tEl.id.split('-')[1], kind: 'hero' } : { side: +tEl.dataset.owner, kind: 'minion', uid: +tEl.dataset.uid };
    };
    const modeOrigin = (m) => {
      if (!m) return null;
      if (m.origin) return m.origin;
      if (m.type === 'attack') return S.ptOfRef(m.from);
      if (m.type === 'power') return S.centerOf(S.$('#power-0'));
      if (m.type === 'loc') return S.ptOfRef({ side: 0, kind: 'minion', uid: m.uid });
      return S.ptOfRef({ side: 0, kind: 'hero' });
    };
    const modeAction = (m, target) => m.type === 'attack' ? { type: 'attack', from: m.from, target } : m.type === 'power' ? { type: 'power', target }
      : m.type === 'loc' ? { type: 'loc', uid: m.uid, target } : { type: 'play', hand: m.hand, target };
    let aimKey = '';
    function aim(cx, cy) {
      const m = st.mode; if (!m) return;
      S.arrow.set(modeOrigin(m), stageXY(cx, cy));
      const ref = refUnder(cx, cy), ok = !!(ref && isT(ref));
      S.arrow.valid(ok);
      const key = ok ? `${m.type}|${ref.kind}${ref.side}${ref.uid || ''}` : '';
      if (key === aimKey) return; aimKey = key;
      const pv = ok ? E.previewAction(g, 0, modeAction(m, ref)) : { dies: [], weak: [] };
      S.lethal(pv.dies); S.elemBadges(pv.weak);
    }
    const clearAim = () => { aimKey = ''; S.arrow.set(null); S.lethal([]); S.elemBadges([]); };

    // drag a hand card: onto the board = play, onto a target = cast (arrow), onto the Forge = refine
    S.root.addEventListener('pointerdown', (ev) => {
      const cardEl = ev.target.closest('#hand .card[data-hand]'); if (!cardEl || ev.button > 0) return;
      // Touch (or the phone layout) is a strict Hearthstone-mobile state machine — taps never play a card:
      //  docked hand: a tap only opens it · expanded hand: tap / double tap / hold / slide = Peek only ·
      //  a card is picked up only by a clear upward drag (PICKUP px); released back near the hand = cancelled.
      // Mouse on a desktop layout keeps click-to-select and drag-to-play.
      const touchUI = ev.pointerType !== 'mouse' || !!(S.isCompact && S.isCompact());
      const canAct = !(g.active !== 0 || st.busy || st.pendingFx || g.over || g.pending || st.mull);
      const idx = +cardEl.dataset.hand, x0 = ev.clientX, y0 = ev.clientY; let ghost = null, moved = false, overForge = false, aiming = false;
      if (touchUI && !S.handOpen()) {
        const upD = (e) => { window.removeEventListener('pointerup', upD); window.removeEventListener('pointercancel', upD); S.noHandClickUntil = Date.now() + 450; if (e.type === 'pointerup' && Math.hypot(e.clientX - x0, e.clientY - y0) < 24) S.setHandOpen(true); };
        window.addEventListener('pointerup', upD); window.addEventListener('pointercancel', upD);
        return;
      }
      const peekMode = touchUI, PICKUP = 48;
      const handTop = peekMode ? Math.min(...[...S.$('#hand').querySelectorAll('.card[data-hand]')].map((c) => c.getBoundingClientRect().top)) : 0;
      if (!canAct && !peekMode) return;
      let peeking = false; const holdT = peekMode ? setTimeout(() => { peeking = S.peekAt(x0, y0) || peeking; }, 200) : 0;
      // Weapon Forge (Hold-Drag only): a weapon below +10 with >= 1 mana can be dropped on #forgeDropZone
      const inst = g.players[0].hand[idx], canForge = !!(inst && cards[inst.id].type === 'weapon' && (inst.refine || 0) < 10 && g.players[0].mana >= 1);
      const spec = E.canPlay(g, 0, idx) ? E.needsTarget(g, 0, idx) : null, tgts = spec ? E.validTargets(g, 0, spec) : [];
      const fdz = S.$('#forgeDropZone');
      const inForge = (p) => p.x >= 1272 && p.x <= 1498 && p.y >= 488 && p.y <= 672; // #forgeDropZone box (1292,506 192x148) + margin
      const forgeOff = () => { if (fdz) fdz.classList.remove('on', 'hot'); };
      const move = (e) => {
        if (peekMode && !moved) {
          const dx = e.clientX - x0, dy = e.clientY - y0;
          // picked up once the finger has gone 48px up (any direction towards the board) or left the hand upwards
          if (!(canAct && (dy <= -PICKUP || e.clientY < handTop - 12))) { /* sideways (dy above -48) stays a Peek slide */ if (Math.hypot(dx, dy) >= 8) { clearTimeout(holdT); peeking = S.peekAt(e.clientX, Math.max(e.clientY, y0)) || peeking; } return; }
          clearTimeout(holdT); S.peekOff(); peeking = false; // upward: becomes a normal drag-to-play
        }
        if (!canAct) return;
        if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < 10) return;
        if (!st.mode && aiming) { aiming = false; if (ghost) ghost.style.visibility = 'visible'; } // right-click cancelled the aim
        if (!moved) { moved = true; cancel(); S.setHandOpen(false); ghost = cardEl.cloneNode(true); ghost.id = 'dragGhost'; ghost.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;z-index:400;transition:none;opacity:.95;filter:drop-shadow(0 12px 18px #000c)'; S.$('#dragLayer').appendChild(ghost); cardEl.style.opacity = '.25'; S.$('#board-0').classList.add('dropzone');
          if (canForge && fdz) { S.$('#fdzTitle').textContent = L('RO FORGE', 'เตาตีบวก RO'); S.$('#fdzSub').textContent = L('Drop to Refine (1 Mana)', 'วางที่นี่เพื่อตีบวก (1 มานา)'); fdz.classList.remove('hot'); fdz.classList.add('on'); }
        }
        const p = stageXY(e.clientX, e.clientY);
        // targeted card dragged above the hand: switch the ghost for the aiming arrow (Hearthstone style)
        if (tgts.length && !overForge) {
          if (!aiming && p.y < 620 && !st.cancelledAim) { aiming = true; ghost.style.visibility = 'hidden'; st.mode = { type: 'play', hand: idx, targets: tgts, origin: stageXY(x0, y0) }; st.aimHold = true; render(); S.$('#board-0').classList.remove('dropzone'); }
          else if (aiming && p.y > 660) { aiming = false; ghost.style.visibility = 'visible'; st.mode = null; st.aimHold = false; clearAim(); render(); S.$('#board-0').classList.add('dropzone'); }
        }
        if (aiming) { aim(e.clientX, e.clientY); return; }
        const of = canForge && inForge(p);
        if (of !== overForge) { overForge = of; if (fdz) fdz.classList.toggle('hot', of); S.$('#board-0').classList.toggle('dropzone', !of); }
        ghost.style.transform = `translate3d(${p.x - 69}px,${p.y - 97}px,0) scale(${of ? 0.7 : 1.15}) rotate(${of ? -10 : -3}deg)`;
      };
      const up = (e) => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
        st.cancelledAim = false; clearTimeout(holdT);
        if (peekMode) {
          S.noHandClickUntil = Date.now() + 450; // no ghost click on the hand after a touch on it (taps elsewhere still fold / close the Peek)
          if (!moved) { if (e.type === 'pointerup') S.peekAt(x0, y0); return; } // a tap only peeks (the peek stays until you tap elsewhere)
        } else if (peeking) S.peekOff();
        if (!moved) return;
        ghost && ghost.remove(); cardEl.style.opacity = ''; S.$('#board-0').classList.remove('dropzone'); forgeOff();
        st.noClick = true; setTimeout(() => { st.noClick = false; }, 60);
        if (aiming) { st.aimHold = false; const ref = refUnder(e.clientX, e.clientY); if (e.type !== 'pointercancel' && st.mode && ref && isT(ref)) return onBoard(ref); cancel(); return render(); }
        if (e.type === 'pointercancel') return render();
        if (peekMode && e.clientY - y0 > -PICKUP) return render(); // let go back down by the hand: cancelled
        const p = stageXY(e.clientX, e.clientY);
        if (canForge && inForge(p)) { cancel(); openForge(inst); return; } // open the RO Forge window
        if (p.y > 640) return render();
        const under = refUnder(e.clientX, e.clientY);
        onHand(idx);
        if (st.mode && under && isT(under)) onBoard(under);
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    });

    // hold-drag from Hero Power, an attacking minion or your armed hero; release on a target = act, elsewhere = cancel.
    // Plain clicks keep the click-then-pick-a-target flow (handled by the click listener).
    S.root.addEventListener('pointerdown', (ev) => {
      if (ev.button > 0 || g.active !== 0 || st.busy || st.pendingFx || g.over || g.pending || st.mull || st.forge) return;
      const pEl = ev.target.closest('#power-0'), mEl = !pEl && ev.target.closest('#board-0 .minion:not(.is-location)'), hEl = !pEl && !mEl && ev.target.closest('#hero-0, #weapon-0');
      let kind = null, from = null, srcEl = null;
      if (pEl && E.powerUsable(g, 0)) { kind = 'power'; srcEl = pEl; }
      else if (mEl) { const f = E.findMinion(g, +mEl.dataset.uid); if (f && E.minionCanAttack(g, f.m)) { kind = 'attack'; from = { side: 0, kind: 'minion', uid: f.m.uid }; srcEl = mEl; } }
      else if (hEl && E.canHeroAttack(g, 0)) { kind = 'attack'; from = { side: 0, kind: 'hero' }; srcEl = hEl; }
      if (!kind) return;
      const pw = kind === 'power' ? E.heroPower(g, 0) : null, x0 = ev.clientX, y0 = ev.clientY; let moved = false;
      const move = (e) => {
        if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < 10) return;
        if (!moved) {
          moved = true; cancel(); st.aimHold = true;
          if (kind === 'attack') st.mode = { type: 'attack', from, targets: from.kind === 'hero' ? E.attackTargets(g, 0) : E.minionTargets(g, E.findMinion(g, from.uid).m) };
          else { st.powerHold = true; if (pw.target) { const ts = E.validTargets(g, 0, pw.target); if (ts.length) st.mode = { type: 'power', targets: ts }; } }
          render();
          if (kind === 'power' && !pw.target) S.$('#board-0').classList.add('dropzone');
        }
        if (st.mode) aim(e.clientX, e.clientY);
      };
      const up = (e) => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
        st.cancelledAim = false;
        if (!moved) return; // a plain tap/click
        st.aimHold = false; st.powerHold = false; S.$('#board-0').classList.remove('dropzone');
        st.noClick = true; setTimeout(() => { st.noClick = false; }, 60);
        if (e.type === 'pointercancel') { cancel(); return render(); }
        if (kind === 'power' && !pw.target) {
          const p = stageXY(e.clientX, e.clientY);
          if (p.y < 640 && !srcEl.contains(document.elementFromPoint(e.clientX, e.clientY)) && E.powerUsable(g, 0)) { cancel(); E.usePower(g, 0, null); return afterAction(); }
          return render();
        }
        const ref = refUnder(e.clientX, e.clientY);
        if (st.mode && ref && isT(ref)) return onBoard(ref); // release on a valid target
        cancel(); render(); // released elsewhere (or right-clicked away) = cancel
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    });
    // click-to-target: the arrow follows the pointer (mouse, pen and touch)
    S.root.addEventListener('pointermove', (ev) => { if (st.mode && !st.aimHold) aim(ev.clientX, ev.clientY); });

    // ---------- RO Forge window (Hold-Drag only to open; Turn Timer keeps running) ----------
    const MOD_TH = [[/Normal/, 'ธรรมดา'], [/Enriched/, 'แร่เทพ'], [/Whitesmith/, 'ไวท์สมิธ'], [/Blessing/, 'พรศักดิ์สิทธิ์'], [/Fresh Anvil/, 'ทั่งใหม่'], [/Overheat/, 'ทั่งร้อนเกิน'], [/Demon\/Undead Curse/, 'คำสาปปีศาจ/อันเดด']];
    const modLabel = (t) => (isTH() ? MOD_TH.reduce((s, [rx, th]) => s.replace(rx, th), t) : t);
    function openForge(inst) { if (!inst) return; st.forge = { inst, enriched: false, busy: false, fx: '' }; render(); }
    function closeForge() { if (st.forge && st.forge.busy) return; st.forge = null; render(); }
    function renderForge() {
      const $ = S.$, modal = $('#refineModal');
      const f = st.forge;
      if (!f || g.over) { modal.classList.add('hidden'); return; }
      const P = g.players[0], inst = f.inst, d = cards[inst.id], inHand = P.hand.indexOf(inst) >= 0;
      const cur = inst.refine || 0, maxed = cur >= 10;
      if (!E.refineProfile(g, 0, inst, false).isRisky || maxed) f.enriched = false;
      const prof = E.refineProfile(g, 0, inst, f.enriched);
      const curAtk = d.atk + (inst.bonusAtk || 0), curDur = (d.durability || 2) + (inst.bonusDur || 0);
      const nextDur = curDur + (prof.next === 7 || prof.next === 10 ? 1 : 0);
      const myTurn = g.active === 0 && !st.busy;
      modal.classList.remove('hidden');
      $('#rfTitleTxt').innerHTML = '&#9874; ' + L('Refine Forge', 'เตาตีบวก');
      $('#rfCloseBtn').title = L('Close', 'ปิด');
      $('#rfLvTag').textContent = `${L('Weapon', 'อาวุธ')} Lv.${prof.lv}`;
      $('#rfRateLbl').textContent = L('Success', 'โอกาสสำเร็จ');
      const pct = $('#rfRatePct'); pct.textContent = maxed ? 'MAX' : `${prof.rate}%`; pct.className = 'pct' + (maxed || prof.rate >= 70 ? '' : prof.rate >= 40 ? ' mid' : ' low');
      $('#rfRateMods').innerHTML = maxed ? '<span class="rf-mod pos">+10 MAX</span>' : prof.mods.map((m, i) => `<span class="rf-mod ${i === 0 ? 'base' : /-\d+%/.test(m) ? 'neg' : 'pos'}">${esc(modLabel(m))}</span>`).join('');
      $('#rfBannerOk').textContent = L('SUCCESS!', 'ตีติด!'); $('#rfBannerFail').textContent = L('FAILED! BROKEN!', 'แตก! ล้มเหลว!');
      if (!f.busy) {
        const furn = $('#rfFurnace'); furn.className = 'rf-stage' + (f.fx ? ' ' + f.fx : '');
        const slot = $('#rfAnvilSlot'); slot.className = 'rf-anvil-slot' + (f.fx === 'is-fail' ? ' shattered' : '');
        slot.innerHTML = `<img src="${artOf(d)}" alt="">`;
        const big = $('#rfPlusBig'); big.textContent = `+${cur}`; big.classList.toggle('hi', cur >= 7);
        $('#rfWpnName').textContent = (cur > 0 ? `+${cur} ` : '') + d.name;
        $('#rfWpnStats').innerHTML = !inHand ? L('Shattered — removed from your hand.', 'แตกสลาย — หายไปจากมือแล้ว')
          : maxed ? `ATK <b>${curAtk}</b> / DUR <b>${curDur}</b>` : `ATK ${curAtk} / DUR ${curDur} &rarr; <b>+${prof.next} (ATK ${curAtk + 1} / DUR ${nextDur})</b>`;
      }
      // Safe / Risk / Break strip: levels 1..10 coloured by this weapon's safe limit
      $('#rfLevels').innerHTML = Array.from({ length: 10 }, (_, i) => { const lv = i + 1; return `<div class="rf-lv ${lv <= cur ? 'done' : lv <= prof.safe ? 'safe' : 'risk'}${lv === prof.next && !maxed && inHand ? ' next' : ''}">+${lv}</div>`; }).join('');
      const warn = $('#rfWarn');
      if (maxed) { warn.className = 'rf-safe-badge maxed'; warn.innerHTML = '&#11088; +10 MAX'; }
      else if (!prof.isRisky) { warn.className = 'rf-safe-badge safe'; warn.innerHTML = `&#9989; ${L('Safe', 'ปลอดภัย')} (+${prof.safe})`; }
      else { warn.className = 'rf-safe-badge danger'; warn.innerHTML = `&#9888; ${L('Risk', 'เสี่ยง')} (${L('safe', 'ปลอดภัยถึง')} +${prof.safe})`; }
      const brk = $('#rfBreak'), br = maxed || !prof.isRisky ? 0 : 100 - prof.rate;
      brk.className = 'rf-break-chip' + (br > 0 ? ' danger' : ''); brk.textContent = `${L('Break', 'แตก')} ${br}%`;
      $('#rfManaLeft').innerHTML = `&#128311; ${P.mana}/${P.maxMana}`;
      $('#rfOreNormalName').textContent = prof.ore; $('#rfOreNormalCost').innerHTML = `&#128311; 1 ${L('Mana', 'มานา')}`;
      $('#rfOreEnrName').textContent = L('Enriched', 'แร่เทพ'); $('#rfOreEnrCost').innerHTML = `&#128311; 2 ${L('Mana', 'มานา')}`;
      const oN = $('#rfOreNormal'), oE = $('#rfOreEnriched');
      oN.disabled = maxed || f.busy || !inHand; oE.disabled = maxed || f.busy || !inHand || !prof.isRisky;
      oN.classList.toggle('active', !f.enriched); oE.classList.toggle('active', !!f.enriched);
      const cost = f.enriched ? 2 : 1, eqCost = inHand ? E.effectiveCost(g, 0, inst) : d.cost;
      const fb = $('#rfForgeBtn'), eb = $('#rfEquipBtn');
      fb.innerHTML = maxed ? '&#11088; MAX +10' : `&#128296; ${L('Refine', 'ตีบวก')} +${prof.next} (&#128311; ${cost})`;
      fb.disabled = f.busy || maxed || !inHand || !myTurn || P.mana < cost;   // not enough mana = greyed out & not clickable
      eb.innerHTML = `&#9876; ${L('Equip', 'สวมใส่')} (&#128311; ${eqCost})`;
      eb.disabled = f.busy || !inHand || !myTurn || P.mana < eqCost;
    }
    async function forgeRefine() {
      const f = st.forge; if (!f || f.busy) return;
      const P = g.players[0], idx = P.hand.indexOf(f.inst); if (idx < 0) return;
      const cost = f.enriched ? 2 : 1; if (P.mana < cost || g.active !== 0) return;
      const r = E.doRefine(g, 0, idx, f.enriched); if (!r) return;
      f.busy = true; f.fx = ''; render();
      const $ = S.$, furn = $('#rfFurnace'), slot = $('#rfAnvilSlot');
      furn.className = 'rf-stage'; slot.className = 'rf-anvil-slot'; void furn.offsetWidth;
      furn.className = 'rf-stage is-hammer'; slot.className = 'rf-anvil-slot hit-bounce';
      SFX.refine(r.ok);
      await sleep(1040);
      if (st.gone || st.forge !== f) return; // turn ended or window closed meanwhile
      f.busy = false; f.fx = r.ok ? 'is-ok' : 'is-fail';
      if (!r.ok) { const box = $('#rfBox'); box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); }
      { const d = cards[f.inst.id], lv = f.inst.refine || 0;
        S.pushHistory({ owner: 0, kind: 'weapon', img: artOf(d), title: r.ok ? L(`Refine +${lv} OK!`, `ตีบวก +${lv} สำเร็จ!`) : L('Refine FAILED!', 'ตีบวกล้มเหลว!'),
          detail: r.ok ? `<b>+${lv} ${esc(d.name)}</b> (${r.rate}%)` : `<b>${esc(d.name)}</b> ${L('shattered', 'แตกสลาย')} (${r.rate}%)` }); }
      afterAction();
    }

    async function enemyTurn() {
      S.setHandOpen(false);
      st.busy = true; E.endTurn(g); afterAction();
      let guard = 80;
      while (!g.over && g.active === 1 && guard-- > 0 && !st.gone) {
        await st.fx; await sleep((st.auto ? 260 : 420) / S.getSpeed());
        const acted = E.aiStep(g, 1); afterAction();
        if (!acted) break;
      }
      if (!g.over && g.active === 1 && !st.gone) { await st.fx; await sleep(200); E.endTurn(g); afterAction(); }
      await st.fx; if (st.gone) return;
      st.busy = false; st.left = TURN_SECONDS; render();
      if (st.auto && !g.over && g.active === 0) autoLoop();
    }
    async function autoLoop() {
      if (st.busy) return; st.busy = true; render();
      let guard = 80;
      while (st.auto && !g.over && g.active === 0 && guard-- > 0 && !st.gone) {
        await st.fx; await sleep(380 / S.getSpeed());
        if (g.pending) { E.resolvePending(g, g.pending.type === 'discover' ? g.pending.choices[0] : 0); afterAction(); if (g.over) break; }
        const acted = E.aiStep(g, 0); afterAction();
        if (g.over) break;
        if (!acted) break;
      }
      if (st.gone) return;
      st.busy = false;
      if (st.auto && !g.over && g.active === 0) { await sleep(200); cancel(); return enemyTurn(); }
      render();
    }
    // turn timer (GAME_RULES.TURN_SECONDS)
    clearInterval(window.__roTimer);
    window.__roTimer = setInterval(() => {
      if (st.gone || g.over) { clearInterval(window.__roTimer); return; }
      if (g.active !== 0 || st.busy || g.pending || st.mull) { return; }
      st.left--; const t = S.$('#timerPill'); if (t) t.innerHTML = '&#9201; ' + st.left; S.fuse(st.left);
      if (st.left <= 0) { st.left = TURN_SECONDS; st.forge = null; cancel(); S.fuse(null); enemyTurn(); }
    }, 1000);
    // Auto-Farm Climb: go to next boss after a win
    st.onOver = () => {
      if (g.winner === 0) SFX.win(); else SFX.lose();
      if (opts.towerRun && st.auto && g.winner === 0 && towerRunInfo().state === 'active') { // AUTO keeps climbing the weekly run
        const next = () => setTimeout(() => { if (!st.gone) leave(() => runMatch(true)); }, 2400);
        if (st.mvpDrop) st.afterMvp = next; else next(); // wait for Collect when a card dropped
      }
    };
    render();
    if (st.auto && !st.mull) autoLoop();
  }
}
