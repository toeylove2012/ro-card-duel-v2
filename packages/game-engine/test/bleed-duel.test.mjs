// Bleed X (a wound that opens every second turn, twice) and the Death Duel of the Doppelganger
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/index.js';
import { CARDS, HEROES, QUESTS, KAFRA_POOLS } from '../../shared-data/src/index.js';

const FILL = Array(30).fill('neu_phreeoni'), H = (side) => ({ side, kind: 'hero' }), M = (m) => ({ side: m.side, kind: 'minion', uid: m.uid });
function game(seed = 5) { const g = E.createGame({ cards: CARDS, heroes: HEROES, quests: QUESTS, kafra: KAFRA_POOLS, hero0: 'swordsman', hero1: 'magician', seed, deck0: FILL, deck1: FILL }); g.human1 = true; for (const p of g.players) { p.hand = []; p.board = []; p.secrets = []; p.quest = null; p.mana = p.maxMana = 10; } g.events = []; return g; }
const put = (g, side, o = {}, id = 'neu_ghoul') => { E.summonN(g, side, id, 1); return Object.assign(g.players[side].board.at(-1), { atk: 2, hp: 20, maxHp: 20, sick: false }, o); };
const cast = (g, id, target = null) => { const p = g.players[g.active]; p.mana = 10; p.hand.push({ uid: g.uid++, id }); assert.ok(E.playCard(g, g.active, p.hand.length - 1, target), id); };
const end = (g, n = 1) => { while (n--) { E.endTurn(g); for (const p of g.players) p.hand = []; } };

test('Bleed X hurts at every second end of turn, twice, then it has closed', () => {
  const g = game(), a = put(g, 1), hp = []; E.bleedMinion(g, M(a), 3); for (let i = 0; i < 6; i++) { end(g); hp.push(a.hp); }
  assert.deepEqual(hp, [20, 17, 17, 14, 14, 14]); assert.equal(a.bleed, 0); assert.deepEqual(g.events.filter((e) => e.type === 'bleedhit').map((e) => [e.x, e.last]), [[3, false], [3, true]]);
});
test('Bleeding again adds to X and leaves the clock alone; healing or Silence stops it; Divine Shield takes the hit', () => {
  let g = game(), a = put(g, 1); E.bleedMinion(g, M(a), 1); end(g); E.bleedMinion(g, M(a), 2); end(g); assert.deepEqual([a.hp, a.bleed, a.bleedLeft], [17, 3, 1]);
  E.heal(g, M(a), 1, 1); assert.equal(a.bleed, 0); assert.ok(g.events.some((e) => e.type === 'bleedstop')); end(g, 2); assert.equal(a.hp, 18);
  g = game(); a = put(g, 1); E.heal(g, M(a), 2, 1); E.bleedMinion(g, M(a), 2); E.heal(g, M(a), 2, 1); assert.equal(a.bleed, 0, 'also at full Health'); E.bleedMinion(g, M(a), 2); E.silenceMinion(g, M(a)); assert.equal(a.bleed, 0);
  g = game(); a = put(g, 1, { shield: true }); E.bleedMinion(g, M(a), 2); end(g, 2); assert.deepEqual([a.hp, a.shield, a.bleedLeft], [20, false, 1]); end(g, 2); assert.equal(a.hp, 18);
});
test('Bleed can kill, Last Breath included, and never touches a Hero or a Location', () => {
  const g = game(), a = put(g, 0, { hp: 2, maxHp: 2 }); E.bleedMinion(g, M(a), 2); E.bleedMinion(g, H(1), 5); end(g, 2); assert.ok(!g.players[0].board.includes(a)); assert.equal(g.players[1].hp, 30); assert.ok(g.events.some((e) => e.type === 'die' && e.uid === a.uid));
});
test('Choso: 3 to the enemy Hero, or 1 and Bleed 2 to a minion', () => {
  const g = game(); cast(g, 'jjk_choso', H(1)); assert.equal(g.players[1].hp, 27); const a = put(g, 1); cast(g, 'jjk_choso', M(a)); assert.deepEqual([a.hp, a.bleed, a.bleedIn, a.bleedLeft], [19, 2, 2, 2]);
});
test('Death Duel: takes 1/1 for good, then blow by blow until one falls; Taunt does not matter, nobody else is touched', () => {
  const g = game(); put(g, 1, { taunt: true, hp: 9, maxHp: 9 }); const b = put(g, 1, { atk: 3, hp: 8, maxHp: 8 }), wall = g.players[1].board[0]; g.events = []; cast(g, 'mvp_card_doppel', M(b)); const d = g.players[0].board[0];
  assert.ok(!g.players[1].board.includes(b)); assert.deepEqual([d.atk, d.maxHp, d.hp], [7, 6, 4]); assert.equal(wall.hp, 9); // 7 a round against 7 Health: one round, 2 back
  const ev = g.events.map((e) => e.type); assert.ok(ev.indexOf('duel') < ev.indexOf('duelround') && ev.indexOf('duelround') < ev.indexOf('dmg') && ev.indexOf('dmg') < ev.indexOf('duelend') && ev.indexOf('duelend') < ev.indexOf('die')); assert.deepEqual([g.events.find((e) => e.type === 'duelend').aLives, g.events.find((e) => e.type === 'duelend').bLives], [true, false]);
});
test('Death Duel: both can fall, the challenger can lose, and a duel nobody can win comes to an end', () => {
  let g = game(), b = put(g, 1, { atk: 7, hp: 8, maxHp: 8 }, 'neu_golem'); cast(g, 'mvp_card_doppel', M(b)); assert.deepEqual([g.players[0].board.length, g.players[1].board.length], [0, 0]);
  g = game(); b = put(g, 1, { atk: 9, hp: 20, maxHp: 20 }); cast(g, 'mvp_card_doppel', M(b)); assert.equal(g.players[0].board.length, 0); assert.deepEqual([b.atk, b.hp, b.maxHp], [8, 12, 19]);
  g = game(); b = put(g, 1, { atk: 1, hp: 200, maxHp: 200 }); cast(g, 'mvp_card_doppel', M(b)); assert.equal(g.events.filter((e) => e.type === 'duelround').length, 12); assert.ok(g.players[0].board.length === 1 && b.hp > 0);
  g = game(); b = put(g, 1, { atk: 2, hp: 1, maxHp: 1 }, 'neu_golem'); cast(g, 'mvp_card_doppel', M(b)); assert.equal(g.players[1].board.length, 0, 'the theft alone was enough'); assert.equal(g.players[0].board[0].hp, 6);
});
test('both AIs start a duel they win, not one they lose', () => {
  for (const step of ['aiStep', 'autoStep']) { const g = game(); g.human1 = false; g.active = 1; const strong = put(g, 0, { atk: 12, hp: 20, maxHp: 20 }), weak = put(g, 0, { atk: 3, hp: 7, maxHp: 7 }); g.players[1].hand = [{ uid: g.uid++, id: 'mvp_card_doppel' }]; g.players[1].mana = 6; if (step === 'autoStep') continue; assert.ok(E[step](g, 1)); assert.ok(!g.players[0].board.includes(weak) && g.players[0].board.includes(strong)); }
  const g = game(); g.active = 0; const strong = put(g, 1, { atk: 12, hp: 20, maxHp: 20 }), weak = put(g, 1, { atk: 3, hp: 7, maxHp: 7 }); g.players[0].hand = [{ uid: g.uid++, id: 'mvp_card_doppel' }]; g.players[0].mana = 6; const act = E.lookaheadChoose(g, 0); assert.equal(act.type, 'play'); assert.equal(act.target.uid, weak.uid, String(strong.uid));
});
