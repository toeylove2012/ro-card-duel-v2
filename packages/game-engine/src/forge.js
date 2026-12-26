// Two forges. A weapon of Ragnarok Online is refined, +1 to +10, with its odds (doRefine). A card of another world is forged once: it is dragged onto the
// deck, FORGE_COST Mana are paid, a hammer falls on it and it is its stronger self from then on (`forge` on the card names that card).
import { elementOf, emit, note, foe, tribeOf } from './state.js';

export const FORGE_COST = 2;
export const canRefine = (g, side, i) => { const p = g.players[side], c = p.hand[i], d = c && g.cards[c.id]; return !!d && d.type === 'weapon' && !!d.weaponLv && (c.refine || 0) < 10 && p.mana >= 1 && !g.over && !g.pending && g.active === side; };
export const canForge = (g, side, i) => { const p = g.players[side], c = p.hand[i], d = c && g.cards[c.id]; return !!d && !!g.cards[d.forge] && p.mana >= FORGE_COST && !g.over && !g.pending && g.active === side; };
export function forgeCard(g, side, i) {
  if (!canForge(g, side, i)) return false;
  const p = g.players[side], c = p.hand[i], was = c.id, secret = side === 1 && !g.human1; p.mana -= FORGE_COST; c.id = g.cards[was].forge;
  note(g, secret ? `${p.name} forges a card.` : `${p.name} forges ${g.cards[was].name}.`); emit(g, 'forged', { side, ...(secret ? {} : { uid: c.uid, was, id: c.id }) }); return true; // the enemy's hand stays secret
}

// ---------- Forge (weapon refine) ----------
export const RO_REFINE_RATES = {
  1: { safe: 7, ore: 'Phracon', normal: [0, 100, 100, 100, 100, 100, 100, 100, 60, 40, 19], enriched: [0, 100, 100, 100, 100, 100, 100, 100, 90, 70, 30] },
  2: { safe: 6, ore: 'Emveretarcon', normal: [0, 100, 100, 100, 100, 100, 100, 60, 40, 20, 19], enriched: [0, 100, 100, 100, 100, 100, 100, 90, 70, 40, 30] },
  3: { safe: 5, ore: 'Oridecon', normal: [0, 100, 100, 100, 100, 100, 60, 50, 20, 20, 19], enriched: [0, 100, 100, 100, 100, 100, 90, 80, 40, 40, 30] },
  4: { safe: 4, ore: 'Oridecon', normal: [0, 100, 100, 100, 100, 60, 40, 40, 20, 20, 9], enriched: [0, 100, 100, 100, 100, 90, 70, 70, 40, 40, 20] }
};
export function refineProfile(g, side, inst, enriched) {
  const p = g.players[side], e = g.players[foe(side)], d = g.cards[inst.id];
  const lv = d.weaponLv || 3, tbl = RO_REFINE_RATES[lv] || RO_REFINE_RATES[3];
  const cur = inst.refine || 0, next = Math.min(10, cur + 1), safe = tbl.safe, isRisky = next > safe;
  const base = (enriched ? tbl.enriched[next] : tbl.normal[next]) || 0;
  const mods = [`Lv.${lv} ${enriched ? 'Enriched' : 'Normal'}: ${base}%`];
  let rate = base;
  if (isRisky) {
    if (p.baseHeroId === 'merchant') { rate += 10; mods.push('Whitesmith +10%'); }
    const hasHoly = p.baseHeroId === 'acolyte' || p.board.some((m) => !m.isLocation && (elementOf(g.cards[m.id]) === 'holy' || tribeOf(g.cards[m.id]) === 'Angel'));
    if (hasHoly) { rate += 5; mods.push('Blessing +5%'); }
    const rc = p.riskyRefines || 0;
    if (rc === 0) { rate += 5; mods.push('Fresh Anvil +5%'); } else { const pen = Math.min(20, rc * 5); rate -= pen; mods.push(`Overheat -${pen}%`); }
    if (e.board.some((m) => !m.isLocation && ['Demon', 'Undead'].includes(tribeOf(g.cards[m.id])))) { rate -= 5; mods.push('Demon/Undead Curse -5%'); }
  }
  rate = isRisky ? Math.max(5, Math.min(100, rate)) : 100;
  return { lv, ore: tbl.ore, safe, cur, next, isRisky, rate, mods, manaCost: enriched ? 2 : 1 };
}
export function doRefine(g, side, handIdx, enriched) {
  const p = g.players[side], inst = p.hand[handIdx];
  if (!inst || g.over || g.pending || g.active !== side) return null;
  const d = g.cards[inst.id]; if (d.type !== 'weapon' || !d.weaponLv || (inst.refine || 0) >= 10) return null;
  const prof = refineProfile(g, side, inst, enriched);
  if (p.mana < prof.manaCost) return null;
  p.mana -= prof.manaCost; if (prof.isRisky) p.riskyRefines = (p.riskyRefines || 0) + 1;
  const roll = g.rng() * 100, ok = !prof.isRisky || roll < prof.rate;
  if (ok) {
    inst.refine = (inst.refine || 0) + 1; inst.bonusAtk = (inst.bonusAtk || 0) + 1;
    if (inst.refine === 7 || inst.refine === 10) inst.bonusDur = (inst.bonusDur || 0) + 1;
    note(g, side === 1 && !g.human1 ? `${p.name} refines a weapon in hand.` : `Refine SUCCESS! +${inst.refine} ${d.name} [${prof.rate}%]`);
  } else {
    p.hand.splice(handIdx, 1); note(g, `Refine FAILED! ${d.name} shattered! [${prof.rate}%]`);
  }
  return { ok, rate: prof.rate };
}
