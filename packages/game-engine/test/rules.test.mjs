// Core rule regressions (Hearthstone parity). Each test plays real actions through the public API.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/index.js';
import { CARDS, HEROES, QUESTS } from '../../shared-data/src/index.js';
import { newGame } from './fuzz-lib.mjs';
import { dealDamage, silenceMinion } from '../src/combat.js';

const VANILLA = 'nv_por_bud'; // stats are overridden, only a body is needed
function setup({ opp = 'swordsman', me = 'swordsman' } = {}) {
  const g = newGame(me, opp, 7);
  for (const p of g.players) { p.hand = []; p.board = []; p.secrets = []; p.quest = null; p.weapon = null; p.armor = 0; p.mana = p.maxMana = 10; }
  g.events = []; return g;
}
const give = (g, side, id) => g.players[side].hand.push({ uid: g.uid++, id }) - 1;
const play = (g, id, target = null, side = g.active) => E.playCard(g, side, give(g, side, id), target);
const put = (g, side, over = {}, id = VANILLA) => {
  const m = { uid: g.uid++, id, side, name: CARDS[id].name, isLocation: false, atk: 1, hp: 1, maxHp: over.hp || 1, attacks: 1, sick: false, frozen: false, thorns: 0, spellDmg: 0, dr: null, ...over };
  g.players[side].board.push(m); return m;
};
const ref = (m) => ({ side: m.side, kind: 'minion', uid: m.uid }), hero = (side) => ({ side, kind: 'hero' });
const swing = (g, m, t) => E.attack(g, m.side, ref(m), t);
const types = (g) => g.events.map((e) => e.type);
const branchQuest = Object.keys(QUESTS).find((k) => (QUESTS[k].branches || []).length >= 2);

