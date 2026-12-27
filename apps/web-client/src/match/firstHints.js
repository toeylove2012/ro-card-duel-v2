// Three short hints for a first real match (for players who skipped the lesson): play a card, attack, use the Hero Power.
// Each one goes away by itself when it has been done. It lies at the bottom left, clear of the rows, and never takes a click, except its x.
import { L } from './shared.js';
const KEY = 'ro_first_hints_v1';
export const hintsSeen = () => { try { return !!localStorage.getItem(KEY); } catch { return true; } };
export function mountFirstHints(g, E) {
  let step = 0, base = { played: g.players[0].played || 0 }, el = document.createElement('div'); el.id = 'firstHints'; el.setAttribute('role', 'status'); (document.getElementById('clsRoot') || document.body).appendChild(el);
  const none = () => E && g.active === 0 && !g.players[0].hand.some((c, i) => E.canPlay(g, 0, i)); // nothing glows: say what to do instead
  const TEXT = () => [none() ? L('No card glows: not enough Mana yet. Press END TURN', 'ยังไม่มีการ์ดเรืองแสง เพราะมานาไม่พอ กดจบเทิร์นได้เลย') : L('Drag a glowing card onto the board', 'ลากการ์ดที่เรืองแสงลงสนาม'), L('Drag your minion onto an enemy to attack (a new one waits a turn)', 'ลากมินเนี่ยนไปที่ศัตรูเพื่อโจมตี (ลงใหม่ต้องรอเทิร์นหน้า)'), L('Use the Hero Power (2 Mana). Finish the quest to change job', 'กดสกิลฮีโร่ (2 มานา) และทำเควสให้ครบเพื่อเปลี่ยนอาชีพ')];
  function done() { try { localStorage.setItem(KEY, '1'); } catch {} if (el) el.remove(); el = null; }
  function draw() { if (!el) return; el.innerHTML = `<b>${step + 1}/3</b><span>${TEXT()[step]}</span><button type="button" aria-label="${L('Close hints', 'ปิดคำแนะนำ')}">&#10005;</button>`; el.querySelector('button').onclick = done; }
  // it steps aside for a card that is being read, for the open hand of a phone and for the opening
  const root = document.getElementById('clsRoot'), aside = () => { if (el && root) el.classList.toggle('aside', !!root.querySelector('#matchIntro') || !!root.querySelector('#preview.on') || (root.classList.contains('compact') && root.classList.contains('hand-open'))); };
  const watch = root && typeof MutationObserver === 'function' ? new MutationObserver(aside) : null; if (watch) { watch.observe(root, { attributes: true, attributeFilter: ['class'], childList: true }); const pv = root.querySelector('#preview'); if (pv) watch.observe(pv, { attributes: true, attributeFilter: ['class'] }); aside(); }
  let shown = '';
  return {
    sync(events) { // after every action of the match
      if (!el) return; const P = g.players[0]; if (g.over) return done();
      if (step === 0 && ((P.played || 0) > base.played || P.board.length)) step = 1;
      if (step === 1 && (events || []).some((e) => e.type === 'attack' && e.from.side === 0)) step = 2;
      if (step === 2 && P.powerUsed) return done();
      el.classList.toggle('off', g.active !== 0 || !!g.pending); const key = step + TEXT()[step]; if (shown !== key) { shown = key; draw(); }
    },
    destroy: () => { if (watch) watch.disconnect(); if (el) el.remove(); el = null; }
  };
}
