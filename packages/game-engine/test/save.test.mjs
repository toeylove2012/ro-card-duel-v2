// A match that is saved and loaded again must go on exactly as if nothing had happened.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/index.js';
import { CARDS, HEROES, QUESTS, KAFRA_POOLS } from '../../shared-data/src/index.js';
import { fuzz, newGame } from './fuzz-lib.mjs';

const DATA = { cards: CARDS, heroes: HEROES, quests: QUESTS, kafra: KAFRA_POOLS };
const again = (g) => E.loadGame(JSON.parse(JSON.stringify(E.saveGame(g))), DATA);

test('save: 300 random matches, saved and loaded before every action, play out event for event the same', () => {
  const onGame = (g) => { g.events.length = 0; }; // events are not part of a save: the UI has always taken them first
  const plain = fuzz(300, { seed: 77, onGame }), saved = fuzz(300, { seed: 77, onGame, swap: again });
  assert.deepEqual(saved.bad, []); assert.equal(saved.trace, plain.trace);
});
test('save: AI matches play out the same', () => {
  for (const [a, b] of [['swordsman', 'returner'], ['limitless', 'curseking'], ['merchant', 'boss_eddga']]) {
    const run = (swap) => { let g = newGame(a, b, 5); g.ai0 = true; for (let t = 0; t < 200 && !g.over; t++) { for (let n = 0; n < 80 && !g.over && E.aiStep(g, g.active); n++) if (swap && !g.over) g = again(g); if (!g.over) E.endTurn(g); g.events.length = 0; } return g.log.join('|') + g.winner; };
    assert.equal(run(true), run(false), `${a} vs ${b}`);
  }
});
test('save: a match with a card, hero or shape this version does not know is refused, not half loaded', () => {
  const s = () => JSON.parse(JSON.stringify(E.saveGame(newGame('thief', 'archer', 3)))), bad = (fn) => { const x = s(); fn(x); return E.loadGame(x, DATA); };
  assert.ok(E.loadGame(s(), DATA));
  assert.equal(bad((x) => { x.players[0].hand[0].id = 'gone'; }), null); assert.equal(bad((x) => { x.players[1].heroId = 'gone'; }), null);
  assert.equal(bad((x) => { x.players = null; }), null); assert.equal(bad((x) => { delete x.players[0].board; }), null); assert.equal(E.loadGame(null, DATA), null);
});
