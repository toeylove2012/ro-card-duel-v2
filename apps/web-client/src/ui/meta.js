// Meta-game screens: Shop, Pack opening, Journal (daily quests), Collection + Arcane Dust, Deck builder.
import cards from '@shared/cards.json';
import heroesData from '@shared/heroes.json';
import manifest from '@shared/assets-manifest.json';
import { PACK_COST_GOLD, THREE_WIN_GOLD, DAILY_WIN_GOLD_CAP, ARCANE_DUST, getCardRarity, rollHearthstonePack, rollMvpCardDrop } from '@shared/economy.js';
import { loadUnifiedStore, saveUnifiedStore } from '../store/useGameStore.js';

const HEROES = heroesData.HEROES;
const BASE = import.meta.env.BASE_URL;
const asset = (p) => (p ? BASE + p.replace(/^\//, '') : '');
const artOf = (c) => asset(manifest.CARD_ARTS[c.artKey]);
const esc = (s) => String(s ?? '').replace(/&(?!(amp|lt|gt|quot|#\d+);)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const plain = (s) => String(s ?? '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&');
const RAR_COLOR = { common: '#9ca3af', rare: '#3b82f6', epic: '#a855f7', legend: '#f59e0b' };
const RAR_TH = { common: 'ทั่วไป', rare: 'หายาก', epic: 'มหากาพย์', legend: 'ตำนาน' };

export const BOSS_TO_MVP_CARD = Object.fromEntries(Object.entries(cards).filter(([, c]) => c.mvpBossKey).map(([id, c]) => [c.mvpBossKey, id]));

const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const defaultDailyQuests = () => [
  { id: 'dq_win2', name: 'ชนะ 2 แมตช์', kind: 'win', prog: 0, goal: 2, reward: 50, done: false },
  { id: 'dq_et1', name: 'ปราบบอส Endless Tower 1 ตัว', kind: 'et_win', prog: 0, goal: 1, reward: 100, done: false },
  { id: 'dq_win5', name: 'ชนะ 5 แมตช์', kind: 'win', prog: 0, goal: 5, reward: 80, done: false }
];

export function loadEcon() {
  const s = loadUnifiedStore();
  s.collection = s.collection || {}; s.mvpKills = s.mvpKills || {}; s.decks = s.decks || {};
  s.dust = s.dust || 0; s.winsTowardBonus = s.winsTowardBonus || 0; s.dailyWinGold = s.dailyWinGold || 0;
  const td = todayISO();
  if (s.lastDay !== td || !Array.isArray(s.quests) || !s.quests.length) { s.lastDay = td; s.dailyWinGold = 0; s.quests = defaultDailyQuests(); }
  return s;
}
export const saveEcon = (s) => saveUnifiedStore(s);

export function addCardToCollection(s, id, golden) {
  const e = (s.collection[id] = s.collection[id] || { normal: 0, golden: 0 });
  const isNew = e.normal + e.golden === 0;
  if (golden) e.golden++; else e.normal++;
  return isNew;
}

// Called after a match. Returns a plain-text summary of rewards.
export function recordMatchEconomy(won, oppKey, isBoss) {
  if (!won) return '';
  const s = loadEcon(); let gold = 0; const notes = [];
  s.winsTowardBonus++;
  if (s.winsTowardBonus >= 3) {
    s.winsTowardBonus = 0;
    if (s.dailyWinGold < DAILY_WIN_GOLD_CAP) { const add = Math.min(THREE_WIN_GOLD, DAILY_WIN_GOLD_CAP - s.dailyWinGold); s.dailyWinGold += add; gold += add; notes.push(`โบนัสชนะ 3 ครั้ง +${add}G`); }
  }
  let mvp = '';
  if (isBoss) {
    const prev = s.mvpKills[oppKey] || 0; s.mvpKills[oppKey] = prev + 1;
    const h = HEROES[oppKey]; const milestone = [25, 50, 75, 100, 101].includes(h.etFloor);
    const g = prev === 0 ? (milestone ? 50 : 25) : 5; gold += g; notes.push(`รางวัลหอคอย +${g}G`);
    s.etCleared = s.etCleared || {}; s.etCleared[oppKey] = (s.etCleared[oppKey] || 0) + 1;
    const cid = BOSS_TO_MVP_CARD[oppKey];
    if (cid && rollMvpCardDrop()) { addCardToCollection(s, cid, false); mvp = `🌟 แจ็กพอต 0.01%! ดรอปการ์ดตำนาน: ${cards[cid].name}! 🌟`; }
  }
  for (const q of s.quests) {
    if (q.done) continue;
    if (q.kind === 'win' || (q.kind === 'et_win' && isBoss)) { q.prog++; if (q.prog >= q.goal) { q.done = true; gold += q.reward; notes.push(`เควสต์ "${q.name}" +${q.reward}G`); } }
  }
  s.gold += gold; saveEcon(s);
  return (gold > 0 ? `🪙 +${gold} Gold (${notes.join(' · ')}) · รวม ${s.gold}G` : `ชนะครบ 3 ครั้ง: ${s.winsTowardBonus}/3 (+10G)`) + (mvp ? `\n${mvp}` : '');
}

const rarityOfDeck = (d) => (d.rarity ? (d.rarity === 'legendary' ? 'legend' : d.rarity) : d.type === 'quest' || d.cost >= 6 ? 'legend' : d.cost >= 4 ? 'epic' : d.cost >= 2 ? 'rare' : 'common');
const allowedInDeck = (heroKey, c) => { const k = c.cardClass || 'neutral'; return k === heroKey || k === 'neutral'; };

export function getActiveDeck(heroKey) {
  const s = loadEcon(); const d = s.decks[heroKey];
  if (d && d.cards && Object.values(d.cards).reduce((a, b) => a + b, 0) === 30) return Object.entries(d.cards).flatMap(([id, n]) => Array(n).fill(id));
  return null;
}

function cardTile(id, extra = '', cls = '') {
  const c = cards[id]; const r = getCardRarity(c);
  return `<div class="card ${cls}" data-card="${id}" style="border-color:${RAR_COLOR[r]}" title="${esc(c.name)} (${c.type}) — ${esc(plain(c.text))}"><img src="${artOf(c)}" alt=""><span class="cost">${c.cost}</span>${c.type === 'minion' ? `<span class="a">${c.atk}</span><span class="h">${c.hp}</span>` : ''}<div class="n">${esc(c.name)}</div>${extra}</div>`;
}

export function mountMeta(box, screen, back) {
  const head = (title) => { const s = loadEcon(); return `<div class="bar" style="justify-content:space-between"><h2>${title}</h2><span>💰 ${s.gold} G · 🎴 ${s.packs} ซอง · ✨ Dust ${s.dust}</span><button id="mBack">← กลับ</button></div>`; };
  const wireBack = () => { box.querySelector('#mBack').onclick = back; };
  ({ shop, packs, journal, collection }[screen] || shop)();

  function shop() {
    const s = loadEcon();
    const opt = (n) => `<div class="pick" style="width:190px"><img src="${asset(manifest.CARD_ARTS.ro_booster_pack)}" alt=""><b>${n} ซอง</b><div>${n * PACK_COST_GOLD} G</div><button data-buy="${n}" ${s.gold < n * PACK_COST_GOLD ? 'disabled' : ''}>ซื้อ</button></div>`;
    box.innerHTML = `${head('🧰 ร้านค้าซองการ์ด RO')}<div class="row" style="gap:16px">${opt(1)}${opt(5)}${opt(10)}</div><p style="text-align:center;color:#93c5fd;font-size:12px">ซองละ 5 ใบ · Pity Timer: Epic ทุก 10 ซอง / Legendary 10 ซองแรก แล้วทุก 40 ซอง · การ์ดทองได้ในซอง</p><p style="text-align:center"><button id="toPacks">เปิดซองที่มี (${s.packs})</button></p>`;
    wireBack();
    box.querySelectorAll('[data-buy]').forEach((b) => (b.onclick = () => { const n = +b.dataset.buy; const st = loadEcon(); if (st.gold < n * PACK_COST_GOLD) return; st.gold -= n * PACK_COST_GOLD; st.packs += n; saveEcon(st); shop(); }));
    box.querySelector('#toPacks').onclick = packs;
  }

  function packs() {
    const s = loadEcon();
    box.innerHTML = `${head('🎴 เปิดซองการ์ด')}<div class="row" style="flex-direction:column;gap:10px"><img src="${asset(manifest.CARD_ARTS.ro_booster_pack)}" style="width:180px;border-radius:12px;box-shadow:0 0 30px #c99d56" alt=""><button id="open" ${s.packs <= 0 ? 'disabled' : ''}>เปิดซอง (เหลือ ${s.packs})</button></div><div id="res" class="row"></div>`;
    wireBack();
    box.querySelector('#open').onclick = () => {
      const st = loadEcon(); if (st.packs <= 0) return; st.packs--;
      const picked = rollHearthstonePack(st, cards);
      const flags = picked.map((p) => addCardToCollection(st, p.id, p.golden));
      saveEcon(st);
      const res = box.querySelector('#res');
      res.innerHTML = picked.map((p, i) => `<div class="card back" data-i="${i}" style="cursor:pointer;background:repeating-linear-gradient(45deg,#1e293b,#1e293b 6px,#0f172a 6px,#0f172a 12px)"><div class="n" style="top:50%;bottom:auto">คลิกเพื่อเปิด</div></div>`).join('') + `<div style="width:100%;text-align:center"><button id="flipAll">เปิดทั้งหมด</button> <button id="more">เปิดอีกซอง</button></div>`;
      const flip = (i) => { const el = res.querySelector(`[data-i="${i}"]`); if (!el || !el.classList.contains('back')) return; const p = picked[i]; el.outerHTML = cardTile(p.id, `${flags[i] ? '<span style="position:absolute;top:24px;left:2px;background:#16a34a;border-radius:6px;padding:0 4px;font-size:9px">NEW</span>' : ''}${p.golden ? '<span style="position:absolute;top:24px;right:2px;font-size:14px">★</span>' : ''}`, p.golden ? 'golden' : '') ; };
      res.querySelectorAll('.back').forEach((el) => (el.onclick = () => flip(+el.dataset.i)));
      res.querySelector('#flipAll').onclick = () => picked.forEach((_, i) => flip(i));
      res.querySelector('#more').onclick = packs;
      box.querySelector('#open').disabled = true;
    };
  }

  function journal() {
    const s = loadEcon();
    const mvp = Object.entries(BOSS_TO_MVP_CARD).filter(([, cid]) => s.collection[cid]);
    box.innerHTML = `${head('🪶 บันทึกเควสต์ประจำวัน')}<div style="max-width:560px;margin:0 auto">${s.quests.map((q) => `<div class="tip" style="display:flex;justify-content:space-between"><span>${q.done ? '✅' : '📜'} ${esc(q.name)}</span><span>${q.prog}/${q.goal} · +${q.reward}G</span></div>`).join('')}
      <div class="tip">ชนะครบ 3 ครั้ง: ${s.winsTowardBonus}/3 (+${THREE_WIN_GOLD}G) · วันนี้ ${s.dailyWinGold}/${DAILY_WIN_GOLD_CAP}G</div>
      <div class="tip">🌟 การ์ด MVP (ดรอป 0.01% จากหอคอย): ${mvp.length}/${Object.keys(BOSS_TO_MVP_CARD).length}${mvp.length ? '<br>' + mvp.map(([, cid]) => esc(cards[cid].name)).join(', ') : ''}</div>
      <div class="tip"><button id="exp">Export Save Code</button> <button id="imp">Import</button><br><textarea id="code" rows="3" style="width:100%;margin-top:6px;background:#0b0f1a;color:#cbd5e1"></textarea></div></div>`;
    wireBack();
    box.querySelector('#exp').onclick = () => { box.querySelector('#code').value = btoa(unescape(encodeURIComponent(JSON.stringify(loadEcon())))); };
    box.querySelector('#imp').onclick = () => { try { const p = JSON.parse(decodeURIComponent(escape(atob(box.querySelector('#code').value.trim())))); if (p.schemaVersion !== 2) throw 0; saveUnifiedStore(p); journal(); } catch { alert('Save Code ไม่ถูกต้อง'); } };
  }

  function collection(filter = { rar: 'all', owned: 'all' }) {
    const s = loadEcon();
    const ids = Object.keys(cards).filter((id) => { const c = cards[id]; return !c.token && c.type !== 'quest' && !id.startsWith('tok_') && !id.startsWith('sig_'); });
    const list = ids.filter((id) => (filter.rar === 'all' || getCardRarity(cards[id]) === filter.rar) && (filter.owned === 'all' || (filter.owned === 'yes') === !!(s.collection[id] && s.collection[id].normal + s.collection[id].golden > 0)));
    const owned = ids.filter((id) => s.collection[id] && s.collection[id].normal + s.collection[id].golden > 0).length;
    box.innerHTML = `${head(`📚 คลังการ์ด (${owned}/${ids.length})`)}<div class="bar">${['all', 'common', 'rare', 'epic', 'legend'].map((r) => `<button data-r="${r}" ${filter.rar === r ? 'style="outline:2px solid #fde047"' : ''}>${r === 'all' ? 'ทั้งหมด' : RAR_TH[r]}</button>`).join('')}<button data-o="all">ทุกใบ</button><button data-o="yes">มีแล้ว</button><button data-o="no">ยังไม่มี</button></div>
      <div class="tip">คลิกการ์ดที่มี: ซ่อมแซมใบเกิน (Disenchant → Dust) · คลิกการ์ดที่ไม่มี: คราฟต์ด้วย Dust</div>
      <div class="row">${list.map((id) => { const e = s.collection[id]; const n = e ? e.normal : 0, gd = e ? e.golden : 0; return `<div style="opacity:${n + gd ? 1 : .35}">${cardTile(id, `<span style="position:absolute;top:24px;right:2px;font-size:11px;background:#000a;border-radius:6px;padding:0 3px">x${n}${gd ? ` ★${gd}` : ''}</span>`)}</div>`; }).join('')}</div>`;
    wireBack();
    box.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => collection({ ...filter, rar: b.dataset.r })));
    box.querySelectorAll('[data-o]').forEach((b) => (b.onclick = () => collection({ ...filter, owned: b.dataset.o })));
    box.querySelectorAll('[data-card]').forEach((el) => (el.onclick = () => dustDialog(el.dataset.card, filter)));
  }

  function dustDialog(id, filter) {
    const s = loadEcon(); const c = cards[id]; const r = getCardRarity(c); const e = s.collection[id] || { normal: 0, golden: 0 };
    const keep = r === 'legend' ? 1 : 2; const extraN = Math.max(0, e.normal - keep), extraG = Math.max(0, e.golden - keep);
    const d = ARCANE_DUST.disenchant[r], cr = ARCANE_DUST.craft[r];
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div class="big">${esc(c.name)}</div><div>${RAR_TH[r]} · มี ${e.normal} ปกติ / ${e.golden} ทอง</div><div class="bar">
      <button id="de" ${extraN ? '' : 'disabled'}>ย่อยใบเกิน (+${d.normal}✨ x${extraN})</button><button id="deg" ${extraG ? '' : 'disabled'}>ย่อยทองเกิน (+${d.golden}✨ x${extraG})</button>
      <button id="cr" ${s.dust >= cr.normal && !c.mvpDrop ? '' : 'disabled'}>คราฟต์ (${cr.normal}✨)</button><button id="crg" ${s.dust >= cr.golden && !c.mvpDrop ? '' : 'disabled'}>คราฟต์ทอง (${cr.golden}✨)</button></div>
      <div><button id="massde">ย่อยใบเกินทั้งหมดในคลัง</button> <button id="x">ปิด</button></div>`;
    box.appendChild(m);
    const done = () => { m.remove(); collection(filter); };
    m.querySelector('#x').onclick = () => m.remove();
    m.querySelector('#de').onclick = () => { const st = loadEcon(); st.collection[id].normal -= extraN; st.dust += d.normal * extraN; saveEcon(st); done(); };
    m.querySelector('#deg').onclick = () => { const st = loadEcon(); st.collection[id].golden -= extraG; st.dust += d.golden * extraG; saveEcon(st); done(); };
    m.querySelector('#cr').onclick = () => { const st = loadEcon(); st.dust -= cr.normal; addCardToCollection(st, id, false); saveEcon(st); done(); };
    m.querySelector('#crg').onclick = () => { const st = loadEcon(); st.dust -= cr.golden; addCardToCollection(st, id, true); saveEcon(st); done(); };
    m.querySelector('#massde').onclick = () => { const st = loadEcon(); let gain = 0; for (const [cid, en] of Object.entries(st.collection)) { const cc = cards[cid]; if (!cc) continue; const rr = getCardRarity(cc); const k = rr === 'legend' ? 1 : 2; const dd = ARCANE_DUST.disenchant[rr]; const xn = Math.max(0, en.normal - k), xg = Math.max(0, en.golden - k); en.normal -= xn; en.golden -= xg; gain += xn * dd.normal + xg * dd.golden; } st.dust += gain; saveEcon(st); done(); };
  }
}

// ---------- Deck builder ----------
export function mountDeckBuilder(box, heroKey, back) {
  const h = HEROES[heroKey];
  const saved = loadEcon().decks[heroKey];
  let draft = saved && saved.cards && Object.values(saved.cards).reduce((a, b) => a + b, 0) === 30 ? { ...saved.cards } : { ...h.deck };
  const pool = Object.keys(cards).filter((id) => { const c = cards[id]; return !c.token && c.type !== 'quest' && allowedInDeck(heroKey, c) && !id.startsWith('tok_') && !id.startsWith('sig_'); }).sort((a, b) => cards[a].cost - cards[b].cost || cards[a].name.localeCompare(cards[b].name));
  const total = () => Object.values(draft).reduce((a, b) => a + b, 0);
  let msg = '';
  render();
  function render() {
    const t = total();
    const curve = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => Object.entries(draft).reduce((s, [id, n]) => s + (Math.min(7, cards[id].cost) === c ? n : 0), 0));
    box.innerHTML = `<div class="bar" style="justify-content:space-between"><h2>🛠 เด็คบิลเดอร์ — ${esc(h.name)} (${t}/30)</h2><button id="dBack">← กลับ</button></div>
      <div class="tip">${esc(msg) || 'คลิกการ์ดด้านซ้ายเพื่อเพิ่ม · คลิกรายการด้านขวาเพื่อลบ · 2 ใบ/การ์ด (Legendary 1 ใบ)'} <span style="float:right">${curve.map((n, i) => `${i === 7 ? '7+' : i}:${n}`).join(' ')}</span></div>
      <div style="display:grid;grid-template-columns:1fr 240px;gap:8px"><div class="row" style="align-content:flex-start">${pool.map((id) => cardTile(id, `<span style="position:absolute;top:24px;right:2px;font-size:11px;background:#000a;border-radius:6px;padding:0 4px">${draft[id] || 0}</span>`, draft[id] ? 'ok' : '')).join('')}</div>
      <div style="background:#0b0f1a;border-radius:8px;padding:6px;max-height:80vh;overflow:auto;font-family:system-ui;font-size:12px">${Object.entries(draft).filter(([, n]) => n > 0).sort((a, b) => cards[a[0]].cost - cards[b[0]].cost).map(([id, n]) => `<div data-rm="${id}" style="cursor:pointer;padding:2px 4px;border-bottom:1px solid #222"><span style="color:#60a5fa">${cards[id].cost}</span> ${esc(cards[id].name)} <b style="float:right">x${n}</b></div>`).join('')}
      <p><button id="save" ${t === 30 ? '' : 'disabled'}>💾 บันทึก</button> <button id="reset">รีเซ็ต</button> <button id="auto">เติมให้ครบ</button></p><p><button id="code">Export Code</button> <button id="imp">Import</button></p><textarea id="codebox" rows="3" style="width:100%;background:#0b0f1a;color:#cbd5e1"></textarea></div></div>`;
    box.querySelector('#dBack').onclick = back;
    box.querySelectorAll('[data-card]').forEach((el) => (el.onclick = () => add(el.dataset.card)));
    box.querySelectorAll('[data-rm]').forEach((el) => (el.onclick = () => { const id = el.dataset.rm; draft[id]--; if (!draft[id]) delete draft[id]; msg = ''; render(); }));
    box.querySelector('#save').onclick = () => { const s = loadEcon(); s.decks[heroKey] = { cards: { ...draft } }; saveEcon(s); msg = '✔ บันทึกแล้ว — จะใช้เด็คนี้เมื่อเลือกคลาสนี้'; render(); };
    box.querySelector('#reset').onclick = () => { const s = loadEcon(); delete s.decks[heroKey]; saveEcon(s); draft = { ...h.deck }; msg = 'รีเซ็ตเป็นเด็คมาตรฐานแล้ว'; render(); };
    box.querySelector('#auto').onclick = () => { for (const id of Object.keys(h.deck)) { while (total() < 30 && (draft[id] || 0) < (rarityOfDeck(cards[id]) === 'legend' ? 1 : 2)) draft[id] = (draft[id] || 0) + 1; } for (const id of pool) { while (total() < 30 && (draft[id] || 0) < (rarityOfDeck(cards[id]) === 'legend' ? 1 : 2)) draft[id] = (draft[id] || 0) + 1; } render(); };
    box.querySelector('#code').onclick = () => { box.querySelector('#codebox').value = 'RO1-' + btoa(unescape(encodeURIComponent(`${heroKey}|${Object.entries(draft).filter(([, q]) => q > 0).map(([id, q]) => `${id}:${q}`).join(',')}`))); };
    box.querySelector('#imp').onclick = () => {
      try {
        const raw = decodeURIComponent(escape(atob(box.querySelector('#codebox').value.trim().replace(/^RO1-/, ''))));
        const [hk, rest] = raw.split('|'); if (hk !== heroKey) throw new Error('คนละคลาส');
        const d = {}; let tot = 0;
        for (const part of rest.split(',')) { const [id, q] = part.split(':'); const c = cards[id], n = parseInt(q, 10); if (!c || c.token || c.type === 'quest' || !allowedInDeck(hk, c)) continue; if (!(n > 0 && n <= (rarityOfDeck(c) === 'legend' ? 1 : 2))) continue; d[id] = n; tot += n; }
        if (tot !== 30) throw new Error('ต้องครบ 30 ใบ'); draft = d; msg = '✔ นำเข้าแล้ว'; render();
      } catch (e) { msg = 'Import ไม่สำเร็จ: ' + e.message; render(); }
    };
  }
  function add(id) {
    const c = cards[id]; const max = rarityOfDeck(c) === 'legend' ? 1 : 2; const cur = draft[id] || 0;
    const ownedN = c.mvpDrop ? (loadEcon().collection[id] || { normal: 0, golden: 0 }) : null;
    if (c.mvpDrop && (!ownedN || ownedN.normal + ownedN.golden === 0)) msg = 'การ์ด MVP ต้องดรอปจากหอคอย (0.01%) ก่อนจึงจะใส่เด็คได้';
    else if (total() >= 30) msg = 'เด็คเต็ม 30/30 แล้ว'; else if (cur >= max) msg = max === 1 ? 'Legendary ใส่ได้ 1 ใบ' : 'ใส่ได้ 2 ใบต่อการ์ด'; else { draft[id] = cur + 1; msg = ''; }
    render();
  }
}
