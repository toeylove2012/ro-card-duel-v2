// Game server rules: legal intents only, hidden information stays hidden, the economy belongs to the server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, HEROES, QUESTS, KAFRA_POOLS } from '../../../packages/shared-data/src/index.js';
import { deckProblem } from '../../../packages/shared-data/src/deckRules.js';
import { createSeededRng, GAME_RULES } from '../../../packages/game-engine/src/index.js';
import { legalActions } from '../../../packages/game-engine/test/fuzz-lib.mjs';
import { createMatch, submit, timeUp, viewFor, flush, isOver } from '../src/match.js';
import { newVault, buyPack, openPack, secureRandom } from '../src/vault.js';

const DATA = { cards: CARDS, heroes: HEROES, quests: QUESTS, kafra: KAFRA_POOLS };
const CLASSES = Object.keys(HEROES).filter((k) => HEROES[k].selectable);
const starter = (heroId) => ({ heroId, deck: Object.entries(HEROES[heroId].deck).flatMap(([id, n]) => Array(n).fill(id)) });
const match = (a = 'archer', b = 'swordsman', seed = 5) => { const m = createMatch(DATA, [starter(a), starter(b)], seed); for (const s of [0, 1]) assert.equal(submit(m, s, { type: 'mulligan', cards: [] }), ''); flush(m); return m; };
const hand = (m, side, id) => { const c = { uid: m.g.uid++, id }; m.g.players[side].hand = [c]; m.g.players[side].mana = 10; return c.uid; };