test('a trap that kills the attacker never leaves a job choice open on the opponent\'s turn', () => {
  const g = setup(), q = QUESTS[branchQuest];
  g.players[0].quest = { id: branchQuest, progress: q.goal }; // finished by this action
  g.players[1].secrets = [{ uid: g.uid++, id: 'ar_landmine' }];
  const a = put(g, 0, { atk: 2, hp: 1 });
  assert.ok(swing(g, a, hero(1)));
  assert.equal(g.players[0].board.length, 0, 'the trap killed it');
  assert.equal(g.pending && g.pending.type, 'branch', 'asked at once, on the player\'s own turn');
  E.resolvePending(g, 0); assert.equal(g.pending, null);
});
test('a quest finished during the opponent\'s turn asks at the start of the owner\'s next turn', () => {
  const g = setup(), q = QUESTS[branchQuest];
  E.endTurn(g); g.players[0].quest = { id: branchQuest, progress: q.goal };
  assert.ok(play(g, 'ember_coin', null, 1)); assert.equal(g.pending, null, 'the opponent is not blocked');
  E.endTurn(g); assert.equal(g.active, 0); assert.equal(g.pending.type, 'branch');
});
test('boss Phase 2 damage removes the minions it kills', () => {
  const boss = Object.keys(HEROES).find((k) => HEROES[k].boss && (HEROES[k].p2Effect || {}).aoe >= 2);
  const g = setup({ opp: boss }); const weak = put(g, 0, { hp: 1 }), hitter = put(g, 0, { atk: 3, hp: 30 });
  g.players[1].board = []; g.players[1].hp = Math.floor(g.players[1].maxHp / 2) + 1;
  swing(g, hitter, hero(1));
  assert.ok(g.players[1].enraged); assert.ok(!g.players[0].board.includes(weak));
  assert.ok(g.events.some((e) => e.type === 'die' && e.uid === weak.uid));
});
test('both heroes at 0 in the same action is a draw', () => {
  const g = setup(); g.players[0].hp = 2; g.players[1].hp = 2;
  const mine = put(g, 0, { atk: 5, hp: 1 }, 'mc_self_des'), theirs = put(g, 1, { atk: 5, hp: 1 }, 'mc_self_des');
  mine.dr = CARDS.mc_self_des.deathrattle; theirs.dr = CARDS.mc_self_des.deathrattle;
  swing(g, mine, ref(theirs)); assert.ok(g.over); assert.equal(g.winner, -1);
});
test('simultaneous deaths: all bodies leave first, then Deathrattles use the free space', () => {
  const g = setup(); const egg = { dr: { kind: 'summon', token: 'tok_poring', n: 2 }, hp: 1 };
  for (let i = 0; i < 7; i++) put(g, 1, i < 2 ? egg : { hp: 1 });
  play(g, 'mg_fire_ball');
  assert.equal(g.players[1].board.length, 4); assert.ok(g.players[1].board.every((m) => m.id === 'tok_poring'));
  const t = types(g); assert.ok(t.lastIndexOf('die') < t.indexOf('deathrattle'));
});
test('Silence removes Charge and the extra Windfury attack', () => {
  const g = setup(); const c = put(g, 1, { hp: 3, charge: true, sick: true, windfury: true, attacks: 2 });
  play(g, 'ac_lex_div', ref(c)); assert.equal(c.charge, false); assert.equal(c.attacks, 1); assert.equal(c.windfury, false);
});
test('Windfury gives exactly one more attack', () => {
  const g = setup(); const m = put(g, 0, { atk: 1, hp: 9 }); put(g, 1, { hp: 40 });
  assert.ok(swing(g, m, hero(1))); assert.equal(E.minionCanAttack(g, m), false);
  play(g, 'sw_twohand', ref(m)); assert.equal(m.attacks, 1); assert.ok(swing(g, m, hero(1))); assert.equal(E.minionCanAttack(g, m), false);
});
test('Freeze: misses one attack, then thaws at the end of the owner\'s turn', () => {
  const g = setup(); const foe = put(g, 1, { atk: 2, hp: 9 }); g.players[1].weapon = { id: 'x', name: 'x', atk: 2, durability: 5 };
  play(g, 'sig_diamond_dust'); assert.ok(foe.frozen); // frozen on my turn
  E.endTurn(g); assert.ok(foe.frozen, 'visibly frozen during its turn'); assert.equal(E.minionCanAttack(g, foe), false);
  E.endTurn(g); assert.equal(foe.frozen, false); E.endTurn(g); assert.ok(E.minionCanAttack(g, foe));
});
test('Freeze after attacking lasts through the next own turn', () => {
  const g = setup(); const m = put(g, 0, { atk: 1, hp: 9 }); const cold = put(g, 1, { atk: 1, hp: 9, freezeAttacker: true });
  swing(g, m, ref(cold)); assert.ok(m.frozen);
  E.endTurn(g); assert.ok(m.frozen); E.endTurn(g); assert.ok(m.frozen); assert.equal(E.minionCanAttack(g, m), false);
  E.endTurn(g); assert.equal(m.frozen, false);
});
test('Quagmire never raises a 0-Attack minion', () => {
  const g = setup(); const zero = put(g, 1, { atk: 0, hp: 5 }), three = put(g, 1, { atk: 3, hp: 5 }), one = put(g, 1, { atk: 1, hp: 5 });
  play(g, 'sig_quagmire'); assert.deepEqual([zero.atk, three.atk, one.atk], [0, 2, 1]);
});
test('two choices from one action are asked one after the other', () => {
  const g = setup({ me: 'returner' }); g.players[0].hand = [];
  const q = QUESTS[branchQuest]; g.players[0].heroId = 'swordsman'; g.players[0].quest = { id: branchQuest, progress: q.goal };
  play(g, 'ro_old_card_album'); assert.equal(g.pending.type, 'discover');
  E.resolvePending(g, g.pending.choices[0]); assert.equal(g.pending.type, 'branch', 'the job path is still asked');
});
test('the look-ahead copy hides deck order, except a card the player put on top', () => {
  const g = setup(); const p = g.players[0], order = p.deck.map((c) => c.uid).join();
  const c = E.previewCopy(g, 0, 5);
  assert.notEqual(c.players[0].deck.map((x) => x.uid).join(), order); assert.equal(p.deck.map((x) => x.uid).join(), order, 'the real deck is untouched');
  p.knownTop = p.deck.at(-1).uid; assert.equal(E.previewCopy(g, 0, 5).players[0].deck.at(-1).uid, p.knownTop);
});
test('a minion played from hand emits play, then summon, then its Battlecry damage', () => {
  const id = Object.keys(CARDS).find((k) => CARDS[k].type === 'minion' && !CARDS[k].token && (CARDS[k].battlecry || {}).kind === 'damage' && CARDS[k].battlecry.target);
  const g = setup(); put(g, 1, { hp: 20 }); play(g, id, hero(1));
  const t = types(g); assert.ok(t.indexOf('play') < t.indexOf('summon') && t.indexOf('summon') < t.indexOf('dmg'), t.join());
});
test('damage events carry Health and Armor before and after', () => {
  const g = setup(); g.players[1].armor = 2; const m = put(g, 0, { atk: 5, hp: 9 }); swing(g, m, hero(1));
  const e = g.events.find((x) => x.type === 'dmg'); assert.deepEqual([e.hp0, e.armor0, e.hp, e.armor], [30, 2, 27, 0]);
});
test('every tribe is card data (the UI shows what the engine uses)', () => {
  const ok = ['Dragon', 'Undead', 'Demon', 'Insect', 'Angel', 'Formless', 'Brute', 'Plant', 'Demi-Human'];
  for (const [id, d] of Object.entries(CARDS)) if (d.tribe) assert.ok(ok.includes(d.tribe) && d.type === 'minion', id);
  // checked against the pre-renewal rAthena mob_db
  for (const [id, t] of Object.entries({ sw_spear_m: 'Demi-Human', ar_charge_a: 'Demon', gs_quick_d: 'Undead', nj_sh_scr: 'Formless', nj_cicada: 'Demon', tk_lunar_p: 'Demon', neu_ktullanux: 'Brute' })) assert.equal(CARDS[id].tribe, t, id);
});
test('the log counter keeps growing after the log is full', () => {
  const g = setup(); for (let i = 0; i < 300; i++) play(g, 'ember_coin'); assert.equal(g.log.length, 120); assert.ok(g.logSeq > 250);
});
test('cards and powers that say Freeze do Freeze; follow-up arrows deal the printed 1 damage', () => {
  let g = setup(); let m = put(g, 1, { hp: 9 }), other = put(g, 1, { hp: 9, shield: true });
  play(g, 'mg_storm_g'); assert.ok(m.frozen && other.frozen); assert.equal(m.hp, 6); assert.equal(other.hp, 9);
  for (const id of ['mg_cold_bolt', 'nj_watery', 'sig_ankle_snare']) { g = setup(); m = put(g, 1, { hp: 9 }); play(g, id, ref(m)); assert.ok(m.frozen, id); }
  g = setup(); m = put(g, 1, { hp: 30 }); give(g, 0, 'nv_por_bud'); give(g, 0, 'ar_fas'); give(g, 0, 'nv_por_bud'); E.playCard(g, 0, 1, ref(m)); // in the middle of the hand: no Outcast assert.equal((30 - m.hp) + (30 - g.players[1].hp), 6); // 4 + 1 + 1
  g = setup(); play(g, 'sig_unlimit'); assert.equal(g.players[1].hp, 27);
});
test('a Deathrattle summons where its minion stood, in order, also when neighbours die together', () => {
  const g = setup(), ids = () => g.players[1].board.map((m) => m.id === 'tok_poring' ? 'P' : m.name);
  const row = [['A', 5], ['x', 1, 2], ['B', 5], ['y', 1, 1], ['z', 1, 1]].map(([name, hp, n]) => put(g, 1, { name, hp, dr: n ? { kind: 'summon', token: 'tok_poring', n } : null }));
  play(g, 'mg_fire_ball'); assert.deepEqual(ids(), ['A', 'P', 'P', 'B', 'P', 'P']); assert.equal(row.length, 5);
  const uids = g.players[1].board.map((m) => m.uid); assert.ok(uids[1] < uids[2], 'left to right');
});
test('the aim preview explains the element bonus on both sides, and matches the real hit', () => {
  const by = (el) => Object.keys(CARDS).find((k) => CARDS[k].type === 'minion' && E.elementOf(CARDS[k]) === el && !CARDS[k].thorns);
  const g = setup(), fire = put(g, 0, { atk: 4, hp: 20 }, by('fire')), wind = put(g, 1, { atk: 3, hp: 20 }, by('wind')), water = put(g, 1, { atk: 3, hp: 20 }, by('water'));
  const look = (t) => E.previewAction(g, 0, { type: 'attack', from: ref(fire), target: ref(t) }).adv;
  assert.deepEqual(look(wind), [{ ref: ref(wind), ae: 'fire', te: 'wind', base: 4, amt: 6 }], 'fire beats wind');
  assert.deepEqual(look(water), [{ ref: ref(fire), ae: 'water', te: 'fire', base: 3, amt: 5 }], 'water strikes back harder');
  swing(g, fire, ref(wind)); assert.equal(wind.hp, 14); assert.equal(fire.hp, 17);
});
test('the aim preview shows the Health everyone will have, and stays silent about random results', () => {
  const g = setup(), a = put(g, 0, { atk: 6, hp: 5 }), t = put(g, 1, { atk: 2, hp: 9 }), other = put(g, 1, { hp: 4 });
  const see = (action) => E.previewAction(g, 0, action).hp.map((x) => [x.ref.uid || 'hero' + x.ref.side, x.hp, x.armor]);
  assert.deepEqual(see({ type: 'attack', from: ref(a), target: ref(t) }), [[a.uid, 3, 0], [t.uid, 3, 0]]);
  a.atk = 20; assert.deepEqual(see({ type: 'attack', from: ref(a), target: ref(t) }), [[a.uid, 3, 0], [t.uid, 0, 0]], 'a kill reads 0');
  a.atk = 6; g.players[1].armor = 4; assert.deepEqual(see({ type: 'attack', from: ref(a), target: hero(1) }), [['hero1', 28, 0]], 'Armor first');
  t.shield = true; assert.deepEqual(see({ type: 'attack', from: ref(a), target: ref(t) }), [[a.uid, 3, 0]], 'Divine Shield: no change');
  assert.equal(t.hp, 9); assert.equal(other.hp, 4);
});
test('every Legendary minion has its own entrance', async () => {
  const { entryOf, entryFrames } = await import('../../../apps/web-client/src/classic/stage/entries.js');
  const kinds = new Set();
  for (const d of Object.values(CARDS)) { if (d.type !== 'minion') continue; const legend = d.rarity === 'legend', e = entryOf(d, legend, E.elementOf(d)); if (legend) { assert.ok(e.big && e.kind !== 'drop', d.id); kinds.add(e.kind); } if (e.kind !== 'drop') assert.ok(entryFrames(e.kind, e.hit).frames.length >= 3, d.id); }
  assert.ok(kinds.size >= 8, [...kinds].join());
});

