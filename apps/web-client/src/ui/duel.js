import * as E from '@engine/index.js';
import { GAME_RULES } from '@engine/rules.js';
import cards from '@shared/cards.json';
import heroesData from '@shared/heroes.json';
import questsData from '@shared/quests.json';
import manifest from '@shared/assets-manifest.json';
import { loadUnifiedStore, saveUnifiedStore } from '../store/useGameStore.js';
import { mountStage } from '../classic/stage.js';
import { watchLang, toggleLang, onLang, isTH, trMsg } from '../classic/i18n.js';
import { mountMeta, mountDeckBuilder, getActiveDeck, recordMatchEconomy, loadEcon } from './meta.js';

const HEROES = heroesData.HEROES;
const L = (en, th) => (isTH() ? th : en);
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
.dz{max-width:1120px;margin:0 auto;padding:8px;user-select:none;color:#f7efe0;font-family:Georgia,'Times New Roman',serif}
.dz h2{margin:6px 0;color:#fde68a}
.dz button{cursor:pointer;border:1px solid #c99d56;background:linear-gradient(#3a2e17,#241b0c);color:#fde68a;border-radius:8px;padding:8px 14px;font-weight:bold;font-family:inherit}
.dz button:hover:not(:disabled){filter:brightness(1.25)}
.dz button:disabled{opacity:.4;cursor:default}
.hubwrap{min-height:80vh;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at center,#16305f 0,#070d1c 70%)}
.hubbox{width:min(520px,94vw);border:4px solid #c99d56;border-radius:14px;background:linear-gradient(#7a4a1e,#4b2c10);padding:26px;box-shadow:0 0 40px #000a}
.hubtitle{text-align:center;margin:0 auto 14px;display:table;background:#1a1208;border:2px solid #c99d56;border-radius:20px;padding:4px 18px;font-size:12px;letter-spacing:2px;color:#fde68a}
.hubbtn{display:block;width:100%;margin:10px 0;padding:14px;font-size:18px;background:linear-gradient(#f7e7bd,#c9a867)!important;color:#3a2410!important;border:2px solid #7a5420!important}
.hubrow{display:flex;gap:8px;justify-content:center;margin-top:14px;flex-wrap:wrap}
.hubgold{margin-top:12px;text-align:center;color:#fde68a}
.dz .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px}
.dz .pick{background:#141926;border:2px solid #3a3f55;border-radius:12px;padding:8px;text-align:center;cursor:pointer}
.dz .pick:hover{border-color:#c99d56}
.dz .pick img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px}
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
.dz .log{height:90px;overflow:auto;background:#0b0f1a;border-radius:8px;padding:6px;font-size:12px;color:#cbd5e1;margin-top:6px;font-family:system-ui}
.dz .tip{min-height:30px;background:#141926;border-radius:8px;padding:6px;font-size:12px;color:#fde68a;margin:4px 0;font-family:system-ui}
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
const SFX = {
  play: () => tone(440, 0.12, 'triangle'), hit: () => tone(140, 0.14, 'sawtooth', 0.07, -60), heal: () => tone(660, 0.18, 'sine', 0.05, 220),
  die: () => tone(180, 0.25, 'square', 0.04, -120), win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.07), i * 130)),
  lose: () => [330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sawtooth', 0.05), i * 160)), turn: () => tone(520, 0.1, 'sine', 0.04), pop: () => tone(900, 0.08, 'square', 0.03),
  ultInhale: () => { tone(140, 0.6, 'sine', 0.06, 340); [293.7, 440, 587.3].forEach((f, i) => setTimeout(() => tone(f, 1.2, 'triangle', 0.03), 350 + i * 70)); }, ultBoom: () => { tone(132, 0.9, 'sine', 0.12, -96); tone(66, 1.0, 'triangle', 0.1, -32); [523.3, 659.3, 784, 1046.5, 1568].forEach((f, i) => setTimeout(() => tone(f, 0.8, 'triangle', 0.04), 40 + i * 45)); }, trapTrigger: () => { tone(190, 0.12, 'sawtooth', 0.07, 480); tone(1180, 0.4, 'triangle', 0.06); },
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
const patchStore = (fn) => { const s = loadUnifiedStore(); fn(s); saveUnifiedStore(s); return s; };

export function mountHub(root) {
  if (!document.getElementById('dz-css')) { const s = document.createElement('style'); s.id = 'dz-css'; s.textContent = CSS; document.head.appendChild(s); }
  const box = document.createElement('div'); box.className = 'dz'; root.innerHTML = ''; root.appendChild(box);
  watchLang(document.body);
  hub();

  function hub() {
    const s = store();
    box.innerHTML = `<div class="hubwrap"><div><div class="hubbox">
      <div class="hubtitle">RO CARD DUEL</div>
<button class="hubbtn" id="bDuel">RO Duel</button>
      <button class="hubbtn" id="bDiff" style="font-size:13px;padding:6px">AI: ${DIFF === 'mvp' ? 'MVP (โหด)' : 'Normal'} — คลิกเพื่อสลับ</button>
      <button class="hubbtn" id="bTower">Endless Tower</button>
      <button class="hubbtn" id="bAuto">Auto-Farm Climb</button>
      <button class="hubbtn" id="bDeck">Deck Builder</button>
      <div class="hubrow"><button id="bShop">💰 Shop</button><button id="bJournal">🪶 Journal${loadEcon().quests.some((q) => !q.done) ? ' ❗' : ''}</button><button id="bPacks">🎴 Open Packs (${s.packs})</button><button id="bCol">📚 My Collection</button></div>
      <div class="hubgold">💰 ${s.gold} G · ✨ Dust ${s.dust || 0}</div>
      <p style="text-align:center;margin:10px 0 0"><button id="bLang">🌐 ${isTH() ? "ไทย" : "EN"}</button> <button id="bMute">${MUTED ? '🔇 เสียงปิด' : '🔊 เสียงเปิด'}</button></p>
      </div><p style="text-align:center;font-size:12px;color:#93c5fd;margin-top:10px">v2 เบต้า — ดวล · MVP Tower · ร้านค้า · ซอง · คลัง/Dust · เด็คบิลเดอร์ · เควสต์รายวัน</p></div></div>`;
    box.querySelector('#bDuel').onclick = () => pickClass((mine) => { const ids = Object.keys(HEROES).filter((k) => HEROES[k].selectable && k !== mine); startMatch(mine, ids[Math.floor(Math.random() * ids.length)]); }, 'RO Duel — เลือกคลาส');
    box.querySelector('#bDiff').onclick = () => { DIFF = DIFF === 'mvp' ? 'normal' : 'mvp'; try { localStorage.setItem('ro_duel_diff_v2', DIFF); } catch {} hub(); };
    box.querySelector('#bTower').onclick = () => tower();
    box.querySelector('#bLang').onclick = () => { toggleLang(); hub(); };
    box.querySelector('#bMute').onclick = () => { MUTED = !MUTED; try { localStorage.setItem('ro_duel_mute_v2', MUTED ? '1' : '0'); } catch {} hub(); };
    box.querySelector('#bAuto').onclick = () => pickClass((mine) => { const list = heroesData.MVP_BOSSES; const prog = store().etCleared || {}; let i = list.findIndex((k) => !prog[k]); if (i < 0) i = 0; startMatch(mine, list[i], { auto: true, idx: i }); }, 'Auto-Farm Climb — เลือกคลาส (บอทเล่นแทนจนกว่าจะแพ้)');
    box.querySelector('#bDeck').onclick = () => pickClass((k) => mountDeckBuilder(box, k, hub), 'Deck Builder — เลือกคลาส');
    box.querySelector('#bShop').onclick = () => mountMeta(box, 'shop', hub);
    box.querySelector('#bJournal').onclick = () => mountMeta(box, 'journal', hub);
    box.querySelector('#bPacks').onclick = () => mountMeta(box, 'packs', hub);
    box.querySelector('#bCol').onclick = () => mountMeta(box, 'collection', hub);
  }

  function pickClass(cb, title) {
    const ids = Object.keys(HEROES).filter((k) => HEROES[k].selectable);
    box.innerHTML = `<h2>${esc(title)}</h2><div class="grid">${ids.map((id) => `<div class="pick" data-id="${id}"><img src="${portrait(id)}" alt=""><b>${esc(HEROES[id].name)}</b><small>${esc(HEROES[id].path || '')}</small><small>${esc((HEROES[id].tags || []).join(' · '))}</small></div>`).join('')}</div><p><button id="back">← กลับ</button></p>`;
    box.querySelector('#back').onclick = hub;
    box.querySelectorAll('.pick').forEach((el) => (el.onclick = () => cb(el.dataset.id)));
  }

  function tower() {
    const prog = store().etCleared || {};
    const list = heroesData.MVP_BOSSES;
    box.innerHTML = `<h2>Endless Tower — 23 MVP</h2><p style="color:#93c5fd;font-size:12px">เลือกบอสที่จะท้า (ชนะแล้วจะมีเครื่องหมาย ✔)</p><div class="grid">${list.map((k) => { const b = HEROES[k]; const c = prog[k] || 0; return `<div class="pick ${c ? 'done' : ''}" data-id="${k}"><img src="${portrait(k)}" alt=""><b>${esc(b.etFloorLabel || '')} ${esc(b.name)}</b><small>HP ${b.bossHp} 🛡${b.bossArmor || 0} ${ELEM_ICON[b.elem] || ''}</small><small>${esc(b.etTier || '')}${c ? ` · ✔ x${c}` : ''}</small></div>`; }).join('')}</div><p><button id="back">← กลับ</button></p>`;
    box.querySelector('#back').onclick = hub;
    box.querySelectorAll('.pick').forEach((el) => (el.onclick = () => pickClass((mine) => startMatch(mine, el.dataset.id), `ท้าสู้ ${HEROES[el.dataset.id].name} — เลือกคลาส`)));
  }

  function startMatch(mine, opp, opts = {}) {
    const g = E.createGame({ cards, heroes: HEROES, quests: questsData.QUESTS, kafra: questsData.KAFRA_POOLS, hero0: mine, hero1: opp, deck0: getActiveDeck(mine) || undefined, seed: (Math.random() * 2 ** 31) | 0, aiDiff: opts.diff || (HEROES[opp].boss ? 'mvp' : DIFF) });
    const st = { mode: null, busy: false, recorded: false, reward: '', auto: !!opts.auto, left: TURN_SECONDS, mull: null, forge: null, grave: false, powerHold: false, snap: {}, fx: Promise.resolve(), gone: false };
    g.ai0 = st.auto;
    { const elig = g.players[0].hand.map((c, i) => i).filter((i) => cards[g.players[0].hand[i].id].type !== 'quest'); if (!st.auto && elig.length) st.mull = { marked: new Set() }; }
    const isBoss = !!HEROES[opp].boss;
    box.style.display = 'none';
    const S = mountStage({ parent: document.body, E, cards, heroes: HEROES, quests: questsData.QUESTS, asset, manifest, sfx: SFX });
    S.setMute(MUTED);
    if (BGM_ON) bgmToggle(true);
    S.setBgm(BGM_ON);
    const isT = (ref) => st.mode && st.mode.targets.some((t) => E.sameRef(t, ref));
    const offLang = onLang(() => { render(); });
    const leave = (fn) => { offLang(); st.gone = true; bgmToggle(false); clearInterval(window.__roTimer); S.destroy(); box.style.display = ''; fn(); };

    function modalHTML() {
      const P0 = g.players[0];
      if (st.mull && !g.over) return `<div class="panel"><div class="modal-title">Mulligan</div><div class="modal-sub">เลือกการ์ดที่จะเปลี่ยน (คลิกเพื่อทำเครื่องหมาย)</div><div class="mrow">${P0.hand.map((inst, i) => { const ok = cards[inst.id].type !== 'quest'; return S.cardEl(inst.id, `data-mull="${ok ? i : ''}" style="${ok ? '' : 'opacity:.5;cursor:default'}" ${st.mull.marked.has(i) ? 'data-m="1"' : ''}`).replace('card mc', 'card mc' + (st.mull.marked.has(i) ? ' marked' : '')); }).join('')}</div><button class="btn" id="mullOk">ยืนยัน (เปลี่ยน ${st.mull.marked.size} ใบ)</button></div>`;
      if (st.grave) return `<div class="panel"><div class="modal-title">&#9760; สุสานของคุณ (${P0.graveyard.length})</div><div class="grave">${P0.graveyard.map((id) => S.cardEl(id)).join('') || '<i>ยังว่าง</i>'}</div><button class="btn" id="graveX">ปิด</button></div>`;
      if (st.forge) {
        const inst = P0.hand[st.forge.i];
        if (inst) {
          const c = cards[inst.id], p1 = E.refineProfile(g, 0, inst, false), p2 = E.refineProfile(g, 0, inst, true), mana = P0.mana;
          const b1 = (pr, en) => `<div class="tipbox"><b>${en ? L('Enriched', 'Enriched (เสริมพลัง)') : L('Normal', 'ธรรมดา')} ${esc(pr.ore)}</b> &rarr; +${pr.next}<br>${pr.isRisky ? `⚠ ${L('Risky', 'เสี่ยง')} · ${L('chance', 'โอกาส')} <b>${pr.rate}%</b>` : L('✔ Safe 100%', '✔ ปลอดภัย 100%')}<br><small>${pr.mods.map(esc).join(' · ')}</small><br><button class="btn" style="margin:8px 0 0;padding:8px 18px" data-refine="${en ? 1 : 0}" ${mana >= pr.manaCost && (inst.refine || 0) < 10 ? '' : 'disabled'}>🔨 ${L('Refine', 'ตีบวก')} (${pr.manaCost} ${L('Mana', 'มานา')})</button></div>`;
          return `<div class="panel"><div class="modal-title">🔨 RO Forge — ${(inst.refine || 0) > 0 ? '+' + inst.refine + ' ' : ''}${esc(c.name)}</div><div class="modal-sub">ATK ${c.atk + (inst.bonusAtk || 0)} / DUR ${(c.durability || 2) + (inst.bonusDur || 0)} · ${L('Mana', 'มานา')} ${mana}</div><div class="forge">${b1(p1, false)}${b1(p2, true)}</div><div class="modal-sub">${esc(plain(trMsg(g.log[g.log.length - 1] || '')))}</div><button class="btn" id="forgeEquip" ${mana >= E.effectiveCost(g, 0, inst) ? '' : 'disabled'}>⚔ ${L('Equip', 'สวมอาวุธ')} (${c.cost})</button><button class="btn ghost" id="forgeX">${L('Close', 'ปิด')}</button></div>`;
        }
      }
      if (g.over) {
        const won = g.winner === 0;
        return `<div class="panel"><div class="modal-title">${won ? '🏆 ชนะ!' : g.winner === -1 ? 'เสมอ' : '💀 แพ้'}</div><div class="modal-sub">${esc(st.reward).replace(/\n/g, '<br>')}</div>${opts.auto ? `<div class="modal-sub">Auto-Farm: ${won ? 'ชนะ — ขึ้นชั้นถัดไปในอีกครู่…' : 'จบการไต่'}</div>` : ''}<button class="btn" id="again">เล่นอีกครั้ง</button><button class="btn ghost" id="menu">เมนูหลัก</button></div>`;
      }
      const pd = g.pending; if (!pd) return '';
      if (pd.type === 'discover') return `<div class="panel"><div class="modal-title">${esc(pd.title)}</div><div class="mrow">${pd.choices.map((id) => S.cardEl(id, `data-disc="${id}"`)).join('')}</div></div>`;
      if (pd.type === 'branch') return `<div class="panel"><div class="modal-title">JOB CHANGE</div><div class="modal-sub">เลือกสายอาชีพ</div><div class="mrow">${pd.choices.map((b, i) => `<div class="pickb" data-branch="${i}"><b>${esc(HEROES[b.evolveTo].name)}</b><br><small>${esc(b.path)}</small><br><small>${esc(b.tag)}</small></div>`).join('')}</div></div>`;
      return '';
    }
    function render() {
      if (st.gone) return;
      S.render(g, st); S.setModal(modalHTML()); st.snap = S.snapshot(g);
      if (g.over && !st.recorded) { st.recorded = true; recordResult(); if (st.onOver) st.onOver(); }
    }
    function recordResult() {
      const won = g.winner === 0;
      patchStore((s) => { s.stats = s.stats || {}; s.stats.games = (s.stats.games || 0) + 1; if (won) s.stats.wins = (s.stats.wins || 0) + 1; });
      st.reward = recordMatchEconomy(won, opp, isBoss);
      render();
    }
    const cancel = () => { st.mode = null; S.arrow.set(null); };
    // run engine events through Classic-style VFX; chained so animations never overlap
    function afterAction() {
      const evs = [...g.events]; g.events.length = 0; const snap = st.snap;
      if (evs.some((e) => e.type === 'play' && cards[e.id] && cards[e.id].type === 'location')) S.holdEnv = true;
      render();
      st.fx = st.fx.then(() => (st.gone ? null : S.playEvents(g, evs, snap))).catch(() => {});
      return st.fx;
    }

    function onHand(i) {
      if (g.active !== 0 || st.busy || g.over || g.pending || st.mull) return;
      cancel();
      if (!E.canPlay(g, 0, i)) return render();
      const spec = E.needsTarget(g, 0, i);
      if (spec) { st.mode = { type: 'play', hand: i, targets: E.validTargets(g, 0, spec) }; return render(); }
      E.playCard(g, 0, i, null); afterAction();
    }
    function startHeroAttack() { cancel(); st.mode = { type: 'attack', from: { side: 0, kind: 'hero' }, targets: E.attackTargets(g, 0) }; render(); }
    function onBoard(ref, isLoc) {
      if (g.over || st.busy || g.pending || st.mull) return;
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
      if (g.active !== 0 || st.busy || g.over || g.pending || st.mull || !E.powerUsable(g, 0)) return;
      const pw = E.heroPower(g, 0); cancel();
      if (pw.target) { const ts = E.validTargets(g, 0, pw.target); if (ts.length) { st.mode = { type: 'power', targets: ts }; return render(); } return; }
      E.usePower(g, 0, null); afterAction();
    }
    S.root.addEventListener('click', (ev) => {
      if (st.noClick) return;
      const t = ev.target, c = (s) => t.closest(s);
      let el;
      if ((el = c('[data-disc]'))) { E.resolvePending(g, el.dataset.disc); return afterAction(); }
      if ((el = c('[data-branch]'))) { E.resolvePending(g, +el.dataset.branch); return afterAction(); }
      if ((el = c('[data-mull]'))) { if (el.dataset.mull === '') return; const i = +el.dataset.mull; st.mull.marked.has(i) ? st.mull.marked.delete(i) : st.mull.marked.add(i); return render(); }
      if ((el = c('[data-refine]'))) { const r = E.doRefine(g, 0, st.forge.i, el.dataset.refine === '1'); if (r) { SFX[r.ok ? 'win' : 'lose'](); if (!r.ok) st.forge = null; } return afterAction(); }
      if (c('#mullOk')) { E.mulligan(g, 0, [...st.mull.marked]); st.mull = null; return afterAction(); }
      if (c('#forgeX')) { st.forge = null; return render(); }
      if (c('#forgeEquip')) { const i = st.forge.i; st.forge = null; E.playCard(g, 0, i, null); return afterAction(); }
      if (c('#graveX')) { st.grave = false; return render(); }
      if (c('#again')) return leave(() => startMatch(mine, opp));
      if (c('#menu') || c('#homeBtn')) return leave(hub);
      if (c('#grave-0') || c('#grave-1')) { st.grave = true; return render(); }
      if (c('#muteBtn')) { MUTED = !MUTED; try { localStorage.setItem('ro_duel_mute_v2', MUTED ? '1' : '0'); } catch {} return S.setMute(MUTED); }
      if (c('#bgmBtn')) { BGM_ON = !BGM_ON; try { localStorage.setItem('ro_duel_bgm_v2', BGM_ON ? '1' : '0'); } catch {} bgmToggle(BGM_ON); return S.setBgm(BGM_ON); }
      if ((el = c('[data-emote]'))) { S.say(0, EMOTES[+el.dataset.emote]); S.emoteWheel(false); setTimeout(() => { if (!st.gone && Math.random() < 0.6) S.say(1, EMOTES_AI[Math.floor(Math.random() * EMOTES_AI.length)]); }, 1200); return; }
      if (c('#autoBtn')) { st.auto = !st.auto; g.ai0 = st.auto; render(); if (st.auto && g.active === 0 && !st.busy && !g.over) autoLoop(); return; }
      if (c('#endTurn')) { if (g.active === 0 && !st.busy && !g.over && !g.pending && !st.mull) { cancel(); st.forge = null; st.left = TURN_SECONDS; enemyTurn(); } return; }
      if (c('#power-0')) return usePowerClick();
      if (c('#weapon-0')) { if (g.active === 0 && !st.busy && !g.over && !g.pending && !st.mull && E.canHeroAttack(g, 0)) startHeroAttack(); return; }
      if ((el = c('.card[data-hand]'))) { if (el.closest('#hand')) return onHand(+el.dataset.hand); }
      if ((el = c('.minion'))) return onBoard({ side: +el.dataset.owner, kind: 'minion', uid: +el.dataset.uid }, el.classList.contains('is-location'));
      if ((el = c('.hero'))) return onBoard({ side: +el.id.split('-')[1], kind: 'hero' });
      S.emoteWheel(false);
      if (st.mode) { cancel(); render(); }
    });
    S.root.addEventListener('contextmenu', (ev) => { if (ev.target.closest('#hero-0')) { ev.preventDefault(); S.emoteWheel(true, EMOTES); } });
    S.root.addEventListener('dblclick', (ev) => { if (ev.target.closest('#hero-0') && !st.mode) S.emoteWheel(true, EMOTES); });
    // drag a hand card onto the board to play it
    S.root.addEventListener('pointerdown', (ev) => {
      const cardEl = ev.target.closest('#hand .card[data-hand]'); if (!cardEl || ev.button > 0) return;
      if (g.active !== 0 || st.busy || g.over || g.pending || st.mull) return;
      const idx = +cardEl.dataset.hand, x0 = ev.clientX, y0 = ev.clientY; let ghost = null, moved = false, overForge = false;
      const r = S.stage.getBoundingClientRect(), k = r.width / 1600;
      // Weapon Forge (Hold-Drag only): a weapon below +10 with >= 1 mana can be dropped on #forgeDropZone
      const inst = g.players[0].hand[idx], canForge = !!(inst && cards[inst.id].type === 'weapon' && (inst.refine || 0) < 10 && g.players[0].mana >= 1);
      const fdz = S.$('#forgeDropZone');
      const inForge = (x, y) => x >= 1272 && x <= 1498 && y >= 488 && y <= 672; // #forgeDropZone box (1292,506 192x148) + margin
      const forgeOff = () => { if (fdz) fdz.classList.remove('on', 'hot'); };
      const move = (e) => {
        if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < 10) return;
        if (!moved) { moved = true; cancel(); ghost = cardEl.cloneNode(true); ghost.id = 'dragGhost'; ghost.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;z-index:400;transition:none;opacity:.95;filter:drop-shadow(0 12px 18px #000c)'; S.$('#dragLayer').appendChild(ghost); cardEl.style.opacity = '.25'; S.$('#board-0').classList.add('dropzone');
          if (canForge && fdz) { S.$('#fdzTitle').textContent = L('RO FORGE', 'เตาตีบวก RO'); S.$('#fdzSub').textContent = L('Drop to Refine (1 Mana)', 'วางที่นี่เพื่อตีบวก (1 มานา)'); fdz.classList.remove('hot'); fdz.classList.add('on'); }
        }
        const sx = (e.clientX - r.left) / k, sy = (e.clientY - r.top) / k, x = sx - 69, y = sy - 97;
        const of = canForge && inForge(sx, sy);
        if (of !== overForge) { overForge = of; if (fdz) fdz.classList.toggle('hot', of); S.$('#board-0').classList.toggle('dropzone', !of); }
        ghost.style.transform = `translate3d(${x}px,${y}px,0) scale(${of ? 0.7 : 1.15}) rotate(${of ? -10 : -3}deg)`;
      };
      const up = (e) => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
        if (!moved) return;
        ghost && ghost.remove(); cardEl.style.opacity = ''; S.$('#board-0').classList.remove('dropzone'); forgeOff();
        st.noClick = true; setTimeout(() => { st.noClick = false; }, 60);
        if (e.type === 'pointercancel') return render();
        if (canForge && inForge((e.clientX - r.left) / k, (e.clientY - r.top) / k)) { cancel(); st.forge = { i: idx }; return render(); } // open the existing Forge modal
        const y = (e.clientY - r.top) / k;
        if (y > 640) return render();
        const under = document.elementFromPoint(e.clientX, e.clientY);
        onHand(idx);
        if (st.mode && under) { const tEl = under.closest('.minion, .hero'); if (tEl) { const ref = tEl.classList.contains('hero') ? { side: +tEl.id.split('-')[1], kind: 'hero' } : { side: +tEl.dataset.owner, kind: 'minion', uid: +tEl.dataset.uid }; if (isT(ref)) onBoard(ref); } }
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    });
    // Hero Power: hold-drag from the button (click-to-target still works through the click handler)
    const refUnder = (x, y) => {
      const u = document.elementFromPoint(x, y), tEl = u && u.closest('.minion, .hero');
      if (!tEl) return null;
      return tEl.classList.contains('hero') ? { side: +tEl.id.split('-')[1], kind: 'hero' } : { side: +tEl.dataset.owner, kind: 'minion', uid: +tEl.dataset.uid };
    };
    S.root.addEventListener('pointerdown', (ev) => {
      const pEl = ev.target.closest('#power-0'); if (!pEl || ev.button > 0) return;
      if (g.active !== 0 || st.busy || g.over || g.pending || st.mull || !E.powerUsable(g, 0)) return;
      const pw = E.heroPower(g, 0), x0 = ev.clientX, y0 = ev.clientY; let moved = false;
      const r = S.stage.getBoundingClientRect(), k = r.width / 1600;
      const move = (e) => {
        if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < 10) return;
        if (!moved) {
          moved = true; cancel(); st.powerHold = true;
          if (pw.target) { const ts = E.validTargets(g, 0, pw.target); if (ts.length) st.mode = { type: 'power', targets: ts }; }
          else S.$('#board-0').classList.add('dropzone');
          render();
        }
        if (st.mode && st.mode.type === 'power') S.arrow.set(S.centerOf(pEl), { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k });
      };
      const up = (e) => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
        if (!moved) return; // a plain tap/click: handled by the click listener
        st.powerHold = false; S.$('#board-0').classList.remove('dropzone');
        st.noClick = true; setTimeout(() => { st.noClick = false; }, 60);
        if (e.type === 'pointercancel') { cancel(); return render(); }
        if (pw.target) {
          const ref = refUnder(e.clientX, e.clientY);
          if (st.mode && st.mode.type === 'power' && ref && isT(ref)) return onBoard(ref); // release on a valid target = cast
          cancel(); return render(); // released elsewhere = cancel
        }
        const y = (e.clientY - r.top) / k;
        if (y < 640 && !pEl.contains(document.elementFromPoint(e.clientX, e.clientY))) { cancel(); E.usePower(g, 0, null); return afterAction(); }
        render();
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    });
    // targeting arrow follows the pointer (mouse, pen and touch)
    S.root.addEventListener('pointermove', (ev) => {
      if (!st.mode || st.powerHold) return;
      const r = S.stage.getBoundingClientRect(), k = r.width / 1600, to = { x: (ev.clientX - r.left) / k, y: (ev.clientY - r.top) / k };
      const from = st.mode.type === 'attack' ? S.ptOfRef(st.mode.from) : st.mode.type === 'power' ? S.centerOf(S.$('#power-0')) : S.ptOfRef({ side: 0, kind: 'hero' });
      S.arrow.set(from, to);
    });

    async function enemyTurn() {
      st.busy = true; E.endTurn(g); afterAction(); render();
      let guard = 80;
      while (!g.over && g.active === 1 && guard-- > 0 && !st.gone) {
        await st.fx; await sleep(st.auto ? 260 : 420);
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
        await st.fx; await sleep(380);
        if (g.pending) E.resolvePending(g, g.pending.type === 'discover' ? g.pending.choices[0] : 0);
        const acted = E.aiStep(g, 0); afterAction();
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
      if (st.left <= 0) { st.left = TURN_SECONDS; st.forge = null; cancel(); enemyTurn(); }
    }, 1000);
    // Auto-Farm Climb: go to next boss after a win
    st.onOver = () => {
      if (g.winner === 0) SFX.win(); else SFX.lose();
      if (opts.auto && g.winner === 0) {
        const list = heroesData.MVP_BOSSES; const ni = (opts.idx + 1) % list.length;
        setTimeout(() => { if (!st.gone) leave(() => startMatch(mine, list[ni], { auto: true, idx: ni })); }, 2400);
      }
    };
    render();
    if (st.auto && !st.mull) autoLoop();
  }
}
