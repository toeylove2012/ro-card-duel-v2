// Gojo (Limitless) and Sukuna (King of Curses): resources, empowered spells, Infinity, Mahoraga, Shrine, starter decks, self-play
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as E from '../src/index.js';
import { CARDS, HEROES, QUESTS, KAFRA_POOLS } from '../../shared-data/src/index.js';
import { STARTER_CLASSES, buildStarterRecipes, recipeCount, validateStarterRecipe } from '../../shared-data/src/starterDecks.js';

const FILL = Array(30).fill('neu_phreeoni'), H = (side) => ({ side, kind: 'hero' }), M = (m) => ({ side: m.side, kind: 'minion', uid: m.uid });
function game(hero0 = 'limitless', hero1 = 'curseking', seed = 7) {
  const g = E.createGame({ cards: CARDS, heroes: HEROES, quests: QUESTS, kafra: KAFRA_POOLS, hero0, hero1, seed, deck0: FILL, deck1: FILL });
  g.human1 = true; for (const p of g.players) { p.hand = []; p.board = []; p.secrets = []; p.quest = null; p.mana = p.maxMana = 10; } g.events = []; return g;
}
const put = (g, side, o = {}) => { const m = { uid: g.uid++, id: 'jjk_nanami', side, name: 'Dummy', isLocation: false, atk: 2, hp: 20, maxHp: 20, attacks: 1, sick: false, frozen: false, thorns: 0, spellDmg: 0, dr: null, silenced: false, ...o }; g.players[side].board.push(m); return m; };
const body = (g, side, id, o = {}) => { E.summonN(g, side, id, 1); const m = g.players[side].board.at(-1); return Object.assign(m, { sick: false, attacks: 1 }, o); };
const cast = (g, id, target = null, side = g.active) => { const p = g.players[side]; p.hand.push({ uid: g.uid++, id }); const ok = E.playCard(g, side, p.hand.length - 1, target); assert.ok(ok, `${id} was not playable`); };
const full = (g) => { for (const p of g.players) p.mana = 10; };
const costOf = (g, side, id) => E.effectiveCost(g, side, { uid: 0, id });