// ---------- Reborn, Elusive, Overload, Outcast, Overheal ----------
test('Reborn: back once with 1 Health, in its own place, after its Last Breath; Silence removes it', () => {
  const g = setup(); put(g, 1, { hp: 9 }); const m = put(g, 1, { hp: 2, reborn: true, id: 'tk_sol_bar', dr: { kind: 'summon', token: 'tok_poring', n: 1 } }, 'tk_sol_bar'); put(g, 1, { hp: 9 });
  play(g, 'mg_fire_ball'); const b = g.players[1].board; assert.deepEqual(b.map((x) => x.id), [VANILLA, 'tok_poring', 'tk_sol_bar', VANILLA]);
  assert.equal(b[2].hp, 1); assert.equal(b[2].reborn, false); assert.notEqual(b[2].uid, m.uid);
  play(g, 'mg_fire_ball'); assert.equal(g.players[1].board.length, 2, 'the second death is final');
  const h = setup(), s = put(h, 1, { hp: 2, reborn: true }); E.silenceMinion(h, ref(s)); play(h, 'mg_fire_ball'); assert.equal(h.players[1].board.length, 0);
});
test('Elusive: no Spell or Hero Power can aim at it, attacks and Arrivals can', () => {
  const g = setup({ me: 'magician' }), m = put(g, 1, { hp: 9, elusive: true }), a = put(g, 0, { atk: 2, hp: 5 });
  assert.equal(play(g, 'mg_light_b', ref(m)), false); assert.equal(E.usePower(g, 0, ref(m)), false); assert.equal(m.hp, 9);
  assert.ok(play(g, 'mc_hammer_f', ref(m))); assert.equal(m.hp, 7); assert.ok(swing(g, a, ref(m))); assert.equal(m.hp, 5);
  play(g, 'mg_fire_ball'); assert.equal(m.hp, 3, 'an area spell still hits it');
});
test('Overload: the Mana is locked for the next turn only', () => {
  const g = setup(); play(g, 'mg_storm_g'); const p = g.players[0], n = CARDS.mg_storm_g.overload; assert.equal(p.overload, n);
  E.endTurn(g); E.endTurn(g); assert.equal(p.overloaded, n); assert.equal(p.mana, p.maxMana - n); E.endTurn(g); E.endTurn(g); assert.equal(p.mana, p.maxMana);
});
test('Outcast: only from either end of the hand', () => {
  const at = (i) => { const g = setup(), p = g.players[0]; ['nv_por_bud', 'nv_por_bud', 'nv_por_bud'].forEach((id) => give(g, 0, id)); p.hand.splice(i, 0, { uid: g.uid++, id: 'ar_f_scout' }); E.playCard(g, 0, i, null); return p.hand.length; };
  assert.equal(at(0), 5); assert.equal(at(3), 5); assert.equal(at(1), 4);
});
test('Overheal: healing past full Health triggers it', () => {
  const g = setup(), p = g.players[0], m = put(g, 0, { hp: 4, overheal: CARDS.ac_pneuma.overheal }); m.hp = 2; E.heal(g, ref(m), 2, 0); assert.equal(p.armor, 0); E.heal(g, ref(m), 1, 0); assert.equal(p.armor, 2);
});
test('empty deck: fatigue grows by one each draw, but costs the climber at most 3 in the Endless Tower', () => {
  const run = (opp) => { const g = newGame('archer', opp, 3); return [0, 1].map((s) => { const p = g.players[s]; p.deck = []; p.hp = p.maxHp = 99; p.armor = 0; const d = []; for (let i = 0; i < 4; i++) { const b = p.hp; E.draw(g, s); d.push(b - p.hp); } return d; }); };
  assert.deepEqual(run('magician'), [[1, 2, 3, 4], [1, 2, 3, 4]]); assert.deepEqual(run('boss_eddga'), [[1, 2, 3, 3], [1, 2, 3, 4]]);
});
test('RO jobs: a 2nd job starts the quest of its 3rd job by itself, and every 2nd job has a 3rd one to reach', () => {
  const second = Object.keys(HEROES).filter((k) => HEROES[k].tier === 2); assert.ok(second.length >= 14);
  for (const k of second) { const q = QUESTS[HEROES[k].nextQuest]; assert.ok(q && HEROES[q.evolveTo] && HEROES[q.evolveTo].tier === 3, k); }
  const g = newGame('swordsman', 'magician', 5), p = g.players[0]; g.ai0 = false; p.hand = [{ uid: g.uid++, id: 'job_knight', job: { q: 'q_knight', branch: 0 } }]; p.mana = p.maxMana = 10; g.active = 0; g.pending = null;
  assert.ok(E.playCard(g, 0, 0, null)); assert.equal(p.heroId, 'knight'); assert.deepEqual(p.quest, { id: 'q_rune_knight', progress: 0 }); assert.ok(g.events.some((e) => e.type === 'queststart' && e.side === 0));
  p.hand = []; E.trackQuest(g, 0, 'damage_dealt', 50); g.players[1].hp = 30; E.endTurn(g); assert.equal(p.quest, null); const i = p.hand.findIndex((c) => c.id === 'job_rune_knight'); assert.ok(i >= 0);
  g.active = 0; g.pending = null; p.mana = 10; assert.ok(E.playCard(g, 0, i, null)); assert.equal(p.heroId, 'rune_knight'); assert.equal(p.quest, null, 'nothing after the 3rd job');
});

