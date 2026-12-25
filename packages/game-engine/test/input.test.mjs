// What the player's hands meet: the turn clock and the reasons for a "no".
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { clockState, clockStep, newClock } from '../../../apps/web-client/src/match/clock.js';
import { pieceAt, sizeOfNumber, stackStep } from '../../../apps/web-client/src/classic/stage/numbers.js';
import { shards, tearAt, TEAR, web } from '../../../apps/web-client/src/classic/stage/glass.js';
import { REASONS, whyCard, whyMinion, whyPower, whyTarget } from '../../../apps/web-client/src/match/why.js';

const load = (n) => JSON.parse(fs.readFileSync(new URL(`../../shared-data/src/${n}.json`, import.meta.url)));
const cards = load('cards'), heroes = load('heroes'), quests = load('quests');
const game = () => { const g = E.createGame({ cards: cards.CARD_DB || cards.CARDS || cards, heroes: heroes.HEROES, quests: quests.QUESTS, kafra: quests.KAFRA_POOLS, hero0: 'swordsman', hero1: 'thief', seed: 7 }); g.active = 0; g.pending = null; for (const p of g.players) { p.board = []; p.hand = []; p.secrets = []; p.mana = p.maxMana = 10; } g.events.length = 0; return g; };
const put = (g, side, id, x = {}) => { const c = g.cards[id], m = { uid: g.uid++, id, side, name: c.name, atk: c.atk, hp: c.hp, maxHp: c.hp, attacks: 1, sick: false, ...x }; g.players[side].board.push(m); return m; };
const give = (g, id) => { g.players[0].hand.push({ uid: g.uid++, id }); return g.players[0].hand.length - 1; };

test('the turn clock is held while an action plays, and runs behind the Graveyard, the Forge and Discover', () => {
  const g = { over: false, active: 0, pending: null }, st = { timer: true, pendingFx: 0 };
  assert.equal(clockState({ g, st }), 'run'); st.pendingFx = 1; assert.equal(clockState({ g, st }), 'held'); st.pendingFx = 0;
  for (const open of [{ grave: 'me' }, { forge: {} }]) assert.equal(clockState({ g, st: { ...st, ...open } }), 'run'); assert.equal(clockState({ g: { ...g, pending: { side: 0, kind: 'discover' } }, st }), 'run');
  for (const off of [{ timer: false }, { busy: true }, { mull: {} }, { intro: true }]) assert.equal(clockState({ g, st: { ...st, ...off } }), 'off');
  const c = newClock(); let s = 0; for (let t = 200; t <= 3000; t += 200) s += clockStep(c, t, 'run'); assert.equal(s, 3);
  for (let t = 3200; t <= 9000; t += 200) s += clockStep(c, t, 'held'); assert.equal(s, 3, 'held: nothing burns');
  for (let t = 9200; t <= 10000; t += 200) s += clockStep(c, t, 'run'); assert.equal(s, 4); assert.equal(clockStep(c, 90000, 'run'), 1, 'a tab that slept loses one second, not eighty');
});

test('every refusal has a reason in both languages, and what can be done has none', () => {
  for (const [k, r] of Object.entries(REASONS)) { assert.ok(['mana', 'self', 'taunt'].includes(r[0]) && r[1] && /[\u0E00-\u0E7F]/.test(r[2]), k); }
  const g = game(), i = give(g, 'neu_ghoul'); assert.equal(whyCard(E, g, i), null); g.players[0].mana = 0; assert.equal(whyCard(E, g, i), REASONS.mana); g.players[0].mana = 10;
  for (let k = 0; k < 7; k++) put(g, 0, 'neu_ghoul'); assert.equal(whyCard(E, g, i), REASONS.full);
  const b = game(), a = put(b, 0, 'neu_ghoul'), foe = put(b, 1, 'neu_ghoul'), wall = put(b, 1, 'neu_golem', { taunt: true }), ref = (m) => ({ side: m.side, kind: 'minion', uid: m.uid }); assert.equal(whyMinion(E, b, a), null);
  for (const [x, r] of [[{ frozen: true }, 'frozen'], [{ sick: true }, 'fresh'], [{ attacks: 0 }, 'done'], [{ atk: 0 }, 'weak']]) assert.equal(whyMinion(E, b, { ...a, ...x }), REASONS[r], r);
  const mode = { type: 'attack', from: ref(a), targets: E.minionTargets(b, a) }; assert.equal(whyTarget(E, b, mode, ref(foe)), REASONS.taunt); assert.equal(whyTarget(E, b, mode, { side: 1, kind: 'hero' }), REASONS.taunt);
  wall.taunt = false; foe.stealth = true; assert.equal(whyTarget(E, b, { ...mode, targets: E.minionTargets(b, a) }, ref(foe)), REASONS.stealth);
  assert.equal(whyPower(E, b), null); b.players[0].powerUsed = true; assert.equal(whyPower(E, b), REASONS.used);
});

test('numbers on one unit: each stands above the last by at least 46, more after a big one; a piece starts whole and ends gone', () => {
  let p = null, last = null; for (const n of [2, 9, 5, 1]) { const q = stackStep(p, sizeOfNumber(n)); if (p) { assert.ok(q.y - p.y >= 46, `${q.y - p.y}`); assert.notEqual(Math.sign(q.x), Math.sign(p.x) || 2); } if (last === 9) assert.ok(q.y - p.y > 60); p = q; last = n; }
  const keys = [[0, 0, 0, 0, 1, 'out'], [0.3, 10, -16, 5, 1, 'in'], [1, 30, 80, 50, 0]]; assert.deepEqual(pieceAt(keys, 0), [0, 0, 0, 1]); assert.deepEqual(pieceAt(keys, 1), [30, 80, 50, 0]); assert.equal(pieceAt(keys, 0.3)[0], 10);
});

test('the board itself never carries a CSS filter (a phone repaints all of it)', () => {
  const css = fs.readFileSync(new URL('../../../apps/web-client/src/classic/classic.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const s of m[1].split(',')) if (/(^|\s|>)#(stage|shaker)(\.[\w-]+|:[\w-]+)*\s*$/.test(s)) assert.ok(!/(^|[;\s])(backdrop-)?filter\s*:|transition:[^;]*filter/.test(m[2]), s.trim());
});

test('glass: the pieces of a disc cover all of it once, and the World Slash tear closes again', () => {
  const area = (P) => Math.abs(P.reduce((s, v, i) => { const w = P[(i + 1) % P.length]; return s + v[0] * w[1] - w[0] * v[1]; }, 0)) / 2, sum = (l) => l.reduce((s, c) => s + area(c.poly), 0); let n = 3; const rnd = () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646;
  const whole = 20 * Math.sin((Math.PI * 2) / 40); for (const k of [12, 34, 38]) { const l = shards(k, rnd); assert.equal(l.length, k); assert.ok(Math.abs(sum(l) - whole) < 1e-6, String(sum(l))); }
  const w = web(11, [0.2, 0.5, 1], rnd); assert.equal(w.length, 33); assert.ok(sum(w) > 2.4 && sum(w) < Math.PI);
  assert.equal(tearAt(0.05).open, 0); assert.ok(tearAt(0.4).open > 0.9); assert.ok(tearAt(0.9).open === 0 && tearAt(0.9).line > 0.8); assert.ok(tearAt(TEAR).line < 0.01);
});
