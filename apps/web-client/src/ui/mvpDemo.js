// ?demo=mvp : try the Overlord drop scene again and again. Nothing here touches the save.
import { L, HEROES, asset, esc } from '../match/shared.js';
import { SFX, primeAudio } from '../match/sound.js';
import { rollMvpGolden, MVP_GOLDEN_RATE } from '@shared/economy.js';
import cards from '@shared/cards.json';
import { mvpDropScene, goldenCard } from './meta.js';
import { hd } from '../classic/hd.js';
import manifest from '@shared/assets-manifest.json';
import KIND from '@shared/golden-kinds.json';

export function openMvpDemo() {
  const ids = Object.keys(cards).filter((id) => cards[id].mvpDrop), seen = { all: 0, gold: 0 }; let at = Math.max(0, ids.indexOf('mvp_card_samurai'));
  const ov = document.createElement('div'); ov.id = 'mvpDemo'; document.body.appendChild(ov);
  const st = document.createElement('style'); st.textContent = `#mvpDemo{position:fixed;inset:0;z-index:600;overflow:auto;background:#0b0608;color:#f3e6cf;font:600 15px/1.45 var(--ui-font,system-ui,'Noto Sans Thai',sans-serif);display:grid;place-items:center;padding:12px max(16px,env(safe-area-inset-right)) 12px max(16px,env(safe-area-inset-left));box-sizing:border-box}
#mvpDemo .dm-art{position:absolute;inset:0;background:center 30%/cover;opacity:.3;pointer-events:none}#mvpDemo .dm-in{position:relative;display:grid;gap:12px;justify-items:center;text-align:center;width:min(640px,100%)}
#mvpDemo h1{margin:0;font:900 clamp(20px,5.4vh,32px)/1.2 var(--ui-title,'RO Card',Georgia,'Noto Sans Thai',serif);color:#ffd98a}#mvpDemo p{margin:0;color:#d9c7a8}
#mvpDemo .dm-pick,#mvpDemo .dm-go{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;align-items:center}#mvpDemo .dm-pick b{min-width:190px;font-size:17px}
#mvpDemo button{cursor:pointer;min-height:46px;padding:0 20px;border-radius:12px;border:1.5px solid #8d6a34;background:#1d1518;color:#f3e6cf;font:800 15px/1.2 var(--ui-font,system-ui,'Noto Sans Thai',sans-serif)}#mvpDemo button.main{border-color:#ffe9b0;background:linear-gradient(180deg,#ffe08a,#d9912a);color:#3a1a00}`; ov.appendChild(st);
  const box = document.createElement('div'); ov.appendChild(box);
  function paint() {
    const c = cards[ids[at]], art = hd(asset(manifest.CARD_ARTS[c.artKey]));
    box.innerHTML = `<div class="dm-art" style="background-image:url('${art}')"></div><div class="dm-in"><h1>${L('Overlord drop: try it', 'ทดลองฉากดรอปการ์ด Overlord')}</h1>
      <div class="dm-pick"><button data-d="-1" type="button" aria-label="${L('Previous', 'ก่อนหน้า')}">&#9664;</button><b>${esc(c.name)}</b><button data-d="1" type="button" aria-label="${L('Next', 'ถัดไป')}">&#9654;</button></div>
      <div class="dm-go"><button class="main" data-go="roll" type="button">${L(`Real roll (${MVP_GOLDEN_RATE * 100}% golden)`, `สุ่มจริง (ทอง ${MVP_GOLDEN_RATE * 100}%)`)}</button><button data-go="gold" type="button">${L('Golden', 'ดูแบบสีทอง')}</button><button data-go="plain" type="button">${L('Normal', 'ดูแบบธรรมดา')}</button></div>
      <p>${seen.all ? L(`Rolled ${seen.all}, golden ${seen.gold}`, `สุ่มไป ${seen.all} ครั้ง ได้ทอง ${seen.gold}`) : L('Turn the sound on. Nothing is saved.', 'เปิดเสียงด้วยนะ ไม่มีผลกับเซฟ')}</p>
      <button data-exit type="button">${L('Back to the game', 'กลับเข้าเกม')}</button></div>`;
    box.querySelectorAll('[data-d]').forEach((b) => { b.onclick = () => { at = (at + +b.dataset.d + ids.length) % ids.length; paint(); }; });
    box.querySelectorAll('[data-go]').forEach((b) => { b.onclick = async () => { const k = b.dataset.go, golden = k === 'roll' ? rollMvpGolden() : k === 'gold'; primeAudio();
      await mvpDropScene(document.body, ids[at], { boss: (HEROES[c.mvpBossKey] || {}).name || c.name, golden, demo: true, button: L('Again', 'เล่นอีกครั้ง') }); if (k === 'roll') { seen.all++; seen.gold += golden; } paint(); }; });
    box.querySelector('[data-exit]').onclick = () => { ov.remove(); try { history.replaceState(null, '', location.pathname); } catch {} };
  }
  paint(); addEventListener('pointerdown', () => primeAudio(), { once: true });
}