// ---------- Block X and Thorns X ----------
test('Block X: the first attack against it each turn deals X less, before Divine Shield; spells and other damage are not attacks', () => {
  const g = setup(); const wall = put(g, 1, { atk: 0, hp: 20, block: 2 }), hits = [put(g, 0, { atk: 5, hp: 20 }), put(g, 0, { atk: 5, hp: 20 }), put(g, 0, { atk: 5, hp: 20 })];
  swing(g, hits[0], ref(wall)); assert.equal(wall.hp, 17); swing(g, hits[1], ref(wall)); assert.equal(wall.hp, 12); // only the first one
  g.turn++; dealDamage(g, ref(wall), 3, 0, {}); assert.equal(wall.hp, 9); swing(g, hits[2], ref(wall)); assert.equal(wall.hp, 6); // damage that is no attack neither is lowered nor uses it up; a new turn brings it back
  const low = put(g, 1, { atk: 0, hp: 5, block: 2, shield: true }), weak = put(g, 0, { atk: 2, hp: 9, poison: true }), next = put(g, 0, { atk: 2, hp: 9 }); swing(g, weak, ref(low)); assert.ok(low.shield && low.hp === 5); swing(g, next, ref(low)); assert.ok(!low.shield && low.hp === 5); // all of it stopped: Divine Shield stays and Poisonous does nothing
  const mine = put(g, 0, { atk: 1, hp: 9, block: 2 }), foe = put(g, 1, { atk: 3, hp: 9 }); swing(g, mine, ref(foe)); assert.equal(mine.hp, 6); // striking first is not being attacked
  silenceMinion(g, ref(wall)); assert.equal(wall.block, 0);
});
test('Thorns X: hurts a minion and a Hero with a weapon that attack it, after the normal blow; not a dead attacker, not one that is Immune while attacking', () => {
  const g = setup(); const bush = put(g, 1, { atk: 2, hp: 30, thorns: 3 }), m = put(g, 0, { atk: 1, hp: 9 }); swing(g, m, ref(bush)); assert.equal(m.hp, 4);
  const arm = (o = {}) => Object.assign(g.players[0], { weapon: { name: 'Blade', id: 'wpn_claymore', atk: 1, durability: 3, ...o }, heroAttacks: 1, hp: 30, armor: 0, frozen: false });
  arm(); assert.ok(E.attack(g, 0, { kind: 'hero', side: 0 }, ref(bush))); assert.equal(g.players[0].hp, 25); arm({ immuneAttack: true }); E.attack(g, 0, { kind: 'hero', side: 0 }, ref(bush)); assert.equal(g.players[0].hp, 30);
  const weak = put(g, 0, { atk: 1, hp: 2 }); g.events.length = 0; swing(g, weak, ref(bush)); assert.ok(!g.events.some((e) => e.type === 'thorns'));
});
test('Dodge and Parry: the first attack misses, once; Parry gives the attacker its own blow instead of the usual answer; spells go through', () => {
  const g = setup(), d = put(g, 1, { atk: 2, hp: 9, dodge: true }), m = [put(g, 0, { atk: 4, hp: 9, poison: true }), put(g, 0, { atk: 4, hp: 9 })];
  dealDamage(g, ref(d), 1, 0, {}); assert.ok(d.dodge && d.hp === 8); swing(g, m[0], ref(d)); assert.deepEqual([d.hp, d.dodge, m[0].hp], [8, false, 7]); swing(g, m[1], ref(d)); assert.equal(d.hp, 4);
  const p = put(g, 1, { atk: 1, hp: 9, parry: true, thorns: 1, shield: true }), big = put(g, 0, { atk: 5, hp: 9 }), next = put(g, 0, { atk: 2, hp: 9 });
  const seen = E.previewAction(g, 0, { type: 'attack', from: ref(big), target: ref(p) }).hp; assert.deepEqual(seen.map((x) => [x.ref.uid, x.hp]), [[big.uid, 3]]); // told before the blow: 5 back and 1 of Thorns
  swing(g, big, ref(p)); assert.deepEqual([p.hp, p.parry, p.shield, big.hp], [9, false, true, 3]); swing(g, next, ref(p)); assert.deepEqual([p.shield, next.hp], [false, 7]);
  const q = put(g, 1, { atk: 0, hp: 9, parry: true, dodge: true }); Object.assign(g.players[0], { weapon: { name: 'Blade', id: 'wpn_claymore', atk: 3, durability: 4 }, heroAttacks: 2, hp: 30, armor: 0 });
  E.attack(g, 0, hero(0), ref(q)); assert.deepEqual([q.dodge, q.parry, g.players[0].hp], [false, true, 30]); E.attack(g, 0, hero(0), ref(q)); assert.deepEqual([q.parry, q.hp, g.players[0].hp], [false, 9, 27]);
  const own = put(g, 0, { atk: 2, hp: 9, parry: true }), foe = put(g, 1, { atk: 3, hp: 9 }); swing(g, own, ref(foe)); assert.ok(own.parry && own.hp === 6); // striking first is not being attacked
  silenceMinion(g, ref(own)); assert.ok(!own.parry && !own.dodge && !own.deflect);
});
test('Deflect: cancels the first enemy Spell or Hero Power aimed at it; not a friendly one, not one that hits everybody, not an Arrival', () => {
  const g = setup({ me: 'magician' }), m = put(g, 1, { atk: 1, hp: 20, deflect: true }), mine = put(g, 0, { atk: 1, hp: 20, deflect: true });
  play(g, 'mg_fire_ball'); assert.ok(m.deflect && m.hp < 20); const hp = m.hp, mana = g.players[0].mana; g.events.length = 0;
  assert.ok(play(g, 'mg_cold_bolt', ref(m)) === true); assert.deepEqual([m.hp, m.deflect, m.frozen], [hp, false, false]); assert.ok(types(g).includes('deflect') && g.players[0].mana < mana);
  g.players[0].mana = 10; play(g, 'mg_cold_bolt', ref(m)); assert.ok(m.hp < hp && m.frozen);
  m.deflect = true; const h2 = m.hp; g.players[0].mana = 10; assert.ok(E.usePower(g, 0, ref(m))); assert.deepEqual([m.hp, m.deflect, g.players[0].powerUsed], [h2, false, true]);
  g.players[0].mana = 10; play(g, 'sw_provoke', ref(mine)); assert.ok(mine.deflect && mine.atk === 3);
  m.deflect = true; g.players[0].mana = 10; play(g, 'rz_puck', ref(m)); assert.ok(m.deflect);
});
test('the cards with the guard keywords print what they do, and keyword names match in both languages', async () => {
  const { thCardText, setLangRaw } = await import(new URL('../../../apps/web-client/src/classic/i18n_data.js', import.meta.url)); setLangRaw('th');
  for (const [id, d] of Object.entries(CARDS)) for (const [k, en, th] of [['block', 'Block', 'บล็อก'], ['thorns', 'Thorns', 'หนาม']]) { const n = d[k] || (k === 'thorns' && d.effect && d.effect.grantThorns); assert.equal(!!n, new RegExp(`<b>${en} \\d`).test(d.text || ''), id); if (n) { assert.ok(d.text.includes(`<b>${en} ${n}</b>`), id); const t = d.textTH || thCardText(d.text); assert.ok(t.includes(`<b>${th} ${n}</b>`), `${id}: ${t}`); } }
  setLangRaw('en');   for (const [id, d] of Object.entries(CARDS)) if (d.type === 'minion') for (const [k, en] of [['dodge', 'Dodge'], ['parry', 'Parry'], ['deflect', 'Deflect'], ['elusive', 'Elusive']]) assert.equal(!!d[k], (d.text || '').includes(`<b>${en}</b>`), `${id} ${k}`);
  assert.ok(!Object.values(CARDS).some((d) => /<b>Counter \d/.test(d.text || '')));
});

test('either side can start: the other one gets a third card and The Coin, which a Mulligan never puts into the deck', () => {
  for (const first of [0, 1]) {
    const g = E.createGame({ cards: CARDS, heroes: HEROES, quests: QUESTS, hero0: 'swordsman', hero1: 'magician', seed: 5, first }), [a, b] = [g.players[first], g.players[1 - first]], coin = (p) => p.hand.filter((c) => c.id === 'ember_coin').length;
    assert.equal(g.active, first); assert.equal(g.turn, 1); assert.deepEqual([a.mana, b.mana], [1, 0]); assert.deepEqual([coin(a), coin(b)], [0, 1]);
    assert.equal(a.deck.length, 27, 'two cards and the draw of its turn'); assert.equal(b.deck.length, 27); E.mulligan(g, 1 - first, b.hand.map((_, i) => i)); assert.equal(coin(b), 1); assert.ok(!b.deck.some((c) => c.id === 'ember_coin')); assert.equal(b.deck.length, 27);
  }
});
