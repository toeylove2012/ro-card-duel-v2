// Returner class (RE:ZERO, Balanced Draft 2.1): Memory, Predict and its card effects.
import { dealDamage, heal, silenceMinion, enterBoard, summonN, sweepDeaths } from './combat.js';
import { UNSUPPORTED } from './effects.js';
import { GAME_RULES } from './rules.js';
import { MAX_MANA, MAX_HAND, MAX_BOARD, emit, note, withSource, isHuman, askPlayer, shuffle, pick, foe, mk, R, MR, makeMinion, findMinion, liveMinions, setFrozen, grantWindfury, byItself } from './state.js';
import { draw } from './turns.js';

// ---------- Returner (RE:ZERO class, Balanced Draft 2.1) ----------
// Memory: a Returner hero gains 1 the first time a friendly minion dies on its own turn and 1 the first time
// on the opponent's turn (memoryGainedThisTurn resets at the start of EVERY turn); hard cap MEMORY_MAX.
// Memory (X) cards spend X automatically when played with at least X Memory and run their upgraded effect.
export const MEMORY_MAX = GAME_RULES.RETURNER_MEMORY_MAX;
export const isReturner = (g, side) => !!(g.heroes[g.players[side].heroId] || {}).returner;
export function memoryActive(g, side, c) { return !!(c && c.memory > 0 && g.players[side].memory >= c.memory); }
// UI helper: is this hand card's upgrade live right now? (Memory (X) cards, and Reinhard's "spent at least N" check)
export function memoryUpgradeActive(g, side, inst) {
  const c = g.cards[inst.id]; if (!c) return false;
  if (c.rzSpentReq) return g.players[side].totalMemorySpent >= c.rzSpentReq;
  return memoryActive(g, side, c);
}
export function gainMemory(g, side, n) {
  const p = g.players[side], before = p.memory;
  p.memory = Math.min(MEMORY_MAX, p.memory + n);
  if (p.memory !== before) { note(g, `${p.name} gains ${p.memory - before} Memory (${p.memory}/${MEMORY_MAX}).`); emit(g, 'memory', { side, delta: p.memory - before, value: p.memory }); }
  return p.memory - before;
}
export function spendMemory(g, side, x) {
  const p = g.players[side];
  if (!(x > 0) || p.memory < x) return false;
  p.memory -= x; p.totalMemorySpent += x;
  note(g, `${p.name} spends ${x} Memory (${p.memory}/${MEMORY_MAX}).`);
  emit(g, 'memory', { side, delta: -x, value: p.memory });
  // Beatrice: the first time you spend Memory each turn -> restore 3 Health to your hero and gain +1/+1 (each Beatrice once per turn)
  for (const m of p.board) {
    if (m.hp <= 0 || m.silenced || !(g.cards[m.id] || {}).rzBeatrice || m.beaTurn === g.turn) continue;
    m.beaTurn = g.turn; withSource(g, m.name, () => heal(g, R(side), 3, side)); byItself(g, m, () => { m.atk += 1; m.hp += 1; m.maxHp += 1; });
  }
  return true;
}
export function returnerTurnStart(g, side) {
  for (const P of g.players) P.memoryGainedThisTurn = false;           // both players, every turn
  const p = g.players[side];
  if (isReturner(g, side)) p.healthAtStartOfLastTurn = p.hp;            // for Return by Death
  for (const P of g.players) for (const m of P.board) {
    if (m.atkDebuff && m.atkDebuffUntil === side) { m.atk += m.atkDebuff; m.atkDebuff = 0; m.atkDebuffUntil = null; } // Shamac wears off
  }
  for (const m of p.board) if (m.tempWindfury) { m.tempWindfury = false; m.windfury = !!(g.cards[m.id] || {}).windfury; } // Wilhelm: "this turn"
}
export function recordFriendlyDeath(g, side, m) {
  const p = g.players[side];
  p.minionDiedSinceLastTurn = true;
  const h = p.deadFriendlyHistory, i = h.indexOf(m.id);
  if (i >= 0) h.splice(i, 1); h.push(m.id); if (h.length > 20) h.shift(); // distinct ids, most recent last
  if (isReturner(g, side) && !p.memoryGainedThisTurn) { p.memoryGainedThisTurn = true; gainMemory(g, side, 1); }
}
// Predict (N): look at the top N cards; one goes on top, the rest to the bottom. The human picks in a modal,
// AI / auto-play picks immediately. hook: { kind: 'appa'|'julius'|'otto'|'gospel'|'remember', drawInstead? }
export function predict(g, side, n, hook = {}) {
  const p = g.players[side];
  const top = p.deck.slice(-n).reverse();                               // index 0 = current top card
  note(g, `${p.name} predicts the top ${top.length} card${top.length === 1 ? '' : 's'}.`);
  if (!top.length) { applyPredict(g, side, [], -1, hook); return; }
  const uids = top.map((c) => c.uid);
  if (top.length >= 2 && isHuman(g, side)) { askPlayer(g, { type: 'predict', side, uids, ids: top.map((c) => c.id), n, hook }); return; }
  applyPredict(g, side, uids, aiPredictPick(g, side, top, hook), hook);
}
function aiPredictPick(g, side, top, hook) {
  const p = g.players[side], next = Math.min(MAX_MANA, p.maxMana + (hook.drawInstead || hook.kind === 'otto' ? 0 : 1));
  let best = 0, bs = -1e9;
  top.forEach((c, i) => { const d = g.cards[c.id] || {}; const cost = d.cost || 0; const s = cost <= next ? cost * 2 + (d.type === 'minion' ? 1 : 0) : -cost; if (s > bs) { bs = s; best = i; } });
  return best;
}
export function aiPendingChoice(g) {
  const pd = g.pending; if (!pd) return 0;
  if (pd.type === 'discover') return pick(g, pd.choices);
  if (pd.type === 'predict') { const p = g.players[pd.side]; const top = pd.uids.map((u) => p.deck.find((c) => c.uid === u)).filter(Boolean); return aiPredictPick(g, pd.side, top, pd.hook || {}); }
  return 0;
}
export function applyPredict(g, side, uids, chosenIdx, hook = {}) {
  const p = g.players[side]; p.knownTop = null;
  const shown = uids.map((u) => p.deck.find((c) => c.uid === u)).filter(Boolean);
  let chosen = chosenIdx >= 0 ? shown[chosenIdx] || shown[0] : null;
  if (shown.length) {
    p.deck = p.deck.filter((c) => !shown.includes(c));
    for (const c of shown) if (c !== chosen) p.deck.unshift(c);         // others -> bottom
    if (chosen) { chosen = { ...chosen }; p.deck.push(chosen); p.knownTop = chosen.uid; }                                     // chosen -> top
  }
  emit(g, 'predict', { side, n: shown.length });
  switch (hook.kind) {
    case 'gospel': if (chosen) chosen.costMod = (chosen.costMod || 0) - 1; break;
    case 'otto': if (p.memory >= 2 && p.deck.length) draw(g, side); break;
    case 'remember':
      if (hook.drawInstead && chosen) { draw(g, side); withSource(g, null, () => { const hit = dealDamage(g, R(side), 1, null, {}); note(g, `${p.name} remembers: draws the chosen card${hit ? ' and takes 1 damage' : ''}.`); }); }
      break;
    default: break;
  }
  if (hook.after) runReturnerAfter(g, side, hook.after);
}
function runReturnerAfter(g, side, after) {
  if (after === 'julius') summonN(g, side, 'rz_tok_wisp', 2);
}
// One handler per Returner card effect (`key` in cards.json).
const RETURNER_EFFECTS = {
  appa({ g, side }) { predict(g, side, 2, { kind: 'appa' }); },
  felt({ g, side, p }) { // Last Breath: a Stolen Insignia into the top 3 cards of the deck
    const n = p.deck.length, at = n - Math.floor(g.rng() * Math.min(3, n + 1)); // top = end of the array
    p.deck.splice(Math.max(0, at), 0, mk(g, 'rz_tok_insignia')); emit(g, 'shuffle', { side, id: 'rz_tok_insignia', count: 1 });
  },
  witch_scent({ g, side, up, tm, buff }) { if (tm) { buff(tm.m, 1, 1); tm.m.taunt = true; } if (up) draw(g, side); },
  otto({ g, side }) { predict(g, side, 2, { kind: 'otto' }); },
  ram({ g, side, target, p, o, up, hit, tm }) {
    const pool = o.hand.filter((c) => !c.revealed), shown = [];
    for (let i = 0; i < 2 && pool.length; i++) { const c = pool.splice(Math.floor(g.rng() * pool.length), 1)[0]; c.revealed = true; shown.push(c); }
    if (shown.length) { note(g, `${p.name} reveals ${shown.map((c) => g.cards[c.id].name).join(' & ')} in ${o.name}'s hand.`); emit(g, 'reveal', { side, ids: shown.map((c) => c.id) }); }
    if (up && tm) hit(target, 2);
  },
  rom({ g, side }) { gainMemory(g, side, 1); },
  // bypasses the once-per-turn gain, still capped
  failed_loop({ g, side, tm }) { if (tm) tm.m.hp = 0; sweepDeaths(g); gainMemory(g, side, 2); draw(g, side); },
  patrasche({ up, self, buff }) { if (up && self) { buff(self.m, 1, 1); self.m.taunt = true; } },
  // B. rewrite fate
  shamac({ g, side, target, sd, up, hit, tm }) {if (tm) {
    if (up) silenceMinion(g, target);
    const m = tm.m; if (m.atk > 1) { m.atkDebuff = (m.atkDebuff || 0) + (m.atk - 1); m.atk = 1; m.atkDebuffUntil = side; }
    if (up) hit(target, 2 + sd);
  }
  },
  rem({ target, up, hit, enemyMin, tm }) { if (up) enemyMin().forEach((m) => hit(MR(m), 2)); else if (tm) hit(target, 2); },
  invisible_providence({ g, side, tm }) { dealDamage(g, R(side), 3, null, {}); if (tm) { tm.m.hp = 0; } },
  crusch({ g, target, up, hit, tm }) {if (tm) {
    const board = g.players[tm.side].board, adj = [board[tm.idx - 1], board[tm.idx + 1]].filter((m) => m && !m.isLocation && m.hp > 0);
    hit(target, 3); if (up) adj.forEach((m) => hit(MR(m), 2));
  }
  },
  wilhelm({ up, self }) { if (up && self && !self.m.windfury) { self.m.tempWindfury = true; grantWindfury(self.m); } },
  garfiel({ g, side, up, self, buff }) { if (up && self) { buff(self.m, 2, 2); heal(g, R(side), 4, side); } },
  el_minya({ g, sd, up, hit, enemyMin }) { const tg = enemyMin(); const amt = (up ? 5 : 3) + sd; tg.forEach((m) => hit(MR(m), amt)); if (up) tg.forEach((m) => { if (m.hp > 0) setFrozen(g, m); }); },
  // C. information, draw & contracts
  gospel({ g, side }) { predict(g, side, 3, { kind: 'gospel' }); },
  roswaal({ g, side }) { draw(g, foe(side)); draw(g, side); draw(g, side); gainMemory(g, side, 1); },
  puck({ g, side, p, up, tm }) {
    if (tm) setFrozen(g, tm.m);
    if (up && p.hand.length < MAX_HAND) { const i = p.deck.map((c, k) => k).filter((k) => (g.cards[p.deck[k].id] || {}).type === 'spell').pop(); if (i != null) (() => { const c = { ...p.deck.splice(i, 1)[0] }; p.hand.push(c); emit(g, 'draw', side === 0 || g.human1 ? { side, id: c.id, uid: c.uid } : { side }); })(); }
  },
  cor_leonis({ g, side, up, tm, buff }) { heal(g, R(side), 5, side); if (up && tm && tm.side === side) { buff(tm.m, 2, 2); tm.m.lifesteal = true; } },
  crossroads({ g, side, p }) {
    const pool = shuffle(g, Object.keys(g.cards).filter((id) => { const c = g.cards[id]; return c.memory > 0 && !c.token; }));
    const choices = pool.slice(0, 3); if (!choices.length) return;
    if (isHuman(g, side)) askPlayer(g, { type: 'discover', side, choices, title: 'Discover', titleTH: 'ค้นพบ', discount: 1 });
    else if (p.hand.length < MAX_HAND) { const inst = mk(g, pick(g, choices)); inst.tmpCostMod = -1; inst.tmpCostTurn = g.turn; p.hand.push(inst); }
  },
  echidna({ g, side, up }) { draw(g, side); draw(g, side); dealDamage(g, R(side), 3, null, {}); if (up) draw(g, side); },
  julius({ g, side, up }) { predict(g, side, 2, { kind: 'julius', after: up ? 'julius' : null }); },
  white_whale_fog({ g, side, o, up, enemyMin }) {
    enemyMin().forEach((m) => silenceMinion(g, MR(m)));
    if (up) { const t = pick(g, enemyMin()); if (t) { o.board = o.board.filter((x) => x !== t); note(g, `${t.name} is erased from the timeline.`); emit(g, 'exile', { uid: t.uid, side: foe(side) }); } }
  },
  // D. loop payoffs & finishers
  checkpoint({ g, side, p, up }) {
    const ids = p.deadFriendlyHistory.slice(-2).reverse();
    for (const id of ids) {
      if (p.board.length >= MAX_BOARD || !g.cards[id]) break;
      const m = makeMinion(g, id, side); m.dr = null; m.drSilenced = true; if (up) m.rush = true;
      enterBoard(g, side, m);
    }
  },
  emilia({ g, side, up, hit, enemyMin }) {
    enemyMin().forEach((m) => { setFrozen(g, m); });
    if (up) { [...enemyMin().filter((m) => m.frozen).map(MR), R(foe(side))].forEach((r) => hit(r, 4)); }
  },
  true_plan({ g, side, p, up }) { draw(g, side); draw(g, side); if (up) p.hand.forEach((c) => { c.tmpCostMod = (c.tmpCostTurn === g.turn ? c.tmpCostMod || 0 : 0) - 2; c.tmpCostTurn = g.turn; }); },
  satella({ g, p, up, self }) {
    for (const P of g.players) for (const m of P.board) {
      if (m.isLocation || m.hp <= 0 || (self && m.uid === self.m.uid)) continue;
      m.atk = 1; m.hp = 1; m.maxHp = 1; m.atkDebuff = 0; m.atkDebuffUntil = null; setFrozen(g, m);
    }
    if (up && p.hand.length < MAX_HAND) p.hand.push(mk(g, 'rz_tok_rbd'));
  },
  rbd({ g, side, p }) { const to = Math.min(p.maxHp, p.healthAtStartOfLastTurn); if (to > p.hp) heal(g, R(side), to - p.hp, side); },
  reinhard({ g, elem, p }) {
    if (p.totalMemorySpent >= (g.cards.rz_reinhard || {}).rzSpentReq) {
      const w = g.cards.rz_wpn_reid;
      p.weapon = { id: 'rz_wpn_reid', name: w.name, atk: w.atk, durability: w.durability, maxDurability: w.durability, refine: 0, elem: null, lifesteal: false, immuneAttack: true };
      p.heroAttacks = p.heroAttacked ? 0 : 1;
      note(g, `${p.name} equips ${w.name}!`);
    }
  },
  final_loop({ g, side, p, o, up, hit, enemyMin }) {
    const total = Math.min(GAME_RULES.FINAL_LOOP_CAP, GAME_RULES.FINAL_LOOP_BASE + p.totalMemorySpent); // hard cap 16 (no Spell Damage on top)
    for (let k = 0; k < total; k++) { if (o.hp <= 0) break; const t = pick(g, [...enemyMin().map(MR), R(foe(side))]); if (t) hit(t, 1); }
    if (up && o.hp > 0) hit(R(foe(side)), 4);
  },
};
export function runReturner(g, e, side, target, source, isSpell, elem, sd) {
  const p = g.players[side], o = g.players[foe(side)], up = !!g.rzUp;
  const hit = (ref, amt, op = {}) => dealDamage(g, ref, amt, side, { elem, ...op });
  const enemyMin = () => liveMinions(g, foe(side));
  const self = source && source.kind === 'minion' ? findMinion(g, source.uid) : null;
  const tm = target && target.kind === 'minion' ? findMinion(g, target.uid) : null;
  const buff = (m, a, h) => { m.atk += a; m.hp += h; m.maxHp += h; };
  const run = RETURNER_EFFECTS[e.key];
  if (run) run({ g, e, side, target, source, isSpell, elem, sd, p, o, up, hit, enemyMin, self, tm, buff });
  else { UNSUPPORTED.add('rz:' + e.key); }
}
