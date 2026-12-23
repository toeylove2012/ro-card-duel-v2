import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, HEROES } from '../../shared-data/src/index.js';
import { STARTER_CLASSES, buildStarterRecipes, validateStarterRecipe, grantStarterCollection, isDeckPlayable, isStarterOriginal, recipeCount } from '../../shared-data/src/starterDecks.js';

const R = buildStarterRecipes(HEROES);

test('starter: a Starter Original exists for all 13 playable classes', () => {
  assert.equal(STARTER_CLASSES.length, 13);
  assert.deepEqual(Object.keys(R).sort(), [...STARTER_CLASSES].sort());
  for (const k of Object.keys(HEROES)) if (HEROES[k].selectable) assert.ok(STARTER_CLASSES.includes(k), `selectable class ${k} has no Starter Original`);
});

test('starter: every recipe is 30 legal cards (class or Neutral, 1 Legendary / 2 others, no MVP drops)', () => {
  for (const k of STARTER_CLASSES) {
    assert.equal(recipeCount(R[k]), 30, k);
    assert.deepEqual(validateStarterRecipe(k, R[k], CARDS), [], k);
  }
});

test('starter: Returner is Balanced Draft 2.1, tuned for long Tower fights (v2.0.94)', () => {
  const two = ['rz_felt', 'rz_otto', 'rz_rom', 'rz_failed_loop', 'rz_patrasche', 'rz_shamac', 'rz_rem', 'rz_beatrice', 'rz_el_minya'];
  const one = ['rz_appa', 'rz_cor_leonis', 'rz_gospel', 'rz_roswaal', 'rz_echidna', 'rz_emilia', 'rz_satella', 'rz_reinhard', 'rz_wilhelm', 'rz_garfiel', 'rz_final_loop', 'rz_ram'];
  assert.deepEqual({ ...R.returner }, Object.fromEntries([...two.map((id) => [id, 2]), ...one.map((id) => [id, 1])]));
});

test('starter: a fresh save owns every Starter Original card, so all 13 decks are playable out of the box', () => {
  const s = { collection: {} };
  for (const k of STARTER_CLASSES) assert.equal(isDeckPlayable(s, { classId: k, cards: { ...R[k] } }, CARDS), false, `${k} playable before the grant`);
  assert.equal(grantStarterCollection(s, R), true);
  for (const k of STARTER_CLASSES) {
    const d = { classId: k, cards: { ...R[k] } };
    assert.equal(isDeckPlayable(s, d, CARDS), true, k);
    assert.equal(isStarterOriginal(d, R), true, k);
  }
  assert.equal(grantStarterCollection(s, R), false, 'the grant is idempotent');
});

test('starter: an old save keeps its golden copies and only gets the missing ones', () => {
  const s = { collection: { rz_felt: { normal: 0, golden: 1 }, rz_emilia: { normal: 1, golden: 0 } } };
  grantStarterCollection(s, R);
  assert.deepEqual(s.collection.rz_felt, { normal: 1, golden: 1 });
  assert.deepEqual(s.collection.rz_emilia, { normal: 1, golden: 0 });
  const edited = { classId: 'returner', cards: { ...R.returner, rz_felt: 1, rz_gospel: 2 } };
  assert.equal(isStarterOriginal(edited, R), false);
});
