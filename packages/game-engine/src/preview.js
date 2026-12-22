// Pure previews on a throwaway copy of the game (used by the UI and by the look-ahead AI); they never change the real game.
import { playCard, usePower, attack, activateLocation } from './actions.js';
import { createSeededRng } from './rng.js';
import { shuffle, foe, sameRef, findMinion, spellBonus } from './state.js';

// ---------- UI previews (pure: simulate on a throwaway copy, never mutate g) ----------
// Hand-written copy (a JSON round trip per simulated action was the AI's main cost). Card data, quests and Deathrattle
// definitions are never mutated, so they are shared.
const copyAll = (a) => a.map((x) => ({ ...x }));
function copyPlayer(p) {
  return { ...p, deck: copyAll(p.deck), hand: copyAll(p.hand), board: copyAll(p.board), secrets: copyAll(p.secrets), graveyard: p.graveyard.slice(),
    deadFriendlyHistory: p.deadFriendlyHistory.slice(), weapon: p.weapon && { ...p.weapon }, quest: p.quest && { ...p.quest } };
}
export function previewCopy(g, side, seed) {
  const c = { ...g, players: g.players.map(copyPlayer), log: [], events: [], pending: g.pending && { ...g.pending }, pendingQ: g.pendingQ.map((x) => ({ ...x })) };
  c.rng = createSeededRng(seed);
  c.players[foe(side)].secrets = []; // never leak hidden enemy traps through a preview
  // nor the order of either deck: only a card the player put on top with Predict is known
  for (const p of c.players) {
    const top = p.deck[p.deck.length - 1], known = p.side === side && top && top.uid === p.knownTop ? p.deck.pop() : null;
    shuffle(c, p.deck); if (known) p.deck.push(known);
  }
  return c;
}
function previewDead(c, ref) {
  if (ref.kind === 'hero') return c.players[ref.side].hp <= 0;
  const f = findMinion(c, ref.uid);
  if (f) return f.m.hp <= 0;
  return !c.players.some((p) => p.hand.some((h) => h.uid === ref.uid)); // bounced back to hand is not a death
}
// Which of {target, attacker} would die if `action` happened now. Uses the real rules (spell damage,
// element bonus, armor, divine shield, poison, counter...). Random outcomes must die in every sampled run.
// action: { type: 'attack', from, target } | { type: 'power', target } | { type: 'play', hand, target } | { type: 'loc', uid, target }
export function previewLethal(g, side, action) { return previewAction(g, side, action).dies; }
// dies: refs that die in every sampled run; weak: refs that take element-advantage damage (dealDamage's +50%, min +1)
export function previewAction(g, side, action) {
  const none = { dies: [], weak: [] };
  if (!action || !action.target) return none;
  const watch = [action.target];
  if (action.type === 'attack' && action.from) watch.push(action.from);
  const runs = [], weak = [];
  for (const seed of [11, 977, 40503]) {
    try {
      const c = previewCopy(g, side, seed);
      let ok = false;
      if (action.type === 'attack') ok = attack(c, side, action.from, action.target);
      else if (action.type === 'power') ok = usePower(c, side, action.target);
      else if (action.type === 'play') ok = playCard(c, side, action.hand, action.target);
      else if (action.type === 'loc') ok = activateLocation(c, side, action.uid, action.target);
      if (ok === false) return none;
      runs.push(watch.map((r) => previewDead(c, r)));
      if (seed === 11) for (const ev of c.events) if (ev.type === 'dmg' && ev.weak && !weak.some((w) => sameRef(w, ev.ref))) weak.push(ev.ref);
    } catch { return none; }
  }
  return { dies: watch.filter((r, i) => runs.every((run) => run[i])), weak };
}
// Damage an effect would deal right now (spell damage included); null if it does not deal damage.
export function effectDamagePreview(g, side, e, isSpell) {
  if (!e || !(e.amount > 0) || (e.kind !== 'damage' && e.kind !== 'aoe')) return null;
  return e.amount + ((isSpell || e.isSpell) ? spellBonus(g, side) : 0);
}
