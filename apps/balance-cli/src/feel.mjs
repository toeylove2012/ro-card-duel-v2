// Two quick looks that a win rate does not give.
//   node apps/balance-cli/src/feel.mjs stats [class]   the vanilla test: minions whose Attack + Health is above 2 x Mana + 1, less 1 for each ability they carry
//   node apps/balance-cli/src/feel.mjs burst [games]   which decks end a match from the hand: the last turn dealt 10 or more beyond what already stood on the board
// Both only point at cards to look at. A number here is no reason for a change without a win rate (decks.mjs, try.mjs) next to it.
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CARDS, HEROES, DECKS, QUESTS, KAFRA_POOLS } from '../../../packages/shared-data/src/index.js';
import { STARTER_CLASSES, DECK_STYLES, buildRecommended } from '../../../packages/shared-data/src/starterDecks.js';
import * as E from '../../../packages/game-engine/src/index.js';
const [, , mode = 'stats', arg] = process.argv, REC = buildRecommended(HEROES, DECKS), flat = (r) => Object.entries(r).flatMap(([id, n]) => Array(n).fill(id));
const DRAWBACK = /Your Hero loses|Take \d|Discard|damage to your Hero|Overload|can't attack/i;
if (mode === 'stats') {
  const rows = Object.values(CARDS).filter((c) => c.type === 'minion' && !c.token && !c.mvpDrop && c.cost > 0 && (!arg || c.cardClass === arg)).map((c) => { const parts = (c.text || '').replace(/<[^>]+>/g, '').split(/(?<=\.)\s+/).filter(Boolean), good = parts.filter((t) => !DRAWBACK.test(t)).length; return { c, over: c.atk + c.hp - (2 * c.cost + 1) + good, good }; }).filter((r) => r.over >= 3).sort((a, b) => b.over - a.over);
  for (const { c, over } of rows) console.log(`+${over}  ${c.id.padEnd(22)} ${c.cost} Mana ${c.atk}/${c.hp}  ${(c.text || '').replace(/<[^>]+>/g, '')}`); console.log(`${rows.length} minions are 3 or more above the vanilla line`);
} else if (process.send) {
  process.on('message', ({ k, s, n }) => {
    let games = 0, burst = 0, sum = 0; const how = {};
    for (const o of STARTER_CLASSES) if (o !== k) for (let i = 0; i < n; i++) {
      const f = i % 2, me = f, d = [flat(REC[k][s]), flat(REC[o].balanced)], g = E.createGame({ cards: CARDS, heroes: HEROES, quests: QUESTS, kafra: KAFRA_POOLS, hero0: f ? o : k, hero1: f ? k : o, deck0: d[f], deck1: d[1 - f], seed: 5000 + i * 7919 + STARTER_CLASSES.indexOf(o) * 131, aiDiff: 'normal' }); g.ai0 = true;
      for (let t = 0; t < 120 && !g.over; t++) { const a = g.active, p = g.players[a], e = g.players[1 - a], life = e.hp + e.armor, ready = p.board.reduce((x, m) => x + (m.isLocation ? 0 : m.atk), 0) + (p.weapon ? p.weapon.atk : 0), was = p.hand.map((c) => c.id); E.smartTurn(g, a); g.events.length = 0; g.log.length = 0;
        if (g.over) { if (g.winner === me && a === me) { games++; const x = life - ready; sum += Math.max(0, x); if (x >= 10) { burst++; const left = p.hand.map((c) => c.id); for (const id of was) { const j = left.indexOf(id); if (j >= 0) left.splice(j, 1); else how[id] = (how[id] || 0) + 1; } } } break; } if (g.active === a) break; }
    }
    process.send({ k, s, games, burst, avg: sum / Math.max(1, games), how: Object.entries(how).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id, x]) => `${id} ${x}`).join(', ') });
  });
} else {
  const jobs = STARTER_CLASSES.flatMap((k) => DECK_STYLES.map((s) => ({ k, s, n: +arg || 6 }))), out = [];
  await Promise.all([0, 1].map(() => new Promise((ok) => { const c = fork(fileURLToPath(import.meta.url), process.argv.slice(2)), next = () => { const j = jobs.shift(); if (j) c.send(j); else { c.kill(); ok(); } }; c.on('message', (r) => { out.push(r); next(); }); next(); })));
  for (const r of out.sort((a, b) => b.burst / b.games - a.burst / a.games).slice(0, 15)) console.log(`${((r.burst / Math.max(1, r.games)) * 100).toFixed(0).padStart(3)} % of ${String(r.games).padStart(3)} wins  ${`${r.k} ${r.s}`.padEnd(24)} from the hand on the last turn: ${r.avg.toFixed(1)} on average  ${r.how}`);
}
