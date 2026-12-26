// "What if?" in seconds: write the change into a small JSON file, see the win rates, nothing in the game changes.
//   node apps/balance-cli/src/try.mjs change.json [n=20]
//   { "cards": { "sw_bowling": { "hp": 4 } }, "quests": { "q_hunter": { "goal": 5 } }, "balanced": { "archer": { "ar_warg": -1, "ar_fas": 1 } },
//     "show": ["archer", "swordsman control"], "tests": { "archer aggro a": { "ar_fas": -1, "neu_hornet": 1 } }, "bosses": { "boss_gtb": { "mc_greed": "sw_steel_kn" } }, "tower": true, "help": true, "climb": true }     climb: the shown decks against the bosses
//   a boss: { "heroes": { "boss_maya": { "power": { "effect": { "armor": null } } } }, "tower": ["boss_maya"] }
import { readFileSync } from 'node:fs';
import { lab, REC, swap } from './lab.mjs';
const F = JSON.parse(readFileSync(process.argv[2], 'utf8')), N = +(process.argv[3] || 20), L = lab(F), t0 = Date.now(), base = (k, s) => (s === 'balanced' ? swap(REC[k].balanced, (F.balanced || {})[k]) : REC[k][s]);
const tests = (F.show || []).flatMap((x) => { const [k, s] = x.split(' '); return (s ? [s] : ['balanced', 'aggro', 'control']).map((y) => ({ name: `${k} ${y}`, k, deck: base(k, y) })); }).concat(Object.entries(F.tests || {}).map(([name, m]) => { const [k, s] = name.split(' '); return { name, k, deck: swap(base(k, s), m) }; }));
const line = (h) => Object.entries(h).sort((a, b) => b[1] - a[1]).map(([id, v]) => `${id}${v < 0 ? '' : '+'}${(v * 100).toFixed(0)}`).join(' ');
for (const r of await L.duel(tests, N)) { const size = Object.values(tests.find((t) => t.name === r.name).deck).reduce((a, b) => a + b, 0); console.log(`${r.name.padEnd(28)} ${(r.p * 100).toFixed(1).padStart(5)}% ±${(r.err * 100).toFixed(1)}  ${r.p > 0.55 ? 'strong' : r.p < 0.45 ? 'weak' : 'ok'}${size === 30 ? '' : `  !! ${size} cards`}${F.help ? `\n   drawn / not drawn:  ${line(r.help)}\n   in the opening hand: ${line(r.start)}` : ''}`); }
if (F.climb) for (const r of await L.climb(tests, Math.max(4, Math.round(N / 2)))) console.log(`${r.name.padEnd(28)} ${(r.p * 100).toFixed(1).padStart(5)}% ±${(r.err * 100).toFixed(1)}  against the bosses`);
if (F.tower) { const T = await L.tower(Math.max(4, Math.round(N / 2)), F.tower === true ? undefined : F.tower), side = (f) => Object.entries(T).filter(([k]) => k.startsWith('boss') === f).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k.replace('boss_', '')} ${(v * 100).toFixed(0)}`).join(' | '); console.log(`bosses win:  ${side(true)}\nclasses win: ${side(false)}`); }
console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`); L.close();