test('every starter deck is legal; broken decks are refused', () => {
  for (const k of CLASSES) assert.equal(deckProblem(k, starter(k).deck, CARDS), '', k);
  const ok = starter('archer').deck, no = (deck) => assert.throws(() => createMatch(DATA, [{ heroId: 'archer', deck }, starter('swordsman')], 1));
  no(ok.slice(1)); no([...ok.slice(1), 'tok_peco_charge']); no([...ok.slice(1), 'constructor']); no([...ok.slice(3), ...Array(3).fill('ar_arr_show')]); no([...ok.slice(1), 'sw_magnum']); no([...ok.slice(1), Object.keys(CARDS).find((k) => CARDS[k].mvpDrop)]); no('x'.repeat(30));
  assert.throws(() => createMatch(DATA, [{ heroId: 'boss_eddga', deck: ok }, starter('swordsman')], 1)); assert.throws(() => createMatch(DATA, [{ heroId: '__proto__', deck: ok }, starter('swordsman')], 1));
});
test('intents out of turn, unaffordable, malformed or on the wrong target are refused and change nothing', () => {
  const m = match(), before = JSON.stringify(m.g.players), bad = (side, a) => { assert.notEqual(submit(m, side, a), '', JSON.stringify(a)); assert.equal(JSON.stringify(m.g.players), before); };
  bad(1, { type: 'endTurn' }); bad(0, null); bad(0, 'x'); bad(0, { type: 'win' }); bad(0, { type: 'play', uid: m.g.players[1].hand[0].uid }); bad(0, { type: 'play', uid: 1e9 }); bad(0, { type: 'choose', choice: 'x' });
  bad(0, { type: 'attack', from: { side: 1, kind: 'hero' }, target: { side: 0, kind: 'hero' } }); bad(0, { type: 'attack', from: { side: 0, kind: 'hero' }, target: { side: 1, kind: 'hero' } }); bad(0, { type: 'power', target: { side: 7, kind: 'hero' } }); bad(0, { type: 'mulligan', cards: [] });
});
test('a choice accepts only what was offered', () => {
  const m = match(); assert.equal(submit(m, 0, { type: 'play', uid: hand(m, 0, 'ro_old_card_album') }), ''); const { choices } = m.g.pending;
  const mvp = Object.keys(CARDS).find((k) => CARDS[k].mvpDrop && !choices.includes(k));
  assert.notEqual(submit(m, 0, { type: 'choose', choice: mvp }), ''); assert.notEqual(submit(m, 1, { type: 'choose', choice: choices[0] }), ''); assert.notEqual(submit(m, 0, { type: 'endTurn' }), '');
  assert.equal(viewFor(m, 1).pending, null); assert.equal(viewFor(m, 1).waiting, true); assert.equal(viewFor(m, 0).pending.choices.length, 3);
  assert.equal(submit(m, 0, { type: 'choose', choice: choices[1] }), ''); assert.ok(m.g.players[0].hand.some((c) => c.id === choices[1]));
});
test('Secrets, hands, decks and draws are hidden from the opponent, for both seats', () => {
  const m = match('archer', 'archer'); flush(m);
  for (const side of [0, 1]) {
    const id = ['ar_landmine', 'ar_claymore'][side];
    if (m.g.active !== side) { submit(m, m.g.active, { type: 'endTurn' }); flush(m); }
    assert.equal(submit(m, side, { type: 'play', uid: hand(m, side, id) }), '');
    const views = flush(m), own = JSON.stringify(views[side]), other = JSON.stringify({ ...views[1 - side], you: null }); // their own hand may hold a copy of the same card
    assert.ok(own.includes(id)); assert.equal(views[side].events[0].side, 0);
    assert.ok(!other.includes(id) && !other.includes(CARDS[id].name), 'nothing names the Secret'); assert.deepEqual(views[1 - side].foe.secrets, [{}]);
  }
  const next = 1 - m.g.active; submit(m, m.g.active, { type: 'endTurn' }); const v = flush(m);
  const seen = v[next].events.find((e) => e.type === 'draw'), hidden = v[1 - next].events.find((e) => e.type === 'draw');
  assert.ok(seen.id && seen.side === 0); assert.deepEqual(hidden, { type: 'draw', side: 1 });
});
test('fuzz: 150 full matches through intents; no view ever names a hidden card', () => {
  const rnd = createSeededRng(77), one = (a) => a[Math.floor(rnd() * a.length)];
  for (let n = 0; n < 150; n++) {
    const m = createMatch(DATA, [starter(one(CLASSES)), starter(one(CLASSES))], n + 1), g = m.g; submit(m, 0, { type: 'mulligan', cards: [g.players[0].hand[0].uid] }); submit(m, 1, { type: 'mulligan', cards: [] });
    for (let i = 0; !isOver(m) && i < 3000; i++) {
      const s = g.active; assert.ok(!g.pending || g.pending.side === s);
      if (rnd() < 0.05) timeUp(m);
      else if (g.pending) assert.equal(submit(m, s, { type: 'choose', choice: g.pending.type === 'discover' ? one(g.pending.choices) : 0 }), '');
      else { const acts = legalActions(g); if (!acts.length || rnd() < 0.15) submit(m, s, { type: 'endTurn' }); else one(acts)[1](); }
      const views = flush(m);
      for (const you of [0, 1]) {
        const foe = g.players[1 - you], v = views[you]; assert.equal(v.foe.hand.length, foe.hand.length); assert.equal(v.foe.deckCount, foe.deck.length); assert.ok(!('deck' in v.you) && !('deck' in v.foe));
        v.foe.hand.forEach((c, k) => { if (!foe.hand[k].revealed) assert.deepEqual(c, {}); }); v.foe.secrets.forEach((x) => assert.deepEqual(x, {}));
        const secret = foe.secrets.map((x) => CARDS[x.id].name); for (const e of v.events) if (e.type === 'play' && e.side === 1 && e.id) assert.ok(!CARDS[e.id]?.isSecret); for (const l of v.log) if (!/^TRAP/.test(l)) for (const x of secret) assert.ok(!l.includes(` ${x}.`) || !/arms|plays/.test(l), l);
      }
    }
    assert.ok(isOver(m)); const [a, b] = [viewFor(m, 0).result, viewFor(m, 1).result]; assert.ok((a === 'win' && b === 'loss') || (a === 'loss' && b === 'win') || (a === 'draw' && b === 'draw'));
  }
});
test('the server owns gold, packs and pity', () => {
  const v = newVault(); let opened = 0; while (!openPack(v, CARDS).error) opened++; assert.equal(opened, 2); while (!buyPack(v)) opened++; assert.equal(v.gold, 0); assert.equal(opened, 5); assert.equal(v.packs, 3);
  while (!openPack(v, CARDS).error); assert.equal(v.packs, 0); assert.equal(v.packsOpened, 5); assert.equal(Object.values(v.collection).reduce((s, e) => s + e.normal + e.golden, 0), 25);
  for (let i = 0; i < 1000; i++) { const r = secureRandom(); assert.ok(r >= 0 && r < 1); }
  assert.equal(GAME_RULES.TURN_SECONDS > 0, true);
});
