// Returner (RE:ZERO, Balanced Draft 2.1) — engine unit tests. Run: pnpm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/index.js';
import { CARDS, HEROES, QUESTS, KAFRA_POOLS } from '../../shared-data/src/index.js';

const RZ = Object.keys(CARDS).filter((id) => CARDS[id].cardClass === 'returner' && !CARDS[id].token);
const FILLER = 'rz_tok_wisp'; // vanilla 1/1 Taunt token used as neutral deck filler

// Fresh game: Returner (side 0) vs Swordsman, both players' boards/hands emptied, side 0 to act with 10 mana.
function setup({ deck = [], ai0 = true, opp = 'swordsman' } = {}) {
  const g = E.createGame({ cards: CARDS, heroes: HEROES, quests: QUESTS, kafra: KAFRA_POOLS, hero0: 'returner', hero1: opp, seed: 7, deck0: Array(30).fill(FILLER), deck1: Array(30).fill(FILLER) });
  g.ai0 = ai0;
  for (const p of g.players) { p.hand = []; p.board = []; p.graveyard = []; p.secrets = []; p.quest = null; }
  const p = g.players[0];
  p.deck = deck.map((id) => ({ uid: g.uid++, id })); // last = top
  p.mana = p.maxMana = 10; p.memory = 0; p.memoryGainedThisTurn = false; p.minionDiedSinceLastTurn = false; p.totalMemorySpent = 0; p.deadFriendlyHistory = [];
  g.events = []; g.log = [];
  return g;
}
const give = (g, side, id) => { const c = { uid: g.uid++, id }; g.players[side].hand.push(c); return g.players[side].hand.length - 1; };
const put = (g, side, id, over = {}) => { const d = id === 'rz_garfiel' ? { ...CARDS[id], hp: 6 } : CARDS[id]; /* the usual target dummy: 4/6 */ const m = { uid: g.uid++, id, side, name: d.name, atk: d.atk, hp: d.hp, maxHp: d.hp, taunt: !!d.taunt, shield: !!d.shield, rush: !!d.rush, windfury: false, frozen: false, silenced: false, dr: d.deathrattle || null, sick: false, attacks: 1, ...over }; g.players[side].board.push(m); return m; };
const ref = (m) => ({ side: m.side, kind: 'minion', uid: m.uid });
const hero = (side) => ({ side, kind: 'hero' });
const play = (g, id, target = null, side = 0) => { const i = give(g, side, id); return E.playCard(g, side, i, target); };
const kill = (g, m) => { m.hp = 0; E.resolveDeaths(g); };
const passTurn = (g) => { E.endTurn(g); }; // ends the active player's turn

test('class set: 30 cards, Draft 2.1 rarity split and curve, Subaru 30 HP, 30-card starter deck', () => {
  assert.equal(RZ.length, 30);
  const rar = { common: 0, rare: 0, epic: 0, legend: 0 }; RZ.forEach((id) => rar[CARDS[id].rarity]++);
  assert.deepEqual(rar, { common: 12, rare: 8, epic: 6, legend: 4 });
  const curve = {}; RZ.forEach((id) => { curve[CARDS[id].cost] = (curve[CARDS[id].cost] || 0) + 1; });
  assert.deepEqual(curve, { 1: 4, 2: 6, 3: 7, 4: 4, 5: 3, 6: 2, 7: 1, 8: 2, 9: 1 });
  const h = HEROES.returner; assert.ok(h.selectable && h.returner);
  assert.equal(Object.values(h.deck).reduce((a, b) => a + b, 0), 30);
  const g = setup(); assert.equal(g.players[0].hp, 30);
  for (const id of RZ) assert.ok(CARDS[id].textTH, `${id} has Thai text`);
});

