// The Long Stair as a Hearthstone Solo Adventure (Book of Mercenaries style):
// left = featured showcase + parchment description, right = "Choose a Wing / Floor" banners -> boss list,
// big glowing Choose / Battle button + Back. Wings follow the game's own ET sections (etSec) and floors.
import heroesData from '@shared/heroes.json';
import cards from '@shared/cards.json';
import { elementOf } from '@engine/index.js';
import manifest from '@shared/assets-manifest.json';
import { ic } from './icons.js';
import { ensureMetaTheme, entering, topbar, wireTopbar } from './metaKit.js';
import { makeCardMarkup, ensureMetaCardCss } from '../classic/cardMarkup.js';
import { RO_MVP_CARD_DROP_RATE } from '@shared/economy.js';
import { isTH } from '../classic/i18n.js';
import { loadEcon, loadDecks, deckCount, setMetaRerender, BOSS_TO_MVP_CARD, DECK_SIZE, towerRunInfo, formatCountdown } from './meta.js';
import { GAME_RULES } from '@engine/rules.js';

const HEROES = heroesData.HEROES;
const BASE = import.meta.env.BASE_URL;
const asset = (p) => (p ? BASE + p.replace(/^\//, '') : '');
const portrait = (id) => asset(manifest.PORTRAITS[id] || manifest.PORTRAITS.swordsman);
const L = (en, th) => (isTH() ? th : en);
const esc = (s) => String(s ?? '').replace(/&(?!(amp|lt|gt|quot|#\d+);)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const bossName = (k) => String(HEROES[k]?.name || k).replace(/^Overlord\s+/i, '');
const MILESTONES = [25, 50, 75, 100, 101]; // same list recordMatchEconomy uses for the 50 Gold first clear
const WING_META = {
  1: { en: 'Lower Tower', th: 'หอคอยชั้นล่าง', c: '#3f8a3a' },
  2: { en: 'Middle Tower', th: 'หอคอยชั้นกลาง', c: '#2f6fb0' },
  3: { en: 'Upper Tower', th: 'หอคอยชั้นบน', c: '#7a3cb0' },
  4: { en: 'Summit', th: 'ยอดหอคอย', c: '#b0322a' }
};
export function towerWings() {
  // by floor, then by the floor label (75F-A Dark Lord before 75F-B Baphomet)
  const list = [...heroesData.MVP_BOSSES].sort((a, b) => (HEROES[a].etFloor || 0) - (HEROES[b].etFloor || 0) || String(HEROES[a].etFloorLabel).localeCompare(String(HEROES[b].etFloorLabel)));
  const floorOnly = (k) => String(HEROES[k].etFloorLabel || '').replace(/-[A-Z]$/i, '');
  const by = {};
  for (const k of list) (by[HEROES[k].etSec || 1] = by[HEROES[k].etSec || 1] || []).push(k);
  return Object.keys(by).map(Number).sort((a, b) => a - b).map((sec) => {
    const ks = by[sec], m = WING_META[sec] || { en: `Wing ${sec}`, th: `ส่วนที่ ${sec}`, c: '#8a6a3a' };
    return { sec, bosses: ks, name: L(m.en, m.th), color: m.c, from: floorOnly(ks[0]), to: floorOnly(ks[ks.length - 1]) };
  });
}

const CM = makeCardMarkup({ elementOf, manifest, asset });
let CSS_ON = false;
function ensureCss() { if (CSS_ON && document.getElementById('et-css')) return; CSS_ON = true; const st = document.createElement('style'); st.id = 'et-css'; st.textContent = CSS; document.head.appendChild(st); }

// ctx: { deck?, onBattle(bossKey, deck) [practice], onChooseDeck(bossKey), onStartRun(deck), onContinueRun(), onBack() }
export function mountTowerScreen(box, ctx) {
  ensureCss(); ensureMetaCardCss(); ensureMetaTheme();
  const wings = towerWings(), all = wings.flatMap((w) => w.bosses);
  const done0 = loadEcon().etCleared || {};
  let boss = ctx.boss && all.includes(ctx.boss) ? ctx.boss : all.find((k) => !done0[k]) || all[0];
  const run0 = towerRunInfo();
  let open = wings.find((w) => w.bosses.includes(boss)).sec, auto = !ctx.boss && run0.state !== 'cooldown'; // `auto` = the Weekly Run panel is shown
  setMetaRerender(() => { if (box.isConnected && box.querySelector('.et-screen')) render(); });
  render();
  function currentDeck() {
    if (ctx.deck && deckCount(ctx.deck) === DECK_SIZE) return ctx.deck;
    const s = loadDecks(), d = s.deckList.find((x) => x.id === s.selectedDeckId);
    return d && deckCount(d) === DECK_SIZE ? d : null;
  }
  function render() {
    const W = towerWings(), s = loadEcon(), done = s.etCleared || {}, col = s.collection || {};
    const run = towerRunInfo(); if (auto && run.state === 'active' && all.includes(run.boss)) boss = run.boss;
    const days = GAME_RULES.TOWER_RUN_COOLDOWN_DAYS, runBoss = run.state === 'active' ? HEROES[run.boss] : null;
    const runSub = run.state === 'active' ? L(`In progress · ${runBoss ? runBoss.etFloorLabel : ''} · ${run.run.wins || 0} cleared`, `กำลังไต่ · ${runBoss ? runBoss.etFloorLabel : ''} · ผ่าน ${run.run.wins || 0} ชั้น`)
      : run.state === 'ready' ? L('Ready', 'พร้อมลง') : L(`Next in ${formatCountdown(run.nextAt - Date.now())}`, `ลงได้อีกใน ${formatCountdown(run.nextAt - Date.now())}`);
    const wing = W.find((w) => w.bosses.includes(boss)), h = HEROES[boss];
    const cleared = all.filter((k) => done[k]).length, wCleared = wing.bosses.filter((k) => done[k]).length;
    const mvpOwned = (k) => { const e = col[BOSS_TO_MVP_CARD[k]]; return !!(e && e.normal + e.golden > 0); };
    const deck = currentDeck(), pct = `${+(RO_MVP_CARD_DROP_RATE * 100).toFixed(4)}%`;
    const first = MILESTONES.includes(h.etFloor) ? 50 : 25;
    const others = wing.bosses.filter((k) => k !== boss).slice(0, 5);
    const p2n = isTH() ? h.p2NameTH || h.p2Name : h.p2Name, p2d = isTH() ? h.p2DescTH || h.p2Desc : h.p2Desc;
    box.innerHTML = `<div class="et-screen meta-stage bg-tower${entering(box, '.et-screen')}">${topbar({ title: L('The Long Stair', 'หอคอยไร้สิ้นสุด'), icon: 'tower', s, back: 'etBack', lang: 'etLang', show: ['gold'] })}
      <section class="et-page et-left">
        <header class="et-head"><h2>${auto ? L('Weekly Run', 'ลงหอคอยประจำสัปดาห์') : esc(bossName(boss))}</h2><span class="et-sub">${esc(wing.name)} · ${esc(h.etFloorLabel)}</span></header>
        <div class="et-show" style="--wc:${wing.color}">
          <div class="et-backs">${others.map((k, i) => `<span class="et-arch sm" style="--i:${i - (others.length - 1) / 2};--a:${Math.abs(i - (others.length - 1) / 2)}"><img src="${portrait(k)}" alt=""></span>`).join('')}</div>
          <span class="et-arch big${done[boss] ? ' done' : ''}"><img src="${portrait(boss)}" alt="">${done[boss] ? '<i class="et-check">&#10004;</i>' : ''}<b class="et-floor">${esc(h.etFloorLabel)}</b></span>
          ${BOSS_TO_MVP_CARD[boss] ? `<span class="et-drop${mvpOwned(boss) ? ' got' : ''}" title="${esc(cards[BOSS_TO_MVP_CARD[boss]].name)}"><span class="et-dropcard"><span class="rfx" style="--z:var(--dz)">${CM.cardHTML(cards[BOSS_TO_MVP_CARD[boss]], {}, '')}</span></span><b>${mvpOwned(boss) ? L('Collected', 'ได้แล้ว') : L(`${pct} drop`, `ดรอป ${pct}`)}</b></span>` : ''}
        </div>
        <div class="et-parch">
          ${auto ? `<p>${L(`Once every ${days} days: climb floor after floor, starting from the first boss you have not cleared, until you lose. Gold and Overlord card drops come only from this run. You can switch on AUTO in a fight and it keeps climbing for you. Leaving a fight ends the run; if the app closes, you can continue that fight.`, `ลงได้ ${days} วันต่อครั้ง: ไต่ทีละชั้นต่อเนื่อง เริ่มจากบอสตัวแรกที่ยังไม่ผ่าน จนกว่าจะแพ้ Gold และการ์ด Overlord ได้จากการลงหอคอยนี้เท่านั้น เปิด AUTO ระหว่างสู้ได้ บอทจะไต่ต่อให้ ถ้ากดออกกลางคัน รอบนี้จะจบทันที แต่ถ้าแอปปิดไปเอง กลับมาสู้ต่อได้`)}</p>
            <p class="et-run-state"><b>${run.state === 'active' ? L('Run in progress', 'กำลังลงหอคอย') : run.state === 'ready' ? L('A new run is ready', 'พร้อมเริ่มรอบใหม่') : L('Run used this week', 'ใช้รอบของสัปดาห์นี้แล้ว')}</b> · ${esc(runSub)}</p>`
            : `<p><b>${esc(bossName(boss))}</b> · ${esc(h.etSource || h.etFloorLabel)} · ${L('Health', 'พลังชีวิต')} ${h.bossHp || 30}${h.bossArmor ? ` · ${L('Armor', 'เกราะ')} ${h.bossArmor}` : ''}</p>
          <p class="et-p2"><b>${L('Phase 2', 'เฟส 2')}</b> — ${L('at half Health the Overlord powers up', 'เมื่อพลังชีวิตเหลือครึ่งหนึ่ง Overlord จะเพิ่มพลัง')}: <b>${esc(p2n || '')}</b>${p2d ? ` · ${esc(p2d)}` : ''}${h.phase2Power ? ` ${L('Hero Power becomes', 'สกิลฮีโร่เปลี่ยนเป็น')} <b>${esc(h.phase2Power.name)}</b>.` : ''}</p>`}
          <p class="et-rule">${L(`Tower rule: when your deck runs out, each draw costs you no more than ${GAME_RULES.TOWER_FATIGUE_CAP} damage.`, `กฎหอคอย: เมื่อเด็คหมด จั่วแต่ละครั้งเสียเลือดไม่เกิน ${GAME_RULES.TOWER_FATIGUE_CAP}`)}</p>
          <div class="et-stats"><span>${L('Cleared', 'ผ่านแล้ว')} <b>${cleared} / ${all.length}</b></span><span>${esc(wing.name)} <b>${wCleared} / ${wing.bosses.length}</b></span></div>
          <div class="et-track" aria-hidden="true">${all.map((k) => `<i class="${done[k] ? 'done' : ''}${k === boss ? ' now' : ''}${MILESTONES.includes(HEROES[k].etFloor) ? ' ms' : ''}"></i>`).join('')}</div>
          <div class="et-reward"><b>${L('Rewards', 'ของรางวัล')}:</b> ${auto ? `${L('Gold per floor (first clear 25/50, repeat 5)', 'Gold ต่อชั้น (ผ่านครั้งแรก 25/50, ซ้ำ 5)')} + ${L(`${pct} Overlord Legendary Card Drop`, `ลุ้นดรอปการ์ด Overlord ระดับตำนาน ${pct}`)}` : L('Practice fight — counts only for the daily boss quest (other rewards come from the Weekly Run)', 'โหมดซ้อม — นับเฉพาะเควสต์ปราบบอสประจำวัน (รางวัลอื่นได้จากการลงหอคอยประจำสัปดาห์)')}</div>
        </div>
      </section>
      <section class="et-page et-right">
        <header class="et-head r"><h2>${L('Choose a floor', 'เลือกชั้นหอคอย')}</h2></header>
        <div class="et-wings">
          ${W.map((w) => { const wc = w.bosses.filter((k) => done[k]).length, on = !auto && open === w.sec;
            return `<div class="et-wing${on ? ' open' : ''}" style="--wc:${w.color}">
              <button type="button" class="et-banner" data-wing="${w.sec}"><span class="et-bn">${esc(w.name)}</span><span class="et-br">${esc(w.from)}–${esc(w.to)}</span><span class="et-bc">${wc === w.bosses.length ? '&#10004; ' : ''}${wc}/${w.bosses.length}</span><i class="et-caret">${on ? '&#9650;' : '&#9660;'}</i></button>
              ${on ? `<div class="et-list">${w.bosses.map((k) => `<button type="button" class="et-boss${k === boss ? ' sel' : ''}${done[k] ? ' done' : ''}" data-boss="${k}">
                <span class="et-bf">${esc(HEROES[k].etFloorLabel)}</span><img src="${portrait(k)}" alt=""><span class="et-bname">${esc(bossName(k))}</span>
                <span class="et-bst">${done[k] ? `<i class="ok" title="${L('Cleared', 'ผ่านแล้ว')}">&#10004;</i>` : ''}<i class="mvp${mvpOwned(k) ? ' got' : ''}" title="${mvpOwned(k) ? L('Overlord card dropped', 'ดรอปการ์ด Overlord แล้ว') : L('Overlord card not dropped', 'ยังไม่ดรอปการ์ด Overlord')}">${ic('crown')}</i></span></button>`).join('')}</div>` : ''}
            </div>`; }).join('')}
          <div class="et-wing auto${auto ? ' open' : ''}" style="--wc:#b8862c"><button type="button" class="et-banner" data-wing="auto"><span class="et-bn">${ic('sword')} ${L('Weekly Run', 'ลงหอคอยประจำสัปดาห์')}</span><span class="et-br">${esc(runSub)}</span></button></div>
        </div>
        <footer class="et-foot">
          <div class="et-deck">${auto && run.state === 'active' ? L(`Run deck: <b>${esc((loadDecks().deckList.find((x) => x.id === run.run.deckId) || {}).name || HEROES[run.run.classId]?.name || '')}</b>`, `เด็คของรอบนี้: <b>${esc((loadDecks().deckList.find((x) => x.id === run.run.deckId) || {}).name || HEROES[run.run.classId]?.name || '')}</b>`) : deck ? `${L('Deck', 'เด็ค')}: <b>${esc(deck.name)}</b> <button id="etDeck" class="et-sm">${L('Change', 'เปลี่ยน')}</button>` : L('No complete deck selected', 'ยังไม่ได้เลือกเด็คที่ครบ 30 ใบ')}</div>
          <button id="etGo" class="et-go"${auto && run.state === 'cooldown' ? ' disabled' : ''}>${auto ? (run.state === 'active' ? L('Continue', 'ไปต่อ') : run.state === 'ready' ? (deck ? L('Challenge the Tower', 'ท้าทายหอคอย') : L('Choose', 'เลือกเด็ค')) : esc(formatCountdown(run.nextAt - Date.now()))) : deck ? L(`Practice ${h.etFloorLabel}`, `ซ้อมชั้น ${h.etFloorLabel}`) : L('Choose', 'เลือกเด็ค')}</button>
        </footer>
      </section></div>`;
    const $ = (q) => box.querySelector(q);
    box.querySelectorAll('.et-banner').forEach((el) => (el.onclick = () => {
      if (el.dataset.wing === 'auto') { auto = !auto; return render(); }
      const sec = +el.dataset.wing, wasRun = auto; auto = false;
      if (open === sec && !wasRun) { open = null; return render(); }
      open = sec; const w = W.find((x) => x.sec === sec); if (!w.bosses.includes(boss)) boss = w.bosses.find((k) => !done[k]) || w.bosses[0];
      render();
    }));
    box.querySelectorAll('.et-boss').forEach((el) => {
      el.onclick = () => { boss = el.dataset.boss; auto = false; render(); };
      el.ondblclick = () => { boss = el.dataset.boss; go(); };
    });
    wireTopbar(box, { back: 'etBack', lang: 'etLang', onBack: () => { setMetaRerender(null); ctx.onBack(); } });
    if ($('#etDeck')) $('#etDeck').onclick = () => { setMetaRerender(null); ctx.onChooseDeck(boss); };
    $('#etGo').onclick = go;
  }
  function go() {
    setMetaRerender(null);
    const d = currentDeck();
    if (auto) {
      const run = towerRunInfo();
      if (run.state === 'active') return ctx.onContinueRun();
      if (run.state === 'ready') return d ? ctx.onStartRun(d) : ctx.onChooseDeck(null);
      return render();
    }
    return d ? ctx.onBattle(boss, d) : ctx.onChooseDeck(boss);
  }
}

const CSS = `.et-screen .et-go:disabled{filter:grayscale(.85) brightness(.7);cursor:default;font-size:clamp(14px,1.6vw,20px)}.et-screen .et-run-state{margin-top:6px;padding:6px 8px;border-radius:8px;background:#0000001a}
.et-screen{position:fixed;inset:0;z-index:20;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(8px,1.6vw,22px);padding:clamp(10px,2vh,24px) clamp(30px,5vw,96px);
  background:radial-gradient(ellipse at 50% 30%,#4a2c12,#24140a 70%,#140a04);box-shadow:inset 0 0 0 6px #2a1708,inset 0 0 0 9px #b8862c,inset 0 0 80px #000c;color:#f6e7c8;font-family:Georgia,'Noto Sans Thai',serif;overflow:hidden}.et-screen .et-pillar{position:absolute;top:0;bottom:0;width:clamp(22px,4.2vw,84px);pointer-events:none;
  background:repeating-linear-gradient(180deg,transparent 0 46px,rgba(0,0,0,.35) 46px 50px,transparent 50px 120px),linear-gradient(90deg,#2a1606,#7a4a1c 22%,#b07636 42%,#8a5624 60%,#4a2a0c 82%,#1e0f04);
  box-shadow:inset 0 0 0 2px #1a0d03,inset 0 0 22px #000a,0 0 24px #000c}.et-screen .et-pillar::before,.et-screen .et-pillar::after{content:'';position:absolute;left:-6px;right:-6px;height:36px;background:linear-gradient(180deg,#e8c476,#9c7432 55%,#5a3a10);border:2px solid #2a1606;border-radius:6px;box-shadow:0 4px 10px #000a}.et-screen .et-pillar::before{top:10px}.et-screen .et-pillar::after{bottom:10px}.et-screen .et-pillar.l{left:0}.et-screen .et-pillar.r{right:0}.et-screen .et-page{min-height:0;border-radius:14px;padding:clamp(10px,1.6vh,20px) clamp(12px,1.4vw,22px);display:flex;flex-direction:column;gap:clamp(6px,1.2vh,14px);
  background:linear-gradient(180deg,#6a4220,#3e240e);border:4px solid #b8862c;box-shadow:inset 0 0 0 2px #2a1708,inset 0 0 40px #0009,0 10px 30px #000c}.et-screen .et-head{display:flex;align-items:center;gap:12px}.et-screen .et-head.r{justify-content:space-between}.et-screen .et-head h2{margin:0;font:900 clamp(18px,2.4vw,34px) Georgia,'Noto Sans Thai',serif;color:#ffe7a8;text-shadow:0 2px 0 #3a0610,0 0 16px #ffb54a66}.et-screen .et-sub{font:700 clamp(12px,1.2vw,17px) Georgia,'Noto Sans Thai',serif;color:#f3d79a}.et-screen .et-emblem{flex:none;width:clamp(40px,4vw,64px);height:clamp(40px,4vw,64px);border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 40% 35%,#fff0b8,#e8b84a 55%,#8a5a14);border:3px solid #3a2408;box-shadow:0 0 0 2px #e8c476,0 0 18px #ffb84a88}.et-screen .et-emblem svg{width:66%;height:66%}.et-screen .et-show{position:relative;flex:1;container-type:size;min-height:clamp(150px,34vh,420px);display:flex;align-items:center;justify-content:center;border-radius:12px;overflow:hidden;
  background:radial-gradient(ellipse at 50% 100%,color-mix(in srgb,var(--wc) 55%,#000) 0%,#1a0e06 70%);border:3px solid #8a5a24;box-shadow:inset 0 0 40px #000c}.et-screen .et-backs{position:absolute;left:0;right:0;top:0;bottom:0;display:flex;justify-content:center;align-items:center}.et-screen .et-arch{position:relative;display:block;overflow:hidden;border:3px solid #e8c476;box-shadow:0 0 0 2px #3a2408,0 10px 24px #000c;background:#1a1006}.et-screen .et-arch img{width:100%;height:100%;object-fit:cover;display:block}.et-screen .et-arch.sm{width:min(42cqh,15cqw,130px);height:min(56cqh,20cqw,175px);border-radius:999px 999px 10px 10px;margin:0 -2.4cqw;transform:translateY(calc(var(--a) * 8px)) rotate(calc(var(--i) * 6deg));filter:brightness(.55) saturate(.8)}.et-screen .et-arch.big{position:absolute;left:50%;top:50%;transform:translate(-50%,-48%);z-index:2;width:min(60cqh,36cqw,200px);height:min(82cqh,49cqw,270px);border-radius:999px 999px 14px 14px;border-width:4px;box-shadow:0 0 0 3px #3a2408,0 0 34px color-mix(in srgb,var(--wc) 70%,#ffd36a),0 16px 30px #000d}.et-screen .et-arch.big.done img{filter:saturate(.9)}.et-screen .et-floor{position:absolute;left:50%;bottom:6px;transform:translateX(-50%);padding:2px 12px;border-radius:999px;background:linear-gradient(180deg,#fff1c8,#e0c07a);color:#3a2410;font:900 clamp(11px,1vw,15px) Georgia,'Noto Sans Thai',serif;border:2px solid #8a5a24}.et-screen .et-check{position:absolute;top:8px;right:8px;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;background:#2f8045;color:#fff;font-style:normal;border:2px solid #fff}.et-screen .et-parch{border-radius:6px;padding:clamp(8px,1.4vh,16px) clamp(10px,1.2vw,18px);background:radial-gradient(ellipse at 50% 40%,#fbf1d8,#ecd8aa 70%,#d6b880);color:#3a2410;border:2px solid #8a5a24;box-shadow:inset 0 0 30px rgba(138,90,36,.45);font:500 clamp(11px,1vw,14px)/1.4 system-ui,'Noto Sans Thai',sans-serif}.et-screen .et-parch p{margin:0 0 6px}.et-screen .et-parch b{color:#6e1606}.et-screen .et-p2{color:#4a2a10}.et-screen .et-stats{display:flex;justify-content:space-between;gap:10px;font-weight:700;margin-top:4px}.et-screen .et-bar{height:9px;border-radius:5px;background:#5a3a16;overflow:hidden;margin:4px 0 8px;border:1px solid #3a2410}.et-screen .et-bar i{display:block;height:100%;background:linear-gradient(90deg,#ffd76a,#ff9e14)}.et-screen .et-reward{font-weight:600}.et-screen .et-mvp{margin-top:4px;font-weight:800;color:#7a5426}.et-screen .et-mvp.got{color:#2f8045}.et-screen .et-wings{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:clamp(5px,.9vh,10px);padding-right:2px}.et-screen .et-wing{border-radius:10px;background:#00000040}.et-screen .et-banner{all:unset;box-sizing:border-box;cursor:pointer;width:100%;display:grid;grid-template-columns:1fr auto auto 22px;align-items:center;gap:10px;padding:clamp(7px,1.2vh,14px) 14px;border-radius:8px 8px 16px 16px;
  background:linear-gradient(180deg,color-mix(in srgb,var(--wc) 70%,#fff3) 0%,var(--wc) 45%,color-mix(in srgb,var(--wc) 55%,#000) 100%);border:2px solid #e8c476;box-shadow:inset 0 1px 0 #fff6,0 4px 10px #000a;color:#fff;text-shadow:0 1px 2px #000}.et-screen .et-banner:hover{filter:brightness(1.12)}.et-screen .et-bn{font:900 clamp(13px,1.3vw,19px) Georgia,'Noto Sans Thai',serif}.et-screen .et-br{font:700 clamp(11px,1vw,14px) system-ui,'Noto Sans Thai',sans-serif;color:#ffeccc}.et-screen .et-bc{font:800 13px system-ui;color:#fff3c8}.et-screen .et-caret{font-style:normal;font-size:12px}.et-screen .et-wing.auto .et-banner{grid-template-columns:1fr auto}.et-screen .et-list{display:flex;flex-direction:column;gap:4px;padding:6px 6px 8px}.et-screen .et-boss{all:unset;box-sizing:border-box;cursor:pointer;display:grid;grid-template-columns:58px 36px 1fr auto;align-items:center;gap:10px;padding:5px 10px;border-radius:8px;background:linear-gradient(180deg,#f3e2b8,#dcc08a);color:#3a2410;border:2px solid #8a5a24}.et-screen .et-boss:hover{filter:brightness(1.06)}.et-screen .et-boss.sel{background:linear-gradient(180deg,#fff6d6,#f0d48a);border-color:#ffd76a;box-shadow:0 0 0 2px #fff3,0 0 14px #ffd76aaa}.et-screen .et-boss img{width:36px;height:36px;border-radius:50%;object-fit:cover;border:2px solid #8a5a24}.et-screen .et-bf{font:900 13px Georgia,'Noto Sans Thai',serif;color:#6e1606}.et-screen .et-bname{font:800 clamp(12px,1.1vw,15px) Georgia,'Noto Sans Thai',serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.et-screen .et-bst{display:flex;gap:6px;align-items:center}.et-screen .et-bst i{font-style:normal}.et-screen .et-bst .ok{color:#2f8045;font-weight:900}.et-screen .et-bst .mvp{opacity:.28;filter:grayscale(1)}.et-screen .et-bst .mvp.got{opacity:1;filter:none}.et-screen .et-foot{display:grid;grid-template-columns:1fr auto;grid-template-areas:'deck go' 'back go';align-items:center;gap:6px 14px}.et-screen .et-deck{grid-area:deck;font:600 clamp(11px,1vw,14px) system-ui,'Noto Sans Thai',sans-serif;color:#f3d79a}.et-screen .et-back{grid-area:back;justify-self:start;cursor:pointer;border:2px solid #c99d56;background:linear-gradient(180deg,#5a3d18,#2e1e08);color:#ffe7a8;border-radius:10px;padding:8px 18px;font:800 14px Georgia,'Noto Sans Thai',serif}.et-screen .et-sm{cursor:pointer;border:1.5px solid #c99d56;background:#2e1e08;color:#ffe7a8;border-radius:8px;padding:3px 9px;font:700 12px system-ui,'Noto Sans Thai',sans-serif}.et-screen .et-go{grid-area:go;cursor:pointer;width:clamp(86px,9vw,150px);height:clamp(86px,9vw,150px);border-radius:50%;border:4px solid #dff3ff;color:#fff;font:900 clamp(18px,2vw,30px) Georgia,'Noto Sans Thai',serif;text-shadow:0 2px 4px #000;
  background:radial-gradient(circle at 40% 32%,#bfe9ff,#3aa0ff 45%,#0e4ea0 80%);box-shadow:0 0 0 4px #1a3a66,0 0 30px 8px #4cc9ffaa,inset 0 -8px 16px #0a2a6a;animation:etPulse 2s ease-in-out infinite}.et-screen .et-go:hover{filter:brightness(1.15)}
@keyframes etPulse{50%{box-shadow:0 0 0 4px #1a3a66,0 0 46px 14px #4cc9ffcc,inset 0 -8px 16px #0a2a6a}}
@media (max-height:520px){.et-screen{padding:8px 34px;gap:8px}.et-screen .et-page{padding:8px 10px;gap:6px}.et-screen .et-show{min-height:110px}.et-screen .et-parch{font-size:10.5px;line-height:1.3}.et-screen .et-parch p{margin-bottom:3px}.et-screen .et-head h2{font-size:17px}.et-screen .et-emblem{width:34px;height:34px}.et-screen .et-arch.big{border-width:3px}.et-screen .et-banner{padding:5px 10px}.et-screen .et-boss{padding:3px 8px;grid-template-columns:48px 28px 1fr auto}.et-screen .et-boss img{width:28px;height:28px}.et-screen .et-go{width:74px;height:74px;font-size:16px}.et-screen .et-back{padding:5px 12px;font-size:12px}}
@media (max-aspect-ratio:1/1){.et-screen{grid-template-columns:1fr;overflow:auto;padding:10px 26px}.et-screen .et-show{min-height:200px}}
.et-screen .et-show::before{content:'';position:absolute;left:50%;top:50%;width:min(96cqh,70cqw);aspect-ratio:1;transform:translate(-50%,-50%);border-radius:50%;
  background:repeating-conic-gradient(from 0deg,rgba(255,214,120,.10) 0 6deg,transparent 6deg 18deg);mask:radial-gradient(circle,#000 30%,transparent 70%);-webkit-mask:radial-gradient(circle,#000 30%,transparent 70%);animation:etRays 40s linear infinite}
@keyframes etRays{to{transform:translate(-50%,-50%) rotate(360deg)}}
.et-screen .et-show::after{content:'ENDLESS TOWER';position:absolute;top:5%;left:0;right:0;text-align:center;font:900 min(6cqh,3.4cqw) Georgia,serif;letter-spacing:.3em;color:rgba(255,226,160,.22)}

/* touch usability: the round Go button always centres its label; EN / Back are >= 44px */
.et-screen .et-go{display:flex!important;align-items:center;justify-content:center;padding:0!important;text-align:center;line-height:1.05;white-space:normal;overflow:hidden;font-size:clamp(14px,2.2vw,22px)}
.et-screen .et-go:disabled{font-size:clamp(12px,1.6vw,18px)}
.et-screen .et-sm{min-height:44px;min-width:56px;padding:0 12px;font-size:14px;display:inline-flex;align-items:center;justify-content:center}
.et-screen .et-banner{min-height:44px;box-sizing:border-box}
.et-screen .et-back{min-height:44px;padding:0 18px;display:inline-flex;align-items:center;font-size:14px}
`;
