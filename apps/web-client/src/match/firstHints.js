// Three short hints for a first real match (for players who skipped the lesson): play a card, attack, use the Hero Power.
// Each one goes away by itself when it has been done. It lies at the bottom left, clear of the rows, and never takes a click, except its x.
import { L } from './shared.js';
const KEY = 'ro_first_hints_v1';
export const hintsSeen = () => { try { return !!localStorage.getItem(KEY); } catch { return true; } };
export function mountFirstHints(g) {
  let step = 0, base = { played: g.players[0].played || 0 }, el = document.createElement('div'); el.id = 'firstHints'; el.setAttribute('role', 'status'); (document.getElementById('clsRoot') || document.body).appendChild(el);
  const TEXT = () => [L('Drag a glowing card onto the board', 'ลากการ์ดที่เรืองแสงลงสนาม'), L('Drag your minion onto an enemy to attack', 'ลากมินเนี่ยนไปที่ศัตรูเพื่อโจมตี (ลงใหม่ต้องรอเทิร์นหน้า)'), L('Use the Hero Power (2 Mana). Finish the quest to change job', 'กดสกิลฮีโร่ (2 มานา) และทำเควสให้ครบเพื่อเปลี่ยนอาชีพ')];
  function done() { try { localStorage.setItem(KEY, '1'); } catch {} if (el) el.remove(); el = null; }
  function draw() { if (!el) return; el.innerHTML = `<b>${step + 1}/3</b><span>${TEXT()[step]}</span><button type="button" aria-label="${L('Close hints', 'ปิดคำแนะนำ')}">&#10005;</button>`; el.querySelector('button').onclick = done; }
  let shown = -1;
  return {
    sync(events) { // after every action of the match
      if (!el) return; const P = g.players[0]; if (g.over) return done();
      if (step === 0 && ((P.played || 0) > base.played || P.board.length)) step = 1;
      if (step === 1 && (events || []).some((e) => e.type === 'attack' && e.from.side === 0)) step = 2;
      if (step === 2 && P.powerUsed) return done();
      el.classList.toggle('off', g.active !== 0 || !!g.pending); if (shown !== step) { shown = step; draw(); }
    },
    destroy: () => { if (el) el.remove(); el = null; }
  };
}
