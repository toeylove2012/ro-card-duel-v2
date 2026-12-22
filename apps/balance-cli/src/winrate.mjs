// Win rates by deck. Every match is played by the look-ahead AI (the AUTO brain) for the player's side.
//   node apps/balance-cli/src/winrate.mjs starters [games per pair]   every starter deck against every other, both going first equally often
//   node apps/balance-cli/src/winrate.mjs bosses [games per pair]     every starter deck against every Endless Tower boss (the boss uses its own AI, as in the game)
// Options: --only=boss_a,boss_b   --json
import { fork } from 'node:child_process';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { CARDS, HEROES, MVP_BOSSES } from '../../../packages/shared-data/src/index.js';
import { STARTER_CLASSES } from '../../../packages/shared-data/src/starterDecks.js';
import { createRequire } from 'node:module';
import * as E from '../../../packages/game-engine/src/index.js';

const Q = createRequire(import.meta.url)('../../../packages/shared-data/src/quests.json');
export function playMatch(h0, h1, seed, bothSmart) {
  const g = E.createGame({ cards: CARDS, heroes: HEROES, quests: Q.QUESTS, kafra: Q.KAFRA_POOLS, hero0: h0, hero1: h1, seed, aiDiff: HEROES[h1].boss ? 'mvp' : 'normal' });
  g.ai0 = true;
  for (let t = 0; t < 120 && !g.over; t++) {
    const s = g.active; if (bothSmart) E.smartTurn(g, s); else E.aiTurn(g, s); g.events.length = 0; g.log && (g.log.length = 0); if (!g.over && g.active === s) break;
  }
  return { w: g.over ? g.winner : -1, turns: g.turn, hp: g.players.map((p) => p.hp) };
}
const [, , mode = 'starters', nArg = '20', ...opts] = process.argv, only = (opts.find((o) => o.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const PAIRS = [];
if (mode === 'starters') STARTER_CLASSES.forEach((a, i) => STARTER_CLASSES.slice(i + 1).forEach((b) => PAIRS.push([a, b])));
else for (const b of MVP_BOSSES) if (!only.length || only.includes(b)) for (const a of STARTER_CLASSES) PAIRS.push([a, b]);
const N = +nArg;
if (process.send) {
  process.on('message', (k) => {
    if (k === null) process.exit(0);
    const [a, b] = PAIRS[k]; let wa = 0, wb = 0, turns = 0;
    for (let i = 0; i < N; i++) { const flip = mode === 'starters' && i % 2, r = playMatch(flip ? b : a, flip ? a : b, 1000 + i * 7919 + k * 31, mode === 'starters'); if (r.w === (flip ? 1 : 0)) wa++; else if (r.w >= 0) wb++; turns += r.turns; }
    process.send({ k, wa, wb, turns });
  });
} else {
  const res = {}, add = (id, w, l) => { const r = (res[id] ||= { w: 0, l: 0 }); r.w += w; r.l += l; }, grid = {}; let next = 0, done = 0, turns = 0;
  await Promise.all(cpus().map(() => new Promise((ok) => {
    const c = fork(fileURLToPath(import.meta.url), process.argv.slice(2)), give = () => { if (next < PAIRS.length) c.send(next++); else { c.send(null); ok(); } };
    c.on('message', (m) => { const [a, b] = PAIRS[m.k]; add(a, m.wa, m.wb); add(b, m.wb, m.wa); (grid[a] ||= {})[b] = m.wa / N; turns += m.turns; done++; give(); }); give();
  })));
  const rows = Object.entries(res).map(([id, r]) => ({ id, rate: r.w / Math.max(1, r.w + r.l), n: r.w + r.l })).sort((a, b) => b.rate - a.rate);
  if (opts.includes('--json')) console.log(JSON.stringify({ rows, grid }));
  else {
    for (const r of rows) console.log(`${r.id.padEnd(18)} ${(r.rate * 100).toFixed(1).padStart(5)}%  (${r.n})${HEROES[r.id].boss ? `  HP ${HEROES[r.id].bossHp} Armor ${HEROES[r.id].bossArmor} ${HEROES[r.id].etFloorLabel}` : ''}`);
    console.log(`average length ${(turns / (PAIRS.length * N)).toFixed(1)} turns`);
  }
}