// ---------- Gojo ----------
test('Gojo: the Hero Power deals 1 and gains a Six Eyes, up to 3', () => {
  const g = game();
  g.players[0].domainUsed = true; for (let i = 1; i <= 4; i++) { g.players[0].powerUsed = false; assert.ok(E.usePower(g, 0, H(1))); assert.equal(g.players[1].hp, 30 - i); assert.equal(g.players[0].sixEyes, Math.min(3, i)); full(g); }
});
test('Gojo: a Limitless spell spends one Six Eyes for (1) off; Reverse Cursed Technique spends it to draw', () => {
  const g = game(), p = g.players[0], foe = put(g, 1); p.sixEyes = 2;
  assert.equal(costOf(g, 0, 'jjk_blue'), 2); assert.equal(costOf(g, 0, 'jjk_rct'), 3); assert.equal(costOf(g, 0, 'jjk_yuji'), 1, 'minions are not discounted');
  cast(g, 'jjk_blue', M(foe)); assert.deepEqual([p.mana, p.sixEyes], [8, 1]);
  p.hp = 20; p.frozen = true; const n = p.hand.length; cast(g, 'jjk_rct'); assert.deepEqual([p.hp, p.frozen, p.sixEyes, p.hand.length], [26, false, 0, n + 1]);
  cast(g, 'jjk_rct'); assert.equal(p.hand.length, n + 1, 'no charge, no card'); assert.equal(costOf(g, 0, 'jjk_blue'), 3);
});
test('Gojo: Infinity gives 4 Armor and negates exactly one hit to the Hero, whatever its size', () => {
  const g = game(), p = g.players[0]; cast(g, 'jjk_infinity'); assert.deepEqual([p.armor, p.infinityShield, p.sixEyes], [4, true, 1]);
  assert.equal(E.dealDamage(g, H(0), 25, 1, {}), 0); assert.deepEqual([p.hp, p.armor, p.infinityShield], [30, 4, false]);
  E.dealDamage(g, H(0), 6, 1, {}); assert.deepEqual([p.hp, p.armor], [28, 0]);
});
test('Gojo: Hollow Purple hits everyone for 6, and for 10 once Blue AND Red were cast; it pierces Armor and Divine Shield', () => {
  for (const [blue, red, dmg] of [[0, 0, 6], [1, 0, 6], [0, 1, 6], [1, 1, 10]]) {
    const g = game(), p = g.players[0], foe = put(g, 1, { hp: 40, maxHp: 40 });
    if (blue) { cast(g, 'jjk_blue', M(foe)); full(g); } if (red) { cast(g, 'jjk_red', M(foe)); full(g); }
    assert.deepEqual([p.castBlue, p.castRed], [!!blue, !!red]);
    foe.shield = true; g.players[1].armor = 5; const hp = foe.hp, face = g.players[1].hp; cast(g, 'jjk_hollow_purple');
    assert.deepEqual([hp - foe.hp, face - g.players[1].hp, g.players[1].armor], [dmg, dmg, 5], `blue ${blue} red ${red}`);
  }
});
test('Gojo: Hollow Purple does not pierce Infinity (only World Cutting Slash and Domain Amplification do)', () => {
  const g = game('limitless', 'limitless'); g.players[1].infinityShield = true; cast(g, 'jjk_hollow_purple'); assert.deepEqual([g.players[1].hp, g.players[1].infinityShield], [30, false]);
});
test('Gojo: Unlimited Void opens a Domain: freezes the row, +3 Six Eyes, draws 2; enemy cards cost (1) more and their strongest minion is stopped', () => {
  const g = game(), a = put(g, 1, { atk: 5 }), b = put(g, 1, { atk: 2 }), p = g.players[0], o = g.players[1]; o.hand = [{ uid: g.uid++, id: 'neu_golem' }]; cast(g, 'jjk_unlimited_void');
  assert.deepEqual([a.frozen, b.frozen, p.sixEyes, p.hand.length, p.domain.barrier, p.domain.left], [true, true, 3, 2, 10, 2]); assert.equal(E.effectiveCost(g, 1, o.hand[0]), 5); E.endTurn(g); E.endTurn(g); assert.deepEqual([a.frozen, b.frozen, p.domain.left], [false, false, 2]);
  E.endTurn(g); assert.deepEqual([a.frozen, b.frozen, p.domain.left], [true, false, 1], 'only the strongest'); E.endTurn(g); E.endTurn(g); assert.equal(p.domain, null); assert.equal(p.burnout, 0, 'out of time: no burnout'); assert.equal(E.effectiveCost(g, 1, o.hand[0]), 4);
});
test('Domain: anybody breaks it by hurting its caster; the breaker draws, the caster loses the next Hero Power', () => {
  const g = game('limitless', 'thief'), p = g.players[0], o = g.players[1]; cast(g, 'jjk_unlimited_void'); p.armor = 0; E.endTurn(g); const n = o.hand.length;
  E.dealDamage(g, H(0), 4, 1, {}); assert.equal(p.domain.barrier, 6); E.dealDamage(g, H(0), 2, null, {}); assert.equal(p.domain.barrier, 6, 'self-damage does not count'); E.dealDamage(g, H(0), 6, 1, {}); assert.equal(p.domain, null); assert.equal(o.hand.length, n + 1);
  E.endTurn(g); p.mana = 10; assert.equal(E.powerUsable(g, 0), false); E.endTurn(g); E.endTurn(g); assert.equal(E.powerUsable(g, 0), true);
});
test('Domain clash: the higher Barrier stays with what is left of it, equal ones both fall', () => {
  const g = game('limitless', 'curseking'), [p, o] = g.players; p.domainCharge = 5; E.usePower(g, 0, null); assert.deepEqual([p.domain.id, p.domain.barrier, p.domainUsed], ['void', 4, true]); E.endTurn(g); o.mana = 10; o.hand = [{ uid: g.uid++, id: 'sk_malevolent_shrine' }]; g.players[1].domain = null;
  assert.equal(E.effectiveCost(g, 1, o.hand[0]), 10); assert.ok(E.playCard(g, 1, 0, null)); assert.deepEqual([p.domain, o.domain && o.domain.barrier], [null, 8]); assert.ok(p.hp < 30, 'and the Shrine cuts');
  const h = game('limitless', 'curseking'), [q, r] = h.players; q.domain = { id: 'void', barrier: 7, max: 7, left: 2, cast: -1, dmg: 0 }; E.endTurn(h); r.domainCharge = 5; r.mana = 10; E.usePower(h, 1, null); assert.deepEqual([q.domain, r.domain, q.hp], [null, null, 30]);
});
test('Domain by Hero Power: awakens after five spells, once per match', () => {
  const g = game('curseking'), p = g.players[0]; p.fingers = 4; for (let i = 0; i < 4; i++) cast(g, 'sk_finger'); p.fingers = 4; assert.equal(E.heroPower(g, 0).cost, 2); cast(g, 'sk_finger'); p.fingers = 4; p.mana = 10; assert.equal(E.heroPower(g, 0).cost, 4); const hp = g.players[1].hp; assert.ok(E.usePower(g, 0, null)); assert.deepEqual([p.fingers, g.players[1].hp, p.domain.id], [4, hp - 2, 'shrine']);
  E.endTurn(g); E.endTurn(g); E.endTurn(g); assert.equal(g.players[1].hp, hp - 4); p.domainCharge = 5; p.domain = null; assert.equal(E.heroPower(g, 0).cost, 2);
});
test('Gojo: Blue pulls the neighbours in, Red also strikes the Hero (even on an empty board)', () => {
  const g = game(), [a, b, c] = [put(g, 1), put(g, 1), put(g, 1)]; cast(g, 'jjk_blue', M(b)); assert.deepEqual([a.hp, b.hp, c.hp], [19, 17, 19]);
  cast(g, 'jjk_red', M(a)); assert.deepEqual([a.hp, g.players[1].hp], [15, 28]); g.players[1].board = []; full(g); cast(g, 'jjk_red'); assert.equal(g.players[1].hp, 26);
});
test('Gojo: Black Flash deals 4 and charges after another card OR an attack this turn', () => {
  const g = game(); g.players[0].played = 0; cast(g, 'jjk_black_flash', H(1)); assert.deepEqual([g.players[1].hp, g.players[0].sixEyes], [28, 0]);
  cast(g, 'jjk_black_flash', H(1)); assert.deepEqual([g.players[1].hp, g.players[0].sixEyes], [24, 1]);
  const h = game(), m = put(h, 0); h.players[0].played = 0; E.attack(h, 0, M(m), H(1)); cast(h, 'jjk_black_flash', H(1)); assert.equal(h.players[1].hp, 24);
});
test('Gojo: Falling Blossom Emotion prevents 3 and deals 3 back, against an attack and against a damage spell', () => {
  const g = game(); cast(g, 'jjk_simple_domain'); E.endTurn(g); const a = put(g, 1, { atk: 5 }); E.attack(g, 1, M(a), H(0)); assert.deepEqual([g.players[0].hp, a.hp, g.players[0].secrets.length], [28, 17, 0]);
  const h = game(); cast(h, 'jjk_simple_domain'); E.endTurn(h); full(h); cast(h, 'sk_finger'); assert.equal(h.players[0].secrets.length, 1, 'not a damage spell');
  const hp = h.players[1].hp; full(h); cast(h, 'sk_fuga'); assert.deepEqual([h.players[0].hp, h.players[1].hp, h.players[0].guard], [28, hp - 3, 0]);
});
test('every spell whose text deals damage to the enemy wakes Falling Blossom Emotion', () => {
  const odd = Object.entries(CARDS).filter(([, c]) => c.type === 'spell' && !c.isSecret && /\b(deal|dmg|damage|fire)\b/i.test(c.text || '') && !E.isDamageSpell(c)).map(([k]) => k);
  // damage only to yourself, Spell Damage buffs, or only through what they summon / cast at random
  const fine = odd.filter((k) => /yourself|your Hero|Take \d|Spell Damage|random (RO )?spell|if your|Thorns|chosen card/i.test(CARDS[k].text)); assert.deepEqual(odd.filter((k) => !fine.includes(k)), []);
});
test('Gojo: the minions do what they say', () => {
  let g = game(), foe = put(g, 1); const yuji = body(g, 0, 'jjk_yuji'); E.attack(g, 0, M(yuji), M(foe)); assert.equal(foe.hp, 17, 'Yuji: 2, then 1 more');
  foe.shield = true; const maki = body(g, 0, 'jjk_maki'); E.attack(g, 0, M(maki), M(foe)); assert.equal(foe.hp, 13); g.players[1].armor = 5; Object.assign(maki, { attacks: 1, hp: 9 }); E.attack(g, 0, M(maki), H(1)); assert.deepEqual([g.players[1].hp, g.players[1].armor], [26, 5]);
  g = game(); cast(g, 'jjk_megumi'); assert.deepEqual(g.players[0].board.map((m) => [m.id, m.atk, m.hp, m.rush]), [['jjk_megumi', CARDS.jjk_megumi.atk, CARDS.jjk_megumi.hp, false], ['jjk_tok_divine_dog', 1, 1, true]]);
  foe = put(g, 1, { hp: 20 }); full(g); cast(g, 'jjk_nanami', M(foe)); assert.equal(foe.hp, 15); full(g); cast(g, 'jjk_nanami', M(foe)); assert.equal(foe.hp, 12);
  g = game(); foe = put(g, 1, { atk: 1, hp: 7, maxHp: 7 }); cast(g, 'jjk_todo', M(foe)); assert.deepEqual([foe.atk, foe.hp, foe.maxHp], [7, 1, 1]); assert.deepEqual([g.players[0].board[0].atk, g.players[0].board[0].hp], [6, CARDS.jjk_todo.hp + 2]);
  g = game(); foe = put(g, 1, { taunt: true }); cast(g, 'jjk_inumaki', M(foe)); assert.deepEqual([foe.frozen, foe.taunt, g.players[0].hp], [true, false, 29]); E.endTurn(g); assert.equal(foe.taunt, false); E.endTurn(g); assert.equal(foe.taunt, true);
  g = game(); cast(g, 'jjk_gojo_awakened'); assert.deepEqual(g.players[0].hand.map((c) => c.id), ['jjk_blue', 'jjk_red']); assert.equal(g.players[0].board[0].deflect, true); assert.equal(E.spellBonus(g, 0), 2);
  g = game(); cast(g, 'jjk_yuta'); const c = g.players[0].hand[0]; assert.equal(CARDS[c.id].cardClass, 'curseking'); assert.equal(CARDS[c.id].type, 'spell'); assert.equal(costOf(g, 0, c.id) - E.effectiveCost(g, 0, c), Math.min(2, CARDS[c.id].cost));
  g = E.createGame({ cards: CARDS, heroes: HEROES, quests: QUESTS, kafra: KAFRA_POOLS, hero0: 'limitless', hero1: 'boss_eddga', seed: 3 }); g.players[0].hand = []; full(g); cast(g, 'jjk_yuta'); assert.equal(CARDS[g.players[0].hand[0].id].type, 'spell', 'an MVP boss has no class: its deck is copied from');
});

