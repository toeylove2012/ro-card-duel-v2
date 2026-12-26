// Pure previews on a throwaway copy of the game (used by the UI and by the look-ahead AI); they never change the real game.
import { playCard, usePower, attack, activateLocation } from './actions.js';
import { createSeededRng } from './rng.js';
import { shuffle, foe, sameRef, findMinion, spellBonus } from './state.js';
import { GAME_RULES } from './rules.js';
import { shrineDamage } from './jjk.js';
import { memoryActive } from './returner.js';

// ---------- UI previews (pure: simulate on a throwaway copy, never mutate g) ----------
// Hand-written copy (a JSON round trip per simulated action was the AI's main cost). Card data, quests and Deathrattle
// definitions are never mutated, so they are shared.
// Every kind of object is copied at a line of its own: one line that sees cards, minions and players alike makes the engine's
// fast copy give up, and the copies were half of the AI's time. The cards in the deck are shared: nothing changes one before it is
// drawn, and draw() (turns.js) makes it a card of its own. A test holds the two together.
const copyHand = (a) => a.map((x) => ({ ...x })), copyBoard = (a) => a.map((x) => ({ ...x })), copySecrets = (a) => a.map((x) => ({ ...x }));
function fill(c, p) {
  c.deck = p.deck.slice(); c.hand = copyHand(p.hand); c.board = copyBoard(p.board); c.secrets = copySecrets(p.secrets); c.graveyard = p.graveyard.slice(); c.deadFriendlyHistory = p.deadFriendlyHistory.slice();
  if (p.weapon) c.weapon = { ...p.weapon }; if (p.quest) c.quest = { ...p.quest };
  return c;
}
const copyMe = (p) => fill({ ...p }, p), copyFoe = (p) => fill({ ...p }, p);
export function previewCopy(g, side, seed) {
  const c = { ...g }; c.players = [copyMe(g.players[0]), copyFoe(g.players[1])]; c.log = []; c.events = []; c.noEnch = true; c.pending = g.pending && { ...g.pending }; c.pendingQ = g.pendingQ.map((x) => ({ ...x }));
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
// 'health/armor' of a unit; dead = 0; null when it left the board alive (returned to a hand)
function healthOf(c, ref) {
  if (ref.kind === 'hero') { const p = c.players[ref.side]; return `${Math.max(0, p.hp)}/${p.armor}`; }
  const f = findMinion(c, ref.uid); if (f) return `${Math.max(0, f.m.hp)}/0`;
  return previewDead(c, ref) ? '0/0' : null;
}
// Which of {target, attacker} would die if `action` happened now. Uses the real rules (spell damage,
// element bonus, armor, divine shield, poison, counter...). Random outcomes must die in every sampled run.
// action: { type: 'attack', from, target } | { type: 'power', target } | { type: 'play', hand, target } | { type: 'loc', uid, target }
export function previewLethal(g, side, action) { return previewAction(g, side, action).dies; }
// dies: refs that die in every sampled run; weak: refs that take element-advantage damage (dealDamage's +50%, min +1);
// adv: the same refs with the reason { ref, ae, te, base, amt } (ae beats te; damage before and after the bonus, summed over its hits)
// hp: { ref, hp, armor } for every unit on the board whose Health or Armor will change, only when every sampled run agrees (0 = dies)
export function previewAction(g, side, action) {
  const none = { dies: [], weak: [], adv: [], hp: [] };
  if (!action || !action.target) return none;
  const watch = [action.target];
  if (action.type === 'attack' && action.from) watch.push(action.from);
  const units = []; for (const p of g.players) { units.push({ side: p.side, kind: 'hero' }); for (const m of p.board) if (!m.isLocation) units.push({ side: p.side, kind: 'minion', uid: m.uid }); }
  const after = [], runs = [], weak = [], adv = [];
  for (const seed of [11, 977, 40503]) {
    try {
      const c = previewCopy(g, side, seed);
      let ok = false;
      if (action.type === 'attack') ok = attack(c, side, action.from, action.target);
      else if (action.type === 'power') ok = usePower(c, side, action.target);
      else if (action.type === 'play') ok = playCard(c, side, action.hand, action.target);
      else if (action.type === 'loc') ok = activateLocation(c, side, action.uid, action.target);
      if (ok === false) return none;
      runs.push(watch.map((r) => previewDead(c, r))); after.push(units.map((r) => healthOf(c, r)));
      if (seed === 11) for (const ev of c.events) if (ev.type === 'dmg' && ev.weak) {
        const seen = adv.find((w) => sameRef(w.ref, ev.ref)); if (seen) { seen.base += ev.adv.base; seen.amt += ev.amt; continue; }
        weak.push(ev.ref); adv.push({ ref: ev.ref, ...ev.adv, amt: ev.amt });
      }
    } catch { return none; }
  }
  return { dies: watch.filter((r, i) => runs.every((run) => run[i])), weak, adv,
    hp: units.map((ref, i) => ({ ref, now: healthOf(g, ref), then: after.map((a) => a[i]) })).filter(({ now, then }) => then[0] && then[0] !== now && then.every((t) => t === then[0])).map(({ ref, then }) => { const [hp, armor] = then[0].split('/').map(Number); return { ref, hp, armor }; }) };
}
// Damage an effect would deal right now (spell damage included); null if it does not deal damage.
export function effectDamagePreview(g, side, e, isSpell) {
  if (!e || !(e.amount > 0) || (e.kind !== 'damage' && e.kind !== 'aoe')) return null;
  return e.amount + ((isSpell || e.isSpell) ? spellBonus(g, side) : 0);
}
// ---------- live numbers on a card ----------
// The printed numbers Spell Damage raises, in the order the card text names them (a Combo's number is its total).
const withCombo = (k) => (e) => (e.comboBonus ? [e[k], e[k] + e.comboBonus] : [e[k]]);
const SPELL_NUMBERS = {
  damage: withCombo('amount'), aoe: (e) => (e.vs ? [e.amount, e.vs.amount] : withCombo('amount')(e)), aoeAll: (e) => [e.amount], damageAndHeal: (e) => [e.amount], damageAndSummon: (e) => [e.amount],
  damageAndMulti: (e) => [e.amount, e.hitAmt || e.amount], freezeEnemy: (e) => (e.all && e.amount ? [e.amount] : []), randomMulti: (e) => [e.hits], tetraVortex: (e) => [e.hits || 4], unlimit: (e) => [e.hitAmt || 1],
  asuraStrike: (e) => [e.base || 4], acidDemo: (e) => [e.base || 3], shatterArmor: (e) => [e.amount || 3], divestWeapon: (e) => [e.fallbackDmg || 3],
  spendZenyDmg: (e) => [e.base], spendZenyAoE: (e) => [e.base], spendCoinsAoE: (e) => [e.base], spendCoinsDmg: (e) => [e.base, e.base + e.bonus], spendCoinsMulti: (e) => [e.minHits],
  jjk: (e) => ({ black_flash: [2, 4], blue: [3, 1], red: [4, 2], flash_domain: [2], purple: [6, 10], dismantle: [2], cleave: [3, 6], amp: [2], fuga: [5, 9], world_slash: [6] })[e.key] || [],
  sl: (e) => ({ vital: [3, 4], mutilate: [2], ruler: [3], domain: [e.dmg] })[e.key] || [],
  rz: (e) => ({ el_minya: [3, 5], shamac: [2] })[e.key] || []
};
// [{ base, now }] for a card (or Hero Power) as `side` would play it now; empty when it prints no such number
export function liveNumbers(g, side, d) {
  const e = d && (d.isSecret ? d.secret && d.secret.effect : d.effect); if (!e) return [];
  if (e.kind === 'rz' && e.key === 'final_loop') { // grows with the Memory spent this game, its own cost included; no Spell Damage on top
    const spent = g.players[side].totalMemorySpent + (d.memory && memoryActive(g, side, d) ? d.memory : 0);
    return [{ base: GAME_RULES.FINAL_LOOP_BASE, now: Math.min(GAME_RULES.FINAL_LOOP_CAP, GAME_RULES.FINAL_LOOP_BASE + spent) }];
  }
  if (e.kind === 'jjk' && e.key === 'shrine') return [{ base: 3, now: shrineDamage(g.players[side]) + spellBonus(g, side) }];
  if (d.type !== 'spell' && !e.isSpell) return [];
  const list = SPELL_NUMBERS[e.kind], sd = spellBonus(g, side);
  return list ? list(e).map((base) => ({ base, now: base + sd })) : [];
}