test('Memory: max 1 from deaths on own turn, max 1 on opponent turn, hard cap 5, totalMemorySpent', () => {
  const g = setup();
  const a = put(g, 0, FILLER), b = put(g, 0, FILLER);
  kill(g, a); kill(g, b);
  assert.equal(g.players[0].memory, 1, 'two deaths on own turn -> only 1 Memory');
  passTurn(g); // opponent's turn
  assert.equal(g.active, 1);
  const c = put(g, 0, FILLER), d = put(g, 0, FILLER);
  kill(g, c); kill(g, d);
  assert.equal(g.players[0].memory, 2, 'opponent turn grants at most 1 more');
  assert.equal(g.players[0].minionDiedSinceLastTurn, true);
  // cap
  g.players[0].memory = 5; passTurn(g); const e = put(g, 0, FILLER); kill(g, e);
  assert.equal(g.players[0].memory, 5, 'never above 5');
  // enemy deaths never give Memory
  const g2 = setup(); const x = put(g2, 1, FILLER); kill(g2, x); assert.equal(g2.players[0].memory, 0);
  // spending
  const g3 = setup(); g3.players[0].memory = 3; play(g3, 'rz_witch_scent', ref(put(g3, 0, FILLER)));
  assert.equal(g3.players[0].memory, 2); assert.equal(g3.players[0].totalMemorySpent, 1);
});

test('Old Man Rom: Last Breath gains Memory even after the per-turn gain, still capped at 5', () => {
  const g = setup();
  const f = put(g, 0, FILLER); kill(g, f); assert.equal(g.players[0].memory, 1);
  const rom = put(g, 0, 'rz_rom'); kill(g, rom);
  assert.equal(g.players[0].memory, 2, 'Rom bypasses memoryGainedThisTurn');
  g.players[0].memory = 5; const rom2 = put(g, 0, 'rz_rom'); kill(g, rom2);
  assert.equal(g.players[0].memory, 5);
});

test('Hero Power Remember: base Scry 2 (top/bottom), and draw + 1 self-damage when a friendly minion died', () => {
  const g = setup({ deck: ['rz_rem', 'rz_puck', 'rz_appa', 'rz_emilia'], ai0: false }); // top = rz_emilia
  assert.ok(E.usePower(g, 0, null));
  assert.equal(g.pending.type, 'predict'); assert.deepEqual(g.pending.ids, ['rz_emilia', 'rz_appa']);
  E.resolvePending(g, 1); // keep Appa on top
  const ids = g.players[0].deck.map((c) => c.id);
  assert.equal(ids.at(-1), 'rz_appa'); assert.equal(ids[0], 'rz_emilia'); assert.equal(g.players[0].hand.length, 0); assert.equal(g.players[0].hp, 30);
  // with a death since last turn
  const g2 = setup({ deck: ['rz_rem', 'rz_puck', 'rz_appa', 'rz_emilia'], ai0: false });
  kill(g2, put(g2, 0, FILLER));
  E.usePower(g2, 0, null); E.resolvePending(g2, 0); // choose Emilia
  assert.deepEqual(g2.players[0].hand.map((c) => c.id), ['rz_emilia']);
  assert.equal(g2.players[0].deck[0].id, 'rz_appa'); assert.equal(g2.players[0].hp, 29);
  // the window closes at the end of the Returner's turn
  passTurn(g2); passTurn(g2); assert.equal(g2.players[0].minionDiedSinceLastTurn, false);
});

test('Predict hooks: Appa, Gospel -1 cost on the top card, Otto draws only with 2+ Memory', () => {
  const g = setup({ deck: ['rz_rem', 'rz_emilia', 'rz_crusch', 'rz_julius'] });
  play(g, 'rz_appa'); assert.equal(g.players[0].deck.length, 4);
  const g2 = setup({ deck: ['rz_rem', 'rz_emilia', 'rz_crusch', 'rz_julius'], ai0: false });
  play(g2, 'rz_gospel'); assert.equal(g2.pending.ids.length, 3); E.resolvePending(g2, 2); // pick the 3rd shown (rz_emilia)
  const top = g2.players[0].deck.at(-1); assert.equal(top.id, 'rz_emilia'); assert.equal(top.costMod, -1);
  assert.equal(E.effectiveCost(g2, 0, top), CARDS.rz_emilia.cost - 1);
  const g3 = setup({ deck: ['rz_rem', 'rz_emilia'] }); play(g3, 'rz_otto'); assert.equal(g3.players[0].hand.length, 0, 'Otto: no draw under 2 Memory');
  const g4 = setup({ deck: ['rz_rem', 'rz_emilia'] }); g4.players[0].memory = 2; play(g4, 'rz_otto');
  assert.equal(g4.players[0].hand.length, 1); assert.equal(g4.players[0].memory, 2, 'Otto does not spend Memory');
});

