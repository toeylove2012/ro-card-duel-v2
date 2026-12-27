import test from 'node:test';
import assert from 'node:assert/strict';
import { rollMvpCardDrop, rollMvpGolden, grantMvpCard, RO_MVP_CARD_DROP_RATE, MVP_GOLDEN_RATE } from '../../shared-data/src/economy.js';

const ID = 'mvp_card_samurai', save = (normal, golden) => ({ dust: 0, collection: normal === undefined ? {} : { [ID]: { normal, golden } } });
const give = (s, g) => { const r = grantMvpCard(s, ID, g), e = s.collection[ID]; return [e.normal, e.golden, s.dust, r.upgraded]; };

test('Overlord drop: the card drops at the RO rate, and a share of the drops is golden', () => {
  assert.equal(RO_MVP_CARD_DROP_RATE, 0.0001);
  assert.ok(rollMvpCardDrop(() => 0.00009)); assert.ok(!rollMvpCardDrop(() => 0.0001));
  assert.ok(rollMvpGolden(() => MVP_GOLDEN_RATE - 0.001)); assert.ok(!rollMvpGolden(() => MVP_GOLDEN_RATE));
});
test('Overlord drop: one copy at most; a golden drop replaces the normal copy instead of becoming dust', () => {
  assert.deepEqual(give(save(), false), [1, 0, 0, false]);
  assert.deepEqual(give(save(), true), [0, 1, 0, false]);
  assert.deepEqual(give(save(1, 0), true), [0, 1, 400, true]);
  assert.deepEqual(give(save(1, 0), false), [1, 0, 400, false]);
  assert.deepEqual(give(save(0, 1), false), [0, 1, 400, false]);
  assert.deepEqual(give(save(0, 1), true), [0, 1, 1600, false]);
});
