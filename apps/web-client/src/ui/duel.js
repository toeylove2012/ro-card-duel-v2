// The Hub: main menu, class select and the way into a duel (the duel itself lives in ../match).
import manifest from '@shared/assets-manifest.json';
import { GAME_RULES } from '@engine/rules.js';
import { loadUnifiedStore } from '../store/useGameStore.js';
import { watchLang, toggleLang, isTH, thCardText } from '../classic/i18n.js';
import { mountMeta, getActiveDeck, loadEcon, setMetaRerender, deckIds, loadDecks, towerRunInfo, startTowerRun, setTowerRunInMatch, recoverTowerRun, createStarterDeck, createDeck } from './meta.js';
import { mountPlayScreen, mountCollectionBook } from './hsScreens.js';
import { mountTowerScreen } from './tower.js';
import { canInstall, promptInstall, onInstallChange, checkForUpdate } from '../pwa.js';
import { versionLabel } from '../version.js';
import { heroMastery, PREVIEW } from './mastery.js';
import { HEROES, L, asset, portrait, esc } from '../match/shared.js';
import { isMuted, toggleMuted } from '../match/sound.js';
import { preloadImages } from '../match/images.js';
import { startMatch as openMatch } from '../match/match.js';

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
@media (min-width:1100px){.dz .hwb-ver{left:calc(clamp(48px,4.6vw,96px) + 18px);bottom:14px}} /* clear of the wooden pillar */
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
  // the browser fetches a font only when a page first shows its letters, so ask for the Thai one now (switching language is then instant)
  if (document.fonts && document.fonts.load) for (const w of [400, 700, 900]) document.fonts.load(`${w} 16px "Noto Sans Thai"`, 'ไทย').catch(() => {});
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (box.isConnected && box.querySelector('#bDuel')) hub(); }).catch(() => {});
  function hub() {
    if (!offInstall) offInstall = onInstallChange(() => { if (box.isConnected && box.querySelector('.hwb') && box.style.display !== 'none') hub(); }); // show/hide the Install pill
    preloadImages([...classImages(), asset(manifest.CARD_ARTS.ro_booster_pack), asset('/assets/cardback.webp')], 4000);
    document.body.classList.remove('in-duel');
    const s = store();
    const questsOpen = loadEcon().quests.some((q) => !q.done);
    // Hearthstone wooden box: 3 main modes in the box, 4 meta buttons on the bar under it, resources + language + sound in the corner
    box.innerHTML = `<div class="hwb">
      <div class="hwb-corner">${canInstall() ? `<button id="bInstall" class="hwb-pill install" type="button">📲 ${L('Install', 'ติดตั้งแอป')}</button>` : ''}<span class="hwb-res" title="Gold">💰 <b>${s.gold} G</b></span><span class="hwb-res" title="Arcane Dust">✨ <b>${s.dust || 0}</b></span>
        <button id="bLang" class="hwb-pill" type="button">🌐 ${isTH() ? 'ไทย' : 'EN'}</button><button id="bMute" class="hwb-pill" type="button" aria-label="${isMuted() ? L('Sound off', 'ปิดเสียง') : L('Sound on', 'เปิดเสียง')}">${isMuted() ? '🔇' : '🔊'}</button></div>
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
    box.querySelector('#bMute').onclick = () => { toggleMuted(); hub(); };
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
    openMatch({ box, mine, opp, opts, diff: DIFF, deck: opts.deckIds ? goldenFromIds(opts.deckIds) : goldenDeck(mine), mastery: masteryOf((store().classWins || {})[mine] || 0),
      nav: { hub, again: () => startMatch(mine, opp, opts), nextFloor: (auto) => runMatch(auto) } });
  }
}
