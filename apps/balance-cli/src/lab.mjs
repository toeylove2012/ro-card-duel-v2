// The test bench: try a change without writing it into the game. Used by try.mjs and tune.mjs.
//   lab({ cards, quests, balanced, bosses }) -> { duel(tests, n), boss(tests, n), tower(n, only), close() }
//   cards / quests: { id: { field: value } }   balanced: { class: { card: +1 / -1 } } (the deck everybody meets)   bosses: { boss: { out: in } }
//   tests: [{ name, k: class, deck: { card: copies } }]   n: matches against each of the other 13 classes
import { fork } from 'node:child_process';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { CARDS, HEROES, DECKS, QUESTS, KAFRA_POOLS, MVP_BOSSES } from '../../../packages/shared-data/src/index.js';
import { STARTER_CLASSES, buildRecommended } from '../../../packages/shared-data/src/starterDecks.js';
import * as E from '../../../packages/game-engine/src/index.js';

export const flat = (r) => Object.entries(r).flatMap(([id, n]) => Array(n).fill(id));
export const swap = (r, m) => { const o = { ...r }; for (const [id, n] of Object.entries(m || {})) { o[id] = (o[id] || 0) + n; if (o[id] <= 0) delete o[id]; } return o; };
export const REC = buildRecommended(HEROES, DECKS), CLASSES = STARTER_CLASSES;
const merge = (o, x) => { for (const [k, v] of Object.entries(x)) if (v && typeof v === 'object' && !Array.isArray(v) && o[k]) merge(o[k], v); else o[k] = v; };
const unseal = (o) => JSON.parse(JSON.stringify(o)); // the game data may be frozen
function world(w) {
  const cards = unseal(CARDS), quests = unseal(QUESTS), heroes = unseal(HEROES); merge(cards, w.cards || {}); merge(quests, w.quests || {}); const foes = {};
  for (const k of CLASSES) foes[k] = flat(swap(REC[k].balanced, (w.balanced || {})[k]));
  for (const [b, m] of Object.entries(w.bosses || {})) heroes[b].deck = Object.entries(heroes[b].deck).reduce((o, [id, n]) => { const x = m[id] || id; o[x] = (o[x] || 0) + n; return o; }, {});
  return { cards, quests, heroes, foes };
}
function match(W, h0, h1, d0, d1, seed, boss) {
  const g = E.createGame({ cards: W.cards, heroes: W.heroes, quests: W.quests, kafra: KAFRA_POOLS, hero0: h0, hero1: h1, deck0: d0, deck1: d1, seed, aiDiff: boss ? 'mvp' : 'normal' }); g.ai0 = true;
  for (let t = 0; t < 120 && !g.over; t++) { const s = g.active; if (boss) E.aiTurn(g, s); else E.smartTurn(g, s); g.events.length = 0; g.log.length = 0; if (!g.over && g.active === s) break; } return g;
}
if (process.send && process.argv[1] === fileURLToPath(import.meta.url)) {
  let W = null; process.on('message', (m) => {
    if (m.world) { W = world(m.world); return; } if (m.end) process.exit(0); const r = { id: m.id, w: 0, l: 0, by: {} };
    for (let i = m.from; i < m.to; i++) {
      const f = !m.boss && i % 2, a = flat(m.deck), b = m.boss ? flat(m.bdeck || W.heroes[m.foe].deck) : W.foes[m.foe], g = match(W, f ? m.foe : m.k, f ? m.k : m.foe, f ? b : a, f ? a : b, 1000 + i * 7919 + m.salt, m.boss); if (!(g.over && g.winner >= 0)) continue;
      const me = f || m.bdeck ? 1 : 0, won = g.winner === me; if (won) r.w++; else r.l++; const left = {}; for (const c of g.players[me].deck) left[c.id] = (left[c.id] || 0) + 1;
      for (const [id, n] of Object.entries(m.bdeck || m.deck)) { const s = (r.by[id] ||= [0, 0, 0, 0]); s[((left[id] || 0) < n ? 0 : 2) + (won ? 0 : 1)]++; } // [won, lost] when it was drawn, [won, lost] when it was not
    }
    process.send(r);
  });
}
export function lab(w = {}) {
  const kids = cpus().map(() => fork(fileURLToPath(import.meta.url), [], { execArgv: [] })), free = [...kids], queue = [], wait = new Map(); let uid = 0;
  const pump = () => { while (free.length && queue.length) free.pop().send(queue.shift()); }; kids.forEach((c) => { c.send({ world: w }); c.on('message', (r) => { free.push(c); wait.get(r.id)(r); wait.delete(r.id); pump(); }); });
  const job = (j) => new Promise((ok) => { j.id = ++uid; wait.set(j.id, ok); queue.push(j); pump(); });
  const add = (o, r) => { o.w += r.w; o.l += r.l; for (const [id, s] of Object.entries(r.by)) { const a = (o.by[id] ||= [0, 0, 0, 0]); s.forEach((x, i) => (a[i] += x)); } return o; };
  const done = (o) => { const n = o.w + o.l, p = o.w / Math.max(1, n); return { ...o, n, p, err: 1.96 * Math.sqrt((p * (1 - p)) / Math.max(1, n)), help: Object.fromEntries(Object.entries(o.by).filter(([, s]) => s[2] + s[3] > 12 && s[0] + s[1] > 12).map(([id, s]) => [id, s[0] / (s[0] + s[1]) - s[2] / (s[2] + s[3])])) }; };
  return {
    async duel(tests, n, from = 0) { return Promise.all(tests.map(async (t) => { const o = { name: t.name, w: 0, l: 0, by: {} }; for (const r of await Promise.all(CLASSES.filter((k) => k !== t.k).map((foe) => job({ k: t.k, deck: t.deck, foe, from, to: n, salt: CLASSES.indexOf(foe) * 131 })))) add(o, r); return done(o); })); },
    // a boss with another deck: tests [{ name, b: boss, deck }] against the balanced deck of every class; w, l and help are the boss's own
    async boss(tests, n, from = 0) { return Promise.all(tests.map(async (t) => { const o = { name: t.name, w: 0, l: 0, by: {} }; for (const r of await Promise.all(CLASSES.map((k, i) => job({ k, deck: swap(REC[k].balanced, (w.balanced || {})[k]), foe: t.b, bdeck: t.deck, from, to: n, salt: i * 31, boss: true })))) add(o, r); return done(o); })); },
    async tower(n, only = MVP_BOSSES, who = CLASSES) { const W = world(w), rows = {}; await Promise.all(only.flatMap((b, j) => who.map(async (k) => { const i = CLASSES.indexOf(k); const r = await job({ k, deck: swap(REC[k].balanced, (w.balanced || {})[k]), foe: b, from: 0, to: n, salt: i * 31 + j * 977, boss: true }); (rows[b] ||= [0, 0])[0] += r.l; rows[b][1] += r.w; (rows[k] ||= [0, 0])[0] += r.w; rows[k][1] += r.l; }))); return Object.fromEntries(Object.entries(rows).map(([k, [a, b]]) => [k, a / Math.max(1, a + b)])); },
    close() { kids.forEach((c) => c.send({ end: true })); }
  };
}