// ---------- Sukuna ----------
const suk = (seed) => game('curseking', 'limitless', seed);
test('Sukuna: the Hero Power deals 1, or 2 to a damaged target', () => {
  const g = suk(), a = put(g, 1), b = put(g, 1, { hp: 10 }); E.usePower(g, 0, M(a)); assert.equal(a.hp, 19); g.players[0].powerUsed = false; E.usePower(g, 0, M(b)); assert.equal(b.hp, 8);
});
test('Sukuna: Cursed Fingers come from the spell and Finger Bearers, up to 5', () => {
  const g = suk(), p = g.players[0]; cast(g, 'sk_finger'); assert.deepEqual([p.fingers, p.hp, p.hand.length], [1, 29, 1]);
  const m = body(g, 0, 'sk_finger_bearer'); E.dealDamage(g, M(m), 9, 1, {}); E.resolveDeaths(g); assert.equal(p.fingers, 2); E.gainFingers(g, 0, 9); assert.equal(p.fingers, 5);
});
test('Sukuna: Binding Vow makes only the NEXT spell this turn cost 3 less', () => {
  const g = suk(), p = g.players[0]; cast(g, 'sk_binding_vow'); assert.equal(p.hp, 27); assert.deepEqual([costOf(g, 0, 'sk_fuga'), costOf(g, 0, 'sk_dismantle'), costOf(g, 0, 'sk_jogo')], [4, 0, 5]);
  cast(g, 'sk_dismantle'); assert.equal(p.mana, 9); assert.equal(costOf(g, 0, 'sk_fuga'), 7); cast(g, 'sk_binding_vow'); E.endTurn(g); assert.equal(p.bindingVowDiscount, 0);
});
test('Sukuna: Fuga hits all enemies for 5, and for 9 once Dismantle AND Cleave were cast', () => {
  for (const [d, c, dmg] of [[0, 0, 5], [1, 0, 5], [0, 1, 5], [1, 1, 9]]) {
    const g = suk(), foe = put(g, 1, { hp: 40, maxHp: 40 }); if (d) { cast(g, 'sk_dismantle'); full(g); } if (c) { cast(g, 'sk_cleave', M(foe)); full(g); }
    const hp = foe.hp, face = g.players[1].hp; cast(g, 'sk_fuga'); assert.deepEqual([hp - foe.hp, face - g.players[1].hp], [dmg, dmg], `dismantle ${d} cleave ${c}`);
  }
  const g = suk(); E.usePower(g, 0, H(1)); assert.equal(g.players[0].castDismantle, false, 'the Hero Power is not the spell');
});
test('Sukuna: Dismantle picks two different enemies; Cleave hits for 3 and Bleed 1, a damaged one for 6', () => {
  for (let s = 1; s < 12; s++) { const g = suk(s), a = put(g, 1), b = put(g, 1); cast(g, 'sk_dismantle'); assert.deepEqual([20 - a.hp, 20 - b.hp, 30 - g.players[1].hp].sort(), [0, 2, 2]); }
  const g = suk(), a = put(g, 1); cast(g, 'sk_cleave', M(a)); assert.deepEqual([a.hp, a.bleed], [17, 1]); cast(g, 'sk_cleave', M(a)); assert.deepEqual([a.hp, a.bleed], [11, 1]);
});
test('Sukuna: Mahoraga gains +2/+2 and Divine Shield each time it survives damage, and not once silenced', () => {
  const g = suk(), m = body(g, 0, 'sk_mahoraga'), a = CARDS.sk_mahoraga.atk; E.dealDamage(g, M(m), 3, 1, {}); assert.deepEqual([m.atk, m.hp, m.maxHp, m.shield], [a + 2, 7, 10, true]);
  E.dealDamage(g, M(m), 5, 1, {}); assert.deepEqual([m.atk, m.hp, m.shield], [a + 2, 7, false], 'the shield took it'); E.dealDamage(g, M(m), 1, 1, {}); assert.deepEqual([m.atk, m.hp, m.shield], [a + 4, 8, true]);
  E.silenceMinion(g, M(m)); E.dealDamage(g, M(m), 1, 1, {}); assert.deepEqual([m.atk, m.shield], [a, false]); const k = body(g, 0, 'sk_mahoraga'); E.dealDamage(g, M(k), 8, 1, {}); assert.ok(k.hp <= 0 && !k.shield, 'a killing blow is not survived');
});
test('Sukuna: World Cutting Slash goes through Infinity, Divine Shield and Armor', () => {
  const g = suk(), foe = put(g, 1, { shield: true, hp: 30 }), o = g.players[1]; o.infinityShield = true; o.armor = 9; cast(g, 'sk_world_slash', M(foe));
  assert.equal(o.board.length, 0); assert.deepEqual([o.hp, o.armor, o.infinityShield], [24, 9, true]); full(g); cast(g, 'sk_world_slash'); assert.equal(o.hp, 18, 'playable on an empty board');
});
test('Sukuna: Domain Amplification silences, tears Divine Shield and Infinity, then deals 2', () => {
  const g = suk(), foe = put(g, 1, { shield: true, taunt: true, hp: 4, maxHp: 4 }), o = g.players[1]; o.infinityShield = true; cast(g, 'sk_domain_amp', M(foe)); assert.deepEqual([foe.taunt, foe.shield, foe.hp, o.infinityShield], [false, false, 2, false]);
  o.infinityShield = true; cast(g, 'sk_domain_amp', H(1)); assert.deepEqual([o.hp, o.infinityShield], [28, false]);
});
test('Sukuna: Malevolent Shrine cuts now and at the end of the next 2 own turns, +1 per 2 Fingers', () => {
  const g = suk(), foe = put(g, 1, { hp: 40, maxHp: 40 }), p = g.players[0]; p.fingers = 2; cast(g, 'sk_malevolent_shrine'); assert.deepEqual([foe.hp, g.players[1].hp, p.domain.left], [36, 26, 2]);
  E.endTurn(g); assert.equal(foe.hp, 36, 'not on the turn it was cast'); E.endTurn(g); p.fingers = 4; E.endTurn(g); assert.deepEqual([foe.hp, p.domain.left], [31, 1]); E.endTurn(g); E.endTurn(g); assert.deepEqual([foe.hp, p.domain], [26, null]); E.endTurn(g); E.endTurn(g); assert.equal(foe.hp, 26);
  const h = suk(); h.players[0].domain = { id: 'shrine', barrier: 5, max: 5, left: 1, cast: -1, dmg: 3 }; h.players[1].hp = 3; E.endTurn(h); assert.deepEqual([h.over, h.winner, h.active], [true, 0, 0], 'an echo can win the duel');
});
test('Sukuna: the minions and the weapon do what they say', () => {
  let g = suk(), [a, b, c] = [put(g, 1), put(g, 1), put(g, 1)]; cast(g, 'sk_uraume', M(b)); assert.deepEqual([a.frozen, b.frozen, c.frozen], [true, true, true]);
  g = suk(); a = put(g, 1); b = put(g, 1, { hp: 5, dr: { kind: 'randomEnemyDamage', amount: 9 } }); c = put(g, 1); assert.deepEqual(E.validTargets(g, 0, 'damagedEnemyMinion').map((r) => r.uid), [b.uid]); cast(g, 'sk_mahito', M(b));
  assert.deepEqual(g.players[1].board.map((m) => m.id), ['jjk_nanami', 'sk_tok_transfigured', 'jjk_nanami'], 'same place, no Last Breath'); assert.equal(g.players[0].hp, 30);
  g = suk(); a = put(g, 0); b = put(g, 0); g.players[0].hand = [{ uid: g.uid++, id: 'sk_hanami' }]; E.playCard(g, 0, 0, null, 1); assert.deepEqual([a.atk, a.hp, b.atk, b.hp], [3, 22, 3, 22]);
  g = suk(); a = put(g, 0); b = put(g, 1); cast(g, 'sk_jogo'); assert.deepEqual([a.hp, b.hp, g.players[0].board[1].hp], [18, 18, CARDS.sk_jogo.hp]);
  g = suk(); g.players[0].hp = 20; body(g, 0, 'sk_agito'); E.endTurn(g); assert.equal(g.players[0].hp, 23); E.endTurn(g); assert.equal(g.players[0].hp, 23, 'only at the end of its owner\'s turn');
  g = suk(); a = put(g, 1); cast(g, 'sk_kamutoke'); E.attack(g, 0, H(0), H(1)); assert.deepEqual([a.hp, g.players[1].hp, g.players[0].weapon.durability], [18, 30 - CARDS.sk_kamutoke.atk, 2]);
  g = suk(); cast(g, 'sk_rabbit_escape'); assert.deepEqual(g.players[0].board.map((m) => [m.id, m.atk, m.hp, m.taunt]), Array(3).fill(['sk_tok_rabbit', 1, 1, true]));
});

