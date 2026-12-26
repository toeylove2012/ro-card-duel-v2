// Damage, healing, Silence, summoning, deaths, boss Phase 2 and who won.
import { domainHit } from './domain.js';
import { runEffect } from './effects.js';
import { adaptAfterHit } from './jjk.js';
import { slAfterHit, slOnDeath } from './sl.js';
import { trackQuest } from './quests.js';
import { recordFriendlyDeath } from './returner.js';
import { GAME_RULES, ELEMENT_ADVANTAGE } from './rules.js';
import { MAX_BOARD, enchSeen, elementOf, emit, note, tally, withSource, pick, foe, R, MR, makeMinion, findMinion, liveMinions, enemyCands, setFrozen } from './state.js';

// ---------- damage / heal ----------
function heroElem(g, side) { return g.heroes[g.players[side].heroId].elem || null; }
export function dealDamage(g, ref, amt, srcSide, opts = {}) {
  if (amt <= 0) return 0;
  if (opts.strike && ref.kind === 'minion') { // Dodge / Parry: the whole blow misses, once; Parry's answer is given by the attack itself (actions.js)
    const f = findMinion(g, ref.uid), k = f && (f.m.dodge ? 'dodge' : f.m.parry ? 'parry' : null);
    if (k) { f.m[k] = false; emit(g, k, { uid: ref.uid, side: f.side }); tally(g, ref, 0); return 0; }
  }
  let weak = false, adv = null; // adv: why the hit is bigger { ae beats te, damage before the bonus }
  const ae = opts.elem || null;
  if (ae && ELEMENT_ADVANTAGE[ae]) {
    let te = null;
    if (ref.kind === 'hero') te = heroElem(g, ref.side); else { const f = findMinion(g, ref.uid); if (f) te = elementOf(g.cards[f.m.id]); }
    if (te && ELEMENT_ADVANTAGE[ae] === te) { adv = { ae, te, base: amt }; amt = Math.max(amt + 1, Math.ceil(amt * 1.5)); weak = true; }
  }
  if (ref.kind === 'minion') { const f = findMinion(g, ref.uid); if (f && f.m.aeterna) { f.m.aeterna = false; amt *= 2; } } // Lex Aeterna: the next damage counts twice
  let dealt = 0, targetSide; // events carry Health / Armor before (hp0, armor0) and after the hit, so the UI can show each hit land
  { // Falling Blossom Emotion: this side ignores the first points of the current action
    const f = ref.kind === 'minion' ? findMinion(g, ref.uid) : null, P = ref.kind === 'hero' ? g.players[ref.side] : f && g.players[f.side];
    if (P && P.guard > 0) { const a = Math.min(P.guard, amt); P.guard -= a; amt -= a; if (amt <= 0) { tally(g, ref, 0); return 0; } }
  }
  if (ref.kind === 'hero') {
    targetSide = ref.side; const p = g.players[ref.side], hp0 = p.hp, armor0 = p.armor; let rem = amt;
    if (p.infinityShield && !opts.pierceInfinity) { p.infinityShield = false; emit(g, 'infinity', { side: ref.side, on: false }); tally(g, ref, 0); return 0; } // Infinity: one whole hit, whatever its size
    if (p.armor > 0 && !opts.pierce) { const a = Math.min(p.armor, rem); p.armor -= a; rem -= a; }
    p.hp -= rem; dealt = amt;
    emit(g, 'dmg', { ref, amt, weak, hp0, armor0, hp: p.hp, armor: p.armor, ...(adv && { adv }) }); tally(g, ref, -amt, armor0 - p.armor);
    if (p.domain && srcSide !== null && srcSide !== undefined && srcSide !== ref.side) domainHit(g, ref.side, amt);
  } else {
    const f = findMinion(g, ref.uid); if (!f) return 0;
    targetSide = f.side; const m = f.m;
    if (opts.strike && m.block > 0 && m.blockTurn !== g.turn) { // Block X: the first attack against it each turn; what is left goes on to Divine Shield and Health
      const by = Math.min(m.block, amt); m.blockTurn = g.turn; amt -= by; emit(g, 'block', { uid: m.uid, side: m.side, by, left: amt }); if (amt <= 0) { tally(g, ref, 0); return 0; }
    }
    if (m.shield && !opts.pierce) { m.shield = false; emit(g, 'pop', { uid: m.uid }); tally(g, ref, 0); return 0; }
    const hp0 = m.hp; m.hp -= amt;
    const hp = m.hp;
    if (opts.poison && m.hp > 0) { m.hp = 0; emit(g, 'poison', { ref: { kind: 'minion', uid: m.uid, side: m.side } }); }
    if (opts.freeze && m.hp > 0) setFrozen(g, m);
    dealt = amt; emit(g, 'dmg', { ref, amt, weak, hp0, hp, ...(adv && { adv }) }); tally(g, ref, -amt);
    adaptAfterHit(g, m); slAfterHit(g, m);
  }
  if (dealt > 0 && opts.lifesteal && srcSide !== null && srcSide !== undefined) heal(g, R(srcSide), dealt, srcSide);
  if (dealt > 0 && srcSide !== null && srcSide !== undefined && targetSide !== srcSide) trackQuest(g, srcSide, 'damage_dealt', dealt);
  return dealt;
}
// ---------- Bleed X ----------
// A wound that opens late and hits hard: every second end of turn (whoever's turn it is) the minion takes X damage, twice; then it has closed.
// Bleeding again adds to X and leaves the clock alone. Healing or Silence stops it. Divine Shield takes the hit like any other.
export const BLEED = { every: 2, times: 2 };
export function bleedMinion(g, ref, x) {
  const f = ref && ref.kind === 'minion' && findMinion(g, ref.uid); if (!f || !(x > 0) || f.m.hp <= 0 || f.m.isLocation) return;
  const m = f.m; if (!(m.bleed > 0)) { m.bleed = 0; m.bleedIn = BLEED.every; m.bleedLeft = BLEED.times; } m.bleed += x; emit(g, 'bleed', { uid: m.uid, side: f.side, x: m.bleed });
}
export function stopBleed(g, m, healed = false) { if (!(m.bleed > 0)) return; m.bleed = m.bleedIn = m.bleedLeft = 0; if (healed) emit(g, 'bleedstop', { uid: m.uid, side: m.side }); }
export function tickBleed(g) {
  for (const s of [g.active, foe(g.active)]) for (const m of [...g.players[s].board]) {
    if (!(m.bleed > 0) || m.hp <= 0) continue; if (--m.bleedIn > 0) continue;
    const x = m.bleed; emit(g, 'bleedhit', { uid: m.uid, side: s, x, last: m.bleedLeft <= 1 });
    if (--m.bleedLeft > 0) m.bleedIn = BLEED.every; else stopBleed(g, m);
    withSource(g, 'Bleed', () => dealDamage(g, MR(m), x, null, {}));
  }
  resolveDeaths(g);
}
export function heal(g, ref, amt, srcSide = null) {
  let ent, ts;
  if (ref.kind === 'hero') { ent = g.players[ref.side]; ts = ref.side; } else { const f = findMinion(g, ref.uid); if (!f) return 0; ent = f.m; ts = f.side; }
  if (ref.kind === 'minion' && amt > 0) stopBleed(g, ent, true);
  const gain = Math.max(0, Math.min(amt, ent.maxHp - ent.hp)), over = amt > gain;
  const hp0 = ent.hp; ent.hp += gain; emit(g, 'heal', { ref, amt: gain, hp0, hp: ent.hp }); if (gain) tally(g, ref, gain);
  if (srcSide !== null && ts === srcSide) trackQuest(g, srcSide, 'heal_or_buff', 1);
  if (over && ref.kind === 'minion' && ent.overheal && ent.hp > 0) { emit(g, 'overheal', { uid: ent.uid, side: ts }); withSource(g, ent.name, () => runEffect(g, ent.overheal, ts, MR(ent), MR(ent), false, false)); }
  return gain;
}
export function silenceMinion(g, ref) {
  const f = findMinion(g, ref.uid); if (!f) return;
  const m = f.m, d = g.cards[m.id];
  emit(g, 'silence', { ref: { kind: 'minion', uid: m.uid, side: m.side } });
  m.atkDebuff = 0; m.atkDebuffUntil = null; m.tempWindfury = false; stopBleed(g, m);
  if (m.windfury) m.attacks = Math.max(0, m.attacks - 1); // the extra attack goes with Windfury
  Object.assign(m, { aeterna: false, charge: false, taunt: false, shield: false, poison: false, stealth: false, rush: false, lifesteal: false, cleave: false, thorns: 0, block: 0, dodge: false, parry: false, deflect: false, windfury: false, spellDmg: 0, spellGrow: false, spellShuriken: false, freezeAttacker: false, frozen: false, reborn: false, elusive: false, overheal: null, dr: null, silenced: true });
  if (m.titan) m.titan = false; // no skills left, and nothing keeps it from attacking
  m.atk = d.atk; m.maxHp = d.hp; m.hp = Math.min(m.hp, m.maxHp); m.ench = []; enchSeen(m);
}
// every minion that enters the board goes through here, so the UI always gets its 'summon' event
export function enterBoard(g, side, m, at) {
  const p = g.players[side]; if (p.board.length >= MAX_BOARD) return null;
  p.board.splice(at == null ? p.board.length : Math.min(at, p.board.length), 0, m);
  emit(g, 'summon', { uid: m.uid, side, id: m.id });
  return m;
}
export function summonN(g, side, token, n, at) {
  const p = g.players[side];
  for (let i = 0; i < n; i++) {
    if (p.board.length >= MAX_BOARD) { note(g, 'The board is full.'); break; }
    enterBoard(g, side, makeMinion(g, token, side), at == null ? at : at + i);
  }
}
// Attack reductions stop at 1, but never raise a 0-Attack minion
export const lowerAtk = (atk, n) => Math.min(atk, Math.max(1, atk - n));
// ---------- death / game over ----------
// Hearthstone death step: everything that died is removed first (active player's side first, then board order), so a
// Deathrattle sees the real free space; then the Deathrattles run in that order. Repeats until nobody is dead.
// Used on its own in the middle of an effect; resolveDeaths (end of an action) also checks Phase 2 and the winner.
export function sweepDeaths(g) {
  for (let guard = 60; guard > 0; guard--) {
    const dead = [];
    for (const s of [g.active, foe(g.active)]) {
      const p = g.players[s], row = p.board, gone = row.filter((m) => m.hp <= 0); if (!gone.length) continue;
      p.board = row.filter((m) => m.hp > 0); gone.forEach((m) => dead.push({ m, s, row }));
    }
    if (!dead.length) return;
    for (const { m, s } of dead) emit(g, 'die', { uid: m.uid, side: s });
    for (const { m, s } of dead) if (!m.isLocation) { g.players[s].graveyard.push(m.id); recordFriendlyDeath(g, s, m); slOnDeath(g, s); }
    const born = new Map(); // dead uid -> what its Deathrattle summoned
    for (const { m, s, row } of dead) {
      if ((!m.dr && !m.reborn) || m.isLocation) continue;
      const from = g.events.length; if (m.dr) runDeathrattle(g, m, s, slotAfterDeath(g.players[s].board, row, m, born));
      if (m.reborn && g.players[s].board.length < MAX_BOARD) { // back at once with 1 Health, after its Last Breath; only the first time
        const own = g.events.slice(from).filter((e) => e.type === 'summon' && e.side === s).length, prevGold = g.goldCtx; g.goldCtx = !!m.golden;
        const back = makeMinion(g, m.id, s); g.goldCtx = prevGold; back.hp = 1; back.reborn = false; emit(g, 'reborn', { uid: back.uid, side: s, id: m.id });
        enterBoard(g, s, back, slotAfterDeath(g.players[s].board, row, m, born) + own);
      }
      born.set(m.uid, g.events.slice(from).filter((e) => e.type === 'summon' && e.side === s).map((e) => e.uid));
    }
  }
}
// Hearthstone: a Deathrattle summons where its minion stood, i.e. right after the nearest left neighbour of the old row that
// is still there (or after what that neighbour's own Deathrattle summoned)
function slotAfterDeath(board, row, m, born) {
  for (let j = row.indexOf(m) - 1; j >= 0; j--) {
    const ids = [row[j].uid, ...(born.get(row[j].uid) || [])];
    for (let k = board.length - 1; k >= 0; k--) if (ids.includes(board[k].uid)) return k + 1;
  }
  return 0;
}
function runDeathrattle(g, m, s, at) { return withSource(g, m.name, () => deathrattle(g, m, s, at)); }
function deathrattle(g, m, s, at) {
  const d = m.dr, prevGold = g.goldCtx; g.goldCtx = !!m.golden;
  emit(g, 'deathrattle', { uid: m.uid, side: s, id: m.id });
  const from = g.events.length;
  try {
    if (d.kind === 'summon') summonN(g, s, d.token, d.n || 1, at);
    else if (d.kind === 'randomEnemyDamage') { const t = pick(g, enemyCands(g, s)); if (t) dealDamage(g, t, d.amount, s, {}); }
    else if (d.kind === 'aoeAll') [...liveMinions(g, foe(s)).map(MR), R(foe(s))].forEach((r) => dealDamage(g, r, d.amount, s, {}));
    else runEffect(g, d, s, null, m, false, false);
  } finally { g.goldCtx = prevGold; }
  for (let i = from; i < g.events.length; i++) g.events[i].dr = m.uid; // tells the UI where these hits come from
}
// End of an action: deaths, the boss's Phase 2 (its own damage can kill, so deaths run again), then who won.
// The winner is decided only here: both heroes at 0 or less in the same resolution is a draw.
export function resolveDeaths(g) {
  if (g.over) return;
  sweepDeaths(g);
  if (checkBossPhase2(g)) sweepDeaths(g);
  checkOver(g);
}
function checkOver(g) {
  if (g.over) return;
  const d0 = g.players[0].hp <= 0, d1 = g.players[1].hp <= 0;
  if (d0 || d1) { g.over = true; g.winner = d0 && d1 ? -1 : d0 ? 1 : 0; emit(g, 'over', { winner: g.winner }); }
}
function checkBossPhase2(g) { // true when Phase 2 just started
  if (g.over) return false;
  const p = g.players[1], e = g.players[0], h = g.heroes[p.heroId];
  if (!h.boss || p.enraged || p.hp <= 0 || e.hp <= 0 || p.hp > Math.floor(p.maxHp * GAME_RULES.PHASE2_HP_THRESHOLD)) return false;
  p.enraged = true;
  note(g, `⚠ ${h.p2Name || 'PHASE 2'} — ${h.name} POWER UP! ${h.p2Desc || ''}`);
  emit(g, 'phase2', {});
  withSource(g, h.name, () => phase2(g, h.p2Effect || {}, p, e)); return true;
}
function phase2(g, fx, p, e) {
  if (fx.stripWeapon && e.weapon) { e.weapon = null; e.heroAttacks = 0; emit(g, 'weaponbreak', { side: e.side }); }
  if (fx.destroyLocations) e.board = e.board.filter((m) => !m.isLocation);
  if (fx.heal) heal(g, R(1), fx.heal, 1);
  if (fx.armor) p.armor += fx.armor;
  if (fx.buffAllies) { const [a, b] = fx.buffAllies; p.board.filter((m) => m.hp > 0 && !m.isLocation).forEach((m) => { m.atk += a; m.hp += b; m.maxHp += b; }); }
  if (fx.silenceEnemies) liveMinions(g, 0).forEach((m) => silenceMinion(g, MR(m)));
  if (fx.freezeEnemies) liveMinions(g, 0).forEach((m) => { setFrozen(g, m); m.atk = lowerAtk(m.atk, 1); });
  if (fx.aoe) liveMinions(g, 0).forEach((m) => dealDamage(g, MR(m), fx.aoe, 1, { elem: fx.elem || 'shadow' }));
  if (fx.heroDmg) dealDamage(g, R(0), fx.heroDmg, 1, { elem: fx.elem || 'shadow' });
  if (fx.summonToken) enterBoard(g, 1, makeMinion(g, fx.summonToken, 1));
}