// ?demo=gold : every card in its golden version, sorted by effect. Nothing here touches the save.
export function openGoldDemo() {
  const kindOf = (c) => KIND[String(manifest.CARD_ARTS[c.artKey] || '').split('/').pop()], names = { dust: L('Gold dust', 'ละอองทอง'), star: L('Stars', 'ดาว'), fire: L('Fire', 'ไฟ'), ice: L('Ice', 'น้ำแข็ง'), bolt: L('Lightning', 'สายฟ้า'), thunder: L('Gold lightning', 'สายฟ้าทอง'), holy: L('Holy', 'ศักดิ์สิทธิ์'), mist: L('Shadow', 'เงา'), blood: L('Curse', 'คำสาป'), venom: L('Poison', 'พิษ'), wind: L('Wind', 'ลม'), petal: L('Petals', 'กลีบดอกไม้') };
  const all = {}; for (const [id, c] of Object.entries(cards)) { const k = kindOf(c); if (k && !c.token && c.type !== 'quest' && !/^(tok|sig|q)_/.test(id)) (all[k] = all[k] || []).push(id); } let k = 'fire', page = 0;
  const ov = document.createElement('div'); ov.id = 'goldDemo'; document.body.appendChild(ov);
  const st = document.createElement('style'); st.textContent = `#goldDemo{position:fixed;inset:0;z-index:600;overflow:auto;background:#1b2027;color:#f3e6cf;font:700 15px/1.3 var(--ui-font,system-ui,'Noto Sans Thai',sans-serif);padding:10px max(12px,env(safe-area-inset-right)) 20px max(12px,env(safe-area-inset-left));box-sizing:border-box}
#goldDemo nav{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:22px}#goldDemo button{cursor:pointer;min-height:44px;padding:0 14px;border-radius:10px;border:1.5px solid #6d5a38;background:#20262e;color:#f3e6cf;font:inherit}#goldDemo button.on{background:#e8c476;color:#2a1704;border-color:#fff0be}
#goldDemo .gd-row{display:flex;flex-wrap:wrap;gap:34px 30px;justify-content:center}#goldDemo .gd-c{position:relative;width:235px;height:330px}`; ov.appendChild(st); const box = document.createElement('div'); ov.appendChild(box);
  const PER = 6, paint = () => { const ids = all[k], n = Math.ceil(ids.length / PER);
    box.innerHTML = `<nav><button data-exit type="button">${L('Back', 'กลับ')}</button>${Object.keys(names).filter((x) => all[x]).map((x) => `<button data-k="${x}" class="${x === k ? 'on' : ''}" type="button">${names[x]}</button>`).join('')}<button data-next type="button">${L('More', 'ชุดถัดไป')} ${page + 1}/${n} &#9654;</button></nav><div class="gd-row">${ids.slice(page * PER, page * PER + PER).map((id) => `<div class="gd-c"><span class="rfx" style="--z:1.7">${goldenCard(id)}</span></div>`).join('')}</div>`;
    box.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => { k = b.dataset.k; page = 0; paint(); }; }); box.querySelector('[data-next]').onclick = () => { page = (page + 1) % n; paint(); };
    box.querySelector('[data-exit]').onclick = () => { ov.remove(); try { history.replaceState(null, '', location.pathname); } catch {} }; };
  paint();
}
