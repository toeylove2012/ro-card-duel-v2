// Brings the bosses of the Endless Tower to about 50 % against the balanced decks, by card swaps only (their Health is never touched).
//   node apps/balance-cli/src/tune-bosses.mjs [boss_a,boss_b] [--write]       every boss outside 46-54 %; a swap changes both copies of a card
// A boss keeps its colours: new cards are neutral or of a class it already uses, and cost about the same as the one that leaves.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CARDS, HEROES, MVP_BOSSES } from '../../../packages/shared-data/src/index.js';
import { lab, swap } from './lab.mjs';
const args = process.argv.slice(2), only = (args.find((a) => !a.startsWith('--')) || '').split(',').filter(Boolean), WRITE = args.includes('--write'), LOW = 0.46, HIGH = 0.54, cost = (id) => CARDS[id].cost, bench = lab(), t0 = Date.now();
const FILE = fileURLToPath(new URL('../../../packages/shared-data/src/heroes.json', import.meta.url)), pct = (r) => `${(r.p * 100).toFixed(1).padStart(5)}% ±${(r.err * 100).toFixed(1)}`, goal = (p) => -Math.abs(p - 0.5), avg = (d) => Object.keys(d).reduce((s, id) => s + cost(id), 0) / Object.keys(d).length;
for (const b of only.length ? only : MVP_BOSSES) {
  let deck = { ...HEROES[b].deck }, [now] = await bench.boss([{ b, deck }], 40); const was = now.p, home = avg(deck), used = new Set(Object.keys(deck)), kin = new Set(Object.keys(deck).map((id) => CARDS[id].cardClass || 'neutral')), log = []; let turn = 0;
  for (let round = 0; round < 6 && (now.p < LOW || now.p > HIGH); round++) {
    const weak = now.p < 0.5, out = Object.entries(now.help).sort((x, y) => (weak ? x[1] - y[1] : y[1] - x[1])).map(([id]) => id).slice(0, 7);
    const pool = Object.values(CARDS).filter((c) => !used.has(c.id) && !c.token && !c.forge && !c.mvpDrop && !c.weaponLv && ['minion', 'spell'].includes(c.type) && c.rarity !== 'legend' && !/^mvp_/.test(c.id) && (c.id.startsWith('neu_') || kin.has(c.cardClass))).map((c) => c.id);
    const tests = []; for (let q = 0; q < 300 && tests.length < 18; q++) { const a = out[q % out.length], near = pool.filter((id) => Math.abs(cost(id) - cost(a)) <= 1), x = near[(q * 7 + turn++) % Math.max(1, near.length)]; if (!x || tests.some((t) => t.a === a && t.x === x)) continue; const d = swap(deck, { [a]: -2, [x]: 2 }); if (Math.abs(avg(d) - home) < 0.5) tests.push({ name: `${a} -> ${x}`, a, x, b, deck: d }); }
    if (!tests.length) break; const r = await bench.boss(tests, 6), top = tests.map((t, i) => ({ t, p: r[i].p })).sort((x, y) => (weak ? y.p - x.p : x.p - y.p));
    const sets = []; for (let n = 1; n <= 4; n++) { const m = {}, names = []; for (const { t } of top) { if (names.length === n) break; if (m[t.a] || m[t.x]) continue; m[t.a] = -2; m[t.x] = 2; names.push(t.name); } sets.push({ name: names.join(', '), b, deck: swap(deck, m), m }); }
    const s = await bench.boss(sets, 24, 100), best = sets.map((t, i) => ({ t, p: s[i].p })).sort((x, y) => goal(y.p) - goal(x.p))[0]; if (goal(best.p) <= goal(now.p)) continue;
    deck = best.t.deck; for (const id of Object.keys(best.t.m)) used.add(id); log.push(best.t.name); [now] = await bench.boss([{ b, deck }], 40);
  }
  console.log(`${b.padEnd(18)} ${(was * 100).toFixed(1).padStart(5)}% -> ${pct(now)}  ${log.join(', ') || 'as it was'}   (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  if (WRITE && log.length) { const h = JSON.parse(readFileSync(FILE, 'utf8')); h.HEROES[b].deck = Object.fromEntries(Object.entries(deck).sort((x, y) => cost(x[0]) - cost(y[0]))); writeFileSync(FILE, JSON.stringify(h, null, 2) + '\n'); }
}
bench.close();