// ---------- data ----------
test('Gojo / Sukuna: 22 cards each, 30-card legal Starter decks, tokens, and every picture exists', () => {
  const R = buildStarterRecipes(HEROES), man = JSON.parse(readFileSync(new URL('../../shared-data/src/assets-manifest.json', import.meta.url))), pub = new URL('../../../apps/web-client/public', import.meta.url).pathname;
  for (const k of ['limitless', 'curseking']) {
    assert.ok(STARTER_CLASSES.includes(k) && HEROES[k].selectable && HEROES[k][k]); assert.equal(recipeCount(R[k]), 30); assert.deepEqual(validateStarterRecipe(k, R[k], CARDS), []); assert.ok(Object.keys(R[k]).length >= 18);
    const own = Object.entries(CARDS).filter(([, c]) => c.cardClass === k); assert.equal(own.filter(([, c]) => !c.token).length, 22);
    for (const [id, c] of own) assert.ok(man.ART_PENDING.includes(c.artKey) || readFileSync(pub + man.CARD_ARTS[c.artKey]).length > 1000, id); assert.ok(readFileSync(pub + man.PORTRAITS[k]).length && readFileSync(pub + man.CARD_ARTS[HEROES[k].power.artKey]).length);
  }
  assert.deepEqual(['jjk_tok_divine_dog', 'sk_tok_rabbit', 'sk_tok_transfigured'].map((k) => { const c = CARDS[k]; return [c.atk, c.hp, !!c.rush, !!c.taunt, c.token]; }), [[1, 1, true, false, true], [1, 1, false, true, true], [1, 1, false, false, true]]);
  assert.equal(Object.keys(man.VFX_SPRITES).length, 8); for (const s of Object.values(man.VFX_SPRITES)) assert.ok(readFileSync(pub + s.file).length > 1000);
});

