// Sung Jinwoo, the Shadow Monarch (src/sl.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { CARDS, HEROES } from '../../shared-data/src/index.js';
import * as E from '../src/index.js';
const Q = createRequire(import.meta.url)('../../shared-data/src/quests.json');
const duel = (foe = 'swordsman', seed = 5) => { const g = E.createGame({ cards: CARDS, heroes: HEROES, quests: Q.QUESTS, kafra: Q.KAFRA_POOLS, hero0: 'shadowmonarch', hero1: foe, seed }); g.active = 0; g.turn = 9; Object.assign(g.players[0], { hand: [], mana: 10, maxMana: 10 }); g.players[1].hand = []; g.events.length = 0; return g; };
const put = (g, side, id, o = {}) => { const d = CARDS[id], m = { uid: g.uid++, id, side, name: d.name, atk: d.atk, hp: d.hp, maxHp: d.hp, attacks: 1, sick: false, thorns: 0, spellDmg: 0, ...['taunt', 'shield', 'rush', 'lifesteal', 'windfury'].reduce((a, k) => ({ ...a, [k]: !!d[k] }), {}), ...o }; g.players[side].board.push(m); return m; };
const play = (g, id, target = null) => { const p = g.players[0]; p.mana = 10; p.hand.push({ uid: g.uid++, id }); return E.playCard(g, 0, p.hand.length - 1, target); };
const ref = (m) => ({ kind: 'minion', uid: m.uid, side: m.side }), face = { kind: 'hero', side: 1 }, ids = (g, s = 0) => g.players[s].board.map((m) => m.id.replace('tok_sl_shadow_', ''));
const kill = (g) => { const m = put(g, 1, 'rz_tok_wisp', { hp: 1 }); const a = put(g, 0, 'rz_tok_wisp', { atk: 1, hp: 9 }); E.attack(g, 0, ref(a), ref(m)); g.players[0].board = []; };

