// Finds small card swaps that bring a deck to 50 %, by itself. It reads which cards help or hurt, tries many swaps with few matches and the best ones with more.
//   node apps/balance-cli/src/tune.mjs                      every recommended deck outside 46.5-53.5 % (balanced ones first: everybody meets them)
//   node apps/balance-cli/src/tune.mjs archer:aggro,...     only these      --change=file.json  on top of a try.mjs change file      --write  save the lists
//   --tower   the bosses count too: 47-57 % of the climb, and the duels stay inside 46.5-53.5 %
//   --fast    about ten times quicker (a balanced deck always counts the bosses here): it searches with the quick bot of lab.mjs against six fixed foes on the same seeds, and only the three best lists
//             play the full bot against every class (and every boss). It prints the command for a sweep on a computer with more cores.
//   --games=3 three times the matches everywhere: for that computer
// Rules it keeps: 30 cards, legal copies, every card stays in some deck, fast decks stay cheaper than slow ones, the three decks of a class stay different, no more neutral cards than before.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { CORES } from './cores.mjs';
import { fileURLToPath } from 'node:url';
import { CARDS, HEROES, DECKS } from '../../../packages/shared-data/src/index.js';
import { DECK_STYLES, cardLegalFor, copyLimit, validateStarterRecipe } from '../../../packages/shared-data/src/starterDecks.js';
import { lab, REC, CLASSES, flat, swap } from './lab.mjs';
const args = process.argv.slice(2), words = (args.find((a) => !a.startsWith('--')) || '').split(',').filter(Boolean), file = (args.find((a) => a.startsWith('--change=')) || '').slice(9), F = file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}, WRITE = args.includes('--write'), FAST = args.includes('--fast'), GAMES = Math.max(0.5, +(args.find((a) => a.startsWith('--games=')) || '').slice(8) || 1); let TOWER = args.includes('--tower');
const LOW = 0.465, HIGH = 0.535, D = JSON.parse(JSON.stringify(REC)), cost = (id) => CARDS[id].cost, avg = (d) => Object.entries(d).reduce((s, [id, n]) => s + cost(id) * n, 0) / 30, far = (a, b) => Object.entries(a).reduce((s, [id, n]) => s + Math.max(0, n - (b[id] || 0)), 0);
const elsewhere = (id, k, s) => CLASSES.some((x) => DECK_STYLES.some((y) => (x !== k || y !== s) && D[x][y][id]));
const guests = (k, d) => Object.entries(d).reduce((n, [id, c]) => n + (CARDS[id].cardClass === k || CARDS[id].type === 'quest' ? 0 : c), 0);
function fine(k, s, deck) {
  if (validateStarterRecipe(k, deck, CARDS).length) return false; for (const id of Object.keys(D[k][s])) if (!deck[id] && !elsewhere(id, k, s)) return false;
  if (guests(k, deck) > guests(k, REC[k][s])) return false; // a class stays itself: never more neutral cards than before
  const r = { ...D[k], [s]: deck }, was = avg(REC[k][s]); return avg(r.aggro) < avg(r.control) - 0.3 && far(r.aggro, r.balanced) >= 8 && far(r.control, r.balanced) >= 8 && far(r.aggro, r.control) >= 12 && Math.abs(avg(deck) - was) < 0.45;
}
const say = (m) => Object.entries(m).map(([id, n]) => `${n > 0 ? '+' : ''}${n} ${id}`).join('  ');
async function tune(k, s) {
  const bench = lab({ ...F, balanced: Object.fromEntries(CLASSES.map((x) => [x, diff(REC[x].balanced, D[x].balanced)])) }), done = {};
  // with --tower a deck has two win rates: p in duels, q against the bosses; the one that is further off decides which cards leave
  const off = (r) => (TOWER ? Math.max(0, Math.abs(r.p - 0.5) - 0.03) * 2 + Math.max(0, Math.abs(r.q - 0.52) - 0.03) : Math.abs(r.p - 0.5)), measure = async (tests, n) => { const a = await bench.duel(tests, n); if (!TOWER) return a; const b = await bench.climb(tests, Math.max(2, Math.round(n / 2))); return a.map((r, i) => ({ ...r, q: b[i].p, help: Math.abs(b[i].p - 0.52) > Math.abs(r.p - 0.5) ? b[i].help : r.help })); };
  const far = (r) => (TOWER ? off(r) > 0.02 : r.p < LOW || r.p > HIGH); let [now] = await measure([{ name: 'now', k, deck: D[k][s] }], 24); const was = now;
  for (let round = 0; round < 6 && far(now); round++) {
    const weak = TOWER && Math.abs(now.q - 0.52) > Math.abs(now.p - 0.5) ? now.q < 0.52 : now.p < 0.5, deck = D[k][s], known = Object.entries(now.help).sort((a, b) => (weak ? a[1] - b[1] : b[1] - a[1])).map(([id]) => id).filter((id) => CARDS[id].type !== 'quest'), out = known.slice(0, 7);
    const pool = Object.values(CARDS).filter((c) => cardLegalFor(k, c.id, CARDS) && !c.mvpDrop && c.type !== 'hero' && (deck[c.id] || 0) < copyLimit(c) && !done[c.id] && (c.cardClass === k || DECK_STYLES.some((y) => D[k][y][c.id]) || c.id.startsWith('neu_'))).map((c) => c.id);
    const tests = []; for (let q = 0; q < 400 && tests.length < 22; q++) { const a = out[q % out.length], near = pool.filter((b) => b !== a && Math.abs(cost(b) - cost(a)) <= 2), b = near[(q * 7 + round * 3 + Math.floor(q / out.length)) % Math.max(1, near.length)]; if (!b) continue; const m = { [a]: -1, [b]: 1 }, next = swap(deck, m); if (tests.some((t) => t.name === say(m)) || !fine(k, s, next)) continue; tests.push({ name: say(m), m, k, deck: next }); }
    if (!tests.length) break; const goal = (r) => -off(r);
    let r = await measure(tests, 6); const top = tests.map((t, i) => ({ t, p: r[i].p, g: goal(r[i]) })).sort((a, b) => (TOWER ? b.g - a.g : weak ? b.p - a.p : a.p - b.p)).slice(0, 6);
    // single swaps that seem to work, together: the gap is usually wider than one card
    const sets = []; for (let n = 1; n <= 4; n++) { let m = {}, used = 0; for (const x of top) { if (used === n) break; const j = { ...m }; for (const [id, v] of Object.entries(x.t.m)) j[id] = (j[id] || 0) + v; const next = swap(deck, j); if (Object.values(j).some((v) => Math.abs(v) > 2) || !fine(k, s, next)) continue; m = j; used++; } if (used === n) sets.push({ name: say(m), m, k, deck: swap(deck, m) }); }
    if (!sets.length) sets.push(top[0].t); r = await measure(sets, 24); const best = sets.map((t, i) => ({ t, r: r[i] })).sort((a, b) => goal(b.r) - goal(a.r))[0];
    if (goal(best.r) <= goal(now)) { for (const x of top.slice(0, 2)) for (const [id, v] of Object.entries(x.t.m)) if (v > 0) done[id] = 1; continue; }
    D[k][s] = best.t.deck; [now] = await measure([{ name: 'now', k, deck: D[k][s] }], 40);
  }
  bench.close(); return Object.assign(now, { was });
}
// ---------- --fast ----------
// The foes stand for the rest: a fast, a middle and a slow deck, and the three bosses (30, 40 and 50 Health) whose average follows that of all 23 best (r 0.90).
// The quick bot plays worse than the real one, so only the change against the same matches with the old list counts: old full rate + 0.7 x quick change.
// Checked on 24 random lists of Gojo and Ninja, quick change against full rate: r 0.5-0.65 in duels, 0.66-0.86 against bosses. Good enough to choose what to try, not to decide.
const ANCHORS = { aggro: ['thief', 'ninja'], balanced: ['curseking', 'swordsman'], control: ['acolyte', 'archer'] }, ANCHOR_BOSSES = [['boss_white_lady'], ['boss_samurai'], ['boss_baphomet']];
const count = (l) => l.reduce((o, id) => ((o[id] = (o[id] || 0) + 1), o), {}), put = (l, m) => { const o = [...l], add = Object.entries(m).flatMap(([id, n]) => Array(Math.max(0, n)).fill(id)); for (const [id, n] of Object.entries(m)) for (let i = 0; i > n; i--) o[o.lastIndexOf(id)] = add.shift(); return o; };
async function tuneFast(k, s) {
  const bench = lab({ ...F, balanced: Object.fromEntries(CLASSES.map((x) => [x, diff(REC[x].balanced, D[x].balanced)])) }), foes = Object.entries(ANCHORS).map(([style, l]) => [l.find((x) => x !== k), style]), G = (n) => Math.max(1, Math.round(n * GAMES));
  const off = (r) => Math.max(0, Math.abs(r.p - 0.5) - 0.025) * (TOWER ? 1.5 : 1) + (TOWER ? Math.max(0, Math.abs(r.q - 0.52) - 0.03) : 0), join = (a, b) => ({ ...a, w: a.w + b.w, l: a.l + b.l, p: (a.w + b.w) / Math.max(1, a.n + b.n), n: a.n + b.n });
  const full = async (tests, n, from = 0) => { const a = await bench.duel(tests, n, from), b = TOWER ? await bench.climb(tests, Math.ceil(n / 2), Math.ceil(from / 2)) : a; return a.map((x, i) => ({ duel: x, boss: b[i], p: x.p, q: b[i].p })); }, more = (a, b) => { const duel = join(a.duel, b.duel), boss = join(a.boss, b.boss); return { duel, boss, p: duel.p, q: boss.p }; };
  const look = async (tests, n) => { const a = await bench.quick(tests, foes, n), b = TOWER ? await bench.quick(tests, ANCHOR_BOSSES, n) : a; return a.map((x, i) => ({ p: x.p, q: b[i].p, hp: x.help, hq: b[i].help })); };
  const first = { name: 'now', m: {}, k, list: flat(D[k][s]), deck: D[k][s] }; let base = first, [real] = await full([first], G(8)); if (off(real) < 0.05) real = more(real, (await full([first], G(24), G(8)))[0]); const was = real; let best = { t: first, r: real };
  for (let pass = 0; pass < 3 && off(best.r) > 0.015; pass++) {
    base = best.t; real = best.r; const weak = TOWER && Math.abs(real.q - 0.52) > Math.abs(real.p - 0.5) ? real.q < 0.52 : real.p < 0.5, tried = new Map(); let cur = base, [zero] = await look([base], G(24)), help = zero, tick = pass * 31;
    const guess = (x) => ({ p: real.p + 0.7 * (x.p - zero.p), q: real.q + 0.7 * (x.q - zero.q) }); let score = off(real);
    for (let round = 0; round < 4 && score > 0.005; round++) {
      const h = TOWER && Math.abs(real.q - 0.52) > Math.abs(real.p - 0.5) ? help.hq : help.hp, out = Object.keys(cur.deck).filter((id) => CARDS[id].type !== 'quest').sort((a, b) => ((h[a] || 0) - (h[b] || 0)) * (weak ? 1 : -1)).slice(0, 10);
      const pool = Object.values(CARDS).filter((c) => cardLegalFor(k, c.id, CARDS) && !c.mvpDrop && c.type !== 'hero' && c.type !== 'quest' && (cur.deck[c.id] || 0) < copyLimit(c) && (c.cardClass === k || c.id.startsWith('neu_') || DECK_STYLES.some((y) => D[k][y][c.id]))).map((c) => c.id), tests = [];
      for (let q = 0; q < 400 && tests.length < 22; q++) { const a = out[q % out.length], near = pool.filter((b) => b !== a && Math.abs(cost(b) - cost(a)) <= 2), b = near[(q * 7 + ++tick) % Math.max(1, near.length)]; if (!b) continue; const m = { [a]: -1, [b]: 1 }, list = put(cur.list, m), deck = count(list); if (!fine(k, s, deck) || tests.some((t) => t.name === say(m))) continue; tests.push({ name: say(m), m, k, list, deck }); }
      if (!tests.length) break; const r = await look(tests, G(8)), top = tests.map((t, i) => ({ t, v: off(guess(r[i])) + (weak ? -1 : 1) * 0.1 * (r[i].p + r[i].q) })).sort((a, b) => a.v - b.v).slice(0, 7), sets = [];
      for (let n = 1; n <= 5; n++) { let list = cur.list, used = 0; for (const { t } of top) { if (used === n) break; const [a] = Object.keys(t.m).filter((id) => t.m[id] < 0); if (!list.includes(a)) continue; const l = put(list, t.m), d = count(l); if (!fine(k, s, d) || Object.entries(d).some(([id, c]) => c > copyLimit(CARDS[id]))) continue; list = l; used++; } if (used === n) sets.push({ name: `${n}`, k, list, deck: count(list) }); }
      const x = await look(sets, G(24)), g = sets.map((t, i) => ({ t, e: guess(x[i]), h: x[i] })).map((y) => ({ ...y, v: off(y.e) })).sort((a, b) => a.v - b.v); for (const y of g) tried.set(JSON.stringify(Object.entries(y.t.deck).sort()), y); if (g[0] && g[0].v < score) { cur = g[0].t; score = g[0].v; help = g[0].h; } else if (round) break;
    }
    const three = [...tried.values()].sort((a, b) => a.v - b.v).slice(0, 3).map((y) => y.t); if (!three.length) break; const r = await full(three, G(8)), win = r.map((x, i) => ({ t: three[i], r: x })).sort((a, b) => off(a.r) - off(b.r))[0]; if (off(win.r) >= off(best.r) + 0.03) continue; win.r = more(win.r, (await full([win.t], G(24), G(8)))[0]); if (off(win.r) < off(best.r)) best = win;
  }
  bench.close(); D[k][s] = Object.fromEntries(Object.entries(best.t.deck)); return { p: best.r.p, q: best.r.q, err: 1.96 * Math.sqrt((best.r.p * (1 - best.r.p)) / best.r.duel.n), was };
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
if (FAST) console.log(`${CORES.length} cores here. The whole run on your own computer (Node 20 or newer, nothing to install):  node apps/balance-cli/src/balance.mjs --games=3\nonly these decks:  node apps/balance-cli/src/tune.mjs ${words.join(',')}${words.length ? ' ' : ''}--fast${TOWER ? ' --tower' : ''} --games=3 --write\n`);
const ASKED = TOWER;
for (const [k, s] of list) { TOWER = ASKED || (FAST && s === 'balanced'); // the balanced deck is the one that climbs the tower: tuned for duels alone it runs away there (Swordsman went from 53 to 66 %)
  const r = await (FAST ? tuneFast : tune)(k, s), m = diff(REC[k][s], D[k][s]); console.log(`${`${k} ${s}`.padEnd(24)} ${(r.p * 100).toFixed(1).padStart(5)}% ±${(r.err * 100).toFixed(1)}${TOWER ? `  bosses ${(r.was.q * 100).toFixed(1)} -> ${(r.q * 100).toFixed(1)}%  (duels were ${(r.was.p * 100).toFixed(1)})` : ''}  ${Object.keys(m).length ? say(m) : 'as it was'}   (${((Date.now() - t0) / 1000).toFixed(0)} s)`); if (WRITE) save(); }
if (WRITE) console.log('written');
