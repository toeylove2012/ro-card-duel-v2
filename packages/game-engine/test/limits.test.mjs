// Guards against growth: what is not capped here costs pictures, motions and hours of simulation later.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, HEROES, DECKS, QUESTS, KAFRA_POOLS } from '../../shared-data/src/index.js';
import { STARTER_CLASSES, DECK_STYLES, buildRecommended, allRecipes, cardLegalFor } from '../../shared-data/src/starterDecks.js';
import * as E from '../src/index.js';

const MAX_NEUTRAL = 30, MAX_STYLES = 3;
// cards that no recommended deck uses. This list may only get shorter: a new card needs a deck, or nobody will meet it
const UNUSED = ['nv_mag_nov', 'ro_old_card_album', 'ro_hocus_pocus', 'rz_witch_scent', 'rz_invisible_providence', 'rz_crossroads', 'rz_checkpoint'];
const playable = Object.keys(CARDS).filter((id) => cardLegalFor(CARDS[id].cardClass || 'neutral', id, CARDS) && !CARDS[id].mvpDrop && CARDS[id].type !== 'hero');

test('limits: at most three recommended decks per class', () => { assert.ok(DECK_STYLES.length <= MAX_STYLES); for (const k of STARTER_CLASSES) assert.ok(1 + Object.keys(DECKS[k] || {}).length <= MAX_STYLES, k); });
test('limits: the Neutral pool stays small (one Neutral card changes the balance of every class)', () => { const n = playable.filter((id) => (CARDS[id].cardClass || 'neutral') === 'neutral').length; assert.ok(n <= MAX_NEUTRAL, `${n} Neutral cards, at most ${MAX_NEUTRAL}`); });
test('limits: every card is in at least one recommended deck', () => { const used = new Set(allRecipes(buildRecommended(HEROES, DECKS)).flatMap((r) => Object.keys(r))), idle = playable.filter((id) => !used.has(id)); assert.deepEqual(idle.filter((id) => !UNUSED.includes(id)), [], 'a card without a deck'); assert.deepEqual(UNUSED.filter((id) => !idle.includes(id)), [], 'used now: take it off the list'); });
// The look-ahead AI plays every move out on copies that share the cards in the deck (preview.js). If an effect changed a shared card, thinking would change the match
test('the AI never changes the match by thinking about it', () => {
  const SKIP = new Set(['cards', 'heroes', 'quests', 'kafra', 'rng', 'otherSpells']), snap = (g) => JSON.stringify(g, (k, v) => (SKIP.has(k) ? undefined : v)) + g.rng.state();
  for (const [i, k] of STARTER_CLASSES.entries()) { const g = E.createGame({ cards: CARDS, heroes: HEROES, quests: QUESTS, kafra: KAFRA_POOLS, hero0: k, hero1: STARTER_CLASSES[(i + 5) % 14], seed: 41 + i }); g.ai0 = true;
    for (let t = 0; t < 24 && !g.over; t++) { const a = snap(g); E.lookaheadChoose(g, g.active); assert.equal(snap(g), a, `${k}, turn ${g.turn}`); E.smartTurn(g, g.active); } }
});
