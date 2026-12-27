// Win rates of the recommended decks (balanced, aggro and control of every class) without the work exploding as decks are added.
//   node apps/balance-cli/src/decks.mjs            every deck whose result is out of date
//   node apps/balance-cli/src/decks.mjs archer     only one class     --style=aggro   --all: measure again    --list: only show what is known
//   node apps/balance-cli/src/decks.mjs --pairs    the lopsided pairs: suspects from what is known (70 % or more), each played 400 times again
//   node apps/balance-cli/src/decks.mjs --meta     against all three decks of every other class, remembered apart from the ordinary numbers
// How it stays small:
//   1. A deck plays the 14 balanced decks and nobody else: one more deck = 13 more pairs, not one more row AND one more column.
//   2. Every pair is remembered in results.json with a fingerprint of both lists, of what their cards and heroes DO (not of their text or
//      pictures; every job, quest and signature card a class can reach included) and of the engine. Only pairs whose fingerprint changed are played again.
//   3. It goes in rounds and stops as soon as the answer is clear (95 % interval all inside or all outside the target), 40 games a pair at most.
import { fork } from 'node:child_process';
import { createHash } from 'node:crypto';
import { CORES } from './cores.mjs';
import { fileURLToPath } from 'node:url';
import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { CARDS, HEROES, DECKS, QUESTS, KAFRA_POOLS } from '../../../packages/shared-data/src/index.js';
import { STARTER_CLASSES, DECK_STYLES, buildRecommended } from '../../../packages/shared-data/src/starterDecks.js';
import * as E from '../../../packages/game-engine/src/index.js';