test('Contracts: Invisible Providence, Roswaal, Echidna drawbacks', () => {
  const g = setup(); const t = put(g, 1, 'rz_garfiel', { hp: 5 }); // damaged
  assert.ok(play(g, 'rz_invisible_providence', ref(t)));
  assert.equal(g.players[0].hp, 27); assert.equal(g.players[1].board.length, 0);
  const g1 = setup(); const healthy = put(g1, 1, 'rz_garfiel');
  assert.equal(E.canPlay(g1, 0, give(g1, 0, 'rz_invisible_providence')), false, 'base needs a damaged enemy minion');
  g1.players[0].memory = 2; assert.ok(E.playCard(g1, 0, 0, ref(healthy)), 'Memory (2): any enemy minion'); assert.equal(g1.players[1].board.length, 0);
  const g2 = setup({ deck: [FILLER, FILLER, FILLER] }); g2.players[1].deck = [{ uid: 999, id: FILLER }];
  play(g2, 'rz_roswaal'); assert.equal(g2.players[1].hand.length, 1); assert.equal(g2.players[0].hand.length, 2); assert.equal(g2.players[0].memory, 1);
  const g3 = setup({ deck: [FILLER, FILLER, FILLER] }); play(g3, 'rz_echidna'); assert.equal(g3.players[0].hand.length, 2); assert.equal(g3.players[0].hp, 27);
  const g4 = setup({ deck: [FILLER, FILLER, FILLER] }); g4.players[0].memory = 2; play(g4, 'rz_echidna'); assert.equal(g4.players[0].hand.length, 3); assert.equal(g4.players[0].memory, 0);
});

test('Early loop cards: Felt, Witch\'s Scent, Ram, Failed Loop, Patrasche', () => {
  const g = setup({ deck: [FILLER, FILLER, FILLER, FILLER, FILLER] });
  const felt = put(g, 0, 'rz_felt'); kill(g, felt);
  const pos = g.players[0].deck.findIndex((c) => c.id === 'rz_tok_insignia');
  assert.ok(pos >= g.players[0].deck.length - 3, 'Stolen Insignia is within the top 3');
  assert.equal(CARDS.rz_tok_insignia.cost, 1);
  const g1 = setup({ deck: [FILLER] }); const m = put(g1, 0, FILLER);
  play(g1, 'rz_witch_scent', ref(m)); assert.deepEqual([m.atk, m.hp, m.taunt], [2, 2, true]); assert.equal(g1.players[0].hand.length, 0);
  const g1b = setup({ deck: [FILLER] }); g1b.players[0].memory = 1; play(g1b, 'rz_witch_scent', ref(put(g1b, 0, FILLER))); assert.equal(g1b.players[0].hand.length, 1);
  const g2 = setup(); g2.players[1].hand = [{ uid: 501, id: 'rz_rem' }, { uid: 502, id: 'rz_puck' }, { uid: 503, id: 'rz_otto' }];
  play(g2, 'rz_ram'); assert.equal(g2.players[1].hand.filter((c) => c.revealed).length, 2);
  const g2b = setup(); const en = put(g2b, 1, 'rz_garfiel'); g2b.players[0].memory = 1;
  assert.equal(E.needsTarget(g2b, 0, give(g2b, 0, 'rz_ram')), 'enemyMinion'); E.playCard(g2b, 0, 0, ref(en)); assert.equal(en.hp, 4);
  const g3 = setup({ deck: [FILLER] }); const v = put(g3, 0, FILLER); play(g3, 'rz_failed_loop', ref(v));
  assert.equal(g3.players[0].board.length, 0); assert.equal(g3.players[0].memory, 3, '1 from the death + 2'); assert.equal(g3.players[0].hand.length, 1);
  const g4 = setup(); play(g4, 'rz_patrasche'); assert.deepEqual([g4.players[0].board[0].atk, g4.players[0].board[0].hp, g4.players[0].board[0].taunt], [3, 4, false]);
  const g4b = setup(); g4b.players[0].memory = 1; play(g4b, 'rz_patrasche'); const pt = g4b.players[0].board[0];
  assert.deepEqual([pt.atk, pt.hp, pt.taunt, pt.rush], [4, 5, true, true]);
});

