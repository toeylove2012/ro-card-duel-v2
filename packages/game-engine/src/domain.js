// Domain Expansion: a world that stays open over the board, with a Barrier that holds it up. Gojo's Unlimited Void and Sukuna's Malevolent
// Shrine use it, but everybody plays with it: every point of damage the caster's Hero takes from the enemy comes off the Barrier too.
//   (always replaced, never changed in place: the AI thinks on copies of the game that share it)
//   p.domain = { id, barrier, max, left, cast, dmg }   left: how many of the caster's coming turn ends it still lasts
//   Broken: the breaker draws a card and the caster's technique burns out (no Hero Power on its next turn). Out of time: it just closes.
//   Only one world fits on the board. A second one clashes with the first: the Barriers wear each other down, and the higher one stays
import { dealDamage } from './combat.js';
import { GAME_RULES } from './rules.js';
import { emit, note, foe, R, MR, withSource, liveMinions, setFrozen, spellBonus } from './state.js';
import { draw } from './turns.js';

export const DOMAIN_CARD = { void: 'jjk_unlimited_void', shrine: 'sk_malevolent_shrine' };
const nameOf = (g, id) => (g.cards[DOMAIN_CARD[id]] || {}).name || id;
export const domainTax = (g, side) => { const d = g.players[foe(side)].domain; return d && d.id === 'void' ? 1 : 0; }; // Unlimited Void: too much to think about
export const shrineDamage = (p, base = 3) => base + (base > 2 ? Math.floor(p.fingers / 2) : 0); // the Hero Power's small Shrine does not grow

function collapse(g, side, by) { // broken by the other side
  const p = g.players[side]; p.domain = null; p.burnout = g.active === side ? 2 : 1; note(g, `${p.name}'s Spectacle is broken.`); emit(g, 'domain', { side, on: false, broken: true });
  if (by !== null) draw(g, by);
}
// returns whether it stands open afterwards
export function openDomain(g, side, id, barrier, dmg = 0) {
  const p = g.players[side], o = foe(side), rival = g.players[o].domain; let b = barrier;
  if (rival) {
    emit(g, 'clash', { side, a: b, b: rival.barrier }); note(g, `Spectacles clash: ${b} against ${rival.barrier}.`); const left = rival.barrier - b; b = Math.max(0, -left);
    if (left > 0) { g.players[o].domain = { ...rival, barrier: left }; emit(g, 'barrier', { side: o, value: left, delta: left - rival.max }); } else collapse(g, o, left < 0 ? side : null);
    if (left >= 0) { p.burnout = 2; draw(g, o); return false; }
  }
  p.domain = { id, barrier: b, max: b, left: GAME_RULES.DOMAIN_TURNS, cast: g.turn, dmg }; note(g, `${p.name} opens ${nameOf(g, id)} (Barrier ${b}).`); emit(g, 'domain', { side, on: true, id, barrier: b, left: p.domain.left });
  return true;
}
// combat.js, right after the enemy hurt this Hero
export function domainHit(g, side, n) {
  const p = g.players[side]; if (!p.domain || n <= 0) return; const d = p.domain = { ...p.domain, barrier: Math.max(0, p.domain.barrier - n) }; emit(g, 'barrier', { side, value: d.barrier, delta: -n });
  if (d.barrier === 0) collapse(g, side, foe(side));
}
export function shrineCut(g, side, sd, base) { const amt = shrineDamage(g.players[side], base) + sd; [...liveMinions(g, foe(side)).map(MR), R(foe(side))].forEach((r) => dealDamage(g, r, amt, side, {})); }

export function domainTurnStart(g, side) { // the enemy's Unlimited Void stops the strongest one before it can move
  const d = g.players[foe(side)].domain; if (!d || d.id !== 'void') return;
  const m = liveMinions(g, side).filter((x) => !x.frozen && !x.isLocation).sort((a, b) => b.atk - a.atk)[0]; if (m) setFrozen(g, m);
}
export function domainTurnEnd(g, side) {
  const p = g.players[side]; if (p.burnout > 0) p.burnout--;
  if (!p.domain || p.domain.cast === g.turn) return; const d = p.domain = { ...p.domain, left: p.domain.left - 1 };
  if (d.id === 'shrine') { note(g, `Grand Banquet cuts again (${d.left} left).`); emit(g, 'shrine', { side, left: d.left }); withSource(g, nameOf(g, 'shrine'), () => shrineCut(g, side, spellBonus(g, side), d.dmg)); }
  if (p.domain && d.left <= 0) { p.domain = null; note(g, `${p.name}'s Spectacle closes.`); emit(g, 'domain', { side, on: false, broken: false }); }
}
