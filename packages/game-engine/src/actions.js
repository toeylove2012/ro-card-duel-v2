// Player actions: play a card, Hero Power, attack, use a Location, answer a choice; Secrets trigger here.
import { dealDamage, enterBoard, resolveDeaths } from './combat.js';
import { runEffect } from './effects.js';
import { jjkPay, isDamageSpell, afterMinionAttack, afterHeroAttack } from './jjk.js';
import { powerBlocked, slAfterCombat, slAfterHeroAttack, weaponBonus, weaponSwings } from './sl.js';
import { effectiveCost, plainCost, targetSpec, validTargets, attackTargets, canPlay } from './queries.js';
import { trackQuest, resolveQuests, giveJobCard, finishJobChange } from './quests.js';
import { memoryActive, spendMemory, applyPredict } from './returner.js';
import { MAX_HAND, elementOf, emit, note, refName, withSource, pick, foe, mk, R, MR, sameRef, heroPower, makeMinion, findMinion, enchSeen, byItself } from './state.js';

// ---------- secrets ----------
function triggerSecrets(g, defSide, kind, ctx = {}) {
  if (g.over) return;
  const D = g.players[defSide];
  const matching = D.secrets.filter((s) => { const d = g.cards[s.id]; if (!d || !d.secret) return false; const tr = d.secret.trigger; return tr === kind || (kind === 'hero_attacked' && tr === 'enemy_attack') || (tr === 'hero_or_spell' && (kind === 'hero_attacked' || kind === 'enemy_damage_spell')); });
  for (const sec of matching) {
    if (g.over) break;
    const i = D.secrets.findIndex((x) => x.uid === sec.uid); if (i < 0) continue;
    if (ctx.target && ctx.target.kind === 'minion') { const f = findMinion(g, ctx.target.uid); if (!f || f.m.hp <= 0) continue; }
    D.secrets.splice(i, 1);
    const d = g.cards[sec.id];
    note(g, `TRAP ACTIVATED! ${D.name}'s ${d.name} springs!`);
    emit(g, 'secret', { side: defSide, id: sec.id, on: kind, target: ctx.target || null, ...(ctx.to && { to: ctx.to }) }); // who set it off, and what it was going for: the UI shows the trap there
    { const prevGold = g.goldCtx; g.goldCtx = !!sec.golden; try { withSource(g, d.name, () => runEffect(g, d.secret.effect, defSide, ctx.target || null, null, false, true)); } finally { g.goldCtx = prevGold; } }
    resolveDeaths(g);
  }
}
// ---------- actions ----------
export const isOutcast = (p, idx) => idx === 0 || idx === p.hand.length - 1; // Outcast: the left- or right-most card of the hand
const dropGuard = (g) => { for (const p of g.players) p.guard = 0; }; // Falling Blossom Emotion covers one action only
export function playCard(g, side, idx, target, pos) {
  const inst = g.players[side].hand[idx], prev = g.goldCtx;
  g.goldCtx = !!(inst && inst.golden);
  try { return withSource(g, inst ? g.cards[inst.id].name : '', () => playCardInner(g, side, idx, target, pos)); } finally { g.goldCtx = prev; dropGuard(g); }
}
function playCardInner(g, side, idx, target, pos) {
  if (!canPlay(g, side, idx)) return false;
  const p = g.players[side], inst = p.hand[idx], c = g.cards[inst.id];
  const spec = targetSpec(c, g, side); let useTarget = null;
  if (spec) { const vt = validTargets(g, side, spec, c.type === 'spell'); if (vt.length) { if (!target || !vt.some((r) => sameRef(r, target))) return false; useTarget = target; } }
  const combo = p.played > 0, outer = !!c.outcast && isOutcast(p, idx);
  const memUp = memoryActive(g, side, c); // decided before paying, so the badge in hand always matches what happens
  const before = plainCost(g, side, inst); p.mana -= effectiveCost(g, side, inst); p.hand.splice(idx, 1); p.played++;
  note(g, c.isSecret && (side === 1 || g.human1) ? `${p.name} arms a Secret Trap!` : `${p.name} plays ${c.name}${useTarget ? ' (targeted)' : ''}${combo && c.combo ? ' (COMBO!)' : ''}.`);
  // an enemy Secret stays hidden in the event stream too (the UI shows 'Set a Secret (?)' until it triggers)
  emit(g, 'play', c.isSecret && side === 1 && !g.human1 ? { side, id: null, hidden: true } : { side, id: inst.id, target: useTarget || null, ...(outer && { outcast: true }) });
  if (c.overload) p.overload += c.overload;
  if (memUp) spendMemory(g, side, c.memory);
  const prevUp = g.rzUp, prevEyes = g.eyesUp; g.rzUp = memUp; g.eyesUp = jjkPay(g, side, c, before);
  try {
    const ok = playResolve(g, side, p, inst, c, useTarget, combo, pos);
    if (outer && !g.over && ok !== 'deflected') { runEffect(g, c.outcast, side, useTarget, null, combo, c.type === 'spell', undefined, c.elem); resolveDeaths(g); resolveQuests(g); }
    return !!ok;
  } finally { g.rzUp = prevUp; g.eyesUp = prevEyes; }
}
function playResolve(g, side, p, inst, c, useTarget, combo, pos) {
  if (c.type === 'quest') { p.quest = { id: c.questId, progress: 0 }; return true; }
  if (c.type === 'hero') {
    const j = inst.job || {}, q = (j.q && g.quests[j.q]) || Object.values(g.quests).find((x) => x.evolveTo === c.heroKey || (x.branches || []).some((b) => b.evolveTo === c.heroKey));
    const branch = q && q.branches && j.branch >= 0 ? q.branches[j.branch] : (q && (q.branches || []).find((b) => b.evolveTo === c.heroKey)) || null;
    trackQuest(g, side, 'play_card');
    if (q) finishJobChange(g, side, q, branch); else { p.heroId = c.heroKey; p.name = g.heroes[c.heroKey].name; p.powerUsed = false; emit(g, 'jobchange', { side, to: c.heroKey }); }
    resolveDeaths(g); resolveQuests(g);
    return true;
  }
  trackQuest(g, side, 'play_card');
  if (c.isSecret) { trackQuest(g, side, 'play_spell'); p.secrets.push({ uid: g.uid++, id: inst.id, golden: !!inst.golden }); onSpellCast(g, side); resolveDeaths(g); resolveQuests(g); return true; }
  if (c.type === 'weapon') {
    const lv = inst.refine || 0;
    const atk = c.atk + (combo && c.comboAtk ? c.comboAtk : 0) + (inst.bonusAtk || 0), dur = (c.durability || 2) + (inst.bonusDur || 0);
    p.weapon = { id: inst.id, name: (lv > 0 ? `+${lv} ` : '') + c.name, atk, durability: dur, maxDurability: dur, refine: lv, elem: c.elem || null, lifesteal: !!c.lifesteal, immuneAttack: !!c.immuneAttack, windfury: !!c.windfury };
    p.heroAttacks = p.heroAttacked ? 0 : weaponSwings(p.weapon);
    if (c.onEquip) runEffect(g, c.onEquip, side, null, null, combo, false);
  } else if (c.type === 'location') {
    p.board.splice(Math.min(pos ?? p.board.length, p.board.length), 0, makeMinion(g, inst.id, side));
  } else if (c.type === 'minion') {
    trackQuest(g, side, 'play_minion'); if (c.shield) trackQuest(g, side, 'play_shield');
    const m = makeMinion(g, inst.id, side);
    if (inst.atkBuff || inst.hpBuff) { m.atk = Math.max(0, m.atk + (inst.atkBuff || 0)); m.maxHp = m.hp = Math.max(1, m.hp + (inst.hpBuff || 0)); m.ench = [{ n: '*hand', a: inst.atkBuff || 0, h: inst.hpBuff || 0, kw: [], c: 1 }]; enchSeen(m); } // buffed while in hand
    enterBoard(g, side, m, pos);
    if (c.battlecry) runEffect(g, c.battlecry, side, useTarget, MR(m), combo, false, undefined, c.elem);
    resolveDeaths(g);
    if (m.hp > 0 && !g.over) triggerSecrets(g, foe(side), 'enemy_play_minion', { target: MR(m) });
  } else {
    trackQuest(g, side, 'play_spell');
    if (isDamageSpell(c)) { triggerSecrets(g, foe(side), 'enemy_damage_spell', { target: R(side) }); if (g.over) return true; }
    const off = deflects(g, side, useTarget, c.name); if (!off) runEffect(g, c.effect, side, useTarget, null, combo, true, undefined, c.elem);
    onSpellCast(g, side); if (off) { resolveDeaths(g); resolveQuests(g); return 'deflected'; }
  }
  resolveDeaths(g); resolveQuests(g);
  return true;
}
// Deflect: the first enemy Spell or Hero Power AIMED at this minion does nothing at all (it still counts as cast, and its Mana is spent)
function deflects(g, side, ref, name) {
  const f = ref && ref.kind === 'minion' && ref.side !== side ? findMinion(g, ref.uid) : null; if (!f || !f.m.deflect) return false;
  f.m.deflect = false; note(g, `${f.m.name} deflects ${name}.`); emit(g, 'deflect', { uid: f.m.uid, side: f.side }); return true;
}
function onSpellCast(g, side) {
  const p = g.players[side];
  for (const m of p.board) {
    if (m.hp <= 0) continue;
    if (m.spellGrow) byItself(g, m, () => { m.atk++; m.hp++; m.maxHp++; });
    if (m.spellShuriken) { const t = pick(g, [...g.players[foe(side)].board.filter((x) => x.hp > 0 && !x.isLocation).map(MR), R(foe(side))]); if (t) withSource(g, m.name, () => dealDamage(g, t, 2, side, {})); }
  }
}
export function powerUsable(g, side) {
  const p = g.players[side], pw = heroPower(g, side);
  return !g.over && !g.pending && g.active === side && !p.powerUsed && p.mana >= pw.cost && !powerBlocked(g, side, pw);
}
export function usePower(g, side, target) {
  if (!powerUsable(g, side)) return false;
  const p = g.players[side], pw = heroPower(g, side);
  if (pw.target) { const vt = validTargets(g, side, pw.target, true); if (!target || !vt.some((r) => sameRef(r, target))) return false; }
  const combo = p.played > 0;
  p.mana -= pw.cost; p.powerUsed = true;
  note(g, `${p.name} uses ${pw.name}.`);
  emit(g, 'power', { side, target: pw.target ? target : null });
  // cosmetic: a Golden Hero's Hero Power summons golden tokens (makeMinion reads g.goldCtx)
  const prevGold = g.goldCtx; g.goldCtx = !!p.goldenHero;
  try { if (!(pw.target && deflects(g, side, target, pw.name))) withSource(g, pw.name, () => runEffect(g, pw.effect, side, pw.target ? target : null, R(side), combo, !!pw.effect.isSpell)); } finally { g.goldCtx = prevGold; }
  resolveDeaths(g); resolveQuests(g);
  return true;
}
// ---------- Titans ----------
// A Titan has three skills. It uses one per turn (0 Mana, also on the turn it lands) and each only once; the last one (`last: true`)
// opens when the other two are spent. Until all three are used it cannot attack. Silence takes the skills and lifts the ban.
export const TITAN_ALL = 7;
export const titanSkills = (g, m) => (m && m.titan && g.cards[m.id].titan) || null;
export const titanBound = (m) => !!(m && m.titan && m.titanUsed !== TITAN_ALL);
export function titanReady(g, m, k = null) { // can it use skill k (or any skill) right now?
  const list = titanSkills(g, m); if (!list || m.hp <= 0 || g.over || g.pending || g.active !== m.side || m.titanTurn === g.turn) return false;
  const free = (i) => !(m.titanUsed & (1 << i)) && (!list[i].last || list.every((s, j) => j === i || m.titanUsed & (1 << j)));
  return k === null ? list.some((_, i) => free(i)) : !!list[k] && free(k);
}
export function useTitan(g, side, uid, k) {
  const f = findMinion(g, uid); if (!f || f.side !== side || !Number.isInteger(k) || !titanReady(g, f.m, k)) return false;
  const m = f.m, d = g.cards[m.id], s = d.titan[k];
  m.titanUsed |= 1 << k; m.titanTurn = g.turn; m.stealth = false;
  note(g, `${m.name} uses ${s.name}.`);
  emit(g, 'titan', { side, uid, id: m.id, k, last: !!s.last });
  const prevGold = g.goldCtx; g.goldCtx = !!m.golden;
  try { withSource(g, s.name, () => runEffect(g, s.effect, side, s.self ? MR(m) : null, MR(m), false, false, undefined, d.elem)); } finally { g.goldCtx = prevGold; }
  resolveDeaths(g); resolveQuests(g);
  return true;
}
export function minionCanAttack(g, m) {
  if (!m || m.isLocation || m.hp <= 0 || m.frozen || m.attacks <= 0 || m.atk <= 0 || titanBound(m)) return false;
  if (g.over || g.pending || g.active !== m.side) return false;
  if (!m.sick || m.charge) return true;
  if (m.rush) return attackTargets(g, m.side).some((t) => t.kind === 'minion');
  return false;
}
export function canHeroAttack(g, side) {
  const p = g.players[side];
  return !!(p.weapon && p.weapon.atk > 0 && p.weapon.durability > 0 && p.heroAttacks > 0 && p.hp > 0 && !p.frozen && g.active === side && !g.over && !g.pending);
}
export function minionTargets(g, m) {
  let t = attackTargets(g, m.side);
  if (m.sick && m.rush && !m.charge) t = t.filter((r) => r.kind === 'minion');
  return t;
}
export function attack(g, side, attackerRef, target) { try { return attackInner(g, side, attackerRef, target); } finally { dropGuard(g); } }
function attackInner(g, side, attackerRef, target) {
  if (g.over || g.pending || g.active !== side) return false;
  if (attackerRef.kind === 'hero') return heroAttack(g, side, target);
  const f = findMinion(g, attackerRef.uid); if (!f || f.side !== side) return false;
  const a = f.m; if (!minionCanAttack(g, a)) return false;
  if (!minionTargets(g, a).some((r) => sameRef(r, target))) return false;
  a.attacks--; a.attackedTurn = g.turn; g.players[side].attackTurn = g.turn; a.stealth = false;
  trackQuest(g, side, 'attack'); trackQuest(g, side, 'attack_or_buff');
  if (target.kind === 'hero' && target.side !== side) trackQuest(g, side, 'face_or_kill');
  note(g, `${a.name} attacks ${refName(g, target)}.`); const line = g.logSeq;
  triggerSecrets(g, foe(side), target.kind === 'hero' ? 'hero_attacked' : 'enemy_attack', { target: MR(a), to: target });
  if (g.over || a.hp <= 0 || a.frozen) { resolveDeaths(g); resolveQuests(g); return true; } // the trap stopped it; the attack still counted for quests
  emit(g, 'attack', { from: attackerRef, to: target }); // after traps, so the UI shows the trap before the swing
  const ae = elementOf(g.cards[a.id]), pierce = !!g.cards[a.id].pierceAttack && !a.silenced;
  withSource(g, a.name, () => {
  if (target.kind === 'hero') dealDamage(g, target, a.atk, side, { elem: ae, lifesteal: a.lifesteal, pierce });
  else {
    const tf = findMinion(g, target.uid);
    if (tf) {
      const dm = tf.m, atkA = a.atk, parried = parries(dm), atkB = parried ? atkA : dm.atk; // Parry: the attacker takes its own blow instead of the usual answer
      dealDamage(g, target, atkA, side, { strike: true, poison: a.poison, freeze: a.freezeAttacker, elem: ae, lifesteal: a.lifesteal, pierce });
      if (a.cleave) {
        const eb = g.players[tf.side].board;
        [eb[tf.idx - 1], eb[tf.idx + 1]].forEach((adj) => { if (adj && adj.hp > 0 && !adj.isLocation) dealDamage(g, MR(adj), atkA, side, { poison: a.poison, elem: ae }); });
      }
      if (atkB > 0) dealDamage(g, MR(a), atkB, foe(side), parried ? {} : { poison: dm.poison, freeze: dm.freezeAttacker, elem: elementOf(g.cards[dm.id]) });
      if (dm.thorns > 0 && a.hp > 0) { emit(g, 'thorns', { uid: dm.uid, side: dm.side, by: dm.thorns }); dealDamage(g, MR(a), dm.thorns, foe(side), {}); }
      slAfterCombat(g, a, dm); afterMinionAttack(g, side, a, target);
    }
  }
  }, { line, from: MR(a), to: target });
  resolveDeaths(g); resolveQuests(g);
  return true;
}
const parries = (m) => m.parry && !m.dodge; // Dodge goes first
function heroAttack(g, side, target) {
  if (!canHeroAttack(g, side)) return false;
  if (!attackTargets(g, side).some((r) => sameRef(r, target))) return false;
  const p = g.players[side], w = p.weapon;
  p.heroAttacks--; p.heroAttacked = true; p.attackTurn = g.turn;
  trackQuest(g, side, 'attack');
  if (target.kind === 'hero' && target.side !== side) trackQuest(g, side, 'face_or_kill');
  note(g, `${p.name} strikes ${refName(g, target)} with ${w.name}!`); const line = g.logSeq;
  triggerSecrets(g, foe(side), target.kind === 'hero' ? 'hero_attacked' : 'enemy_attack', { target: R(side), to: target });
  if (g.over || p.frozen || p.hp <= 0) { resolveDeaths(g); resolveQuests(g); return true; }
  emit(g, 'attack', { from: R(side), to: target });
  withSource(g, w.name, () => {
  const blow = w.atk + weaponBonus(g, w, target);
  if (target.kind === 'hero') dealDamage(g, target, blow, side, { elem: w.elem, lifesteal: w.lifesteal });
  else {
    const tf = findMinion(g, target.uid);
    if (tf) { const parried = parries(tf.m), atkB = parried ? blow : tf.m.atk, thorns = tf.m.thorns; dealDamage(g, target, blow, side, { strike: true, elem: w.elem, lifesteal: w.lifesteal }); if (atkB > 0 && !w.immuneAttack) dealDamage(g, R(side), atkB, foe(side), parried ? {} : { elem: elementOf(g.cards[tf.m.id]) }); if (thorns > 0 && !w.immuneAttack && p.hp > 0) { emit(g, 'thorns', { uid: tf.m.uid, side: tf.side, by: thorns }); dealDamage(g, R(side), thorns, foe(side), {}); } } // Immune while attacking (Dragon Sword Reid)
  }
  afterHeroAttack(g, side, w.id); slAfterHeroAttack(g, side, w.id, target);
  }, { line, from: R(side), to: target });
  w.durability--;
  if (w.durability <= 0) { note(g, `${w.name} shatters!`); p.weapon = null; emit(g, 'weaponbreak', { side }); }
  resolveDeaths(g); resolveQuests(g);
  return true;
}
export function activateLocation(g, side, uid, target) {
  if (g.over || g.pending || g.active !== side) return false;
  const f = findMinion(g, uid); if (!f || f.side !== side) return false;
  const m = f.m; if (!(m.isLocation && m.durability > 0 && m.cooldown === 0 && m.hp > 0)) return false;
  const d = g.cards[m.id];
  if (d.locTarget) { const vt = validTargets(g, side, d.locTarget); if (!target || !vt.some((r) => sameRef(r, target))) return false; }
  m.durability--; m.hp = m.durability; m.cooldown = 2;
  note(g, `${g.players[side].name} activates ${m.name} (${m.durability} left).`);
  withSource(g, m.name, () => runEffect(g, d.locEffect, side, d.locTarget ? target : null, MR(m), false, false, undefined, d.elem));
  resolveDeaths(g); resolveQuests(g);
  return true;
}
export const locationTargetSpec = (g, m) => g.cards[m.id].locTarget || null;
export function resolvePending(g, choice) {
  const pd = g.pending; if (!pd) return false;
  if (pd.type === 'discover' && !pd.choices.includes(choice)) return false; // only one of the offered cards
  const p = g.players[pd.side]; g.pending = null;
  if (pd.type === 'discover') {
    if (p.hand.length < MAX_HAND && g.cards[choice]) { const inst = mk(g, choice); if (pd.discount) { inst.tmpCostMod = -pd.discount; inst.tmpCostTurn = g.turn; } p.hand.push(inst); }
  }
  else if (pd.type === 'predict') { const i = typeof choice === 'number' && choice >= 0 && choice < pd.uids.length ? choice : Math.max(0, pd.uids.indexOf(choice)); applyPredict(g, pd.side, pd.uids, i, pd.hook); }
  else if (pd.type === 'branch') { const bi = pd.choices[choice] ? choice : 0; giveJobCard(g, pd.side, pd.q, bi); }
  if (!g.pending && g.pendingQ.length) g.pending = g.pendingQ.shift(); // the next choice of the same action
  resolveDeaths(g); resolveQuests(g);
  return true;
}
