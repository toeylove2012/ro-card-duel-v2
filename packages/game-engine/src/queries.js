// Read-only questions about the state: cost, targets, what can be played.
import { domainTax } from './domain.js';
import { jjkCost } from './jjk.js';
import { memoryActive } from './returner.js';
import { MAX_BOARD, foe, R, MR, liveMinions } from './state.js';

// ---------- queries ----------
// before Binding Vow and Six Eyes, which are used up by the spell they make cheaper
export function plainCost(g, side, card) {
  const c = g.cards[card.id]; const p = g.players[side];
  const mod = (card.costMod || 0) + (card.tmpCostMod && card.tmpCostTurn === g.turn ? card.tmpCostMod : 0);
  const base = Math.max(0, c.cost - (c.type === 'spell' ? p.spellDiscount : 0) + mod), tax = domainTax(g, side);
  return tax && base < 10 ? base + tax : base; // inside the enemy's Unlimited Void
}
export const effectiveCost = (g, side, card) => jjkCost(g, side, g.cards[card.id], plainCost(g, side, card));
const tauntOf = (g, side) => g.players[side].board.filter((m) => !m.isLocation && m.hp > 0 && m.taunt && !m.stealth);
export function targetSpec(c, g, side) {
  // Memory (X) cards may change (or drop) their target once the upgrade is active: `memTarget` (null = no target)
  if (g && side != null && 'memTarget' in c && memoryActive(g, side, c)) return c.memTarget || null;
  return c.type === 'spell' ? c.target || null : (c.battlecry && c.battlecry.target) || null;
}
// magic: the target of a Spell or a Hero Power, which an Elusive minion cannot be
export function validTargets(g, side, spec, magic = false) {
  const o = foe(side), res = [];
  const live = (s, hideStealth) => liveMinions(g, s).filter((m) => !(hideStealth && m.stealth) && !(magic && m.elusive)).map(MR);
  switch (spec) {
    case 'any': res.push(...live(side), ...live(o, true), R(side), R(o)); break;
    case 'friendlyMinion': res.push(...live(side)); break;
    case 'enemyMinion': res.push(...live(o, true)); break;
    case 'damagedEnemyMinion': res.push(...liveMinions(g, o).filter((m) => !m.stealth && m.hp < m.maxHp && !(magic && m.elusive)).map(MR)); break;
    case 'enemy': res.push(...live(o, true), R(o)); break;
    case 'friendly': res.push(...live(side), R(side)); break;
    case 'minion': res.push(...live(side), ...live(o, true)); break;
    case 'hero': res.push(R(side), R(o)); break;
    default: break;
  }
  return res;
}
export function attackTargets(g, side) {
  const o = foe(side), t = tauntOf(g, o);
  if (t.length) return t.map(MR);
  return [...liveMinions(g, o).filter((m) => !m.stealth).map(MR), R(o)];
}
export function canPlay(g, side, idx) {
  const p = g.players[side], inst = p.hand[idx];
  if (!inst || g.over || g.active !== side || g.pending) return false;
  const c = g.cards[inst.id];
  if (p.mana < effectiveCost(g, side, inst)) return false;
  if (c.type === 'quest' && (p.quest || g.heroes[p.heroId].faction !== 'ro')) return false;
  if ((c.type === 'minion' || c.type === 'location') && p.board.length >= MAX_BOARD) return false;
  if (c.isSecret && (p.secrets.length >= 5 || p.secrets.some((s) => s.id === inst.id))) return false;
  const spec = targetSpec(c, g, side);
  if (spec && c.type === 'spell' && !c.targetOptional && !validTargets(g, side, spec, true).length) return false;
  return true;
}
export function needsTarget(g, side, idx) {
  const c = g.cards[g.players[side].hand[idx].id]; const spec = targetSpec(c, g, side);
  return spec && validTargets(g, side, spec, c.type === 'spell').length ? spec : null;
}