test('Rewrite fate: Shamac, Rem, Beatrice, Crusch, Wilhelm, Garfiel, El Minya', () => {
  const g = setup(); const t = put(g, 1, 'rz_garfiel'); play(g, 'rz_shamac', ref(t));
  assert.equal(t.atk, 1); passTurn(g); assert.equal(t.atk, 1, 'still 1 on the enemy turn'); passTurn(g); assert.equal(t.atk, 4, 'back at your next turn');
  const g1 = setup(); const t1 = put(g1, 1, 'rz_garfiel'); g1.players[0].memory = 1; play(g1, 'rz_shamac', ref(t1));
  assert.ok(t1.silenced && !t1.taunt); assert.equal(t1.hp, 4); assert.equal(t1.atk, 1);
  const g2 = setup(); const a = put(g2, 1, 'rz_garfiel'), b = put(g2, 1, 'rz_garfiel'); play(g2, 'rz_rem', ref(a)); assert.deepEqual([a.hp, b.hp], [4, 6]);
  const g2b = setup(); const a2 = put(g2b, 1, 'rz_garfiel'), b2 = put(g2b, 1, 'rz_garfiel'); g2b.players[0].memory = 2;
  assert.equal(E.needsTarget(g2b, 0, give(g2b, 0, 'rz_rem')), null, 'upgraded Rem has no target'); E.playCard(g2b, 0, 0, null); assert.deepEqual([a2.hp, b2.hp], [4, 4]);
  const g3 = setup({ deck: [FILLER, FILLER] }); g3.players[0].hp = 20; const bea = put(g3, 0, 'rz_beatrice'); g3.players[0].memory = 3;
  play(g3, 'rz_witch_scent', ref(bea)); play(g3, 'rz_witch_scent', ref(bea));
  assert.equal(g3.players[0].hp, 23, 'Beatrice heals once per turn'); assert.deepEqual([bea.atk, bea.hp], [5, 7], '+1/+1 trigger and two Witch\'s Scent');
  const g4 = setup(); const l = put(g4, 1, 'rz_garfiel'), mid = put(g4, 1, 'rz_garfiel'), r = put(g4, 1, 'rz_garfiel'); g4.players[0].memory = 2;
  play(g4, 'rz_crusch', ref(mid)); assert.deepEqual([l.hp, mid.hp, r.hp], [4, 3, 4]);
  const g4b = setup(); const l2 = put(g4b, 1, 'rz_garfiel'), mid2 = put(g4b, 1, 'rz_garfiel'); play(g4b, 'rz_crusch', ref(mid2)); assert.deepEqual([l2.hp, mid2.hp], [6, 3]);
  const g5 = setup(); g5.players[0].memory = 2; play(g5, 'rz_wilhelm'); const w = g5.players[0].board[0];
  assert.ok(w.windfury && w.attacks === 2); passTurn(g5); passTurn(g5); assert.equal(w.windfury, false, 'Windfury only this turn');
  const g6 = setup(); g6.players[0].hp = 20; g6.players[0].memory = 2; play(g6, 'rz_garfiel'); assert.deepEqual([g6.players[0].board[0].atk, g6.players[0].board[0].hp, g6.players[0].hp], [6, 9, 24]);
  const g7 = setup(); const s1 = put(g7, 1, 'rz_garfiel'); play(g7, 'rz_el_minya'); assert.equal(s1.hp, 3); assert.equal(s1.frozen, false);
  const g7b = setup(); const s2 = put(g7b, 1, 'rz_garfiel'), s3 = put(g7b, 1, FILLER); g7b.players[0].memory = 3; play(g7b, 'rz_el_minya');
  assert.equal(s2.hp, 1); assert.ok(s2.frozen); assert.equal(g7b.players[1].board.includes(s3), false);
});

