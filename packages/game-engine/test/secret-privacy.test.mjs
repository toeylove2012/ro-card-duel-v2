// an enemy Secret is never named in the event stream or the text log before it triggers
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/index.js';
import { CARDS, HEROES, QUESTS, KAFRA_POOLS } from '../../shared-data/src/index.js';

test('secret privacy: enemy play event and log carry no Secret id / name', () => {
  const g = E.createGame({ cards: CARDS, heroes: HEROES, quests: QUESTS, kafra: KAFRA_POOLS, hero0: 'swordsman', hero1: 'archer', seed: 3, deck0: Array(30).fill('rz_tok_wisp'), deck1: Array(30).fill('rz_tok_wisp') });
  for (const p of g.players) { p.hand = []; p.board = []; p.secrets = []; p.quest = null; p.mana = p.maxMana = 10; }
  g.active = 1; g.events = []; g.log = [];
  const id = 'ar_landmine';
  g.players[1].hand.push({ uid: g.uid++, id });
  E.playCard(g, 1, 0, null);
  const play = g.events.find((e) => e.type === 'play');
  assert.ok(play, 'a play event is emitted');
  assert.equal(play.id, null); assert.equal(play.hidden, true);
  assert.ok(!JSON.stringify(g.events).includes(id), 'no event names the Secret');
  const name = CARDS[id].name;
  assert.ok(!g.log.some((l) => String(typeof l === 'string' ? l : l.text || JSON.stringify(l)).includes(name)), 'the log does not name the Secret');
  // your own Secret still shows its id
  g.active = 0; g.events = []; g.players[0].hand.push({ uid: g.uid++, id });
  E.playCard(g, 0, 0, null);
  assert.equal(g.events.find((e) => e.type === 'play').id, id);
});
