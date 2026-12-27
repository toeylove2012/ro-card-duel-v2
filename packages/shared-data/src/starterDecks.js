// Starter Original decks — the canonical 30-card list of every playable class (10 RO classes + the crossover classes).
// SSOT: the recipes are the `deck` field of each selectable hero in heroes.json (the AI plays the same list);
// this module derives STARTER_DECK_RECIPES from it and holds the rules around them (pure functions, no I/O).
import { getCardRarity } from './economy.js';

export const STARTER_DECK_SIZE = 30;
export const STARTER_CLASSES = ['swordsman', 'magician', 'archer', 'acolyte', 'thief', 'merchant', 'novice', 'taekwon', 'ninja', 'gunslinger', 'returner', 'limitless', 'curseking', 'shadowmonarch'];

// { classId: { cardId: copies } } — frozen copies of heroes.json decks
export function buildStarterRecipes(HEROES) {
  return Object.freeze(Object.fromEntries(STARTER_CLASSES.filter((k) => HEROES[k]).map((k) => [k, Object.freeze({ ...(HEROES[k].deck || {}) })])));
}
// The three recommended decks of a class: { classId: { balanced, aggro, control } }. balanced = the Starter Original, the others = decks.json
export const DECK_STYLES = ['balanced', 'aggro', 'control'];
export function buildRecommended(HEROES, DECKS) {
  const S = buildStarterRecipes(HEROES);
  return Object.freeze(Object.fromEntries(Object.keys(S).map((k) => [k, Object.freeze({ balanced: S[k], ...(DECKS[k] || {}) })])));
}
// every recipe as one flat list, for the rules that ask "is this card in any of them" (ownership, no disenchanting)
export const allRecipes = (recommended) => Object.values(recommended).flatMap((r) => Object.values(r));
// 'balanced' | 'aggro' | 'control' when the deck is exactly one of them, else null
export const styleOf = (deck, recommended) => DECK_STYLES.find((s) => deck && (recommended[deck.classId] || {})[s] && isStarterOriginal(deck, { [deck.classId]: recommended[deck.classId][s] })) || null;
export const recipeCount = (r) => Object.values(r || {}).reduce((a, b) => a + b, 0);
export const copyLimit = (card) => (getCardRarity(card) === 'legend' ? 1 : 2);
// a card a deck of `classId` may hold: exists, collectible (no tokens, quest-only or signature cards), class or Neutral
export function cardLegalFor(classId, id, cards) {
  const c = cards[id]; if (!c || c.token || c.type === 'quest' || id.startsWith('tok_') || id.startsWith('sig_')) return false;
  const k = c.cardClass || 'neutral'; return k === classId || k === 'neutral';
}
// problems with a recipe (empty array = valid): size, existence, class legality, copy caps, Overlord drops
export function validateStarterRecipe(classId, recipe, cards) {
  const errs = [];
  if (recipeCount(recipe) !== STARTER_DECK_SIZE) errs.push(`${classId}: ${recipeCount(recipe)} cards (needs ${STARTER_DECK_SIZE})`);
  for (const [id, n] of Object.entries(recipe || {})) {
    const c = cards[id];
    if (!c) { errs.push(`${classId}: unknown card ${id}`); continue; }
    if (!cardLegalFor(classId, id, cards)) errs.push(`${classId}: ${id} is not legal for this class`);
    if (c.mvpDrop) errs.push(`${classId}: ${id} is an Overlord drop`);
    if (!(n >= 1) || n > copyLimit(c)) errs.push(`${classId}: ${id} x${n} (max ${copyLimit(c)})`);
  }
  return errs;
}
// highest copy count any recommended deck uses, per card (these copies are always owned and never disenchanted)
export function starterCopies(recipes) {
  const out = {};
  for (const r of Object.values(recipes)) for (const [id, n] of Object.entries(r)) out[id] = Math.max(out[id] || 0, n);
  return out;
}
// every card of every recommended deck is owned at least as many times as a recipe uses it (new and old saves);
// returns true when the collection changed
export function grantStarterCollection(s, recipes) {
  s.collection = s.collection || {}; let changed = false;
  for (const [id, n] of Object.entries(starterCopies(recipes))) {
    const e = s.collection[id] || { normal: 0, golden: 0 };
    if ((e.normal || 0) + (e.golden || 0) < n) { e.normal = n - (e.golden || 0); s.collection[id] = e; changed = true; }
  }
  return changed;
}
// a deck is playable when it has exactly 30 legal cards within the copy caps and every copy is owned
export function isDeckPlayable(s, deck, cards) {
  if (!deck || !deck.cards || recipeCount(deck.cards) !== STARTER_DECK_SIZE) return false;
  for (const [id, n] of Object.entries(deck.cards)) {
    if (!n) continue; const c = cards[id];
    if (!cardLegalFor(deck.classId, id, cards) || n > copyLimit(c)) return false;
    const e = (s.collection || {})[id]; if (!e || (e.normal || 0) + (e.golden || 0) < n) return false;
  }
  return true;
}
// the deck's card list is exactly its class's Starter Original
export function isStarterOriginal(deck, recipes) {
  const r = deck && recipes[deck.classId]; if (!r) return false;
  const a = Object.entries(deck.cards || {}).filter(([, n]) => n > 0);
  return a.length === Object.keys(r).length && a.every(([id, n]) => r[id] === n);
}