test('Shadow Souls: one per enemy minion that dies, ten at most, only for Jinwoo', () => {
  const g = duel(); kill(g); assert.equal(g.players[0].shadowSouls, 1); assert.equal(g.players[1].shadowSouls, 0); assert.ok(E.enemyDied(g, 0) && !E.enemyDied(g, 1)); for (let i = 0; i < 12; i++) kill(g); assert.equal(g.players[0].shadowSouls, E.SOULS_MAX);
  E.endTurn(g); assert.ok(!E.enemyDied(g, 0)); // only "this turn"
});
test('Arise!: a Knight for free after a kill, a Knight for a soul, else Infantry; a full board costs nothing', () => {
  const g = duel(), p = g.players[0]; E.usePower(g, 0, null); assert.deepEqual(ids(g), ['infantry']); p.powerUsed = false; p.board = []; p.shadowSouls = 2; E.usePower(g, 0, null); assert.deepEqual([ids(g), p.shadowSouls], [['knight'], 1]);
  p.powerUsed = false; kill(g); E.usePower(g, 0, null); assert.deepEqual([ids(g), p.shadowSouls], [['knight'], 2]); // the kill gave one, the Knight took none
  p.powerUsed = false; p.board = []; for (let i = 0; i < 7; i++) put(g, 0, 'rz_tok_wisp'); const mana = p.mana; assert.equal(E.powerUsable(g, 0), false); assert.equal(E.usePower(g, 0, null), false); assert.equal(p.mana, mana);
});
test('spells: Daily Quest, Shadow Extraction, Vital Strike, Mutilate, Ruler\'s Authority', () => {
  let g = duel(), p = g.players[0]; p.hp = 20; play(g, 'sl_daily_quest'); assert.deepEqual([p.hp, p.shadowSouls, p.hand.length], [20, 1, 1]); play(g, 'sl_daily_quest'); assert.deepEqual([p.hp, p.shadowSouls], [24, 2]);
  g = duel(); play(g, 'sl_shadow_infantry'); assert.deepEqual(ids(g), ['infantry', 'infantry']); g = duel(); kill(g); play(g, 'sl_shadow_infantry'); assert.deepEqual(ids(g), ['knight', 'knight']);
  g = duel(); play(g, 'sl_vital_strike', face); assert.deepEqual([g.players[1].hp, g.players[0].shadowSouls], [26, 1]); play(g, 'sl_vital_strike', face); assert.deepEqual([g.players[1].hp, g.players[0].shadowSouls], [23, 1]);
  g = duel(); play(g, 'sl_mutilate'); assert.equal(g.players[1].hp, 22);
  g = duel(); const a = put(g, 1, 'rz_tok_wisp', { hp: 9, maxHp: 9 }), b = put(g, 1, 'rz_tok_wisp', { hp: 2, maxHp: 2 }); play(g, 'sl_rulers_authority'); assert.ok(a.hp === 6 && a.frozen && b.hp <= 0); assert.equal(g.players[0].shadowSouls, 3); // two, and one for the dead
});
test('Bloodlust wears off at the end of the turn; Shadow Exchange returns a cheaper card and leaves a Mage', () => {
  let g = duel(); const mine = put(g, 0, 'rz_tok_wisp', { atk: 1, hp: 1, maxHp: 1 }), his = put(g, 1, 'rz_tok_wisp', { atk: 5, hp: 5 }); play(g, 'sl_stealth', ref(mine)); assert.deepEqual([mine.atk, mine.hp, mine.stealth, his.atk], [3, 2, true, 3]); E.endTurn(g); assert.equal(his.atk, 5);
  g = duel(); const beru = put(g, 0, 'sl_beru'); play(g, 'sl_shadow_exchange', ref(beru)); const back = g.players[0].hand.find((c) => c.id === 'sl_beru'); assert.deepEqual(ids(g), ['mage']); assert.equal(E.effectiveCost(g, 0, back), CARDS.sl_beru.cost - 2); assert.equal(g.players[0].graveyard.length, 0);
});
test('weapons: the fang weakens, Knight Killer swings twice and breaks guards, Kamish rolls over everyone', () => {
  let g = duel(), p = g.players[0]; play(g, 'sl_kasaka_fang'); const m = put(g, 1, 'rz_tok_wisp', { atk: 3, hp: 9, maxHp: 9 }); E.attack(g, 0, { kind: 'hero', side: 0 }, ref(m)); assert.deepEqual([m.hp, m.atk], [9 - CARDS.sl_kasaka_fang.atk - 1, 2]);
  g = duel(); p = g.players[0]; play(g, 'sl_knight_killer'); assert.equal(p.heroAttacks, 2); g.players[1].armor = 1; E.attack(g, 0, { kind: 'hero', side: 0 }, face); assert.equal(g.players[1].hp, 26); E.attack(g, 0, { kind: 'hero', side: 0 }, face); assert.equal(g.players[1].hp, 23); assert.equal(p.weapon.durability, CARDS.sl_knight_killer.durability - 2);
  g = duel(); p = g.players[0]; p.hp = 10; play(g, 'sl_kamish_wrath'); const x = put(g, 1, 'rz_tok_wisp', { hp: 9, taunt: false }); E.attack(g, 0, { kind: 'hero', side: 0 }, face); assert.deepEqual([g.players[1].hp, x.hp, p.hp], [24, 7, 14]);
});
test('the generals: Iron, Tank, Tusk, Igris, Kaisel, Beru, Bellion', () => {
  let g = duel(), p = g.players[0]; const iron = put(g, 0, 'sl_iron', { shield: false }), e = put(g, 1, 'rz_tok_wisp', { atk: 1, hp: 9, sick: false }); E.attack(g, 0, ref(iron), ref(e)); assert.equal(p.armor, CARDS.sl_iron.armorOnHit);
  g = duel(); play(g, 'sl_tank'); assert.deepEqual(ids(g), ['sl_tank', 'tok_sl_ice_bear']); g = duel(); const f = put(g, 1, 'rz_tok_wisp', { hp: 9, maxHp: 9 }); play(g, 'sl_tusk'); assert.equal(f.hp, 7);
  g = duel(); put(g, 1, 'rz_tok_wisp'); play(g, 'sl_igris'); assert.equal(g.players[0].board[0].windfury, false); g = duel(); g.players[0].shadowSouls = 3; play(g, 'sl_igris'); assert.ok(g.players[0].board[0].windfury && g.players[0].board[0].attacks === 2 && g.players[0].shadowSouls === 3);
  g = duel(); p = g.players[0]; p.deck = [{ uid: 1e6, id: 'sl_tusk' }, { uid: 1e6 + 1, id: 'sl_kasaka_fang' }]; play(g, 'sl_kaisel'); assert.deepEqual(p.hand.map((c) => [c.id, E.effectiveCost(g, 0, c)]), [['sl_tusk', CARDS.sl_tusk.cost - 2]]);
  g = duel(); p = g.players[0]; p.hp = 5; const b = put(g, 0, 'sl_beru'), prey = put(g, 1, 'rz_tok_wisp', { hp: 1, atk: 1 }); E.attack(g, 0, ref(b), ref(prey)); assert.deepEqual([b.atk, b.hp, p.hp], [8, 7, 14]); // Lifesteal 6 and the feast 3
  g = duel(); put(g, 0, 'rz_tok_wisp', { atk: 1, hp: 1, maxHp: 1 }); play(g, 'sl_bellion'); assert.deepEqual(g.players[0].board.map((m) => [m.atk, m.hp]), [[3, 3], [CARDS.sl_bellion.atk, CARDS.sl_bellion.hp], [4, 4], [4, 4]]);
});
test("Monarch's Domain: the costliest of the fallen come back, as many as the card says, everyone is stronger and may fight", () => {
  const g = duel(), p = g.players[0]; p.graveyard = ['sl_tank', 'rz_tok_wisp', 'sl_beru', 'sl_igris']; play(g, 'sl_monarchs_domain'); const D = CARDS.sl_monarchs_domain.effect; assert.deepEqual(ids(g), ['sl_beru', 'sl_igris', 'sl_tank'].slice(0, D.raise)); assert.ok(p.board.every((m) => m.rush && m.atk === CARDS[m.id].atk + D.up && m.hp === CARDS[m.id].hp + D.up)); assert.equal(g.players[1].hp, 30 - D.dmg); for (const t of [CARDS.sl_monarchs_domain.text, CARDS.sl_monarchs_domain.textTH]) assert.ok(t.includes(`+${D.up}/+${D.up}`) && t.includes(` ${D.raise} `) && t.includes(` ${D.dmg} `), t);
});
test('the souls belong to the save and to the online view; 40 matches against every class end without an error', () => {
  const g = duel(); g.players[0].shadowSouls = 4; const h = E.loadGame(JSON.parse(JSON.stringify(E.saveGame(g))), { cards: CARDS, heroes: HEROES, quests: Q.QUESTS, kafra: Q.KAFRA_POOLS }); assert.equal(h.players[0].shadowSouls, 4);
  const foes = Object.keys(HEROES).filter((k) => HEROES[k].selectable); for (let i = 0; i < 40; i++) { const m = E.createGame({ cards: CARDS, heroes: HEROES, quests: Q.QUESTS, kafra: Q.KAFRA_POOLS, hero0: i % 2 ? foes[i % foes.length] : 'shadowmonarch', hero1: i % 2 ? 'shadowmonarch' : foes[i % foes.length], seed: i + 1 }); m.ai0 = true; for (let t = 0; t < 160 && !m.over; t++) E.aiTurn(m, m.active); assert.ok(m.over, `match ${i}`); for (const p of m.players) assert.ok(p.board.length <= 7 && p.hand.length <= 10 && p.shadowSouls >= 0 && p.shadowSouls <= 10); }
});
