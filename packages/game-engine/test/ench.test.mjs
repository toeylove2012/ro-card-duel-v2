// What a minion carries: every buff and debuff remembers the card it came from (state.js credit), the way Hearthstone lists enchantments
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/index.js';
import { CARDS, HEROES, QUESTS, KAFRA_POOLS } from '../../shared-data/src/index.js';
import { fuzz } from './fuzz-lib.mjs';

const FILL = Array(30).fill('neu_phreeoni'), M = (m) => ({ side: m.side, kind: 'minion', uid: m.uid }), H = (side) => ({ side, kind: 'hero' });
function game(hero0 = 'swordsman', seed = 5) { const g = E.createGame({ cards: CARDS, heroes: HEROES, quests: QUESTS, kafra: KAFRA_POOLS, hero0, hero1: 'magician', seed, deck0: FILL, deck1: FILL }); g.human1 = true; for (const p of g.players) { p.hand = []; p.board = []; p.secrets = []; p.quest = null; p.mana = p.maxMana = 10; } return g; }
const put = (g, side, id) => { E.summonN(g, side, id, 1); return g.players[side].board.at(-1); };
const cast = (g, id, target = null, more = {}) => { const p = g.players[g.active]; p.mana = 10; p.hand.push({ uid: g.uid++, id, ...more }); assert.ok(E.playCard(g, g.active, p.hand.length - 1, target), id); };
const rows = (m) => (m.ench || []).map((e) => [e.n, e.a, e.h, e.kw.join(), e.c]);

test('a buff names its card, in the order it came; the same card twice is one row; Silence clears the list', () => {
  const g = game(), m = put(g, 0, 'neu_golem'); assert.deepEqual(rows(m), []);
  cast(g, 'ac_blessing', M(m)); cast(g, 'sig_enchant_deadly', M(m)); cast(g, 'ac_blessing', M(m)); const b = CARDS.ac_blessing.effect; assert.equal(rows(m).length, 2); assert.deepEqual([rows(m)[0][0], rows(m)[0][4], rows(m)[1][0], rows(m)[1][3]], ['Blessing', 2, 'Enchant Deadly Poison', 'poison']); assert.equal(rows(m)[0][1], b.atk * 2);
  E.silenceMinion(g, M(m)); assert.deepEqual(rows(m), []); cast(g, 'ac_blessing', M(m)); assert.equal(rows(m).length, 1);
});
test('a debuff, a duel and a buff got in hand are listed too; plain damage is not', () => {
  const g = game(), v = put(g, 1, 'neu_golem'); v.hp = v.maxHp = 20; v.atk = 2; v.seen = null; E.dealDamage(g, M(v), 3, 0, {}); cast(g, 'mvp_card_doppel', M(v)); const d = g.players[0].board[0]; assert.deepEqual(rows(d), [['Doppelganger', 1, 1, '', 1]]);
  cast(g, 'neu_golem', null, { atkBuff: 2, hpBuff: 1 }); assert.deepEqual(rows(g.players[0].board.at(-1))[0], ['*hand', 2, 1, '', 1]);
});
test('what a minion does to itself is its own: Mahoraga adapts, whoever hit it', () => {
  const g = game('curseking'), m = put(g, 0, 'sk_mahoraga'); g.active = 1; cast(g, 'mg_light_b', M(m)); assert.deepEqual(rows(m), [[m.name, 2, 2, 'shield', 1]]);
});
test('over whole matches the rows add up to what is on the board, and the AI copies carry no list of their own', () => {
  let seen = 0; fuzz(60, { seed: 9, swap: (g) => { for (const p of g.players) for (const m of p.board) { if (m.isLocation || !m.seen || !m.ench) continue; const d = g.cards[m.id], a = m.ench.reduce((s, e) => s + e.a, 0), h = m.ench.reduce((s, e) => s + e.h, 0); assert.deepEqual([d.atk + a, d.hp + h], [m.seen[0], m.seen[1]], `${m.name} ${JSON.stringify(m.ench)}`); seen += m.ench.length; } return g; } }); assert.ok(seen > 200, `${seen} rows`);
  assert.equal(E.previewCopy(game(), 0, 1).noEnch, true);
});