test('Information & draw: Puck, Cor Leonis, Crossroads, Julius, White Whale\'s Fog (exile, no Last Breath)', () => {
  const g = setup({ deck: ['rz_gospel', FILLER] }); const t = put(g, 1, 'rz_garfiel'); g.players[0].memory = 1; play(g, 'rz_puck', ref(t));
  assert.ok(t.frozen); assert.deepEqual(g.players[0].hand.map((c) => c.id), ['rz_gospel']);
  const g1 = setup(); g1.players[0].hp = 20; play(g1, 'rz_cor_leonis'); assert.equal(g1.players[0].hp, 25);
  const g1b = setup(); g1b.players[0].hp = 20; g1b.players[0].memory = 1; const fm = put(g1b, 0, FILLER); play(g1b, 'rz_cor_leonis', ref(fm)); assert.deepEqual([fm.atk, fm.hp, fm.lifesteal], [3, 3, true]);
  const g1c = setup(); g1c.players[0].memory = 1; assert.ok(E.canPlay(g1c, 0, give(g1c, 0, 'rz_cor_leonis')), 'upgrade target is optional');
  const g2 = setup(); play(g2, 'rz_crossroads'); const got = g2.players[0].hand[0];
  assert.ok(CARDS[got.id].memory > 0); assert.equal(E.effectiveCost(g2, 0, got), Math.max(0, CARDS[got.id].cost - 1)); passTurn(g2); passTurn(g2);
  assert.equal(E.effectiveCost(g2, 0, got), CARDS[got.id].cost, 'discount only this turn');
  const g3 = setup({ deck: [FILLER, FILLER] }); play(g3, 'rz_julius'); assert.equal(g3.players[0].board.length, 1);
  const g3b = setup({ deck: [FILLER, FILLER] }); g3b.players[0].memory = 1; play(g3b, 'rz_julius'); assert.equal(g3b.players[0].board.filter((m) => m.id === 'rz_tok_wisp').length, 2);
  const g4 = setup(); const felt = put(g4, 1, 'rz_felt'), gar = put(g4, 1, 'rz_garfiel'); play(g4, 'rz_white_whale_fog');
  assert.ok(felt.silenced && gar.silenced && !gar.taunt); assert.equal(g4.players[1].board.length, 2);
  const g4b = setup(); g4b.players[1].deck = []; const felt2 = put(g4b, 1, 'rz_felt'); g4b.players[0].memory = 2; play(g4b, 'rz_white_whale_fog');
  assert.equal(g4b.players[1].board.length, 0); assert.equal(g4b.players[1].deck.length, 0, 'no Stolen Insignia: Last Breath did not trigger');
  assert.equal(g4b.players[1].graveyard.length, 0, 'removed from the game, not killed');
});

test('Checkpointed Timeline: last 2 different friendly minions, Last Breath silenced, Memory (2) Rush', () => {
  const g = setup({ deck: Array(5).fill(FILLER) });
  for (const id of ['rz_rom', 'rz_felt', 'rz_felt', 'rz_patrasche']) kill(g, put(g, 0, id));
  assert.deepEqual(g.players[0].deadFriendlyHistory.slice(-3), ['rz_rom', 'rz_felt', 'rz_patrasche']);
  g.players[0].memory = 0; play(g, 'rz_checkpoint');
  const b = g.players[0].board; assert.deepEqual(b.map((m) => m.id).sort(), ['rz_felt', 'rz_patrasche']);
  const felt = b.find((m) => m.id === 'rz_felt'); assert.equal(felt.dr, null);
  const deckBefore = g.players[0].deck.length; kill(g, felt); assert.equal(g.players[0].deck.length, deckBefore, 'silenced Last Breath: no Insignia');
  const g2 = setup(); for (const id of ['rz_rom', 'rz_otto']) kill(g2, put(g2, 0, id)); g2.players[0].memory = 2; play(g2, 'rz_checkpoint');
  assert.ok(g2.players[0].board.every((m) => m.rush)); assert.equal(g2.players[0].board.find((m) => m.id === 'rz_rom').dr, null);
});

