import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, HEROES, DECKS, ASSETS_MANIFEST } from '../../shared-data/src/index.js';
import { STARTER_CLASSES, buildStarterRecipes, validateStarterRecipe, grantStarterCollection, isDeckPlayable, isStarterOriginal, recipeCount, buildRecommended, allRecipes, styleOf, starterCopies, DECK_STYLES, copyLimit } from '../../shared-data/src/starterDecks.js';

const R = buildStarterRecipes(HEROES);

test('starter: a Starter Original exists for all 14 playable classes', () => {
  assert.equal(STARTER_CLASSES.length, 14);
  assert.deepEqual(Object.keys(R).sort(), [...STARTER_CLASSES].sort());
  for (const k of Object.keys(HEROES)) if (HEROES[k].selectable) assert.ok(STARTER_CLASSES.includes(k), `selectable class ${k} has no Starter Original`);
});

test('starter: every recipe is 30 legal cards (class or Neutral, 1 Legendary / 2 others, no Overlord drops)', () => {
  for (const k of STARTER_CLASSES) {
    assert.equal(recipeCount(R[k]), 30, k);
    assert.deepEqual(validateStarterRecipe(k, R[k], CARDS), [], k);
  }
});

test('starter: Returner is Balanced Draft 2.1, with two Neutral bodies for the late game instead of Ram and the second Otto', () => {
  const two = ['rz_felt', 'rz_rom', 'rz_failed_loop', 'rz_patrasche', 'rz_shamac', 'rz_rem', 'rz_beatrice', 'rz_el_minya'];
  const one = ['rz_otto', 'neu_loli_ruri', 'neu_ice_titan', 'rz_appa', 'rz_cor_leonis', 'rz_gospel', 'rz_roswaal', 'rz_echidna', 'rz_emilia', 'rz_satella', 'rz_reinhard', 'rz_wilhelm', 'rz_garfiel', 'rz_final_loop'];
  assert.deepEqual({ ...R.returner }, Object.fromEntries([...two.map((id) => [id, 2]), ...one.map((id) => [id, 1])]));
});

test('starter: a fresh save owns every Starter Original card, so all 14 decks are playable out of the box', () => {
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

test('recommended: every class has a balanced, an aggro and a control deck, all legal and clearly different', () => {
  const REC = buildRecommended(HEROES, DECKS), avg = (d) => Object.entries(d).reduce((a, [id, n]) => a + CARDS[id].cost * n, 0) / 30, differ = (a, b) => Object.entries(a).reduce((s, [id, n]) => s + Math.max(0, n - (b[id] || 0)), 0);
  assert.deepEqual(Object.keys(DECKS).sort(), [...STARTER_CLASSES].sort());
  for (const k of STARTER_CLASSES) { const r = REC[k]; assert.deepEqual(Object.keys(r), DECK_STYLES);
    for (const s of DECK_STYLES) { assert.deepEqual(validateStarterRecipe(k, r[s], CARDS), [], `${k} ${s}`); assert.equal(styleOf({ classId: k, cards: { ...r[s] } }, REC), s); }
    assert.ok(avg(r.aggro) < avg(r.control) - 0.3, `${k}: aggro is the faster one`); assert.ok(differ(r.aggro, r.balanced) >= 8 && differ(r.control, r.balanced) >= 8 && differ(r.aggro, r.control) >= 12, k); }
});
test('recommended: every card of the three decks is owned, so a player can mix them into a deck of their own', () => {
  const REC = buildRecommended(HEROES, DECKS), s = { collection: {} }; grantStarterCollection(s, allRecipes(REC)); const have = starterCopies(allRecipes(REC));
  for (const k of STARTER_CLASSES) { const mix = {}; let n = 0; for (const id of [...new Set(DECK_STYLES.flatMap((x) => Object.keys(REC[k][x])))].reverse()) for (let i = 0; i < Math.min(have[id], copyLimit(CARDS[id])) && n < 30; i++) { mix[id] = (mix[id] || 0) + 1; n++; }
    assert.equal(isDeckPlayable(s, { classId: k, cards: mix }, CARDS), true, k); assert.equal(styleOf({ classId: k, cards: mix }, REC), null); }
});
test('pictures: a card without one is on the waiting list, and nothing on the list has one', () => {
  const none = [...new Set(Object.values(CARDS).filter((c) => c.artKey && !ASSETS_MANIFEST.CARD_ARTS[c.artKey] && !ASSETS_MANIFEST.PORTRAITS[c.artKey]).map((c) => c.artKey))]; assert.deepEqual([...ASSETS_MANIFEST.ART_PENDING].sort(), none.sort());
});
