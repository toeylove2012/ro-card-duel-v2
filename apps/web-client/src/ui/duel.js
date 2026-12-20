import * as E from '@engine/index.js';
import cards from '@shared/cards.json';
import heroesData from '@shared/heroes.json';
import manifest from '@shared/assets-manifest.json';

const HEROES = heroesData.HEROES;
const BASE = import.meta.env.BASE_URL;
const asset = (p) => (p ? BASE + p.replace(/^\//, '') : '');
const artOf = (c) => asset(manifest.CARD_ARTS[c.artKey]);
const portrait = (id) => asset(manifest.PORTRAITS[id] || manifest.PORTRAITS.swordsman);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

const CSS = `
.dz{max-width:1100px;margin:0 auto;padding:8px;user-select:none;color:#f7efe0}
.dz h2{margin:6px 0;color:#fde68a}
.dz button{cursor:pointer;border:1px solid #c99d56;background:#2a2314;color:#fde68a;border-radius:8px;padding:8px 14px;font-weight:bold}
.dz button:disabled{opacity:.4;cursor:default}
.dz .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px}
.dz .pick{background:#141926;border:2px solid #3a3f55;border-radius:12px;padding:8px;text-align:center;cursor:pointer}
.dz .pick:hover{border-color:#c99d56}
.dz .pick img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px}
.dz .pick small{color:#93c5fd;display:block;font-size:11px}
.dz .row{display:flex;gap:6px;justify-content:center;align-items:center;min-height:128px;flex-wrap:wrap}
.dz .hero{width:150px;background:#141926;border:2px solid #3a3f55;border-radius:12px;padding:4px;text-align:center;position:relative}
.dz .hero img{width:64px;height:64px;border-radius:50%;object-fit:cover}
.dz .hero.t{border-color:#ef4444;cursor:crosshair;box-shadow:0 0 14px #ef4444}
.dz .bar{display:flex;gap:10px;justify-content:center;align-items:center;font-size:14px;flex-wrap:wrap}
.dz .card{width:92px;height:128px;border-radius:10px;border:2px solid #6b5a33;background:#141926;position:relative;overflow:hidden;cursor:pointer;font-size:10px;flex:none}
.dz .card img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.9}
.dz .card .n{position:absolute;left:0;right:0;bottom:0;background:#000b;padding:2px;text-align:center;font-size:10px;line-height:1.1}
.dz .card .cost{position:absolute;top:2px;left:2px;background:#2563eb;border-radius:50%;width:20px;height:20px;text-align:center;line-height:20px;font-weight:bold;font-size:12px}
.dz .card .a{position:absolute;bottom:22px;left:2px;background:#d97706;border-radius:50%;width:20px;height:20px;text-align:center;line-height:20px;font-weight:bold;font-size:12px}
.dz .card .h{position:absolute;bottom:22px;right:2px;background:#dc2626;border-radius:50%;width:20px;height:20px;text-align:center;line-height:20px;font-weight:bold;font-size:12px}
.dz .card.ok{border-color:#22c55e;box-shadow:0 0 10px #22c55e}
.dz .card.sel{border-color:#fde047;box-shadow:0 0 14px #fde047;transform:translateY(-6px)}
.dz .card.t{border-color:#ef4444;box-shadow:0 0 14px #ef4444;cursor:crosshair}
.dz .card.taunt{outline:3px solid #9ca3af}
.dz .card.shield{box-shadow:0 0 0 3px #fde68a inset}
.dz .card.back{background:repeating-linear-gradient(45deg,#1e293b,#1e293b 6px,#0f172a 6px,#0f172a 12px);cursor:default}
.dz .log{height:90px;overflow:auto;background:#0b0f1a;border-radius:8px;padding:6px;font-size:12px;color:#cbd5e1;margin-top:6px}
.dz .tip{min-height:32px;background:#141926;border-radius:8px;padding:6px;font-size:12px;color:#fde68a;margin:4px 0}
.dz .flash{animation:fl .35s}@keyframes fl{0%{filter:brightness(2.5)}100%{filter:none}}
.dz .over{position:fixed;inset:0;background:#000c;display:flex;flex-direction:column;gap:14px;align-items:center;justify-content:center;font-size:32px;z-index:9}
`;

export function mountDuel(root, { onExit } = {}) {
  if (!document.getElementById('dz-css')) { const s = document.createElement('style'); s.id = 'dz-css'; s.textContent = CSS; document.head.appendChild(s); }
  root.innerHTML = '';
  const box = document.createElement('div'); box.className = 'dz'; root.appendChild(box);
  showPicker();

  function showPicker() {
    const ids = Object.keys(HEROES).filter((k) => HEROES[k].selectable);
    box.innerHTML = `<h2>เลือกคลาสของคุณ</h2><div class="grid">${ids.map((id) => `<div class="pick" data-id="${id}"><img src="${portrait(id)}" alt=""><b>${esc(HEROES[id].name)}</b><small>${esc((HEROES[id].tags || []).join(' · '))}</small></div>`).join('')}</div>
      <p style="margin-top:12px"><button id="back">← กลับ</button></p>`;
    box.querySelector('#back').onclick = () => onExit && onExit();
    box.querySelectorAll('.pick').forEach((el) => (el.onclick = () => {
      const mine = el.dataset.id; const opp = ids.filter((x) => x !== mine)[Math.floor(Math.random() * (ids.length - 1))];
      startMatch(mine, opp);
    }));
  }

  function startMatch(mine, opp) {
    const g = E.createGame({ cards, heroes: HEROES, hero0: mine, hero1: opp, seed: (Math.random() * 2 ** 31) | 0 });
    const st = { sel: null, mode: null, busy: false, flash: new Set() };
    const me = 0;

    const refOfEl = (el) => {
      const side = +el.dataset.side, kind = el.dataset.kind;
      return kind === 'hero' ? { side, kind } : { side, kind, uid: +el.dataset.uid };
    };
    const isT = (ref) => st.mode && st.mode.targets.some((t) => E.sameRef(t, ref));

    function minionHTML(m, side) {
      const c = cards[m.id]; const ref = { side, kind: 'minion', uid: m.uid };
      const can = side === me && E.minionCanAttack(g, m) && !st.busy;
      const cls = ['card', can ? 'ok' : '', st.sel && st.sel.uid === m.uid ? 'sel' : '', isT(ref) ? 't' : '', m.taunt ? 'taunt' : '', m.shield ? 'shield' : '', st.flash.has(m.uid) ? 'flash' : ''].join(' ');
      return `<div class="${cls}" data-side="${side}" data-kind="minion" data-uid="${m.uid}" title="${esc(c.name)} — ${esc((c.text || '').replace(/<[^>]+>/g, ''))}"><img src="${artOf(c)}" alt=""><span class="a">${m.atk}</span><span class="h">${m.hp}</span><div class="n">${esc(c.name)}${m.frozen ? ' ❄' : ''}${m.stealth ? ' 👁' : ''}</div></div>`;
    }
    function heroHTML(side) {
      const p = g.players[side], ref = { side, kind: 'hero' }, pw = E.heroPower(g, side);
      return `<div class="hero ${isT(ref) ? 't' : ''}" data-side="${side}" data-kind="hero"><img src="${portrait(p.heroId)}" alt=""><div><b>${esc(p.name)}</b></div><div>❤ ${p.hp}${p.armor ? ` 🛡${p.armor}` : ''} · 💎 ${p.mana}/${p.maxMana}</div>${p.weapon ? `<div>⚔ ${p.weapon.atk}/${p.weapon.dur} ${esc(cards[p.weapon.id].name)}</div>` : ''}<div style="font-size:11px;color:#93c5fd">${side === 1 ? `Power: ${esc(pw.name)}` : ''}</div></div>`;
    }
    function render() {
      const p = g.players[me], o = g.players[1];
      const myTurn = g.active === me && !g.over && !st.busy;
      const pw = E.heroPower(g, me), pwOk = myTurn && E.powerUsable(g, me);
      const heroCanHit = myTurn && p.weapon && p.heroAtkLeft > 0;
      box.innerHTML = `
        <div class="bar"><span>🃏 มือคู่แข่ง ${o.hand.length} · เด็ค ${o.deck.length}</span><span>${g.active === me ? '🟢 เทิร์นคุณ' : '🔴 เทิร์นบอท'} (T${g.turn})</span></div>
        <div class="bar">${heroHTML(1)}</div>
        <div class="row" id="eb">${o.board.map((m) => minionHTML(m, 1)).join('')}</div>
        <div class="tip" id="tip">${esc(tipText())}</div>
        <div class="row" id="pb">${p.board.map((m) => minionHTML(m, 0)).join('')}</div>
        <div class="bar">${heroHTML(0)}
          <button id="pw" ${pwOk ? '' : 'disabled'}>⚡ ${esc(pw.name)} (${pw.cost})</button>
          ${heroCanHit ? `<button id="hh" class="${st.sel && st.sel.kind === 'hero' ? 'sel' : ''}">⚔ โจมตีด้วยอาวุธ</button>` : ''}
          <button id="end" ${myTurn ? '' : 'disabled'}>จบเทิร์น ▶</button>
          <span>🃏 เด็ค ${p.deck.length}</span></div>
        <div class="row" id="hand">${p.hand.map((inst, i) => { const c = cards[inst.id]; const ok = myTurn && E.canPlay(g, me, i); return `<div class="card ${ok ? 'ok' : ''} ${st.sel && st.sel.hand === i ? 'sel' : ''}" data-hand="${i}" title="${esc(c.name)} — ${esc((c.text || '').replace(/<[^>]+>/g, ''))}"><img src="${artOf(c)}" alt=""><span class="cost">${c.cost}</span>${c.type === 'minion' ? `<span class="a">${c.atk}</span><span class="h">${c.hp}</span>` : c.type === 'weapon' ? `<span class="a">${c.atk}</span><span class="h">${c.durability}</span>` : ''}<div class="n">${esc(c.name)}</div></div>`; }).join('')}</div>
        <div class="log" id="log">${g.log.slice(-30).map(esc).join('<br>')}</div>
        <p><button id="quit">ออก</button></p>
        ${g.over ? `<div class="over"><div>${g.winner === me ? '🏆 ชนะ!' : g.winner === -1 ? 'เสมอ' : '💀 แพ้'}</div><div><button id="again">เล่นอีกครั้ง</button> <button id="menu">เลือกคลาส</button></div></div>` : ''}`;
      const lg = box.querySelector('#log'); lg.scrollTop = lg.scrollHeight;
      wire();
    }
    function tipText() {
      if (g.over) return 'จบเกม';
      if (st.mode) return 'เลือกเป้าหมาย (กรอบแดง) — คลิกที่ว่างเพื่อยกเลิก';
      if (g.active !== me || st.busy) return 'บอทกำลังเล่น…';
      return 'คลิกการ์ดในมือ (เขียว = เล่นได้) · คลิกมินเนียนของคุณเพื่อโจมตี';
    }
    const unsup = () => E.UNSUPPORTED.size ? '' : '';

    function wire() {
      const q = (s) => box.querySelectorAll(s);
      q('[data-hand]').forEach((el) => (el.onclick = (ev) => { ev.stopPropagation(); onHand(+el.dataset.hand); }));
      q('.card[data-kind=minion]').forEach((el) => (el.onclick = (ev) => { ev.stopPropagation(); onBoard(refOfEl(el)); }));
      q('.hero').forEach((el) => (el.onclick = (ev) => { ev.stopPropagation(); onBoard(refOfEl(el)); }));
      const on = (id, fn) => { const b = box.querySelector(id); if (b) b.onclick = fn; };
      on('#end', () => { cancel(); enemyTurn(); });
      on('#pw', () => {
        const pw = E.heroPower(g, me);
        if (pw.target) { const ts = E.validTargets(g, me, pw.target); if (ts.length) { st.mode = { type: 'power', targets: ts }; return render(); } }
        E.usePower(g, me, null); flushFlash(); render();
      });
      on('#hh', () => { st.sel = { kind: 'hero' }; st.mode = { type: 'attack', from: { side: me, kind: 'hero' }, targets: E.attackTargets(g, me) }; render(); });
      on('#quit', () => onExit ? showPicker() : showPicker());
      on('#again', () => startMatch(mine, opp)); on('#menu', showPicker);
      box.onclick = () => { if (st.mode || st.sel) { cancel(); render(); } };
    }
    const cancel = () => { st.mode = null; st.sel = null; };
    function flushFlash() { st.flash = new Set(g.events.filter((e) => e.type === 'dmg' && e.ref.uid).map((e) => e.ref.uid)); g.events.length = 0; }

    function onHand(i) {
      if (g.active !== me || st.busy || g.over) return;
      cancel();
      if (!E.canPlay(g, me, i)) return render();
      const spec = E.needsTarget(g, me, i);
      const ts = spec ? E.validTargets(g, me, spec) : [];
      if (spec && ts.length) { st.sel = { hand: i }; st.mode = { type: 'play', hand: i, targets: ts }; return render(); }
      E.playCard(g, me, i, null); flushFlash(); render();
    }
    function onBoard(ref) {
      if (g.over || st.busy) return;
      if (st.mode && isT(ref)) {
        const m = st.mode; cancel();
        if (m.type === 'play') E.playCard(g, me, m.hand, ref);
        else if (m.type === 'power') E.usePower(g, me, ref);
        else if (m.type === 'attack') E.attack(g, me, m.from, ref);
        flushFlash(); return render();
      }
      if (ref.side === me && ref.kind === 'minion') {
        const mn = g.players[me].board.find((x) => x.uid === ref.uid);
        if (mn && E.minionCanAttack(g, mn) && g.active === me) { cancel(); st.sel = { uid: mn.uid }; st.mode = { type: 'attack', from: ref, targets: E.attackTargets(g, me).filter((t) => !(mn.sick && mn.rushOnly && t.kind === 'hero')) }; return render(); }
      }
      cancel(); render();
    }
    async function enemyTurn() {
      st.busy = true; E.endTurn(g); g.events.length = 0; render();
      let guard = 60;
      while (!g.over && g.active === 1 && guard-- > 0) {
        await sleep(650);
        const acted = E.aiStep(g, 1); flushFlash(); render();
        if (!acted) break;
      }
      if (!g.over && g.active === 1) { await sleep(300); E.endTurn(g); }
      st.busy = false; g.events.length = 0; render();
    }
    render();
  }
}