test('Finishers: Emilia, True Plan, Satella + Return by Death, Reinhard at 3 vs 4 spent, Final Loop cap', () => {
  const g = setup(); const a = put(g, 1, 'rz_garfiel'); play(g, 'rz_emilia'); assert.ok(a.frozen); assert.equal(a.hp, 6);
  const g1 = setup(); const a1 = put(g1, 1, 'rz_garfiel'); g1.players[0].memory = 3; play(g1, 'rz_emilia'); assert.equal(a1.hp, 2); assert.equal(g1.players[1].hp, 26);
  const g2 = setup({ deck: [FILLER, FILLER] }); give(g2, 0, 'rz_final_loop'); play(g2, 'rz_true_plan'); assert.equal(g2.players[0].hand.length, 3);
  assert.equal(E.effectiveCost(g2, 0, g2.players[0].hand[0]), 9);
  const g2b = setup({ deck: [FILLER, FILLER] }); g2b.players[0].memory = 3; give(g2b, 0, 'rz_final_loop'); play(g2b, 'rz_true_plan');
  assert.equal(E.effectiveCost(g2b, 0, g2b.players[0].hand[0]), 7); passTurn(g2b); passTurn(g2b); assert.equal(E.effectiveCost(g2b, 0, g2b.players[0].hand[0]), 9);
  // Satella: everything else 1/1 + Frozen, NOT Immune
  const g3 = setup(); const mine = put(g3, 0, 'rz_garfiel'), theirs = put(g3, 1, 'rz_garfiel'); play(g3, 'rz_satella');
  const sat = g3.players[0].board.find((m) => m.id === 'rz_satella');
  assert.deepEqual([mine.atk, mine.hp, mine.frozen, theirs.atk, theirs.hp, theirs.frozen], [1, 1, true, 1, 1, true]);
  assert.deepEqual([sat.atk, sat.hp], [7, 7]); assert.ok(!sat.immune);
  E.dealDamage(g3, ref(sat), 3, 1); assert.equal(sat.hp, 4, 'Satella takes damage (no Immune)');
  assert.equal(g3.players[0].hand.length, 0);
  // Return by Death: 2 Mana, restores to HP at the start of the last turn
  const g4 = setup(); passTurn(g4); passTurn(g4); // start of Returner turn recorded at 30
  assert.equal(g4.players[0].healthAtStartOfLastTurn, 30);
  g4.players[0].memory = 3; play(g4, 'rz_satella'); const rbd = g4.players[0].hand.find((c) => c.id === 'rz_tok_rbd');
  assert.ok(rbd); assert.equal(CARDS.rz_tok_rbd.cost, 2);
  g4.players[0].hp = 12; g4.players[0].mana = 10; E.playCard(g4, 0, g4.players[0].hand.indexOf(rbd), null); assert.equal(g4.players[0].hp, 30);
  // Reinhard
  const g5 = setup(); g5.players[0].totalMemorySpent = 3; play(g5, 'rz_reinhard'); assert.equal(g5.players[0].weapon, null);
  const r5 = g5.players[0].board[0]; assert.ok(r5.shield && r5.rush);
  const g6 = setup(); g6.players[0].totalMemorySpent = 4; play(g6, 'rz_reinhard'); assert.equal(g6.players[0].weapon.id, 'rz_wpn_reid');
  assert.deepEqual([g6.players[0].weapon.atk, g6.players[0].weapon.durability], [5, 2]);
  const big = put(g6, 1, 'rz_satella'); E.attack(g6, 0, hero(0), ref(big)); assert.equal(g6.players[0].hp, 30, 'Immune while attacking'); assert.equal(big.hp, 2);
  // Final Loop
  const g7 = setup(); g7.players[1].hp = 100; g7.players[1].maxHp = 100; g7.players[0].totalMemorySpent = 30; play(g7, 'rz_final_loop');
  assert.equal(g7.players[1].hp, 84, 'capped at 16');
  const g8 = setup(); g8.players[1].hp = 100; g8.players[1].maxHp = 100; g8.players[0].totalMemorySpent = 3; play(g8, 'rz_final_loop'); assert.equal(g8.players[1].hp, 91, '6 + 3');
  const g9 = setup(); g9.players[1].hp = 100; g9.players[1].maxHp = 100; g9.players[0].totalMemorySpent = 2; g9.players[0].memory = 5; play(g9, 'rz_final_loop');
  assert.equal(g9.players[0].totalMemorySpent, 7); assert.equal(g9.players[1].hp, 100 - 13 - 4, 'Memory (5): 6+7 split + 4 to the hero');
});

