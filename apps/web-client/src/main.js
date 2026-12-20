import cards from '@shared/cards.json';
import heroesData from '@shared/heroes.json';
import { loadUnifiedStore } from './store/useGameStore.js';

const st = loadUnifiedStore();
const app = document.getElementById('app');
app.innerHTML = `
  <div style="max-width:860px;margin:40px auto;padding:24px;border:2px solid #c99d56;border-radius:16px;background:#141926">
    <h1 style="margin:0 0 8px;color:#fde68a">RO Card Duel v2 — Phase 1 Modular Scaffold Ready</h1>
    <p style="color:#cbd5e1;margin:0 0 16px">Loaded <b>${Object.keys(cards).length}</b> cards, <b>${heroesData.MVP_BOSSES.length}</b> Endless Tower MVPs, and Unified Store v${st.schemaVersion} (Gold: <b>${st.gold}G</b>, Packs: <b>${st.packs}</b>).</p>
    <p><a href="./classic/" style="display:inline-block;padding:10px 20px;background:#c99d56;color:#141926;border-radius:8px;font-weight:bold;text-decoration:none">▶ เล่นเกม (Classic)</a></p>
    <p style="color:#93c5fd;font-size:13px">Next: Mount PixiJS Golden Card Shader renderer + Port UI screens from Phase 1 into <code>apps/web-client/src/ui/</code>.</p>
  </div>
`;