const here = (p) => fileURLToPath(new URL(p, import.meta.url)), FILE = here('../results.json'), ROUNDS = [6, 14, 40], LOW = 0.45, HIGH = 0.55;
const REC = buildRecommended(HEROES, DECKS), list = (r) => Object.entries(r).flatMap(([id, n]) => Array(n).fill(id));
export function playDecks([ka, sa], [kb, sb], i, salt) {
  const flip = i % 2, a = list(REC[ka][sa]), b = list(REC[kb][sb]);
  const g = E.createGame({ cards: CARDS, heroes: HEROES, quests: QUESTS, kafra: KAFRA_POOLS, hero0: flip ? kb : ka, hero1: flip ? ka : kb, deck0: flip ? b : a, deck1: flip ? a : b, seed: 1000 + i * 7919 + salt, aiDiff: 'normal' });
  g.ai0 = true;
  let stall = false;
  for (let t = 0; t < 120 && !g.over; t++) { const s = g.active; E.smartTurn(g, s); g.events.length = 0; g.log.length = 0; if (!g.over && g.active === s) { stall = true; break; } }
  return { status: stall ? 'stall' : g.over && g.winner >= 0 ? 'won' : 'draw', w: g.over && g.winner >= 0 ? (g.winner === (flip ? 1 : 0) ? 1 : 0) : null, t: g.turn };
}
if (process.send) {
  process.on('message', (m) => { if (!m) process.exit(0); const r = { w: 0, l: 0, d: 0, stalls: 0, t: 0, n: m.to - m.from }; for (let i = m.from; i < m.to; i++) { const x = playDecks(m.a, m.b, i, m.salt); if (x.status === 'stall') r.stalls++; else if (x.status === 'draw') r.d++; else if (x.w) r.w++; else r.l++; r.t += x.t; } process.send({ id: m.id, ...r }); });
} else {
  const hash = (x) => createHash('sha1').update(typeof x === 'string' ? x : JSON.stringify(x)).digest('hex').slice(0, 12);
  const LOOKS = new Set(['name', 'nameTH', 'text', 'textTH', 'flavor', 'flavorTH', 'art', 'artKey', 'vfx', 'path', 'tags', 'deck', 'className', 'title', 'titleTH', 'desc', 'descTH', 'tag', 'tagTH']), does = (o) => JSON.stringify(o, (k, v) => (LOOKS.has(k) ? undefined : v)), dir = here('../../../packages/game-engine/src/');
  const engine = hash(readdirSync(dir).sort().map((f) => readFileSync(dir + f, 'utf8').replace(/\r/g, '')).join('') + does(Object.values(CARDS).filter((c) => c.token)) + does(KAFRA_POOLS) + does([...new Set(Object.values(KAFRA_POOLS).flat())].map((id) => CARDS[id])));
  // everything a class can become: the quests and heroes along its job tree, and the signature cards they hand out
  const heroTree = (k) => { const seen = new Map(), walk = (h) => { if (!HEROES[h] || seen.has(h)) return; seen.set(h, HEROES[h]); for (const id of [HEROES[h].startQuest, HEROES[h].nextQuest]) { const q = QUESTS[id]; if (!q) continue; seen.set(id, [q, CARDS[id]]); for (const b of q.branches || []) for (const s of b.sigs || []) seen.set(s, CARDS[s]); [q.evolveTo, ...(q.branches || []).map((b) => b.evolveTo)].forEach(walk); } }; walk(k); return [...seen]; };
  const WIDE = /"kind":"discover"(?!,"pool":"kafra")|addRandom(Class)?Spell|castRandomSpell|"key":"(yuta|crossroads)"/, every = hash(does(CARDS)); // cards that may bring any card of the game: any change can reach them
  const print = ([k, s]) => { const all = Object.entries(REC[k][s]).sort().map(([id, n]) => n + does(CARDS[id])).join() + does(heroTree(k)); return hash(all + (WIDE.test(all) ? every : '')); };
  const args = process.argv.slice(2), only = args.filter((x) => !x.startsWith('--')), style = (args.find((x) => x.startsWith('--style=')) || '').slice(8), all = args.includes('--all'), show = args.includes('--list'), meta = args.includes('--meta');
  const known = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {}, prints = {}, fp = (d) => (prints[d.join(':')] ||= print(d));
  if (args.includes('--pairs')) {
    const rows = Object.entries(known).map(([key, r]) => { const n = r.w + r.l, p = r.w / Math.max(1, n), q = Math.max(p, 1 - p), z = 1.96, lo = (q + z * z / (2 * n) - z * Math.sqrt(q * (1 - q) / n + z * z / (4 * n * n))) / (1 + z * z / n); return { key, n, p, q, lo }; }).filter((r) => r.n >= 20 && r.q >= 0.7 && r.lo > 0.55).sort((a, b) => b.q - a.q);
    // 40 games single out the lucky and the unlucky: of 17 pairs listed at 73-88 % none was above 76 % when it was played 400 times. So every suspect plays again
    const { lab, REC } = await import('./lab.mjs'), L = lab(), again = await L.pair(rows.map((r) => { const [k, s] = r.key.split('|')[0].split(':'); return { name: r.key, k, deck: REC[k][s], foe: r.key.split('|')[1].split(':')[0], style: r.key.split('|')[1].split(':')[1] }; }), 400); L.close(); let bad = 0;
    for (const r of again.map((x) => ({ ...x, q: Math.max(x.p, 1 - x.p) })).sort((x, y) => y.q - x.q)) { const [a, b] = r.name.split('|'), x = a.replace(':', ' '), y = b.includes(':') ? b.replace(':', ' ') : `${b} balanced`, [win, lose] = r.p > 0.5 ? [x, y] : [y, x]; if (r.q >= 0.7) bad++; console.log(`${(r.q * 100).toFixed(0)} % ±${(r.err * 100).toFixed(0)}  ${win.padEnd(24)} beats  ${lose.padEnd(24)}${r.q >= 0.7 ? ' lopsided' : ''}`); }
    console.log(`${bad} pairs really at 70 % or more, of ${rows.length} suspects and ${Object.keys(known).length} pairs`); process.exit(0);
  }
  const decks = STARTER_CLASSES.filter((k) => !only.length || only.includes(k)).flatMap((k) => DECK_STYLES.filter((s) => !style || s === style).map((s) => [k, s]));
  const kids = show ? [] : CORES.map(() => fork(fileURLToPath(import.meta.url))), free = [...kids], queue = [], waiting = new Map(); let uid = 0, played = 0;
  const pump = () => { while (free.length && queue.length) free.pop().send(queue.shift()); }; kids.forEach((c) => c.on('message', (m) => { free.push(c); played += m.n; waiting.get(m.id)(m); waiting.delete(m.id); pump(); }));
  const job = (j) => new Promise((ok) => { j.id = ++uid; waiting.set(j.id, ok); queue.push(j); pump(); });
  const LOOK = 2.289; // 95 % over three looks (Pocock): stopping early must not make a lucky start count as an answer
  const sum = (rows, z = 1.96) => { const w = rows.reduce((a, r) => a + r.w, 0), n = w + rows.reduce((a, r) => a + r.l, 0), p = w / Math.max(1, n), d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / d; return { n, p, lo: c - h, hi: c + h, d: rows.reduce((a, r) => a + (r.d || 0), 0), stalls: rows.reduce((a, r) => a + (r.stalls || 0), 0), turns: rows.reduce((a, r) => a + r.t, 0) / Math.max(1, rows.reduce((a, r) => a + r.n, 0)) }; };
  const out = [], started = Date.now(); let fresh = 0;
  for (const d of decks) {
    const pairs = STARTER_CLASSES.filter((o) => o !== d[0]).flatMap((o) => (meta ? DECK_STYLES : ['balanced']).map((os) => { const b = [o, os], key = `${d.join(':')}|${o}${meta ? `:${os}` : ''}`, sig = hash(fp(d) + fp(b) + engine), old = known[key]; return { key, sig, b, salt: STARTER_CLASSES.indexOf(o) * 131, r: old && old.sig === sig && !all ? old : { sig, w: 0, l: 0, d: 0, stalls: 0, t: 0, n: 0 } }; }));
    let s = sum(pairs.map((x) => x.r)), before = played;
    if (!show) for (const N of ROUNDS) {
      await Promise.all(pairs.filter((x) => x.r.n < N).map(async (x) => { const m = await job({ a: d, b: x.b, from: x.r.n, to: N, salt: x.salt }); x.r = { sig: x.sig, w: x.r.w + m.w, l: x.r.l + m.l, d: (x.r.d || 0) + m.d, stalls: (x.r.stalls || 0) + m.stalls, t: x.r.t + m.t, n: N }; }));
      const c = sum(pairs.map((x) => x.r), LOOK); if (c.hi < LOW || c.lo > HIGH || (c.lo >= LOW && c.hi <= HIGH)) break; // clear enough
    }
    s = sum(pairs.map((x) => x.r)); if (!show) { for (const x of pairs) known[x.key] = x.r; writeFileSync(`${FILE}.tmp`, JSON.stringify(known, null, 0).replace(/\},"/g, '},\n"') + '\n'); renameSync(`${FILE}.tmp`, FILE); } if (played > before) fresh++;
    const word = !s.n || !Number.isFinite(s.p) ? 'not measured' : s.p > HIGH ? (s.p > 0.6 ? 'TOO STRONG' : 'a little strong') : s.p < LOW ? (s.p < 0.4 ? 'TOO WEAK' : 'a little weak') : 'ok';
    out.push({ d, s, word }); console.log(`${d[0].padEnd(14)}${d[1].padEnd(9)} ${(s.p * 100).toFixed(1).padStart(5)} %  ±${(((s.hi - s.lo) / 2) * 100).toFixed(1)}  ${String(s.n).padStart(4)} games  ${s.turns.toFixed(1)} turns  ${word}${s.d ? `  ${s.d} draws` : ''}${s.stalls ? `  !! ${s.stalls} STALLS: the bot did not end its turn` : ''}${played > before ? '' : '  (remembered)'}`);
  }
  kids.forEach((c) => c.send(null)); console.log(`${out.filter((x) => x.word === 'ok').length} of ${out.length} decks inside 45-55 %; measured ${fresh}, ${played} games in ${((Date.now() - started) / 1000).toFixed(0)} s`);
}