// ---------- self-play ----------
test('AI self-play: 40 Gojo vs Sukuna matches finish, keep every limit, and both sides win some', () => {
  const wins = [0, 0], seen = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const flip = seed % 2, g = E.createGame({ cards: CARDS, heroes: HEROES, quests: QUESTS, kafra: KAFRA_POOLS, hero0: flip ? 'curseking' : 'limitless', hero1: flip ? 'limitless' : 'curseking', seed: seed * 7919 }); g.ai0 = true;
    for (let t = 0; t < 120 && !g.over; t++) {
      const s = g.active; E.aiTurn(g, s); for (const e of g.events) if (e.type === 'play' && e.id) seen.add(e.id); g.events.length = 0;
      for (const p of g.players) { assert.ok(p.sixEyes >= 0 && p.sixEyes <= 3 && p.fingers >= 0 && p.fingers <= 5 && (!p.domain || (p.domain.barrier > 0 && p.domain.left > 0)) && !(g.players[0].domain && g.players[1].domain) && p.guard === 0 && p.mana >= 0); assert.ok(p.board.length <= 7 && p.hand.length <= 10); }
      if (!g.over) assert.notEqual(g.active, s, 'the turn passed');
    }
    assert.ok(g.over, `seed ${seed} did not finish`); if (g.winner >= 0) wins[g.players[g.winner].heroId === 'limitless' ? 0 : 1]++;
  }
  assert.ok(wins[0] >= 8 && wins[1] >= 8, `wins ${wins}`); assert.ok(seen.size >= 34, `the AI only ever played ${seen.size} different cards`); assert.equal(E.UNSUPPORTED.size, 0, [...E.UNSUPPORTED].join());
});
test('the classic AI can play a Gojo or Sukuna card another class got hold of', () => {
  const g = game('swordsman', 'magician'); g.human1 = false; g.active = 1; const foe = put(g, 0, { hp: 3, maxHp: 3, atk: 6 }); g.players[1].hand = [{ uid: g.uid++, id: 'sk_cleave' }]; assert.ok(E.aiStep(g, 1)); assert.ok(foe.hp <= 0 || !g.players[0].board.includes(foe));
});

