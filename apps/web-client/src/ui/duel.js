import * as E from '@engine/index.js';
import cards from '@shared/cards.json';
import heroesData from '@shared/heroes.json';
import questsData from '@shared/quests.json';
import manifest from '@shared/assets-manifest.json';
import { loadUnifiedStore, saveUnifiedStore } from '../store/useGameStore.js';
import { mountMeta, mountDeckBuilder, getActiveDeck, recordMatchEconomy, loadEcon } from './meta.js';

const HEROES = heroesData.HEROES;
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
let AC = null, MUTED = false;
try { MUTED = localStorage.getItem('ro_duel_mute_v2') === '1'; } catch {}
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
  lose: () => [330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sawtooth', 0.05), i * 160)), turn: () => tone(520, 0.1, 'sine', 0.04), pop: () => tone(900, 0.08, 'square', 0.03)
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

const store = () => loadUnifiedStore();
const patchStore = (fn) => { const s = loadUnifiedStore(); fn(s); saveUnifiedStore(s); return s; };

export function mountHub(root) {
  if (!document.getElementById('dz-css')) { const s = document.createElement('style'); s.id = 'dz-css'; s.textContent = CSS; document.head.appendChild(s); }
  const box = document.createElement('div'); box.className = 'dz'; root.innerHTML = ''; root.appendChild(box);
  hub();

  function hub() {
    const s = store();
    box.innerHTML = `<div class="hubwrap"><div><div class="hubbox">
      <div class="hubtitle">RO CARD DUEL</div>
<button class="hubbtn" id="bDuel">RO Duel</button>
      <button class="hubbtn" id="bTower">Endless Tower</button>
      <button class="hubbtn" id="bAuto">Auto-Farm Climb</button>
      <button class="hubbtn" id="bDeck">Deck Builder</button>
      <div class="hubrow"><button id="bShop">💰 Shop</button><button id="bJournal">🪶 Journal${loadEcon().quests.some((q) => !q.done) ? ' ❗' : ''}</button><button id="bPacks">🎴 Open Packs (${s.packs})</button><button id="bCol">📚 My Collection</button></div>
      <div class="hubgold">💰 ${s.gold} G · ✨ Dust ${s.dust || 0}</div>
      <p style="text-align:center;margin:10px 0 0"><button id="bMute">${MUTED ? '🔇 เสียงปิด' : '🔊 เสียงเปิด'}</button> <a href="./classic/" style="color:#fde68a;font-size:12px">เปิดเกมเดิม (Classic)</a></p>
      </div><p style="text-align:center;font-size:12px;color:#93c5fd;margin-top:10px">v2 เบต้า — ดวล · MVP Tower · ร้านค้า · ซอง · คลัง/Dust · เด็คบิลเดอร์ · เควสต์รายวัน</p></div></div>`;
    box.querySelector('#bDuel').onclick = () => pickClass((mine) => { const ids = Object.keys(HEROES).filter((k) => HEROES[k].selectable && k !== mine); startMatch(mine, ids[Math.floor(Math.random() * ids.length)]); }, 'RO Duel — เลือกคลาส');
    box.querySelector('#bTower').onclick = () => tower();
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
    const g = E.createGame({ cards, heroes: HEROES, quests: questsData.QUESTS, kafra: questsData.KAFRA_POOLS, hero0: mine, hero1: opp, deck0: getActiveDeck(mine) || undefined, seed: (Math.random() * 2 ** 31) | 0 });
    const st = { sel: null, mode: null, busy: false, flash: new Set(), recorded: false, reward: '', auto: !!opts.auto, left: 45, mull: null, forge: null, grave: false, timer: null };
    g.ai0 = st.auto;
    { const elig = g.players[0].hand.map((c, i) => i).filter((i) => cards[g.players[0].hand[i].id].type !== 'quest'); if (!st.auto && elig.length) st.mull = { marked: new Set() }; }
    const isBoss = !!HEROES[opp].boss;

    const refOfEl = (el) => (el.dataset.kind === 'hero' ? { side: +el.dataset.side, kind: 'hero' } : { side: +el.dataset.side, kind: 'minion', uid: +el.dataset.uid });
    const isT = (ref) => st.mode && st.mode.targets.some((t) => E.sameRef(t, ref));
    const kwIcons = (m) => `${m.taunt ? '🛡' : ''}${m.charge ? '⚡' : ''}${m.rush ? '💨' : ''}${m.windfury ? '🌀' : ''}${m.stealth ? '👁' : ''}${m.poison ? '☠' : ''}${m.lifesteal ? '🩸' : ''}${m.cleave ? '🪓' : ''}${m.counter ? '↩' : ''}${m.spellDmg ? '✦' : ''}`;

    function minionHTML(m, side) {
      const c = cards[m.id]; const ref = { side, kind: 'minion', uid: m.uid };
      if (m.isLocation) {
        const can = side === 0 && g.active === 0 && !st.busy && !g.pending && m.durability > 0 && m.cooldown === 0;
        return `<div class="card loc ${can ? 'ok' : ''} ${isT(ref) ? 't' : ''}" data-side="${side}" data-kind="minion" data-uid="${m.uid}" data-loc="1" title="${esc(c.name)} — ${esc(plain(c.text))}"><img src="${artOf(c)}" alt=""><span class="h">${m.durability}</span><div class="n">${esc(c.name)}${m.cooldown ? ' ⏳' : ''}</div></div>`;
      }
      const can = side === 0 && E.minionCanAttack(g, m) && !st.busy;
      const cls = ['card', can ? 'ok' : '', st.sel && st.sel.uid === m.uid ? 'sel' : '', isT(ref) ? 't' : '', m.taunt ? 'taunt' : '', m.shield ? 'shield' : '', m.frozen ? 'frozen' : '', st.flash.has(m.uid) ? 'flash' : ''].join(' ');
      const el = E.elementOf(c);
      return `<div class="${cls}" data-side="${side}" data-kind="minion" data-uid="${m.uid}" title="${esc(c.name)} — ${esc(plain(c.text))}"><img src="${artOf(c)}" alt=""><span class="a">${m.atk}</span><span class="h">${m.hp}</span>${el ? `<span class="el">${ELEM_ICON[el] || ''}</span>` : ''}<span class="kw">${kwIcons(m)}</span><div class="n">${esc(c.name)}${m.frozen ? ' ❄' : ''}</div></div>`;
    }
    function heroHTML(side) {
      const p = g.players[side], ref = { side, kind: 'hero' };
      const h = HEROES[p.heroId], q = p.quest ? questsData.QUESTS[p.quest.id] : null;
      return `<div class="hero ${isT(ref) ? 't' : ''} ${h.boss ? 'boss' : ''}" data-side="${side}" data-kind="hero"><img src="${portrait(p.heroId)}" alt=""><div><b>${esc(p.name)}</b> ${h.elem ? ELEM_ICON[h.elem] : ''}${p.frozen ? ' ❄' : ''}</div>
        <div>❤ ${p.hp}/${p.maxHp}${p.armor ? ` · 🛡 ${p.armor}` : ''} · 💎 ${p.mana}/${p.maxMana}</div>
        <div>🪙 Zeny ${p.zeny} · Coins ${p.coins}${p.secrets.length ? ` · 🕸 ${p.secrets.length}` : ''}</div>
        ${p.weapon ? `<div>⚔ ${p.weapon.atk}/${p.weapon.durability} ${esc(p.weapon.name)}</div>` : ''}
        ${q ? `<div style="color:#fde047">📜 ${esc(q.name)} ${p.quest.progress}/${q.goal}</div>` : ''}
        ${p.enraged ? '<div style="color:#f87171">⚠ PHASE 2</div>' : ''}</div>`;
    }
    function handCardHTML(inst, i, myTurn) {
      const c = cards[inst.id]; const ok = myTurn && E.canPlay(g, 0, i);
      const cost = E.effectiveCost(g, 0, inst);
      const tp = c.type === 'minion' ? `<span class="a">${c.atk}</span><span class="h">${c.hp}</span>` : c.type === 'weapon' ? `<span class="a">${c.atk}</span><span class="h">${c.durability}</span>` : c.type === 'location' ? `<span class="h">${c.durability}</span>` : '';
      return `<div class="card ${ok ? 'ok' : ''} ${c.type === 'quest' ? 'quest' : ''} ${st.sel && st.sel.hand === i ? 'sel' : ''}" data-hand="${i}" title="${esc(c.name)} (${c.type}) — ${esc(plain(c.text))}"><img src="${artOf(c)}" alt=""><span class="cost">${cost}</span>${tp}${c.elem ? `<span class="el">${ELEM_ICON[c.elem] || ''}</span>` : ''}<div class="n">${esc(c.name)}</div>${c.type === 'weapon' && myTurn ? `<button data-forge="${i}" style="position:absolute;top:22px;right:0;padding:0 4px;font-size:11px" title="Forge">🔨${inst.refine ? '+' + inst.refine : ''}</button>` : ''}</div>`;
    }
    function modalHTML() {
      if (st.mull && !g.over) return `<div class="modal"><div class="big">Mulligan — เลือกการ์ดที่จะเปลี่ยน</div><div class="cards">${g.players[0].hand.map((inst, i) => { const c = cards[inst.id]; const ok = c.type !== 'quest'; return `<div class="card ${st.mull.marked.has(i) ? 't' : ''}" data-mull="${ok ? i : ''}" style="opacity:${ok ? 1 : .5}"><img src="${artOf(c)}" alt=""><span class="cost">${c.cost}</span><div class="n">${esc(c.name)}${st.mull.marked.has(i) ? ' ✖' : ''}</div></div>`; }).join('')}</div><div><button id="mullOk">ยืนยัน (เปลี่ยน ${st.mull.marked.size} ใบ)</button></div></div>`;
      if (st.grave) return `<div class="modal"><div class="big">☠ สุสานของคุณ (${g.players[0].graveyard.length})</div><div class="cards">${g.players[0].graveyard.map((id) => `<div class="card"><img src="${artOf(cards[id])}" alt=""><div class="n">${esc(cards[id].name)}</div></div>`).join('') || '<i>ยังว่าง</i>'}</div><div><button id="graveX">ปิด</button></div></div>`;
      if (st.forge) {
        const inst = g.players[0].hand[st.forge.i]; if (inst) {
          const c = cards[inst.id], p1 = E.refineProfile(g, 0, inst, false), p2 = E.refineProfile(g, 0, inst, true); const mana = g.players[0].mana;
          const box1 = (pr, en) => `<div class="tip" style="min-width:230px;text-align:left"><b>${en ? 'Enriched' : 'Normal'} ${esc(pr.ore)}</b> → +${pr.next}<br>${pr.isRisky ? `⚠ เสี่ยง · โอกาส <b>${pr.rate}%</b>` : '✔ ปลอดภัย 100%'}<br><small>${pr.mods.map(esc).join(' · ')}</small><br><button data-refine="${en ? 1 : 0}" ${mana >= pr.manaCost && (inst.refine || 0) < 10 ? '' : 'disabled'}>🔨 ตีบวก (${pr.manaCost} มานา)</button></div>`;
          return `<div class="modal"><div class="big">🔨 Forge — ${(inst.refine || 0) > 0 ? '+' + inst.refine + ' ' : ''}${esc(c.name)}</div><div>ATK ${c.atk + (inst.bonusAtk || 0)} / DUR ${(c.durability || 2) + (inst.bonusDur || 0)} · มานา ${mana}</div><div class="bar" style="align-items:stretch">${box1(p1, false)}${box1(p2, true)}</div><div>${g.log.slice(-1).map(esc).join('')}</div><div><button id="forgeEquip" ${mana >= E.effectiveCost(g, 0, inst) ? '' : 'disabled'}>⚔ สวมอาวุธ (${c.cost})</button> <button id="forgeX">ปิด</button></div></div>`;
        }
      }
      if (g.over) {
        const won = g.winner === 0;
        return `<div class="modal"><div class="big">${won ? '🏆 ชนะ!' : g.winner === -1 ? 'เสมอ' : '💀 แพ้'}</div>${esc(st.reward).replace(/\n/g, '<br>')}${opts.auto ? `<div>Auto-Farm: ${won ? 'ชนะ — ขึ้นชั้นถัดไปในอีกครู่…' : 'จบการไต่'}</div>` : ''}<div><button id="again">เล่นอีกครั้ง</button> <button id="menu">เมนูหลัก</button></div></div>`;
      }
      const pd = g.pending; if (!pd) return '';
      if (pd.type === 'discover') return `<div class="modal"><div class="big">${esc(pd.title)}</div><div class="cards">${pd.choices.map((id) => `<div class="card" data-disc="${id}" title="${esc(plain(cards[id].text))}"><img src="${artOf(cards[id])}" alt=""><span class="cost">${cards[id].cost}</span><div class="n">${esc(cards[id].name)}</div></div>`).join('')}</div></div>`;
      if (pd.type === 'branch') return `<div class="modal"><div class="big">JOB CHANGE — เลือกสายอาชีพ</div><div class="cards">${pd.choices.map((b, i) => `<div class="pick" data-branch="${i}" style="width:210px;color:#f7efe0"><b>${esc(HEROES[b.evolveTo].name)}</b><small>${esc(b.path)}</small><small>${esc(b.tag)}</small></div>`).join('')}</div></div>`;
      return '';
    }
    function tipText() {
      if (g.over) return 'จบเกม';
      if (g.pending) return 'เลือกด้านล่าง';
      if (st.mode) return 'เลือกเป้าหมาย (กรอบแดง) — คลิกที่ว่างเพื่อยกเลิก';
      if (g.active !== 0 || st.busy) return 'ศัตรูกำลังเล่น…';
      return 'คลิกการ์ดในมือ (เขียว = เล่นได้) · คลิกมินเนียน/โลเคชั่นของคุณเพื่อโจมตี/ใช้งาน';
    }
    function render() {
      const p = g.players[0], o = g.players[1];
      const myTurn = g.active === 0 && !g.over && !st.busy && !g.pending;
      const pw = E.heroPower(g, 0), pwOk = myTurn && E.powerUsable(g, 0);
      const canHit = myTurn && E.canHeroAttack(g, 0);
      box.innerHTML = `
        <div class="bar"><span>🃏 มือศัตรู ${o.hand.length} · เด็ค ${o.deck.length} · ☠ ${o.graveyard.length}</span><span>${g.active === 0 ? '🟢 เทิร์นคุณ' : '🔴 เทิร์นศัตรู'} (T${Math.ceil(g.turn / 2)})</span></div>
        <div class="bar">${heroHTML(1)}</div>
        <div class="row" id="eb">${o.board.map((m) => minionHTML(m, 1)).join('')}</div>
        <div class="tip">${esc(tipText())}</div>
        <div class="row" id="pb">${p.board.map((m) => minionHTML(m, 0)).join('')}</div>
        <div class="bar">${heroHTML(0)}
          <button id="pw" ${pwOk ? '' : 'disabled'} title="${esc(plain(pw.text))}">⚡ ${esc(plain(pw.name))} (${pw.cost})</button>
          ${canHit ? '<button id="hh">⚔ โจมตีด้วยอาวุธ</button>' : ''}
          <button id="end" ${myTurn ? '' : 'disabled'}>จบเทิร์น ▶</button>
          <button id="autoBtn" style="${st.auto ? 'outline:2px solid #22c55e' : ''}">🤖 AUTO ${st.auto ? 'ON' : 'OFF'}</button>
          <button id="graveBtn">☠ ${p.graveyard.length}</button><span id="timer">⏱ ${g.active === 0 && !g.over ? st.left : '-'}</span>
          <span>🃏 เด็ค ${p.deck.length}</span></div>
        <div class="row" id="hand">${p.hand.map((inst, i) => handCardHTML(inst, i, myTurn)).join('')}</div>
        <div class="log" id="log">${g.log.slice(-40).map(esc).join('<br>')}</div>
        <p><button id="quit">ออก</button></p>${modalHTML()}`;
      const lg = box.querySelector('#log'); lg.scrollTop = lg.scrollHeight;
      wire();
      if (g.over && !st.recorded) { st.recorded = true; recordResult(); if (st.onOver) st.onOver(); }
    }
    function recordResult() {
      const won = g.winner === 0;
      patchStore((s) => { s.stats = s.stats || {}; s.stats.games = (s.stats.games || 0) + 1; if (won) s.stats.wins = (s.stats.wins || 0) + 1; });
      st.reward = recordMatchEconomy(won, opp, isBoss);
      render();
    }
    function wire() {
      const q = (s) => box.querySelectorAll(s);
      q('[data-hand]').forEach((el) => (el.onclick = (ev) => { ev.stopPropagation(); onHand(+el.dataset.hand); }));
      q('.card[data-kind=minion]').forEach((el) => (el.onclick = (ev) => { ev.stopPropagation(); onBoard(refOfEl(el), el.dataset.loc === '1'); }));
      q('.hero').forEach((el) => (el.onclick = (ev) => { ev.stopPropagation(); onBoard(refOfEl(el)); }));
      q('[data-disc]').forEach((el) => (el.onclick = () => { E.resolvePending(g, el.dataset.disc); afterAction(); }));
      q('[data-branch]').forEach((el) => (el.onclick = () => { E.resolvePending(g, +el.dataset.branch); afterAction(); }));
      q('[data-mull]').forEach((el) => (el.onclick = () => { if (el.dataset.mull === '') return; const i = +el.dataset.mull; st.mull.marked.has(i) ? st.mull.marked.delete(i) : st.mull.marked.add(i); render(); }));
      q('[data-forge]').forEach((el) => (el.onclick = (ev) => { ev.stopPropagation(); st.forge = { i: +el.dataset.forge }; render(); }));
      q('[data-refine]').forEach((el) => (el.onclick = () => { const r = E.doRefine(g, 0, st.forge.i, el.dataset.refine === '1'); if (r) { SFX[r.ok ? 'win' : 'lose'](); if (!r.ok) st.forge = null; } afterAction(); }));
      const on = (id, fn) => { const b = box.querySelector(id); if (b) b.onclick = fn; };
      on('#mullOk', () => { E.mulligan(g, 0, [...st.mull.marked]); st.mull = null; afterAction(); });
      on('#forgeX', () => { st.forge = null; render(); });
      on('#forgeEquip', () => { const i = st.forge.i; st.forge = null; E.playCard(g, 0, i, null); afterAction(); });
      on('#graveBtn', () => { st.grave = true; render(); }); on('#graveX', () => { st.grave = false; render(); });
      on('#autoBtn', () => { st.auto = !st.auto; g.ai0 = st.auto; if (st.auto && g.active === 0 && !st.busy && !g.over) autoLoop(); render(); });
      on('#end', () => { cancel(); st.left = 45; enemyTurn(); });
      on('#pw', () => {
        const pw = E.heroPower(g, 0);
        if (pw.target) { const ts = E.validTargets(g, 0, pw.target); if (ts.length) { st.mode = { type: 'power', targets: ts }; return render(); } return; }
        E.usePower(g, 0, null); afterAction();
      });
      on('#hh', () => { st.sel = { hero: true }; st.mode = { type: 'attack', from: { side: 0, kind: 'hero' }, targets: E.attackTargets(g, 0) }; render(); });
      on('#quit', hub); on('#menu', hub); on('#again', () => startMatch(mine, opp));
      box.onclick = () => { if (st.mode || st.sel) { cancel(); render(); } };
    }
    const cancel = () => { st.mode = null; st.sel = null; };
    function afterAction() { const evs = [...g.events]; st.flash = new Set(evs.filter((e) => e.type === 'dmg' && e.ref.uid).map((e) => e.ref.uid)); g.events.length = 0; render(); showFx(box, evs); }

    function onHand(i) {
      if (g.active !== 0 || st.busy || g.over || g.pending) return;
      cancel();
      if (!E.canPlay(g, 0, i)) return render();
      const spec = E.needsTarget(g, 0, i);
      if (spec) { st.sel = { hand: i }; st.mode = { type: 'play', hand: i, targets: E.validTargets(g, 0, spec) }; return render(); }
      E.playCard(g, 0, i, null); afterAction();
    }
    function onBoard(ref, isLoc) {
      if (g.over || st.busy || g.pending) return;
      if (st.mode && isT(ref)) {
        const m = st.mode; cancel();
        if (m.type === 'play') E.playCard(g, 0, m.hand, ref);
        else if (m.type === 'power') E.usePower(g, 0, ref);
        else if (m.type === 'attack') E.attack(g, 0, m.from, ref);
        else if (m.type === 'loc') E.activateLocation(g, 0, m.uid, ref);
        return afterAction();
      }
      if (ref.side === 0 && ref.kind === 'minion' && g.active === 0) {
        const f = E.findMinion(g, ref.uid); if (!f) { cancel(); return render(); }
        if (isLoc) {
          cancel(); const spec = E.locationTargetSpec(g, f.m);
          if (spec) { const ts = E.validTargets(g, 0, spec); if (ts.length) { st.mode = { type: 'loc', uid: f.m.uid, targets: ts }; return render(); } return; }
          E.activateLocation(g, 0, f.m.uid, null); return afterAction();
        }
        if (E.minionCanAttack(g, f.m)) { cancel(); st.sel = { uid: f.m.uid }; st.mode = { type: 'attack', from: ref, targets: E.minionTargets(g, f.m) }; return render(); }
      }
      cancel(); render();
    }
    async function enemyTurn() {
      st.busy = true; E.endTurn(g); g.events.length = 0; render();
      let guard = 80;
      while (!g.over && g.active === 1 && guard-- > 0) {
        await sleep(st.auto ? 350 : 600);
        const acted = E.aiStep(g, 1); afterAction();
        if (!acted) break;
      }
      if (!g.over && g.active === 1) { await sleep(300); E.endTurn(g); }
      st.busy = false; st.left = 45; g.events.length = 0; render();
      if (st.auto && !g.over && g.active === 0) autoLoop();
    }
    async function autoLoop() {
      if (st.busy) return; st.busy = true; render();
      let guard = 80;
      while (st.auto && !g.over && g.active === 0 && guard-- > 0) {
        await sleep(450);
        if (g.pending) E.resolvePending(g, g.pending.type === 'discover' ? g.pending.choices[0] : 0);
        const acted = E.aiStep(g, 0); afterAction();
        if (!acted) break;
      }
      st.busy = false;
      if (st.auto && !g.over && g.active === 0) { await sleep(250); cancel(); return enemyTurn(); }
      render();
    }
    // 45s turn timer
    clearInterval(window.__roTimer);
    window.__roTimer = setInterval(() => {
      if (!box.isConnected || g.over) { clearInterval(window.__roTimer); return; }
      if (g.active !== 0 || st.busy || g.pending || st.mull || st.forge) return;
      st.left--; const t = box.querySelector('#timer'); if (t) t.textContent = '⏱ ' + st.left;
      if (st.left <= 0) { st.left = 45; cancel(); enemyTurn(); }
    }, 1000);
    // Auto-Farm Climb: go to next boss after a win
    st.onOver = () => {
      if (g.winner === 0) SFX.win(); else SFX.lose();
      if (opts.auto && g.winner === 0) {
        const list = heroesData.MVP_BOSSES; const ni = (opts.idx + 1) % list.length;
        setTimeout(() => { if (box.isConnected) startMatch(mine, list[ni], { auto: true, idx: ni }); }, 2200);
      }
    };
    render();
    if (st.auto && !st.mull) autoLoop();
  }
}
