// Finds small card swaps that bring a deck to 50 %, by itself. It reads which cards help or hurt, tries many swaps with few matches and the best ones with more.
//   node apps/balance-cli/src/tune.mjs                      every recommended deck outside 46.5-53.5 % (balanced ones first: everybody meets them)
//   node apps/balance-cli/src/tune.mjs archer:aggro,...     only these      --change=file.json  on top of a try.mjs change file      --write  save the lists
// Rules it keeps: 30 cards, legal copies, every card stays in some deck, fast decks stay cheaper than slow ones, the three decks of a class stay different.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CARDS, HEROES, DECKS } from '../../../packages/shared-data/src/index.js';
import { DECK_STYLES, cardLegalFor, copyLimit, validateStarterRecipe } from '../../../packages/shared-data/src/starterDecks.js';
import { lab, REC, CLASSES, swap } from './lab.mjs';
const args = process.argv.slice(2), words = (args.find((a) => !a.startsWith('--')) || '').split(',').filter(Boolean), file = (args.find((a) => a.startsWith('--change=')) || '').slice(9), F = file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}, WRITE = args.includes('--write');
const LOW = 0.465, HIGH = 0.535, D = JSON.parse(JSON.stringify(REC)), cost = (id) => CARDS[id].cost, avg = (d) => Object.entries(d).reduce((s, [id, n]) => s + cost(id) * n, 0) / 30, far = (a, b) => Object.entries(a).reduce((s, [id, n]) => s + Math.max(0, n - (b[id] || 0)), 0);
const elsewhere = (id, k, s) => CLASSES.some((x) => DECK_STYLES.some((y) => (x !== k || y !== s) && D[x][y][id]));
function fine(k, s, deck) {
  if (validateStarterRecipe(k, deck, CARDS).length) return false; for (const id of Object.keys(D[k][s])) if (!deck[id] && !elsewhere(id, k, s)) return false;
  const r = { ...D[k], [s]: deck }, was = avg(REC[k][s]); return avg(r.aggro) < avg(r.control) - 0.3 && far(r.aggro, r.balanced) >= 8 && far(r.control, r.balanced) >= 8 && far(r.aggro, r.control) >= 12 && Math.abs(avg(deck) - was) < 0.45;
}
const say = (m) => Object.entries(m).map(([id, n]) => `${n > 0 ? '+' : ''}${n} ${id}`).join('  ');
async function tune(k, s) {
  let bench = lab({ ...F, balanced: Object.fromEntries(CLASSES.map((x) => [x, diff(REC[x].balanced, D[x].balanced)])) }), [now] = await bench.duel([{ name: 'now', k, deck: D[k][s] }], 24), done = {};
  for (let round = 0; round < 5 && (now.p < LOW || now.p > HIGH); round++) {
    const weak = now.p < 0.5, deck = D[k][s], known = Object.entries(now.help).sort((a, b) => (weak ? a[1] - b[1] : b[1] - a[1])).map(([id]) => id).filter((id) => CARDS[id].type !== 'quest'), out = known.slice(0, 7);
    const pool = Object.values(CARDS).filter((c) => cardLegalFor(k, c.id, CARDS) && !c.mvpDrop && c.type !== 'hero' && (deck[c.id] || 0) < copyLimit(c) && !done[c.id] && (c.cardClass === k || DECK_STYLES.some((y) => D[k][y][c.id]) || c.id.startsWith('neu_'))).map((c) => c.id);
    const tests = []; for (let q = 0; q < 400 && tests.length < 22; q++) { const a = out[q % out.length], near = pool.filter((b) => b !== a && Math.abs(cost(b) - cost(a)) <= 2), b = near[(q * 7 + round * 3 + Math.floor(q / out.length)) % Math.max(1, near.length)]; if (!b) continue; const m = { [a]: -1, [b]: 1 }, next = swap(deck, m); if (tests.some((t) => t.name === say(m)) || !fine(k, s, next)) continue; tests.push({ name: say(m), m, k, deck: next }); }
    if (!tests.length) break; const goal = (p) => -Math.abs(p - 0.5);
    let r = await bench.duel(tests, 6); const top = tests.map((t, i) => ({ t, p: r[i].p })).sort((a, b) => (weak ? b.p - a.p : a.p - b.p)).slice(0, 6);
    // single swaps that seem to work, together: the gap is usually wider than one card
    const sets = []; for (let n = 1; n <= 4; n++) { let m = {}, used = 0; for (const x of top) { if (used === n) break; const j = { ...m }; for (const [id, v] of Object.entries(x.t.m)) j[id] = (j[id] || 0) + v; const next = swap(deck, j); if (Object.values(j).some((v) => Math.abs(v) > 2) || !fine(k, s, next)) continue; m = j; used++; } if (used === n) sets.push({ name: say(m), m, k, deck: swap(deck, m) }); }
    if (!sets.length) sets.push(top[0].t); r = await bench.duel(sets, 24); const best = sets.map((t, i) => ({ t, r: r[i] })).sort((a, b) => goal(b.r.p) - goal(a.r.p))[0];
    if (goal(best.r.p) <= goal(now.p)) { for (const x of top.slice(0, 2)) for (const [id, v] of Object.entries(x.t.m)) if (v > 0) done[id] = 1; continue; }
    D[k][s] = best.t.deck; [now] = await bench.duel([{ name: 'now', k, deck: D[k][s] }], 40);
  }
  bench.close(); return now;
}
const diff = (a, b) => { const o = {}; for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) { const n = (b[id] || 0) - (a[id] || 0); if (n) o[id] = n; } return o; };
for (const k of CLASSES) D[k].balanced = swap(D[k].balanced, (F.balanced || {})[k]);
const t0 = Date.now(), list = (words.length ? words.map((w) => w.split(':')) : ['balanced', 'aggro', 'control'].flatMap((s) => CLASSES.map((k) => [k, s])));
const src = (n) => readFileSync(fileURLToPath(new URL(`../../../packages/shared-data/src/${n}`, import.meta.url)), 'utf8'), HERO0 = src('heroes.json'), DECK0 = src('decks.json');
function save() { // after every deck: a run that is stopped keeps what it has found
  const path = (n) => fileURLToPath(new URL(`../../../packages/shared-data/src/${n}`, import.meta.url)), sort = (d) => Object.fromEntries(Object.entries(d).sort((a, b) => cost(a[0]) - cost(b[0])));
  const hero = JSON.parse(HERO0); for (const k of CLASSES) if (Object.keys(diff(HEROES[k].deck, D[k].balanced)).length) hero.HEROES[k].deck = D[k].balanced; writeFileSync(path('heroes.json'), JSON.stringify(hero, null, 2) + '\n');
  const py = (d) => `{${Object.entries(d).map(([a, b]) => `"${a}": ${b}`).join(', ')}}`; let raw = DECK0; for (const k of CLASSES) for (const s of ['aggro', 'control']) { const a = `"${s}": ${py(DECKS[k][s])}`, i = raw.indexOf(a, raw.indexOf(`"${k}"`)); if (i < 0) throw new Error(`${k} ${s} not found`); raw = raw.slice(0, i) + `"${s}": ${py(sort(D[k][s]))}` + raw.slice(i + a.length); } JSON.parse(raw); writeFileSync(path('decks.json'), raw);
}
for (const [k, s] of list) { const r = await tune(k, s), m = diff(REC[k][s], D[k][s]); console.log(`${`${k} ${s}`.padEnd(24)} ${(r.p * 100).toFixed(1).padStart(5)}% ±${(r.err * 100).toFixed(1)}  ${Object.keys(m).length ? say(m) : 'as it was'}   (${((Date.now() - t0) / 1000).toFixed(0)} s)`); if (WRITE) save(); }
if (WRITE) console.log('written');