test('painted RO skills: every card that uses one exists, every choreography has its picture', async () => {
  const fs = await import('node:fs'); const { default: path } = await import('node:path'); const { fileURLToPath } = await import('node:url'); const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), web = path.join(root, 'apps/web-client');
  const read = (f) => fs.readFileSync(path.join(web, f), 'utf8'), ro = read('src/classic/fx/ro.js'), helpers = read('src/classic/helpers.js'), gl = read('src/classic/fx/gl.js');
  const cards = JSON.parse(fs.readFileSync(path.join(root, 'packages/shared-data/src/cards.json'), 'utf8')), quests = fs.readFileSync(path.join(root, 'packages/shared-data/src/heroes.json'), 'utf8') + JSON.stringify(cards) + fs.readFileSync(path.join(root, 'packages/shared-data/src/quests.json'), 'utf8');
  const kinds = new Set([...ro.matchAll(/^ {4}(ro[A-Z]\w+)\(/gm)].map((m) => m[1])), used = [...helpers.matchAll(/'?([\w:]+)'?: \['\w+', '(ro[A-Z]\w+)'/g)];
  assert.ok(kinds.size >= 14 && used.length > 40); for (const [, id, kind] of used) { assert.ok(kinds.has(kind), `${id}: no choreography ${kind}`); const k = id.replace('power:', ''); assert.ok(quests.includes(`"${k}"`), `${id} is not a card or a Hero`); }
  const cells = JSON.parse(read('public/assets/vfx/ro-vfx-manifest.json')).RO_SPR; for (const m of ro.matchAll(/RO\.(\w+)/g)) if (m[1] !== 'js') assert.ok(m[1] in cells, m[1]); assert.deepEqual(gl.match(/export const RO = [^\n]*\[('[^\]]+)\]/)[1].match(/\w+/g), Object.keys(cells).sort((a, b) => cells[a] - cells[b])); // same order as the sheet
  for (const f of ['vfx_ro_atlas', 'decal_crack', 'decal_scorch', 'decal_frost', 'decal_poison', 'flare', 'smoke']) assert.ok(fs.existsSync(path.join(web, `public/assets/vfx/${f}.webp`)), f);
});
