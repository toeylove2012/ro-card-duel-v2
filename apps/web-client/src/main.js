import cards from '@shared/cards.json';
import heroesData from '@shared/heroes.json';
import { loadUnifiedStore } from './store/useGameStore.js';
import { mountDuel } from './ui/duel.js';

const st = loadUnifiedStore();
const app = document.getElementById('app');

function home() {
  app.innerHTML = `
  <div style="max-width:860px;margin:40px auto;padding:24px;border:2px solid #c99d56;border-radius:16px;background:#141926">
    <h1 style="margin:0 0 8px;color:#fde68a">RO Card Duel v2</h1>
    <p style="color:#cbd5e1;margin:0 0 16px">${Object.keys(cards).length} cards · ${heroesData.MVP_BOSSES.length} Endless Tower MVPs · Save v${st.schemaVersion} (Gold ${st.gold}G, Packs ${st.packs})</p>
    <p style="display:flex;gap:12px;flex-wrap:wrap">
      <button id="play" style="padding:12px 22px;background:#c99d56;color:#141926;border:0;border-radius:8px;font-weight:bold;font-size:16px;cursor:pointer">⚔ ดวลกับบอท (v2 Engine — เบต้า)</button>
      <a href="./classic/" style="padding:12px 22px;background:#2a2314;color:#fde68a;border:1px solid #c99d56;border-radius:8px;font-weight:bold;text-decoration:none;font-size:16px">▶ เกมเดิม (Classic)</a>
    </p>
    <p style="color:#93c5fd;font-size:13px">v2 เบต้า: กฎหลักพอร์ตแล้ว (มินเนียน/สเปล/อาวุธ/ฮีโร่พาวเวอร์) · เควสต์ ซีเคร็ต โลเคชั่น และบางเอฟเฟกต์ยังไม่รองรับ</p>
  </div>`;
  document.getElementById('play').onclick = () => mountDuel(app, { onExit: home });
}
home();
