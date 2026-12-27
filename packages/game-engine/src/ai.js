// The two AIs: the classic scoring AI (opponent) and the look-ahead AI (AUTO, and the crossover classes Returner, Gojo, Sukuna).
import { playCard, powerUsable, usePower, minionCanAttack, canHeroAttack, minionTargets, attack, activateLocation, resolvePending, titanReady, useTitan } from './actions.js';
import { previewCopy } from './preview.js';
import { isJjk, purpleReady, fugaReady, shrineDamage } from './jjk.js';
import { isShadowMonarch, SOULS_IGRIS, enemyDied } from './sl.js';
import { effectiveCost, targetSpec, validTargets, attackTargets, canPlay, needsTarget } from './queries.js';
import { isReturner, memoryActive, aiPendingChoice } from './returner.js';
import { MAX_BOARD, pick, foe, R, MR, sameRef, heroPower, findMinion, emit } from './state.js';
import { endTurn } from './turns.js';
import { FORGE_COST, canForge, canRefine, doRefine, forgeCard, refineProfile } from './forge.js';

// ---------- AI (scoring ported from the classic) ----------
const blockOf = (g, m) => (m.block > 0 && m.blockTurn !== g.turn ? m.block : 0); // Block that still stands this turn
const bleedLoss = (m) => (m.bleed > 0 ? Math.min(m.hp, m.bleed * m.bleedLeft) * 0.8 : 0); // Health it is going to lose
const guarded = (m) => m.shield || m.dodge || m.parry; // the next attack does it no harm
const AI = {
  value(m) { return m.atk * 1.5 + m.hp + (m.taunt ? 1 : 0) + (m.shield ? 2 : 0) + (m.poison ? 2.5 : 0) + (m.reborn ? 2 : 0) + (m.windfury ? 2 : 0) + (m.spellDmg || 0) * 1.8 + (m.cleave ? 2 : 0) + (m.block || 0) * 1.5 + (m.thorns || 0) + (m.dodge ? 2 : 0) + (m.parry ? 3.5 : 0) + (m.deflect ? 1.5 : 0) - bleedLoss(m); }
};
// a Death Duel fought on paper: what the board is worth afterwards, for the one who starts it
function duelGain(d, m) {
  const n = d.battlecry.steal || 1; let x = d.atk + n, a = d.hp + n, y = Math.max(0, m.atk - n), b = m.hp - n, sh = m.shield, i = 12; if (m.poison && b > 0 && y > 0) a = Math.min(a, 1);
  while (i-- && a > 0 && b > 0 && (x > 0 || y > 0)) { if (sh) sh = false; else b -= x; a -= y; }
  return (b <= 0 ? AI.value(m) + 2 : 0) - (a <= 0 ? d.atk * 1.5 + d.hp : 0) + (a > 0 ? a - d.hp : 0) * 0.8;
}
// a Colossus's skill costs nothing and is never worth saving: use it first. Order: strip Armor while there is some, else power up; the big one comes last by rule
export function titanStep(g, side) {
  for (const m of g.players[side].board) {
    if (!titanReady(g, m)) continue;
    const list = g.cards[m.id].titan, ks = list.map((_, k) => k).filter((k) => titanReady(g, m, k)), armor = g.players[foe(side)].armor > 0;
    const k = ks.find((i) => armor && list[i].effect.kind === 'shatterArmor') ?? ks.find((i) => list[i].self) ?? ks[0];
    if (useTitan(g, side, m.uid, k)) return true;
  }
  return false;
}
export function autoStep(g, side) {
  if (g.over || g.active !== side) return false;
  if (g.pending && g.pending.side === side) resolvePending(g, aiPendingChoice(g));
  if (g.pending) return false;
  if (titanStep(g, side)) return true;
  const p = g.players[side];
  const ji = p.hand.findIndex((c, i) => g.cards[c.id].type === 'hero' && canPlay(g, side, i));
  if (ji >= 0 && playCard(g, side, ji, null)) return true;
  const qi = p.hand.findIndex((c, i) => g.cards[c.id].type === 'quest' && canPlay(g, side, i));
  if (qi >= 0 && playCard(g, side, qi, null)) return true;
  for (const m of p.board) {
    if (!m.isLocation || !(m.durability > 0 && m.cooldown === 0)) continue;
    const spec = g.cards[m.id].locTarget; let t = null;
    if (spec) {
      const vt = validTargets(g, side, spec); if (!vt.length) continue;
      const pref = vt.filter((r) => (spec === 'enemyMinion' ? true : r.side === side));
      t = pick(g, pref.length ? pref : vt);
    }
    if (activateLocation(g, side, m.uid, t)) return true;
  }
  const opts = p.hand.map((_, i) => i).filter((i) => canPlay(g, side, i) && g.cards[p.hand[i].id].type !== 'quest');
  opts.sort((a, b) => effectiveCost(g, side, p.hand[b]) - effectiveCost(g, side, p.hand[a]));
  for (const i of opts) {
    const c = g.cards[p.hand[i].id], spec = needsTarget(g, side, i); let tgt = null;
    if (spec) {
      const ts = validTargets(g, side, spec, c.type === 'spell'), ef = c.effect || c.battlecry || {};
      const friendly = ['heal', 'buff', 'spendZenyBuff', 'copyFriendly'].includes(ef.kind) || (ef.kind === 'rz' && ['witch_scent', 'failed_loop', 'cor_leonis'].includes(ef.key));
      const good = ts.filter((t) => (friendly ? t.side === side : t.side !== side));
      if (!good.length && friendly) continue;
      const pool = good.length ? good : ts;
      const mins = pool.filter((t) => t.kind === 'minion');
      tgt = friendly ? pick(g, mins.length ? mins : pool) : bestDamageTarget(g, side, pool) || pick(g, pool);
      if (!tgt) continue;
    }
    if (playCard(g, side, i, tgt)) return true;
  }
  if (canHeroAttack(g, side)) {
    const w = p.weapon, ts = attackTargets(g, side); let best = null;
    for (const r of ts) {
      let s;
      if (r.kind === 'hero') s = w.atk * (g.players[foe(side)].hp <= w.atk ? 40 : 1.3);
      else { const m = findMinion(g, r.uid).m; s = ((!guarded(m) && w.atk >= m.hp + blockOf(g, m)) ? AI.value(m) + 2 : w.atk * 0.6) - (m.parry ? w.atk : m.atk) * (p.hp <= 12 ? 1.5 : 0.7); }
      if (!best || s > best.s) best = { s, r };
    }
    if (best && best.s > 0.5 && attack(g, side, R(side), best.r)) return true;
  }
  for (const m of p.board) {
    if (!minionCanAttack(g, m)) continue;
    const ts = minionTargets(g, m); if (!ts.length) continue;
    const e = g.players[foe(side)]; let best = null;
    for (const r of ts) {
      let s;
      if (r.kind === 'hero') s = m.atk * (e.hp <= m.atk ? 40 : 1.1);
      else {
        const d = findMinion(g, r.uid).m;
        const kills = (m.poison && !d.dodge && !d.parry) || (!guarded(d) && m.atk >= d.hp + blockOf(g, d)), survives = (d.parry ? m.atk : d.atk) + (d.thorns || 0) < m.hp || m.shield;
        s = (kills ? AI.value(d) + 1 : m.atk * 0.4) - (survives ? 0 : AI.value(m) * 0.9) + (d.taunt ? 2 : 0);
      }
      if (!best || s > best.s) best = { s, r };
    }
    if (best && best.s > -1 && attack(g, side, MR(m), best.r)) return true;
  }
  if (powerUsable(g, side)) {
    const pw = heroPower(g, side); let tgt = null, ok = true;
    if (pw.target) {
      const ts = validTargets(g, side, pw.target, true), k = ['heal', 'buff'].includes(pw.effect.kind);
      const pool = ts.filter((t) => (k ? t.side === side : t.side !== side));
      tgt = bestDamageTarget(g, side, pool) || pick(g, pool.length ? pool : ts); ok = !!tgt;
    }
    if (ok && usePower(g, side, tgt)) return true;
    p.powerUsed = true;
  }
  return false;
}
const isCombo = (c) => !!(c.comboAtk || (c.effect || {}).comboBonus || (c.battlecry || {}).comboBonus || (c.battlecry || {}).kind === 'comboSelfBuff' || (c.effect || {}).key === 'black_flash' || (c.effect || {}).comboAtk); // stronger as the second card of a turn
// ---------- Classic AI (faithful port of the original scoring AI; used for the opponent) ----------
function classicChoose(g, side) {
  const me = g.players[side], en = g.players[foe(side)], mvp = g.aiDiff === 'mvp';
  const meHero = R(side), enHero = R(foe(side));
  const val = AI.value;
  const hasMin = (uid) => findMinion(g, uid);
  const canLoc = (m) => m.isLocation && m.durability > 0 && m.cooldown === 0 && m.hp > 0;
  const damageTarget = (amount, canFace, magic = true) => {
    let best = { ref: null, bonus: 0 };
    for (const m of en.board) {
      if (m.hp <= 0 || m.stealth || m.isLocation || (magic && m.elusive)) continue;
      const b = magic && m.deflect ? (amount <= 2 ? 0.9 : 0.1) : m.shield ? val(m) * 0.4 : (amount >= m.hp ? val(m) + (m.taunt ? 3 : 0) : amount * 0.6);
      if (b > best.bonus) best = { ref: MR(m), bonus: b };
    }
    if (canFace) { const fb = amount * (en.hp <= 12 ? 1.4 : 0.85); if (!best.ref || best.bonus < fb) best = { ref: enHero, bonus: fb }; }
    return best;
  };
  const aoeValue = (amount) => { let v = 0; for (const m of en.board) { if (m.isLocation || m.hp <= 0) continue; if (m.shield) v += 1; else if (amount >= m.hp) v += val(m) + 1; else v += amount * 0.6; } return v; };
  const buffTarget = () => {
    const mine = me.board.filter((m) => !m.isLocation && m.hp > 0); if (!mine.length) return null;
    mine.sort((a, b) => ((minionCanAttack(g, b) ? 5 : 0) + val(b)) - ((minionCanAttack(g, a) ? 5 : 0) + val(a)));
    return MR(mine[0]);
  };
  const healTarget = (amount) => {
    let best = null; const miss = me.maxHp - me.hp;
    if (miss >= amount - 1 || (me.hp <= 14 && miss >= 2)) best = { ref: meHero, gain: Math.min(amount, miss) };
    for (const m of me.board) { const mm = m.maxHp - m.hp; if (!m.isLocation && m.hp > 0 && mm >= 2) { const gn = Math.min(amount, mm) + 1; if (!best || gn > best.gain) best = { ref: MR(m), gain: gn }; } }
    return best;
  };
  // 0. job card (job change)
  { const i = me.hand.findIndex((c, hi) => g.cards[c.id].type === 'hero' && canPlay(g, side, hi)); if (i >= 0) return { type: 'play', i, target: null }; }
  // 1. quest
  if (!me.quest) { const i = me.hand.findIndex((c) => g.cards[c.id].type === 'quest' && g.cards[c.id].cost <= me.mana); if (i >= 0) return { type: 'play', i, target: null }; }
  // 2. location
  for (const m of me.board) {
    if (!canLoc(m)) continue;
    const d = g.cards[m.id];
    if (!d.locTarget) return { type: 'location', uid: m.uid, target: null };
    const vt = validTargets(g, side, d.locTarget); if (!vt.length) continue;
    if (d.locTarget === 'enemyMinion') { const t = damageTarget(2, false, false); if (t.ref) return { type: 'location', uid: m.uid, target: t.ref }; }
    else if (d.locTarget === 'friendlyMinion') { const t = buffTarget(); if (t) return { type: 'location', uid: m.uid, target: t }; }
    else if (d.locTarget === 'friendly') { const t = healTarget(3); return { type: 'location', uid: m.uid, target: t ? t.ref : vt[0] }; }
    return { type: 'location', uid: m.uid, target: vt[0] };
  }
  // 3. best play
  {
    let best = null;
    const other = (i) => me.hand.some((h, j) => j !== i && canPlay(g, side, j) && !isCombo(g.cards[h.id]) && effectiveCost(g, side, h) + effectiveCost(g, side, me.hand[i]) <= me.mana);
    const consider = (score, act) => { if (act.type === 'play' && !me.played && isCombo(g.cards[me.hand[act.i].id]) && other(act.i)) score = Math.min(score, 3); if (score > 0 && (!best || score > best.score)) best = { score, act }; };
    me.hand.forEach((c, i) => {
      const d = g.cards[c.id];
      if (d.type === 'quest' || !canPlay(g, side, i)) return;
      const A = (t) => ({ type: 'play', i, target: t });
      if (d.isSecret) consider(17 + d.cost * 3, A(null));
      else if (d.type === 'location') consider(21, A(null));
      else if (d.type === 'weapon') { if (!me.weapon || (d.atk || 1) > me.weapon.atk) consider(16 + (d.atk || 1) * 3 + (d.durability || 2) * 1.5, A(null)); }
      else if (d.type === 'minion') {
        let score = 12 + d.cost * 9 + (d.atk + d.hp) * 0.5, target = null; const bc = d.battlecry;
        if (bc && bc.target) {
          if (bc.kind === 'damage') { const t = damageTarget(bc.amount + (bc.bleed || 0), true, false); target = t.ref; score += t.bonus; }
          else if (bc.kind === 'deathDuel') { let top = null; for (const r of validTargets(g, side, bc.target)) { const v = duelGain(d, hasMin(r.uid).m); if (!top || v > top.v) top = { v, r }; } if (top) { target = top.r; score += top.v * 1.5; } }
          else if (bc.kind === 'buff') { target = buffTarget(); if (target) score += 4; }
        }
        const spec = targetSpec(d, g, side);
        if (target === null && spec === 'enemyMinion' && bc && bc.kind === 'rz') { const t = damageTarget(bc.key === 'crusch' ? 3 : 2, false, false); target = t.ref; if (target) score += t.bonus; } // Returner battlecries
        if (target === null && bc && bc.kind === 'jjk' && spec) { const vt = validTargets(g, side, spec), t = damageTarget(3, false, false); target = vt.some((r) => sameRef(r, t.ref)) ? t.ref : vt[0] || null; if (target) score += 4; } // a Gojo / Sukuna minion another class got hold of
        if (target === null && spec && validTargets(g, side, spec).length) { const a = simulatedChoice(g, side, i); if (!a) return; target = a.target; score += Math.min(8, a.gain); } // an Arrival the table does not know (Silence, Freeze...): try it, never hold the card for ever
        consider(score, A(target));
      } else {
        const e = d.effect; if (!e) return; const k = e.kind;
        if (k === 'jjk' || k === 'sl') { const a = simulatedChoice(g, side, i); if (a) consider(12 + a.gain * 2, A(a.target)); return; }
        if (k === 'rz') { const a = rzSpellChoice(g, side, d, e, { damageTarget, aoeValue, buffTarget, val }); if (a) consider(a.score, A(a.target)); return; }
        if (k === 'gainZeny' || k === 'gainCoins' || k === 'gainManaAndZeny') consider(18, A(null));
        else if (['damage', 'spendZenyDmg', 'spendCoinsDmg', 'damageAndMulti', 'asuraStrike', 'acidDemo'].includes(k)) {
          const amt = k === 'asuraStrike' ? ((e.base || 4) + Math.min(6, me.mana - effectiveCost(g, side, c))) : k === 'acidDemo' ? 6 : (e.amount || e.base || 2);
          const t = damageTarget(amt, d.target === 'any' || d.target === 'enemy');
          if (t.ref && t.bonus >= 2) consider(10 + t.bonus * 2, A(t.ref));
        } else if (k === 'aoe' || k === 'spendCoinsAoE' || k === 'quagmire') {
          const v = k === 'quagmire' ? en.board.filter((m) => !m.isLocation).length * 3 : aoeValue(e.amount || e.base || 2);
          if (v >= 4) consider(12 + v * 3, A(null));
        } else if (k === 'randomMulti' || k === 'spendCoinsMulti' || k === 'tetraVortex') consider(12 + en.board.length * 3, A(null));
        else if (k === 'heal') { const t = healTarget(e.amount); if (t) consider(7 + t.gain, A(t.ref)); }
        else if (k === 'buff' || k === 'spendZenyBuff' || k === 'copyFriendly') { const t = buffTarget(); if (t) consider(14 + d.cost * 4, A(t)); }
        else if (k === 'buffHand') { const n = me.hand.filter((hc, hi) => hi !== i && g.cards[hc.id] && g.cards[hc.id].type === (e.type || 'minion') && (!e.tribe || g.cards[hc.id].tribe === e.tribe)).length; if (n) consider(8 + Math.min(n, e.n || n) * ((e.atk || 0) + (e.hp || 0)) * 3, A(null)); }
        else if (k === 'bragi') { const sp = me.hand.filter((hc, hi) => hi !== i && g.cards[hc.id] && g.cards[hc.id].type === 'spell').length; if (sp >= 1 || me.powerUsed) consider(20 + sp * 5, A(null)); }
        else if (k === 'divestWeapon') { if (en.weapon) consider(28, A(null)); else if (en.board.length > 0) consider(15, A(null)); }
        else if (k === 'aeterna') { const t = damageTarget(4, false); if (t.ref) consider(14, A(t.ref)); }
        else if (k === 'silence') {
          const vt = validTargets(g, side, 'enemyMinion', true).map((r) => hasMin(r.uid).m).filter((m) => m.taunt || m.shield || m.poison || m.windfury || m.spellDmg || m.spellGrow || m.thorns || m.block || m.dodge || m.parry || m.deflect);
          if (vt.length) { vt.sort((a, b) => (b.atk + b.hp + (b.taunt ? 4 : 0) + (b.windfury ? 4 : 0) + (b.poison ? 4 : 0)) - (a.atk + a.hp + (a.taunt ? 4 : 0) + (a.windfury ? 4 : 0) + (a.poison ? 4 : 0))); consider(mvp ? 24 : 15, A(MR(vt[0]))); }
        } else if (['resurrect', 'summon', 'gainArmor', 'steal', 'addRandomClassSpell', 'castRandomSpell', 'buffAll', 'landProtector', 'unlimit', 'assumptio', 'noviceMiracle', 'kaupe', 'cicadaShed', 'spendCoinsBuff'].includes(k)) consider(14 + d.cost * 4, A(null));
        else if (k === 'draw') { if (me.hand.length <= 5) consider(8 + (me.hand.length <= 2 ? 10 : 0), A(null)); }
      }
    });
    if (best) return best.act;
  }
  // 4. weapon attack
  if (canHeroAttack(g, side)) {
    const w = me.weapon, targets = attackTargets(g, side); let best = null;
    for (const r of targets) {
      let s;
      if (r.kind === 'hero') s = w.atk * (en.hp <= w.atk ? 40 : 1.3);
      else { const m = hasMin(r.uid).m; const kill = !guarded(m) && w.atk >= m.hp + blockOf(g, m); s = (kill ? val(m) + 2 : w.atk * 0.6) - (m.parry ? w.atk : m.atk) * (me.hp <= 12 ? 1.5 : 0.7); }
      if (!best || s > best.s) best = { s, target: r };
    }
    if (best && best.s > 0.5) return { type: 'heroAttack', target: best.target };
  }
  // 5. minion attack
  {
    const attackers = me.board.filter((m) => minionCanAttack(g, m));
    if (attackers.length) {
      const total = attackers.reduce((sum, a) => sum + a.atk * a.attacks, 0);
      if (total >= en.hp + (en.armor || 0)) { const a = attackers.find((x) => minionTargets(g, x).some((r) => r.kind === 'hero')); if (a) return { type: 'attack', uid: a.uid, target: enHero }; }
      const faceW = mvp ? (en.hp <= 16 ? 1.85 : 1.15) : (en.hp <= 12 ? 1.6 : 1.0);
      let best = null;
      for (const a of attackers) {
        for (const r of minionTargets(g, a)) {
          let s;
          if (r.kind === 'hero') s = a.atk * faceW;
          else {
            const m = hasMin(r.uid).m, kill = !guarded(m) && (a.atk >= m.hp + blockOf(g, m) || a.poison), survive = (a.shield && !m.thorns) || ((m.parry ? a.atk : m.atk) + (m.thorns || 0) < a.hp && !m.poison);
            if (kill && survive) s = 6 + val(m) * 2; else if (kill) s = (val(m) - val(a)) * 2 + (m.taunt ? 4 : 0) + 1; else s = survive ? a.atk * 0.8 : -4;
            if (m.taunt) s += 2;
          }
          if (!best || s > best.s) best = { s, a, r };
        }
      }
      if (best && best.s >= -2) return { type: 'attack', uid: best.a.uid, target: best.r };
    }
  }
  // 6. hero power
  if (powerUsable(g, side)) {
    const pw = heroPower(g, side), k = pw.effect.kind;
    if (!pw.target) return { type: 'power', target: null };
    if (k === 'buff') { const t = buffTarget(); return t ? { type: 'power', target: t } : null; }
    if (k === 'heal') { const t = healTarget(pw.effect.amount); return t ? { type: 'power', target: t.ref } : null; }
    const t = damageTarget(pw.effect.amount || 1, true);
    return { type: 'power', target: t.ref || enHero };
  }
  return null;
}
// Classic-AI scoring for Returner spells: returns { score, target } or null (skip)
function rzSpellChoice(g, side, d, e, h) {
  const me = g.players[side], en = g.players[foe(side)], up = memoryActive(g, side, d);
  const spec = targetSpec(d, g, side), vt = spec ? validTargets(g, side, spec, true) : [];
  const enemyMins = vt.filter((r) => r.kind === 'minion' && r.side !== side).map((r) => findMinion(g, r.uid).m);
  const best = (arr, f) => arr.reduce((b, x) => (!b || f(x) > f(b) ? x : b), null);
  switch (e.key) {
    case 'witch_scent': { const t = h.buffTarget(); return t ? { score: 10 + (up ? 4 : 0), target: t } : null; }
    case 'failed_loop': {
      if (me.memory >= 4) return null;
      const mine = vt.map((r) => findMinion(g, r.uid).m), t = best(mine, (m) => (m.dr ? 6 : 0) - h.val(m));
      return t && (t.dr || h.val(t) <= 4) ? { score: 12, target: MR(t) } : null;
    }
    case 'shamac': { const t = best(enemyMins, (m) => m.atk + (up ? 2 : 0)); return t && t.atk >= 3 ? { score: 10 + t.atk, target: MR(t) } : null; }
    case 'invisible_providence': { const t = best(enemyMins, h.val); return t && h.val(t) >= 5 && me.hp > 8 ? { score: 10 + h.val(t), target: MR(t) } : null; }
    case 'el_minya': { const v = h.aoeValue(up ? 5 : 3); return v >= 4 ? { score: 12 + v * 3, target: null } : null; }
    case 'white_whale_fog': { const n = en.board.filter((m) => !m.isLocation && m.hp > 0).length; return n >= 2 || (up && n >= 1) ? { score: 12 + n * 3, target: null } : null; }
    case 'gospel': return { score: 6, target: null };
    case 'roswaal': return me.hand.length <= 6 ? { score: 10, target: null } : null;
    case 'cor_leonis': { const miss = me.maxHp - me.hp; if (miss < 4 && !up) return null; return { score: 7 + Math.min(5, miss) + (up ? 4 : 0), target: up ? h.buffTarget() : null }; }
    case 'crossroads': return me.hand.length <= 8 ? { score: 9, target: null } : null;
    case 'checkpoint': return me.deadFriendlyHistory.length && me.board.length < MAX_BOARD ? { score: 14 + me.deadFriendlyHistory.length * 4, target: null } : null;
    case 'true_plan': return me.hand.length <= 6 ? { score: 14, target: null } : null;
    case 'final_loop': return { score: 30, target: null };
    case 'rbd': { const gain = Math.min(me.maxHp, me.healthAtStartOfLastTurn) - me.hp; return gain >= 4 ? { score: 10 + gain, target: null } : null; }
    default: return null;
  }
}
// a card the score table does not know: try it on a copy, for each target; { target, gain } or null when it does not help
function simulatedChoice(g, side, i) {
  const spec = needsTarget(g, side, i), base = rzEval(previewCopy(g, side, 5), side); let best = null;
  for (const target of spec ? validTargets(g, side, spec, true).slice(0, 10) : [null]) { const v = rzSimulate(g, side, { type: 'play', i, target }, 101, 1); if (v !== null && v > base + 0.5 && (!best || v - base > best.gain)) best = { target, gain: v - base }; }
  return best;
}
// One step of either bot in two halves: aiPlan only thinks and hands back the move as a function (null: nothing to do), aiStep does both at once.
// The page draws a frame in between, so the thinking and the drawing of what it did never fall on the same one
export function aiStep(g, side) { const move = aiPlan(g, side); return move ? move() : false; }
export function aiPlan(g, side) {
  if (g.over || g.active !== side) return null;
  if (g.pending) return g.pending.side !== side ? null : () => { resolvePending(g, aiPendingChoice(g)); return g.pending ? false : aiStep(g, side); };
  if (g.players[side].board.some((m) => titanReady(g, m))) return () => { if (titanStep(g, side)) return true; const move = decide(g, side); return move ? move() : false; };
  return decide(g, side);
}
function decide(g, side) {
  // AUTO (the player's side) always uses the look-ahead AI; the enemy uses it for the crossover classes, whose cards build on each other
  if (side === 0 || g.aiDiff === 'mvp' || isReturner(g, side) || isJjk(g, side) || isShadowMonarch(g, side)) { const act = finishMove(g, side) || lookaheadChoose(g, side); return moveFor(g, side, act); }
  // the classic bot picks its cards by table, but who hits whom is thought through like everybody else's: an order of attacks cannot be read from a table
  let act; try { act = finishMove(g, side) || classicChoose(g, side); if (act && isBlow(act)) act = lookaheadChoose(g, side, isBlow); } catch { return () => autoStep(g, side); }
  return moveFor(g, side, act);
}
function moveFor(g, side, act) { const i = forgeIndex(g, side, act); return i >= 0 ? () => forge(g, side, i) : act ? () => doAiAction(g, side, act) : null; }
// ---------- the forges, as a careful player uses them ----------
// Refining only when it cannot fail, forging whenever it can be paid. Before a weapon is put on, with Mana that nothing else in the hand can use; and with
// what is left when there is nothing more to do. Returns the place in the hand of the card to work on, or -1
const worked = (g, side, i) => { const c = g.players[side].hand[i]; return canForge(g, side, i) ? FORGE_COST : canRefine(g, side, i) && !refineProfile(g, side, c, false).isRisky ? 1 : 0; };
export function forgeIndex(g, side, act) {
  const p = g.players[side]; if (p.mana < 1 || g.pending) return -1;
  if (act) {
    const c = act.type === 'play' ? p.hand[act.i] : null, n = c ? worked(g, side, act.i) : 0; if (!n) return -1;
    const left = p.mana - effectiveCost(g, side, c); return left >= n && !p.hand.some((o, j) => j !== act.i && effectiveCost(g, side, o) <= left && canPlay(g, side, j)) ? act.i : -1;
  }
  const uses = (c) => (canForge(g, side, p.hand.indexOf(c)) ? 9 : 0) + (g.cards[c.id].durability || 2) + (c.bonusDur || 0); let best = -1; p.hand.forEach((c, i) => { if (worked(g, side, i) && (best < 0 || uses(c) > uses(p.hand[best]))) best = i; }); return best;
}
function forge(g, side, i) {
  if (canForge(g, side, i)) return forgeCard(g, side, i);
  const c = g.players[side].hand[i], r = doRefine(g, side, i, false); if (!r) return false; emit(g, 'refine', { side, lv: c.refine, ...(side === 1 && !g.human1 ? {} : { id: c.id }) }); return true; // the enemy's hand stays secret
}
function doAiAction(g, side, act) {
  if (act.type === 'play') return !!playCard(g, side, act.i, act.target);
  if (act.type === 'attack') return !!attack(g, side, { side, kind: 'minion', uid: act.uid }, act.target);
  if (act.type === 'heroAttack') return !!attack(g, side, R(side), act.target);
  if (act.type === 'location') return !!activateLocation(g, side, act.uid, act.target);
  if (act.type === 'power') return !!usePower(g, side, act.target);
  return false;
}
function bestDamageTarget(g, side, pool) {
  let best = null, bs = -1;
  for (const r of pool) {
    let s;
    if (r.kind === 'hero') s = g.players[r.side].hp <= 12 ? 6 : 2.5;
    else { const m = findMinion(g, r.uid).m; s = m.taunt ? 5 : AI.value(m) * 0.6; }
    if (s > bs) { bs = s; best = r; }
  }
  return best;
}
// ---------- Look-ahead AI (AUTO for every class; the enemy Returner) ----------
// Memory (X), Predict and Contract cards are too situational for the score table above, so a Returner AI
// simulates every legal action on a throw-away copy (previewCopy) and keeps the one that improves its
// position the most. Hidden info stays hidden: the copy drops enemy secrets, and the evaluation only uses
// the enemy hand size, never its cards.
export const RZ_W = { myHp: 0.9, myHpLow: 1.7, enHp: 1.05, board: 1.0, hand: 2.5, enHand: 0.6, memory: 1.1, spent: 0.25, weapon: 1, tempo: 0.4, atk: 1.2, body: 1, foeAtk: 1.2, foeBody: 1, reply: 1, chain: 1 };
function rzMinionValue(m, own) {
  if (m.isLocation) return own && m.durability > 0 ? m.durability * 2 : 0;
  if (m.hp <= 0) return 0;
  let v = m.atk * (own ? RZ_W.atk : RZ_W.foeAtk) + m.hp * (own ? RZ_W.body : RZ_W.foeBody) + (m.taunt ? 1.5 : 0) + (m.shield ? m.atk * 0.6 + 1 : 0) + (m.windfury ? m.atk * 0.5 : 0) + (m.poison ? 2 : 0) + (m.lifesteal ? m.atk * 0.4 : 0) + (m.spellDmg || 0) * 1.5 + (m.dr ? 1.2 : 0) + (m.reborn ? 1 + m.atk * 0.5 : 0) + (m.elusive ? 1 : 0) + (m.block || 0) * 1.5 + (m.thorns || 0) + (m.dodge ? 2 : 0) + (m.parry ? 3.5 : 0) + (m.deflect ? 1.5 : 0) - bleedLoss(m);
  if (m.titan && m.titanUsed !== 7) v += [0, 1, 2].reduce((s, k) => s + (m.titanUsed & (1 << k) ? 0 : k === 2 ? 7 : 2.5), 0); // skills still to come
  if (m.frozen) v *= own ? 0.85 : 0.7;
  if (m.aeterna) v -= own ? 1.5 : 2.5;
  return v;
}
// What the enemy's board will do with its next turn, each minion on its own: the best of hitting the Hero (when no Taunt stands in the way) and of
// taking one of ours, less what it loses itself. Strong players ask this before they end a turn: a free kill is taken, the minion that would trade up
// into our best one dies first, and a 1/1 that changes nothing is left alone
function enemyReply(me, en) {
  const mine = me.board.filter((m) => !m.isLocation && m.hp > 0 && !m.stealth), wall = mine.filter((m) => m.taunt), prey = wall.length ? wall : mine; let sum = 0;
  for (const e of en.board) {
    if (e.isLocation || e.hp <= 0 || e.atk <= 0 || e.frozen) continue; let best = wall.length ? 0 : e.atk * RZ_W.myHp * (e.windfury ? 2 : 1);
    for (const m of prey) { const falls = !m.shield && !m.dodge && !m.parry && (e.poison || e.atk >= m.hp + (m.block || 0)), dies = !e.shield && (m.poison || m.atk >= e.hp), v = (falls ? rzMinionValue(m, true) - (m.reborn || m.dr ? 1.5 : 0) : m.shield ? 1.5 : e.atk * 0.5) - (dies ? rzMinionValue(e, false) * 0.9 : 0); if (v > best) best = v; }
    sum += best;
  }
  return sum;
}
export function rzEval(c, side) {
  if (c.over) return c.winner === side ? 1e6 : c.winner === -1 ? -5e5 : -1e6;
  const me = c.players[side], en = c.players[foe(side)], W = RZ_W;
  const eh = me.hp + me.armor, oh = en.hp + en.armor;
  const myHp = Math.min(eh, 12) * W.myHpLow + Math.max(0, eh - 12) * W.myHp;
  const enHp = -(oh * W.enHp) - (oh <= 10 ? (10 - oh) * 0.6 : 0);
  const myBoard = me.board.reduce((s, m) => s + rzMinionValue(m, true), 0), enBoard = en.board.reduce((s, m) => s + rzMinionValue(m, false), 0);
  // enemy threat on board vs our life: lethal next turn is very bad
  const enAtk = en.board.reduce((s, m) => s + (m.isLocation || m.hp <= 0 ? 0 : m.atk * (m.windfury ? 2 : 1)), 0) + (en.weapon ? en.weapon.atk : 0);
  const myTaunt = me.board.some((m) => m.taunt && m.hp > 0 && !m.isLocation);
  const danger = !myTaunt && enAtk >= eh ? -60 : enAtk >= eh ? -15 : 0;
  return myHp + enHp - (W.reply ? W.reply * enemyReply(me, en) : 0) + W.board * (myBoard - enBoard) + W.hand * Math.min(me.hand.length, 9) - W.enHand * en.hand.length
    + W.memory * me.memory + W.spent * Math.min(me.totalMemorySpent, 12) + (me.weapon ? W.weapon * me.weapon.atk * me.weapon.durability + ((c.cards[me.weapon.id] || {}).lifesteal ? 2 : 0) + ((c.cards[me.weapon.id] || {}).text || '').includes('After your Hero attacks') * 2 : 0) + danger
    - 1.6 * (me.overload || 0) + 1.6 * (en.overload || 0) + rzClassResources(c, me) + jjkResources(me, en) + slResources(c, me, side) + me.hand.reduce((s, h) => s + (h.atkBuff || 0) * 0.7 + (h.hpBuff || 0) * 0.6, 0);
}
const purse = (n) => Math.min(n || 0, 6) * 1.25 + Math.max(0, (n || 0) - 6) * 0.2; // Crowns and Coins pay for the strong half of a card; a full purse is worth little more
// class resources the generic board/hand terms do not see: Job Quest + job change, Crowns/Coins, Secrets
function rzClassResources(c, me) {
  let v = (me.secrets || []).reduce((n, x) => n + 5.2 + 1.8 * Math.max(0, c.cards[x.id].cost - 2), 0) + purse(me.zeny) + purse(me.coins);
  if (me.quest) { const q = c.quests[me.quest.id]; v += 4 + (q && q.goal ? (3 * me.quest.progress) / q.goal : 0); }
  // a finished quest is worth more than one that is nearly finished (the bot stopped attacking to keep it), and the changed job more than its card in hand
  const tier = (c.heroes[me.heroId] || {}).tier || 1; if (me.heroId !== me.baseHeroId) v += tier === 3 ? 28 : 14;
  const top = me.deck[me.deck.length - 1]; if (top && top.uid === me.knownTop) v += 1.4 - (top.costMod || 0) * 1.5; // the next card was chosen (Predict), perhaps made cheaper
  if (tier < 3 && me.hand.some((h) => (c.cards[h.id] || {}).type === 'hero')) v += 7.5;
  return v;
}
// Gojo / Sukuna: charges, the marks that empower a finisher, Infinity, and the cuts the Shrine still owes
function jjkResources(me, en) {
  const holds = (id) => me.hand.some((c) => c.id === id) || me.deck.some((c) => c.id === id); // its own deck list, not the order
  let v = me.sixEyes * 1.1 + me.fingers * 0.9 + (me.infinityShield ? 3.5 : 0) - (en.infinityShield ? 3.5 : 0);
  if (holds('jjk_hollow_purple')) v += (me.castBlue ? 1.5 : 0) + (me.castRed ? 1.5 : 0) + (purpleReady(me) ? 1.5 : 0);
  if (holds('sk_fuga')) v += (me.castDismantle ? 1.5 : 0) + (me.castCleave ? 1.5 : 0) + (fugaReady(me) ? 1.5 : 0);
  // an open Domain: what it will still do, less if its Barrier is nearly gone
  const world = (p, o) => { const d = p.domain; if (!d) return 0; const n = o.board.filter((m) => !m.isLocation && m.hp > 0).length; return d.left * (d.id === 'void' ? 2.4 + Math.min(3, n) * 0.6 : shrineDamage(p, d.dmg) * (1 + 0.6 * n)) * Math.min(1, 0.35 + d.barrier / 9); };
  return v + world(me, en) - world(en, me) - (me.burnout ? 1.6 : 0) + (en.burnout ? 1.6 : 0) + (me.domainUsed ? 0 : me.domainCharge * 0.35);
}
// Jinwoo: souls (the first three count more while Igris waits), and an enemy minion that fell this turn is worth a Knight: so he trades first, then raises
function slResources(c, me, side) {
  const s = me.shadowSouls; let v = s * 0.7; if (s && me.hand.some((h) => h.id === 'sl_igris')) v += Math.min(s, SOULS_IGRIS) * 0.6;
  if (c.active === side && enemyDied(c, side)) { if (isShadowMonarch(c, side) && !me.powerUsed && me.mana >= 2 && me.board.length < 7) v += 1.2; if (me.hand.some((h) => h.id === 'sl_shadow_infantry') && me.mana >= 2 && me.board.length < 6) v += 1.6; }
  if (me.hand.some((h) => h.id === 'sl_monarchs_domain')) v += Math.min(6, [...me.graveyard].map((id) => c.cards[id].cost).sort((a, b) => b - a).slice(0, 3).reduce((a, b) => a + b, 0) * 0.25); // the longer the list of the fallen, the better the last card
  return v;
}
export function rzCandidates(g, side) { // every legal move (also read by apps/balance-cli/src/bot.mjs)
  const p = g.players[side], acts = [];
  const tgts = (spec) => validTargets(g, side, spec); // 16 at most: two full boards and two Heroes
  const same = (a, b) => { if (a.id !== b.id) return false; for (const k in a) if (k !== 'uid' && a[k] !== b[k]) return false; for (const k in b) if (!(k in a)) return false; return true; };
  p.hand.forEach((inst, i) => {
    if (!g.cards[inst.id].outcast) for (let j = 0; j < i; j++) if (same(p.hand[j], inst)) return; // the second copy of a card is the same move (only Edge cares where it is held)
    if (!canPlay(g, side, i)) return;
    const spec = needsTarget(g, side, i);
    if (spec) tgts(spec).forEach((t) => acts.push({ type: 'play', i, target: t }));
    else acts.push({ type: 'play', i, target: null });
  });
  if (powerUsable(g, side)) { const pw = heroPower(g, side); if (pw.target) tgts(pw.target).forEach((t) => acts.push({ type: 'power', target: t })); else acts.push({ type: 'power', target: null }); }
  for (const m of p.board) {
    if (!(m.isLocation && m.durability > 0 && m.cooldown === 0 && m.hp > 0)) continue;
    const spec = g.cards[m.id].locTarget;
    if (spec) tgts(spec).forEach((t) => acts.push({ type: 'location', uid: m.uid, target: t })); else acts.push({ type: 'location', uid: m.uid, target: null });
  }
  if (canHeroAttack(g, side)) attackTargets(g, side).forEach((t) => acts.push({ type: 'heroAttack', target: t }));
  for (const m of p.board) if (minionCanAttack(g, m)) minionTargets(g, m).forEach((t) => acts.push({ type: 'attack', uid: m.uid, target: t }));
  return acts;
}
export function rzApply(c, side, act) {
  let ok = false;
  try {
    if (act.type === 'play') ok = playCard(c, side, act.i, act.target);
    else if (act.type === 'power') ok = usePower(c, side, act.target);
    else if (act.type === 'heroAttack') ok = attack(c, side, R(side), act.target);
    else if (act.type === 'attack') ok = attack(c, side, { side, kind: 'minion', uid: act.uid }, act.target);
    else if (act.type === 'location') ok = activateLocation(c, side, act.uid, act.target);
    while (ok && c.pending && c.pending.side === side) resolvePending(c, aiPendingChoice(c));
  } catch { ok = false; }
  return ok;
}
// value of an action = eval after it, or after the best follow-up: a mana play or one of the first BLOWS attacks (2-step plan, so the AI does not
// spend 2 mana on a filler when a 7-mana play was possible, and sees "Witch's Scent, then attack" lines)
// A Binding Vow is worth only what follows it, so its plan is always read to the end
const BLOWS = 8;
function rzSimulate(g, side, act, seed, depth, out) {
  const c = previewCopy(g, side, seed); c.ai0 = true;
  const s0 = c.rng.state(), d0 = c.players[0].deck.length, d1 = c.players[1].deck.length;
  if (!rzApply(c, side, act)) return null;
  let v = rzEval(c, side);
  // a minion that may strike the turn it lands is worth its blow as well
  if (out && act.type === 'play') { const had = new Set(g.players[side].board.map((m) => m.uid)); out.blow = c.over ? 0 : c.players[side].board.reduce((s, m) => s + (!had.has(m.uid) && !m.isLocation && minionCanAttack(c, m) && minionTargets(c, m).length ? m.atk * (m.windfury ? 1.6 : 0.8) : 0), 0); }
  // no die was cast, no card was drawn: another seed would give the very same board, so it need not be played out again
  if (out) { out.sure = c.rng.state() === s0 && c.players[0].deck.length === d0 && c.players[1].deck.length === d1 && !(c.players[side].bindingVowDiscount > 0); }
  if ((depth > 1 || c.players[side].bindingVowDiscount > 0) && !c.over && (act.type === 'play' || act.type === 'power' || (RZ_W.chain && act.type === 'attack'))) {
    let blows = 0;
    for (const nx of rzCandidates(c, side)) {
      const hit = nx.type === 'attack' || nx.type === 'heroAttack'; if (hit ? blows++ >= BLOWS : nx.type !== 'play' && nx.type !== 'power') continue;
      const c2 = previewCopy(c, side, seed + 1); c2.ai0 = true;
      if (!rzApply(c2, side, nx)) continue;
      v = Math.max(v, rzEval(c2, side) + (hit ? 0 : RZ_W.tempo));
    }
  }
  return v;
}
// what is thrown away by playing a card before the thing that makes it strong: Combo as the first card of a turn, Memory not reached, a finisher without its two halves
function tooEarly(g, side, act) {
  const p = g.players[side], c = g.cards[p.hand[act.i].id];
  if (c.id === 'jjk_hollow_purple') return purpleReady(p) ? 0 : 5; if (c.id === 'sk_fuga') return fugaReady(p) ? 0 : 5;
  if (c.id === 'sl_igris') return p.shadowSouls >= SOULS_IGRIS ? 0 : 1.5; if (c.id === 'sl_shadow_infantry') return enemyDied(g, side) ? 0 : 1.2;
  if (c.memory > 0) return memoryActive(g, side, c) ? 0 : 0.6 + 0.7 * c.memory;
  if (isCombo(c)) return p.played > 0 || ((c.effect || {}).key === 'black_flash' && p.attackTurn === g.turn) ? 0 : 1.6;
  return 0;
}
const isBlow = (a) => a.type === 'attack' || a.type === 'heroAttack';
export function lookaheadChoose(g, side, only = null) {
  const acts = only ? rzCandidates(g, side).filter(only) : rzCandidates(g, side);
  if (!acts.length) return null;
  const base = rzEval(previewCopy(g, side, 5), side), out = {};
  let best = null;
  for (const act of acts) {
    // random effects (Final Loop, Felt, Crossroads...) are averaged over two seeds, read equally deep: sure and unsure moves must be scored alike
    const a = rzSimulate(g, side, act, 101, 2, out), b = a === null || out.sure ? a : rzSimulate(g, side, act, 7919, 2);
    if (a === null || b === null) continue;
    let v = (a + b) / 2;
    if (act.type === 'play' || act.type === 'power') v += RZ_W.tempo; // spending mana this turn is worth a little on its own
    if (act.type === 'play') v += (out.blow || 0) - tooEarly(g, side, act);
    if (!best || v > best.v) best = { v, act };
  }
  return best && best.v > base + 0.25 ? best.act : null;
}
// ---------- the winning turn ----------
// Everything goes for the enemy Hero (or the Taunt in the way), tried on three copies with different dice: only a win on all three counts.
// The greedy search above weighs one or two moves and walked past one sure win in three (apps/balance-cli/src/bot.mjs counts them).
const wall = (x, side) => { const q = x.players[foe(side)]; return x.over && x.winner === side ? -1e3 : q.hp + q.armor + q.board.reduce((s, m) => s + (m.taunt && !m.isLocation && m.hp > 0 ? 0.6 * m.hp + (m.shield ? 1 : 0) : 0), 0); };
const reach = (g, side) => { const p = g.players[side]; return p.board.reduce((s, m) => s + (m.isLocation ? 2 : m.atk * Math.max(1, m.attacks || 0)), 0) + (p.weapon ? p.weapon.atk * 2 : 0) + (p.mana + p.zeny + p.coins) * 3 + 6; };
export function killingMove(g, side) {
  const en = g.players[foe(side)]; if (reach(g, side) < en.hp + en.armor) return null; let first = null;
  for (const seed of [11, 222, 3333]) {
    let c = previewCopy(g, side, seed), opening = null; c.ai0 = true;
    for (let k = 0; k < 14 && !c.over; k++) {
      let best = null;
      for (const a of rzCandidates(c, side)) { const d = previewCopy(c, side, seed + k); d.ai0 = true; if (!rzApply(d, side, a)) continue; const v = wall(d, side); if (!best || v < best.v) best = { v, d, a }; }
      if (!best || best.v >= wall(c, side)) break; c = best.d; opening = opening || best.a;
    }
    if (!(c.over && c.winner === side)) return null; first = first || opening;
  }
  return first;
}
export function finishMove(g, side) { // asked again only when the turn or the hand brought something new. Kept in the match itself, so a match that was saved and continued goes on the same way
  const p = g.players[side], key = `${g.turn}:${side}:${p.hand.reduce((m, c) => Math.max(m, c.uid), 0)}`, last = g.killAsked; if (last && last.key === key && !last.kill) return null;
  let act = null; try { act = killingMove(g, side); } catch { act = null; } g.killAsked = { key, kill: !!act }; return act;
}
export const returnerChoose = lookaheadChoose;
export function aiTurn(g, side) {
  let guard = 80;
  while (guard-- > 0 && aiStep(g, side)) { /* act */ }
  if (!g.over && g.active === side && !g.pending) endTurn(g);
}
// a whole turn by the look-ahead AI for either side (balance runs: both sides equally clever)
export function smartTurn(g, side) {
  for (let guard = 80; guard > 0 && !g.over && g.active === side; guard--) {
    if (g.pending && g.pending.side === side) resolvePending(g, aiPendingChoice(g));
    if (g.pending) break;
    if (titanStep(g, side)) continue;
    const act = finishMove(g, side) || lookaheadChoose(g, side), i = forgeIndex(g, side, act); if (i >= 0 ? !forge(g, side, i) : !act || !doAiAction(g, side, act)) break;
  }
  if (!g.over && g.active === side && !g.pending) endTurn(g);
}
