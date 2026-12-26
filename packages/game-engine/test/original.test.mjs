// Cards that must do what the skill does in Ragnarok Online (checked on irowiki.org and divine-pride.net, 26 Dec 2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/index.js';
import { makeMinion } from '../src/state.js';
import { rzCandidates } from '../src/ai.js';
import { CARDS, HEROES, QUESTS, KAFRA_POOLS } from '../../shared-data/src/index.js';

const duel = () => { const g = E.createGame({ cards: CARDS, heroes: HEROES, quests: QUESTS, kafra: KAFRA_POOLS, hero0: 'acolyte', hero1: 'swordsman', seed: 5 }); Object.assign(g, { active: 0, turn: 9 }); for (const p of g.players) Object.assign(p, { hand: [], board: [], secrets: [], mana: 10, maxMana: 10, hp: 30, armor: 0 }); return g; };
const put = (g, side, id, x = {}) => { const m = { ...makeMinion(g, id, side), sick: false, attacks: 1, ...x }; g.players[side].board.push(m); return m; };
const play = (g, id, target = null) => { g.players[0].hand = [{ uid: g.uid++, id }]; assert.ok(E.playCard(g, 0, 0, target), id); }, ref = (m) => ({ side: m.side, kind: 'minion', uid: m.uid }), face = { side: 1, kind: 'hero' };

test('original: Lex Aeterna doubles the next damage, once', () => { const g = duel(), m = put(g, 1, 'neu_golem', { hp: 20, maxHp: 20, taunt: false }); g.cards = { ...CARDS, neu_golem: { ...CARDS.neu_golem, elem: undefined } };
  play(g, 'sig_lex_aeterna', ref(m)); assert.equal(m.aeterna, true); play(g, 'mg_light_b', ref(m)); assert.equal(m.hp, 14); play(g, 'mg_light_b', ref(m)); assert.equal(m.hp, 11); });
test('original: Suffragium makes only the next Spell cheaper', () => { const g = duel(), p = g.players[0]; play(g, 'ac_suffrag'); const s = { uid: g.uid++, id: 'mg_storm_g' }; assert.equal(E.effectiveCost(g, 0, s), CARDS.mg_storm_g.cost - 3); p.mana = 10; play(g, 'mg_storm_g'); assert.equal(E.effectiveCost(g, 0, s), CARDS.mg_storm_g.cost); });
test('original: Magnus Exorcismus burns Undead and Demons', () => { const g = duel(), a = put(g, 1, 'sw_endure', { hp: 9, maxHp: 9 }), b = put(g, 1, 'neu_ghoul', { hp: 9, maxHp: 9 }); play(g, 'ac_magnus'); const e = CARDS.ac_magnus.effect; assert.deepEqual([a.hp, b.hp], [9 - e.amount, 9 - e.vs.amount]); });
test('original: Kaizel brings back from death, Kaupe and Wind Walk dodge, Cicada leaves a body that dodges', () => { const g = duel(), m = put(g, 0, 'sw_endure'); play(g, 'sig_kaizel', ref(m)); assert.equal(m.reborn, true); play(g, 'sig_kaupe'); assert.ok(m.dodge && !m.shield); const n = put(g, 0, 'sw_endure'); play(g, 'ar_windwalk', ref(n)); assert.equal(n.dodge, true); play(g, 'sig_cicada_shed'); assert.equal(g.players[0].board.at(-1).dodge, true); });
test('original: Final Strike burns your own life but never kills you; Asura Strike and the spear are Neutral', () => { const g = duel(), p = g.players[0]; p.hp = 2; play(g, 'nj_final_s', face); assert.deepEqual([p.hp, g.players[1].hp], [1, 30 - CARDS.nj_final_s.effect.amount]); for (const id of ['sig_asura_strike', 'sig_tiger_cannon', 'sig_sonic_wave', 'sig_metallic_sound']) assert.ok(!CARDS[id].elem && !CARDS[id].effect.elem, id); });
test('original: Heat Barrel spends Coins, Adoramus weakens', () => { const g = duel(), p = g.players[0], m = put(g, 0, 'sw_endure'), a0 = m.atk; p.coins = 5; play(g, 'gs_heat_b'); assert.deepEqual([p.coins, m.atk], [3, a0 + 2]); const f = put(g, 1, 'sw_endure', { atk: 5, hp: 20, maxHp: 20 }); play(g, 'ac_adoramus', ref(f)); assert.deepEqual([f.atk, f.hp], [3, 16]); });
test('the bot sees every target on two full boards', () => { const g = duel(); for (const s of [0, 1]) for (let i = 0; i < 7; i++) put(g, s, 'sw_endure', { taunt: false }); g.players[0].hand = [{ uid: g.uid++, id: 'mg_light_b' }]; assert.equal(rzCandidates(g, 0).filter((a) => a.type === 'play').length, E.validTargets(g, 0, E.needsTarget(g, 0, 0)).length); });
