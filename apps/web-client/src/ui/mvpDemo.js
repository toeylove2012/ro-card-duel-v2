// ?demo=mvp : try the MVP drop scene again and again. Nothing here touches the save.
import { L, HEROES, asset, esc } from '../match/shared.js';
import { SFX, primeAudio } from '../match/sound.js';
import { rollMvpGolden, MVP_GOLDEN_RATE } from '@shared/economy.js';
import cards from '@shared/cards.json';
import { mvpDropScene } from './meta.js';
import { hd } from '../classic/hd.js';
import manifest from '@shared/assets-manifest.json';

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
    box.innerHTML = `<div class="dm-art" style="background-image:url('${art}')"></div><div class="dm-in"><h1>${L('MVP drop: try it', 'ทดลองฉากดรอปการ์ด MVP')}</h1>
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
