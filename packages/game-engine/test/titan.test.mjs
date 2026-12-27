// Colossi: three skills, one per turn, each once, the last one after the other two; no attacks until all three are used
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/index.js';
import { CARDS, HEROES, QUESTS, KAFRA_POOLS } from '../../shared-data/src/index.js';

const FILL = Array(30).fill('rz_tok_wisp'), ID = 'mvp_card_samurai', [ARMOR, QUICK, LAST] = [0, 1, 2];
function setup() {
  const g = E.createGame({ cards: CARDS, heroes: HEROES, quests: QUESTS, kafra: KAFRA_POOLS, hero0: 'swordsman', hero1: 'archer', seed: 5, deck0: FILL, deck1: FILL });
  for (const p of g.players) { p.hand = []; p.board = []; p.secrets = []; p.quest = null; p.mana = p.maxMana = 10; }
  g.active = 0; g.events = []; g.players[0].hand.push({ uid: g.uid++, id: ID }); assert.ok(E.playCard(g, 0, 0, null));
  const m = g.players[0].board[0], put = (side, hp) => { const x = { uid: g.uid++, id: 'rz_tok_wisp', side, name: 'Wisp', isLocation: false, atk: 0, hp, maxHp: hp, attacks: 1, sick: false, frozen: false, thorns: 0, spellDmg: 0, dr: null }; g.players[side].board.push(x); return x; };
  const round = () => { E.endTurn(g); while (g.pending) E.resolvePending(g, 0); E.endTurn(g); g.events = []; };
  return { g, m, put, round, use: (k) => E.useTitan(g, 0, m.uid, k) };
}
test('Colossus: one skill a turn, each once, the last opens after the other two, then it may attack', () => {
  const { g, m, put, round, use } = setup(), a = put(1, 9), b = put(1, 3), foe = { side: 1, kind: 'hero' };
  g.players[1].armor = 6; const hp = g.players[1].hp;
  assert.equal(use(LAST), false, 'the last skill is locked'); assert.equal(use(ARMOR), true, 'usable on the turn it lands'); assert.equal(use(QUICK), false, 'one per turn');
  assert.equal(g.players[1].armor, 0); assert.ok(g.players[1].hp <= hp - 3);
  round(); assert.equal(E.minionCanAttack(g, m), false); assert.equal(use(ARMOR), false, 'each skill once'); assert.equal(use(LAST), false); assert.equal(use(QUICK), true); assert.equal(m.windfury, true);
  round(); assert.equal(E.minionCanAttack(g, m), false); const before = g.players[1].hp;
  assert.equal(use(LAST), true); assert.ok(g.events.find((e) => e.type === 'titan' && e.last)); assert.equal(a.hp, 5); assert.equal(E.findMinion(g, b.uid), null); assert.equal(g.players[1].hp, before - 4);
  assert.equal(E.minionCanAttack(g, m), true, 'unbound at once'); assert.equal(E.attack(g, 0, { side: 0, kind: 'minion', uid: m.uid }, foe), true); assert.equal(E.titanReady(g, m), false);
});
test('Colossus: Silence takes the skills and lets it attack; the enemy cannot use yours; a copy keeps its own count', () => {
  const { g, m, round, use } = setup(); assert.equal(E.useTitan(g, 1, m.uid, 0), false); use(ARMOR);
  const c = E.previewCopy(g, 0, 1); c.players[0].board[0].titanUsed = 7; assert.equal(m.titanUsed, 1, 'previews never touch the real game');
  round(); E.silenceMinion(g, { side: 0, kind: 'minion', uid: m.uid }); assert.equal(E.titanReady(g, m), false); assert.equal(use(QUICK), false); assert.equal(E.minionCanAttack(g, m), true);
});
test('Colossus: the AI uses a skill every turn and ends with the big one', () => {
  const { g, m, round } = setup(), order = [];
  for (let t = 0; t < 3; t++) { g.events = []; for (let i = 0; i < 20 && E.aiStep(g, 0); i++); order.push(...g.events.filter((e) => e.type === 'titan').map((e) => e.k)); if (g.over || !E.findMinion(g, m.uid)) break; round(); }
  assert.deepEqual(order, [1, 0, 2]);
});
test('Colossus data: three skills with EN + TH text, exactly one last skill', () => {
  for (const [id, d] of Object.entries(CARDS)) if (d.titan) { assert.equal(d.titan.length, 3, id); assert.equal(d.titan.filter((s) => s.last).length, 1, id); for (const s of d.titan) assert.ok(s.name && s.text && /[ก-๙]/.test(s.textTH) && s.effect, id); }
});
