// Headless duel engine (no DOM). Data (cards/heroes) is injected so it runs in browser, Node and server.
import { createSeededRng } from './rng.js';
import { GAME_RULES, calcElementBonus } from './rules.js';

const PLAYABLE = new Set(['minion', 'spell', 'weapon']);
export const isPlayableCard = (c) => !!c && PLAYABLE.has(c.type) && !c.isSecret && !c.secret;

export function createGame({ cards, heroes, hero0, hero1, seed = Date.now(), deck0, deck1 }) {
  const rng = createSeededRng(seed);
  const g = {
    cards, heroes, rng, uid: 1, turn: 0, active: 0, over: false, winner: null, log: [], events: [],
    players: [null, null]
  };
  g.players[0] = makePlayer(g, hero0, deck0);
  g.players[1] = makePlayer(g, hero1, deck1);
  g.players.forEach((p, i) => { for (let n = 0; n < (i === 0 ? 3 : 4); n++) draw(g, i, true); });
  g.players[1].hand.push(mk(g, 'ember_coin'));
  startTurn(g, 0);
  return g;
}

const emit = (g, type, data = {}) => { g.events.push({ type, ...data }); };
const note = (g, msg) => { g.log.push(msg); if (g.log.length > 80) g.log.shift(); emit(g, 'log', { msg }); };
const shuffle = (g, a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(g.rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (g, a) => (a.length ? a[Math.floor(g.rng() * a.length)] : null);
const foe = (s) => 1 - s;
const mk = (g, id) => ({ uid: g.uid++, id });

function makePlayer(g, heroId, customDeck) {
  const h = g.heroes[heroId];
  const ids = [];
  if (customDeck) ids.push(...customDeck);
  else for (const [id, n] of Object.entries(h.deck)) for (let i = 0; i < n; i++) ids.push(id);
  const deck = ids.filter((id) => isPlayableCard(g.cards[id])).map((id) => mk(g, id));
  shuffle(g, deck);
  const hp = h.boss ? (h.bossHp || 30) : 30;
  return {
    heroId, name: h.name, hp, maxHp: hp, armor: 0, mana: 0, maxMana: 0, deck, hand: [], board: [],
    weapon: null, powerUsed: false, fatigue: 0, heroAtkLeft: 0, played: 0, zeny: 0, spellDmg: 0
  };
}

export const cardOf = (g, inst) => g.cards[inst.id];
export const heroPower = (g, side) => g.heroes[g.players[side].heroId].power;

function makeMinion(g, id, side) {
  const c = g.cards[id];
  return {
    uid: g.uid++, id, side, name: c.name, atk: c.atk || 0, hp: c.hp || 1, maxHp: c.hp || 1,
    taunt: !!c.taunt, charge: !!c.charge, rush: !!c.rush, windfury: !!c.windfury, shield: !!c.shield,
    stealth: !!c.stealth, lifesteal: !!c.lifesteal, poison: !!c.poison, elem: c.elem || null,
    sick: !(c.charge || c.rush), rushOnly: !!c.rush && !c.charge, attacks: 0, frozen: 0, dr: c.deathrattle || null,
    spellDmg: c.spellDmg || 0
  };
}

export function draw(g, side, silent) {
  const p = g.players[side];
  if (!p.deck.length) { p.fatigue++; damageHero(g, side, p.fatigue, null); note(g, `${p.name} fatigue ${p.fatigue}`); return null; }
  const card = p.deck.pop();
  if (p.hand.length >= GAME_RULES.MAX_HAND) { note(g, `${p.name} hand full — burned ${g.cards[card.id].name}`); return null; }
  p.hand.push(card);
  if (!silent) emit(g, 'draw', { side });
  return card;
}

export function startTurn(g, side) {
  g.active = side; g.turn++;
  const p = g.players[side];
  p.maxMana = Math.min(GAME_RULES.MAX_MANA, p.maxMana + 1); p.mana = p.maxMana;
  p.powerUsed = false; p.played = 0; p.heroAtkLeft = p.weapon ? 1 : 0;
  p.board.forEach((m) => { m.sick = false; m.attacks = 0; if (m.frozen > 0) m.frozen--; });
  draw(g, side);
  emit(g, 'turn', { side });
  note(g, `— Turn ${g.turn}: ${p.name} —`);
}

export function endTurn(g) {
  if (g.over) return;
  const side = g.active;
  startTurn(g, foe(side));
}

// ---------- damage / heal ----------
export function damageHero(g, side, amt, src) {
  const p = g.players[side];
  if (amt <= 0) return;
  let rest = amt;
  if (p.armor > 0) { const a = Math.min(p.armor, rest); p.armor -= a; rest -= a; }
  p.hp -= rest;
  emit(g, 'dmg', { ref: { side, kind: 'hero' }, amt });
  checkOver(g);
}
export function damageMinion(g, m, amt, srcElem, srcPoison) {
  if (amt <= 0) return 0;
  if (m.shield) { m.shield = false; emit(g, 'pop', { uid: m.uid }); return 0; }
  const bonus = srcElem ? calcElementBonus(srcElem, m.elem) : 0;
  const total = amt + bonus;
  m.hp -= total;
  if (srcPoison) m.hp = Math.min(m.hp, 0);
  emit(g, 'dmg', { ref: { side: m.side, kind: 'minion', uid: m.uid }, amt: total });
  return total;
}
function healRef(g, ref, amt) {
  if (ref.kind === 'hero') { const p = g.players[ref.side]; p.hp = Math.min(p.maxHp, p.hp + amt); }
  else { const m = find(g, ref.uid); if (m) m.hp = Math.min(m.maxHp, m.hp + amt); }
  emit(g, 'heal', { ref, amt });
}
const find = (g, uid) => { for (const p of g.players) for (const m of p.board) if (m.uid === uid) return m; return null; };
const spellBonus = (g, side) => g.players[side].board.reduce((s, m) => s + (m.spellDmg || 0), 0);

function dmgRef(g, ref, amt, elem, side) {
  if (ref.kind === 'hero') damageHero(g, ref.side, amt, null);
  else { const m = find(g, ref.uid); if (m) damageMinion(g, m, amt, elem); }
}
function enemyTargets(g, side) { return [...g.players[foe(side)].board.map((m) => ({ side: foe(side), kind: 'minion', uid: m.uid })), { side: foe(side), kind: 'hero' }]; }

// ---------- effects ----------
export const UNSUPPORTED = new Set();
export function applyEffect(g, e, side, target, isSpell, ctx = {}) {
  if (!e) return;
  const p = g.players[side], o = g.players[foe(side)];
  const bonus = isSpell ? spellBonus(g, side) : 0;
  const elem = e.elem || ctx.elem || null;
  const combo = ctx.combo && e.comboBonus;
  switch (e.kind) {
    case 'damage': {
      const amt = (combo ? e.amount + e.comboBonus : e.amount) + bonus;
      if (target) dmgRef(g, target, amt, elem, side);
      else if (ctx.random !== false) { const t = pick(g, enemyTargets(g, side)); if (t) dmgRef(g, t, amt, elem, side); }
      if (e.armor) p.armor += e.armor;
      if (e.heal) healRef(g, { side, kind: 'hero' }, e.heal);
      break;
    }
    case 'damageAndHeal': {
      const amt = e.amount + bonus; if (target) dmgRef(g, target, amt, elem, side);
      healRef(g, { side, kind: 'hero' }, e.heal || e.healHero || e.amount); break;
    }
    case 'damageAndSummon': { if (target) dmgRef(g, target, e.amount + bonus, elem, side); summon(g, side, e.token, e.n || 1); break; }
    case 'aoe': {
      const amt = e.amount + bonus;
      [...o.board].forEach((m) => damageMinion(g, m, amt, elem));
      if (e.hitHero) damageHero(g, foe(side), amt);
      if (e.healHero) healRef(g, { side, kind: 'hero' }, e.healHero);
      if (e.armor) p.armor += e.armor;
      break;
    }
    case 'aoeAll': {
      const amt = e.amount + bonus;
      [...p.board, ...o.board].forEach((m) => damageMinion(g, m, amt, elem));
      break;
    }
    case 'randomMulti': {
      for (let i = 0; i < (e.hits || 1); i++) {
        resolveDeaths(g);
        const t = pick(g, enemyTargets(g, side)); if (t) dmgRef(g, t, e.amount + bonus, elem, side);
      }
      break;
    }
    case 'damageAndMulti': { if (target) dmgRef(g, target, e.amount + bonus, elem, side); break; }
    case 'heal': { const t = target || { side, kind: 'hero' }; healRef(g, t, e.amount); break; }
    case 'buff': {
      const m = target && target.kind === 'minion' ? find(g, target.uid) : null;
      const list = m ? [m] : (ctx.self ? [ctx.self] : []);
      list.forEach((x) => buffMinion(x, e));
      break;
    }
    case 'buffAll': p.board.forEach((m) => buffMinion(m, e)); break;
    case 'buffTribe': p.board.forEach((m) => { if (!e.tribe || g.cards[m.id].tribe === e.tribe) buffMinion(m, e); }); break;
    case 'comboSelfBuff': if (ctx.combo && ctx.self) buffMinion(ctx.self, e); break;
    case 'summon': summon(g, side, e.token, e.n || 1); break;
    case 'gainArmor': p.armor += e.amount; break;
    case 'draw': for (let i = 0; i < (e.n || e.amount || 1); i++) draw(g, side); break;
    case 'gainZeny': case 'gainCoins': p.zeny += e.n || e.amount || 1; break;
    case 'gainManaAndZeny': p.mana = Math.min(GAME_RULES.MAX_MANA, p.mana + (e.n || 1)); p.zeny += e.zeny || 0; break;
    case 'silence': { const m = target && find(g, target.uid); if (m) { m.taunt = m.shield = m.stealth = m.windfury = m.lifesteal = m.poison = false; m.dr = null; m.spellDmg = 0; } break; }
    case 'divestWeapon': o.weapon = null; o.heroAtkLeft = 0; break;
    case 'freezeEnemy': { const t = pick(g, o.board); if (t) t.frozen = 2; break; }
    case 'randomEnemyDamage': { const t = pick(g, enemyTargets(g, side)); if (t) dmgRef(g, t, e.amount, elem, side); break; }
    case 'noviceLuck': { const r = g.rng(); if (r < 0.5) p.armor += 3; else healRef(g, { side, kind: 'hero' }, 3); break; }
    case 'addRandomClassSpell': case 'castRandomSpell': case 'addCard': {
      const pool = Object.keys(g.cards).filter((id) => g.cards[id].type === 'spell' && !g.cards[id].token && !g.cards[id].isSecret);
      const id = e.card || pick(g, pool);
      if (id && p.hand.length < GAME_RULES.MAX_HAND) p.hand.push(mk(g, id));
      break;
    }
    default: UNSUPPORTED.add(e.kind); note(g, `(effect "${e.kind}" not yet ported)`);
  }
  resolveDeaths(g);
}

function buffMinion(m, e) {
  m.atk += e.atk || 0; m.hp += e.hp || 0; m.maxHp += e.hp || 0;
  if (e.grantTaunt) m.taunt = true;
  if (e.grantShield) m.shield = true;
}

function summon(g, side, id, n) {
  const p = g.players[side];
  for (let i = 0; i < n; i++) {
    if (p.board.length >= GAME_RULES.MAX_BOARD || !g.cards[id]) break;
    const m = makeMinion(g, id, side); p.board.push(m); emit(g, 'summon', { uid: m.uid });
  }
}

// ---------- death / game over ----------
export function resolveDeaths(g) {
  let again = true;
  while (again) {
    again = false;
    for (let s = 0; s < 2; s++) {
      const p = g.players[s];
      for (const m of [...p.board]) {
        if (m.hp <= 0) {
          p.board = p.board.filter((x) => x !== m); again = true;
          emit(g, 'die', { uid: m.uid, side: s });
          if (m.dr) {
            const d = m.dr;
            if (d.kind === 'summon') summon(g, s, d.token, d.n || 1);
            else if (d.kind === 'randomEnemyDamage') { const t = pick(g, enemyTargets(g, s)); if (t) dmgRef(g, t, d.amount, null, s); }
            else if (d.kind === 'aoeAll') { [...g.players[0].board, ...g.players[1].board].forEach((x) => damageMinion(g, x, d.amount)); }
          }
        }
      }
    }
  }
  checkOver(g);
}
function checkOver(g) {
  if (g.over) return;
  const d0 = g.players[0].hp <= 0, d1 = g.players[1].hp <= 0;
  if (d0 || d1) { g.over = true; g.winner = d0 && d1 ? -1 : d0 ? 1 : 0; emit(g, 'over', { winner: g.winner }); }
}

// ---------- queries ----------
export function effectiveCost(g, side, card) {
  const c = g.cards[card.id];
  return Math.max(0, c.cost - (c.type === 'weapon' ? 0 : 0));
}
const tauntOf = (g, side) => g.players[side].board.filter((m) => m.taunt && !m.stealth);

export function targetSpec(c) { return c.target || (c.effect && c.effect.target) || null; }
export function validTargets(g, side, spec) {
  const o = foe(side), res = [];
  const addMin = (s) => g.players[s].board.forEach((m) => { if (!(s === o && m.stealth)) res.push({ side: s, kind: 'minion', uid: m.uid }); });
  const taunts = tauntOf(g, o);
  const enemyMin = () => g.players[o].board.filter((m) => !m.stealth).map((m) => ({ side: o, kind: 'minion', uid: m.uid }));
  switch (spec) {
    case 'any': addMin(0); addMin(1); res.push({ side: 0, kind: 'hero' }, { side: 1, kind: 'hero' }); break;
    case 'friendlyMinion': g.players[side].board.forEach((m) => res.push({ side, kind: 'minion', uid: m.uid })); break;
    case 'enemyMinion': res.push(...enemyMin()); break;
    case 'enemy': res.push(...enemyMin(), { side: o, kind: 'hero' }); break;
    case 'minion': addMin(0); addMin(1); break;
    default: break;
  }
  return res;
}
export function attackTargets(g, side) {
  const o = foe(side), t = tauntOf(g, o);
  if (t.length) return t.map((m) => ({ side: o, kind: 'minion', uid: m.uid }));
  return [...g.players[o].board.filter((m) => !m.stealth).map((m) => ({ side: o, kind: 'minion', uid: m.uid })), { side: o, kind: 'hero' }];
}
export function canPlay(g, side, idx) {
  const p = g.players[side], inst = p.hand[idx]; if (!inst || g.over || g.active !== side) return false;
  const c = g.cards[inst.id];
  if (p.mana < effectiveCost(g, side, inst)) return false;
  if (c.type === 'minion' && p.board.length >= GAME_RULES.MAX_BOARD) return false;
  return true;
}
export function needsTarget(g, side, idx) {
  const c = g.cards[g.players[side].hand[idx].id];
  if (c.type === 'minion') return c.battlecry && targetSpec(c.battlecry) ? targetSpec(c.battlecry) : null;
  if (c.type === 'spell') return c.target && ['any', 'friendlyMinion', 'enemyMinion', 'enemy', 'minion'].includes(c.target) ? c.target : null;
  return null;
}

// ---------- actions ----------
export function playCard(g, side, idx, target, pos) {
  if (!canPlay(g, side, idx)) return false;
  const p = g.players[side], inst = p.hand[idx], c = g.cards[inst.id];
  const spec = needsTarget(g, side, idx);
  if (spec) { const ok = validTargets(g, side, spec); if (ok.length && (!target || !ok.some((t) => sameRef(t, target)))) return false; }
  p.mana -= effectiveCost(g, side, inst); p.hand.splice(idx, 1);
  const combo = p.played > 0; p.played++;
  note(g, `${p.name} plays ${c.name}`);
  emit(g, 'play', { side, id: inst.id });
  if (c.type === 'minion') {
    const m = makeMinion(g, inst.id, side);
    p.board.splice(Math.min(pos ?? p.board.length, p.board.length), 0, m);
    if (c.battlecry) applyEffect(g, c.battlecry, side, target, false, { self: m, combo, elem: c.elem });
  } else if (c.type === 'spell') {
    applyEffect(g, { ...c.effect, elem: c.effect?.elem || c.elem }, side, target, true, { combo, elem: c.elem });
    p.board.forEach((m) => { if (g.cards[m.id].spellGrow) { m.atk++; } });
  } else if (c.type === 'weapon') {
    p.weapon = { id: inst.id, atk: c.atk, dur: c.durability, elem: c.elem || null }; p.heroAtkLeft = 1;
    if (c.onEquip) applyEffect(g, c.onEquip, side, null, false, {});
  }
  resolveDeaths(g);
  return true;
}
export const sameRef = (a, b) => a.side === b.side && a.kind === b.kind && (a.kind === 'hero' || a.uid === b.uid);

export function usePower(g, side, target) {
  const p = g.players[side], pw = heroPower(g, side);
  if (g.over || g.active !== side || p.powerUsed || p.mana < pw.cost) return false;
  const spec = pw.target; if (spec) { const ok = validTargets(g, side, spec); if (ok.length && (!target || !ok.some((t) => sameRef(t, target)))) return false; }
  p.mana -= pw.cost; p.powerUsed = true;
  note(g, `${p.name} uses ${pw.name}`);
  const e = pw.effect;
  if (e.kind === 'damageAndHeal' || e.kind === 'damageAndSummon') applyEffect(g, e, side, target, false, {});
  else applyEffect(g, e, side, target, false, {});
  return true;
}
export function powerUsable(g, side) { const p = g.players[side], pw = heroPower(g, side); return !g.over && g.active === side && !p.powerUsed && p.mana >= pw.cost; }

export function minionCanAttack(g, m) {
  if (g.over || g.active !== m.side || m.frozen > 0 || m.atk <= 0) return false;
  const lim = m.windfury ? 2 : 1; if (m.attacks >= lim) return false;
  return !m.sick || m.charge || m.rush;
}
export function attack(g, side, attackerRef, target) {
  if (g.over || g.active !== side) return false;
  const legal = attackTargets(g, side); if (!legal.some((t) => sameRef(t, target))) return false;
  if (attackerRef.kind === 'hero') {
    const p = g.players[side]; if (!p.weapon || p.heroAtkLeft <= 0) return false;
    p.heroAtkLeft--; strike(g, { atk: p.weapon.atk, elem: p.weapon.elem, hero: side }, target);
    p.weapon.dur--; if (p.weapon.dur <= 0) { p.weapon = null; p.heroAtkLeft = 0; }
  } else {
    const m = find(g, attackerRef.uid); if (!m || m.side !== side || !minionCanAttack(g, m)) return false;
    if (m.sick && m.rushOnly && target.kind === 'hero') return false;
    m.attacks++; m.stealth = false;
    emit(g, 'attack', { from: attackerRef, to: target });
    strike(g, m, target);
  }
  resolveDeaths(g);
  return true;
}
function strike(g, a, target) {
  const isMin = target.kind === 'minion', d = isMin ? find(g, target.uid) : null;
  const atk = a.atk;
  if (isMin && d) {
    const dealt = damageMinion(g, d, atk, a.elem, a.poison);
    if (d.atk > 0 && a.uid) damageMinion(g, a, d.atk, d.elem, d.poison);
    else if (d.atk > 0 && a.hero !== undefined) damageHero(g, a.hero, d.atk);
    if (a.lifesteal && dealt) healRef(g, { side: a.side, kind: 'hero' }, dealt);
  } else if (target.kind === 'hero') {
    damageHero(g, target.side, atk);
    if (a.lifesteal) healRef(g, { side: a.side, kind: 'hero' }, atk);
  }
}

// ---------- simple AI ----------
export function aiStep(g, side) {
  const p = g.players[side];
  if (g.over || g.active !== side) return false;
  const opts = p.hand.map((_, i) => i).filter((i) => canPlay(g, side, i));
  opts.sort((a, b) => g.cards[p.hand[b].id].cost - g.cards[p.hand[a].id].cost);
  for (const i of opts) {
    const spec = needsTarget(g, side, i);
    let tgt = null;
    if (spec) {
      const ts = validTargets(g, side, spec); const c = g.cards[p.hand[i].id];
      const friendly = c.effect?.kind === 'heal' || c.effect?.kind === 'buff' || c.battlecry?.kind === 'heal' || c.battlecry?.kind === 'buff';
      const good = ts.filter((t) => (friendly ? t.side === side : t.side !== side));
      tgt = pick(g, good.length ? good : ts); if (!tgt) continue;
    }
    if (playCard(g, side, i, tgt)) return true;
  }
  if (powerUsable(g, side)) {
    const pw = heroPower(g, side); let tgt = null; let ok = true;
    if (pw.target) { tgt = pick(g, validTargets(g, side, pw.target).filter((t) => t.side !== side)); ok = !!tgt; }
    if (ok && usePower(g, side, tgt)) return true;
    p.powerUsed = true;
  }
  const hero = p.weapon && p.heroAtkLeft > 0 ? { side, kind: 'hero' } : null;
  const atkers = [...(hero ? [hero] : []), ...p.board.filter((m) => minionCanAttack(g, m)).map((m) => ({ side, kind: 'minion', uid: m.uid }))];
  for (const a of atkers) {
    const ts = attackTargets(g, side);
    const me = a.kind === 'minion' ? find(g, a.uid) : null;
    const atkv = me ? me.atk : p.weapon.atk;
    const trade = ts.find((t) => { if (t.kind !== 'minion') return false; const d = find(g, t.uid); return d && (me ? me.hp > d.atk : true) && atkv >= d.hp; });
    const face = ts.find((t) => t.kind === 'hero');
    const t = trade || face || ts[0];
    if (t && attack(g, side, a, t)) return true;
  }
  return false;
}
export function aiTurn(g, side) {
  let guard = 80;
  while (guard-- > 0 && aiStep(g, side)) { /* keep acting */ }
  if (!g.over && g.active === side) endTurn(g);
}
