// Win rates of the recommended decks (balanced, aggro and control of every class) without the work exploding as decks are added.
//   node apps/balance-cli/src/decks.mjs            every deck whose result is out of date
//   node apps/balance-cli/src/decks.mjs archer     only one class     --style=aggro   --all: measure again    --list: only show what is known
// How it stays small:
//   1. A deck plays the 14 balanced decks and nobody else: one more deck = 13 more pairs, not one more row AND one more column.
//   2. Every pair is remembered in results.json with a fingerprint of both lists, of what their cards and heroes DO (not of their text or
//      pictures) and of the engine. Only pairs whose fingerprint changed are played again.
//   3. It goes in rounds and stops as soon as the answer is clear (95 % interval all inside or all outside the target), 40 games a pair at most.
import { fork } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { CARDS, HEROES, DECKS, QUESTS, KAFRA_POOLS } from '../../../packages/shared-data/src/index.js';
import { STARTER_CLASSES, DECK_STYLES, buildRecommended } from '../../../packages/shared-data/src/starterDecks.js';
import * as E from '../../../packages/game-engine/src/index.js';

const here = (p) => fileURLToPath(new URL(p, import.meta.url)), FILE = here('../results.json'), ROUNDS = [6, 14, 40], LOW = 0.45, HIGH = 0.55;
const REC = buildRecommended(HEROES, DECKS), list = (r) => Object.entries(r).flatMap(([id, n]) => Array(n).fill(id));
export function playDecks([ka, sa], [kb, sb], i, salt) {
  const flip = i % 2, a = list(REC[ka][sa]), b = list(REC[kb][sb]);
  const g = E.createGame({ cards: CARDS, heroes: HEROES, quests: QUESTS, kafra: KAFRA_POOLS, hero0: flip ? kb : ka, hero1: flip ? ka : kb, deck0: flip ? b : a, deck1: flip ? a : b, seed: 1000 + i * 7919 + salt, aiDiff: 'normal' });
  g.ai0 = true;
  for (let t = 0; t < 120 && !g.over; t++) { const s = g.active; E.smartTurn(g, s); g.events.length = 0; g.log.length = 0; if (!g.over && g.active === s) break; }
  return { w: g.over && g.winner >= 0 ? (g.winner === (flip ? 1 : 0) ? 1 : 0) : null, t: g.turn };
}
if (process.send) {
  process.on('message', (m) => { if (!m) process.exit(0); const r = { w: 0, l: 0, t: 0, n: m.to - m.from }; for (let i = m.from; i < m.to; i++) { const x = playDecks(m.a, m.b, i, m.salt); if (x.w === 1) r.w++; else if (x.w === 0) r.l++; r.t += x.t; } process.send({ id: m.id, ...r }); });
} else {
  const hash = (x) => createHash('sha1').update(typeof x === 'string' ? x : JSON.stringify(x)).digest('hex').slice(0, 12);
  const LOOKS = new Set(['name', 'nameTH', 'text', 'textTH', 'flavor', 'flavorTH', 'art', 'artKey', 'vfx', 'path', 'tags', 'deck', 'className', 'title']), does = (o) => JSON.stringify(o, (k, v) => (LOOKS.has(k) ? undefined : v)), dir = here('../../../packages/game-engine/src/');
  const engine = hash(readdirSync(dir).sort().map((f) => readFileSync(dir + f, 'utf8')).join('') + does(Object.values(CARDS).filter((c) => c.token)));
  const print = ([k, s]) => hash(Object.entries(REC[k][s]).sort().map(([id, n]) => n + does(CARDS[id])).join() + does(HEROES[k]) + Object.values(CARDS).filter((c) => c.cardClass === k && c.type === 'quest').map(does).join());
  const args = process.argv.slice(2), only = args.filter((x) => !x.startsWith('--')), style = (args.find((x) => x.startsWith('--style=')) || '').slice(8), all = args.includes('--all'), show = args.includes('--list');
  const known = existsSync(FILE) && !all ? JSON.parse(readFileSync(FILE, 'utf8')) : {}, prints = {}, fp = (d) => (prints[d.join(':')] ||= print(d));
  const decks = STARTER_CLASSES.filter((k) => !only.length || only.includes(k)).flatMap((k) => DECK_STYLES.filter((s) => !style || s === style).map((s) => [k, s]));
  const kids = show ? [] : cpus().map(() => fork(fileURLToPath(import.meta.url))), free = [...kids], queue = [], waiting = new Map(); let uid = 0, played = 0;
  const pump = () => { while (free.length && queue.length) free.pop().send(queue.shift()); }; kids.forEach((c) => c.on('message', (m) => { free.push(c); played += m.n; waiting.get(m.id)(m); waiting.delete(m.id); pump(); }));
  const job = (j) => new Promise((ok) => { j.id = ++uid; waiting.set(j.id, ok); queue.push(j); pump(); });
  const sum = (rows) => { const w = rows.reduce((a, r) => a + r.w, 0), n = w + rows.reduce((a, r) => a + r.l, 0), p = w / Math.max(1, n), z = 1.96, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / d; return { n, p, lo: c - h, hi: c + h, turns: rows.reduce((a, r) => a + r.t, 0) / Math.max(1, rows.reduce((a, r) => a + r.n, 0)) }; };
  const out = [], started = Date.now(); let fresh = 0;
  for (const d of decks) {
    const pairs = STARTER_CLASSES.filter((o) => o !== d[0]).map((o) => { const b = [o, 'balanced'], key = `${d.join(':')}|${o}`, sig = hash(fp(d) + fp(b) + engine), old = known[key]; return { key, sig, b, salt: STARTER_CLASSES.indexOf(o) * 131, r: old && old.sig === sig ? old : { sig, w: 0, l: 0, t: 0, n: 0 } }; });
    let s = sum(pairs.map((x) => x.r)), before = played;
    if (!show) for (const N of ROUNDS) {
      await Promise.all(pairs.filter((x) => x.r.n < N).map(async (x) => { const m = await job({ a: d, b: x.b, from: x.r.n, to: N, salt: x.salt }); x.r = { sig: x.sig, w: x.r.w + m.w, l: x.r.l + m.l, t: x.r.t + m.t, n: N }; }));
      s = sum(pairs.map((x) => x.r)); if (s.hi < LOW || s.lo > HIGH || (s.lo > LOW - 0.02 && s.hi < HIGH + 0.02)) break; // clear enough
    }
    if (!show) { for (const x of pairs) known[x.key] = x.r; writeFileSync(FILE, JSON.stringify(known, null, 0).replace(/\},"/g, '},\n"') + '\n'); } if (played > before) fresh++;
    const word = !s.n || !Number.isFinite(s.p) ? 'not measured' : s.p > HIGH ? (s.p > 0.6 ? 'TOO STRONG' : 'a little strong') : s.p < LOW ? (s.p < 0.4 ? 'TOO WEAK' : 'a little weak') : 'ok';
    out.push({ d, s, word }); console.log(`${d[0].padEnd(14)}${d[1].padEnd(9)} ${(s.p * 100).toFixed(1).padStart(5)} %  ±${(((s.hi - s.lo) / 2) * 100).toFixed(1)}  ${String(s.n).padStart(4)} games  ${s.turns.toFixed(1)} turns  ${word}${played > before ? '' : '  (remembered)'}`);
  }
  kids.forEach((c) => c.send(null)); console.log(`${out.filter((x) => x.word === 'ok').length} of ${out.length} decks inside 45-55 %; measured ${fresh}, ${played} games in ${((Date.now() - started) / 1000).toFixed(0)} s`);
}
