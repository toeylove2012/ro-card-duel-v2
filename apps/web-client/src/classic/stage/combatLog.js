// Combat log: newest line at the bottom, line types (turn / system / quest), you / foe and card names highlighted.
import { isTH, trMsg } from '../i18n.js';
import { U } from './common.js';

// X: the stage context (see classic/stage.js); X.V holds the view state every part shares (scale, speed, compact mode, last render...)
export function mountCombatLog(X) {
  const { E, cards, $ } = X;

  let logN = 0, logLang = '';
  const LANGNOW = () => (isTH() ? 'th' : 'en');
  // Combat log: newest at the bottom, line types (turn/sys/quest), you/foe and card-name highlights.
  const LOG_TURN = /^(Your turn · Turn \d+|.+'s turn)$/;
  const LOG_QUEST = /^(JOB CHANGE!|NEW QUEST:|Quest |QUEST )/;
  const LOG_SYS = /^(The duel begins!|Overlord BOSS ENCOUNTER!|The board is full\.|\(effect |⚠|TRAP ACTIVATED!|Refine (SUCCESS|FAILED)!)|is out of cards!|hand is full —|arms a Secret Trap!|mulligans \d+ card/;
  const reEsc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let logRx = null, logRxKey = '';
  function logMatcher(g) {
    const p0 = g.players[0].name, p1 = g.players[1].name;
    const pw0 = E.heroPower(g, 0)?.name || '', pw1 = E.heroPower(g, 1)?.name || '';
    const key = [p0, p1, pw0, pw1].join('|');
    if (logRx && logRxKey === key) return logRx;
    const cls = new Map(), ids = new Map();
    for (const id in cards) { const n = cards[id] && cards[id].name; if (n && n.length > 2 && (!ids.has(n) || /tok_/.test(ids.get(n)))) { cls.set(n, 'log-card'); ids.set(n, id); } }
    for (const n of [pw0, pw1]) if (n && !cls.has(n)) cls.set(n, 'log-pw'); // Hero Powers have no card to show
    if (p1) cls.set(p1, 'foe');
    if (p0) cls.set(p0, 'you');
    const names = [...cls.keys()].sort((a, b) => b.length - a.length);
    logRxKey = key;
    logRx = { rx: new RegExp(`(^|[^A-Za-z0-9_])(${names.map(reEsc).join('|')})(?![A-Za-z0-9_])`, 'g'), cls, ids }; // whole names only (no lookbehind: Safari before 16.4 cannot read it)
    return logRx;
  }
  function logLine(g, raw) {
    const text = String(raw).replace(/<[^>]+>/g, '');
    const hits = /^↳ | attacks | strikes /.test(text), type = /^↳/.test(text) ? 'log-sub' : LOG_TURN.test(text) ? (/^Your/.test(text) ? 'turn' : 'turn foe-turn') : LOG_QUEST.test(text) ? 'quest' : LOG_SYS.test(text) ? 'sys' : '';
    const m = logMatcher(g);
    const body = trMsg(text, g.heroes).replace(m.rx, (_, pre, n) => { const c = m.cls.get(n); return `${pre}<span class="${c}"${c === 'log-card' ? ` data-card="${m.ids.get(n)}"` : ''}>${n}</span>`; })
      .replace(/([ (])([-+]\d+)(?=[,).!]| \[|$)/g, (m, a, n) => (hits ? `${a}<b class="${n[0] === '-' ? 'dm' : 'hl'}">${n}</b>` : m)); // -3 red, +3 green
    return `<li${type ? ` class="${type}"` : ''}>${body}</li>`;
  }
  function setLogToggleLabel() {
    const open = !$('#logPanel').classList.contains('collapsed');
    const name = U('Combat Log', 'บันทึกการต่อสู้'), b = $('#logToggle'); b.querySelector('span').textContent = name; b.title = name; b.setAttribute('aria-label', name); $('#logHead').textContent = name;
    $('#logToggle').setAttribute('aria-expanded', String(open));
  }
  function renderLog(g) {
    if ($('#logPanel').classList.contains('collapsed')) return; // nobody sees it (always so on a phone): written when it is opened
    const ol = $('#log'); const lines = g.log;
    const langChanged = logLang !== LANGNOW();
    const seq = g.logSeq || lines.length; // the log is capped, so its length stops changing in a long match
    if (logN === seq && ol.children.length && !langChanged) return;
    if (langChanged) setLogToggleLabel();
    // stick to the bottom unless the reader scrolled up on purpose
    const stick = ol.scrollHeight - ol.scrollTop - ol.clientHeight < 24 || !ol.children.length;
    logLang = LANGNOW(); logN = seq;
    ol.innerHTML = lines.slice(-80).map((l) => logLine(g, l)).join('');
    if (stick) ol.scrollTop = ol.scrollHeight;
  }

  return { setLogToggleLabel, renderLog };
}