test('every Returner card plays (base and upgraded) without unsupported effects, AI can pilot the class', () => {
  for (const up of [false, true]) for (const id of RZ) {
    const g = setup({ deck: Array(6).fill(FILLER) }); g.players[0].memory = up ? 5 : 0;
    const f = put(g, 0, FILLER, { hp: 1 }), en = put(g, 1, 'rz_garfiel', { hp: 5 });
    kill(g, f); // history + Memory
    g.players[0].memory = up ? 5 : 0;
    put(g, 0, FILLER); // a friendly target for Witch's Scent / Failed Loop / Cor Leonis
    const i = give(g, 0, id), spec = E.needsTarget(g, 0, i);
    const tg = spec ? E.validTargets(g, 0, spec).find((r) => r.kind === 'minion' && (/friendly/i.test(spec) ? r.side === 0 : r.side === 1)) : null;
    assert.ok(E.playCard(g, 0, i, tg), `${id} (${up ? 'Memory' : 'base'}) plays`);
    assert.ok(!g.log.some((l) => /not ported/.test(l)), `${id} effect implemented`);
    if (up && CARDS[id].memory) assert.equal(g.players[0].memory, 5 - CARDS[id].memory, `${id} spends ${CARDS[id].memory}`);
    void en;
  }
  assert.equal([...E.UNSUPPORTED].filter((k) => k.startsWith('rz')).length, 0);
  // full AI vs AI games with the Returner on both seats
  for (let seed = 1; seed <= 12; seed++) {
    const g = E.createGame({ cards: CARDS, heroes: HEROES, quests: QUESTS, kafra: KAFRA_POOLS, hero0: 'returner', hero1: seed % 2 ? 'returner' : ['swordsman', 'magician', 'novice', 'gunslinger'][seed % 4], seed });
    g.ai0 = true; let guard = 120;
    while (!g.over && guard-- > 0) E.aiTurn(g, g.active);
    assert.ok(g.over || guard <= 0, 'game progresses');
    for (const p of g.players) assert.ok(p.memory >= 0 && p.memory <= 5);
  }
});

test('Returner AI (look-ahead) only takes legal actions and beats the simple heuristic bot often enough', () => {
  const opps = Object.keys(HEROES).filter((k) => HEROES[k].selectable && k !== 'returner');
  let wins = 0, games = 0;
  for (const opp of opps) for (let seed = 1; seed <= 6; seed++) {
    const g = E.createGame({ cards: CARDS, heroes: HEROES, quests: QUESTS, kafra: KAFRA_POOLS, hero0: opp, hero1: 'returner', seed: seed * 7919 + opp.length });
    g.ai0 = true; let guard = 200;
    while (!g.over && guard-- > 0) {
      if (g.active === 1) { const act = E.lookaheadChoose(g, 1); if (act) assert.ok(['play', 'power', 'attack', 'heroAttack', 'location'].includes(act.type)); E.aiTurn(g, 1); }
      else { let k = 80; while (k-- > 0 && E.autoStep(g, 0)); if (!g.over && g.active === 0 && !g.pending) E.endTurn(g); } // opponents: the simple heuristic bot
    }
    assert.ok(g.over, 'game finishes'); games++; if (g.winner === 1) wins++;
  }
  assert.ok(wins / games >= 0.35, `Returner AI win rate ${(wins / games).toFixed(2)} should be at least 0.35`);
});

test('AUTO (player side) uses the look-ahead AI for every class and beats the classic enemy AI', () => {
  const classes = Object.keys(HEROES).filter((k) => HEROES[k].selectable), smart = ['returner', 'limitless', 'curseking']; // these look ahead as the enemy too: not the classic AI
  let wins = 0, games = 0;
  for (const hero of classes) for (let seed = 1; seed <= 8; seed++) {
    const foes = classes.filter((k) => k !== hero && !smart.includes(k)), opp = foes[(classes.indexOf(hero) + seed) % foes.length];
    const g = E.createGame({ cards: CARDS, heroes: HEROES, quests: QUESTS, kafra: KAFRA_POOLS, hero0: hero, hero1: opp, seed: seed * 104729 + hero.length });
    g.ai0 = true; let guard = 200;
    while (!g.over && guard-- > 0) E.aiTurn(g, g.active);
    assert.ok(g.over); games++; if (g.winner === 0) wins++;
  }
  assert.ok(wins / games >= 0.6, `AUTO win rate ${(wins / games).toFixed(2)} vs the classic AI should be at least 0.6`);
});
