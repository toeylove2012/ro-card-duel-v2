// Is the bot of the working copy better than an older one? Same deck on both sides, both going first equally often.
//   node apps/balance-cli/src/botduel.mjs [git ref = HEAD] [n = 70]     n = 70: 1,960 matches, about a minute, +-2.2
// Above 50 % by more than the margin: keep the change. A change that only looks right in the code can make the bot worse: measure it.
import { fork, execSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { CARDS, HEROES, DECKS, QUESTS, KAFRA_POOLS } from '../../../packages/shared-data/src/index.js';
import { STARTER_CLASSES as C, buildRecommended } from '../../../packages/shared-data/src/starterDecks.js';
import * as NEW from '../../../packages/game-engine/src/index.js';

const list = (r) => Object.entries(r).flatMap(([id, n]) => Array(n).fill(id)), REC = buildRecommended(HEROES, DECKS);
if (process.send) {
  const [, , dir, N, part] = process.argv, OLD = await import(`${dir}/packages/game-engine/src/index.js`), r = { w: 0, l: 0, tn: 0, cn: 0, to: 0, co: 0, stalls: 0 };
  C.forEach((k, ci) => { for (const s of ['balanced', 'control']) for (let i = 0; i < +N; i++) {
    if ((i + ci) % 2 !== +part) continue; const me = (i >> 1) % 2, d = list(REC[k][s]);
    const g = NEW.createGame({ cards: CARDS, heroes: HEROES, quests: QUESTS, kafra: KAFRA_POOLS, hero0: k, hero1: k, deck0: d, deck1: d, seed: 5000 + i * 7919 + ci * 131 + (s === 'control' ? 17 : 0), aiDiff: 'normal' }); g.ai0 = true;
    for (let t = 0; t < 120 && !g.over; t++) { const a = g.active, mine = a === me, t0 = performance.now(); (mine ? NEW : OLD).smartTurn(g, a); const ms = performance.now() - t0; if (mine) { r.tn += ms; r.cn++; } else { r.to += ms; r.co++; } g.events.length = 0; g.log.length = 0; if (!g.over && g.active === a) { r.stalls++; break; } }
    if (g.over && g.winner >= 0) g.winner === me ? r.w++ : r.l++;
  } });
  process.send(r, () => process.exit(0));
} else {
  const ref = process.argv[2] || 'HEAD', N = process.argv[3] || '70', dir = mkdtempSync(`${tmpdir()}/oldbot-`), root = fileURLToPath(new URL('../../..', import.meta.url));
  try {
    execSync(`git archive ${JSON.stringify(ref)} package.json packages | tar -x -C ${dir}`, { cwd: root });
    const rs = await Promise.all(['0', '1'].map((p) => new Promise((ok) => fork(fileURLToPath(import.meta.url), [dir, N, p]).on('message', ok)))), s = (f) => rs.reduce((a, r) => a + r[f], 0), n = s('w') + s('l'), p = s('w') / n;
    console.log(`this bot beats ${ref}: ${(p * 100).toFixed(1)} % ±${(196 * Math.sqrt(p * (1 - p) / n)).toFixed(1)} (${n} matches)  ${(s('tn') / s('cn')).toFixed(1)} ms a turn, was ${(s('to') / s('co')).toFixed(1)}${s('stalls') ? `  !! ${s('stalls')} STALLS` : ''}`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
