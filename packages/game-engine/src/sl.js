// The Solo Leveling crossover class: Shadow Monarch (Sung Jinwoo).
//   Shadow Souls (0-10): one for every enemy minion that dies. Arise! spends one, Igris asks for three.
//   "If an enemy minion died this turn": Arise! and Shadow Extraction raise Knights instead of Infantry, for free.
// His dead soldiers are the ordinary graveyard (p.graveyard): Monarch's Domain calls the three costliest back.
import { dealDamage, enterBoard, heal, lowerAtk, summonN, sweepDeaths } from './combat.js';
import { UNSUPPORTED } from './effects.js';
import { GAME_RULES } from './rules.js';
import { MAX_BOARD, MAX_HAND, emit, note, pick, foe, mk, R, MR, makeMinion, findMinion, liveMinions, enemyCands, setFrozen, freezeRef, grantWindfury, byItself } from './state.js';

export const SOULS_MAX = GAME_RULES.SHADOW_SOULS_MAX, SOULS_IGRIS = 3;
const INFANTRY = 'tok_sl_shadow_infantry', KNIGHT = 'tok_sl_shadow_knight', MAGE = 'tok_sl_shadow_mage';
export const isShadowMonarch = (g, side) => !!(g.heroes[g.players[side].heroId] || {}).shadowmonarch;
// every player has these, so an effect never reads undefined (a card can be copied by any class)
export const slState = () => ({ shadowSouls: 0, dailyQuests: 0, enemyDiedTurn: 0 });
export function gainSouls(g, side, n) {
  const p = g.players[side], was = p.shadowSouls; p.shadowSouls = Math.max(0, Math.min(SOULS_MAX, was + n)); if (p.shadowSouls === was) return 0;
  note(g, `${p.name}: Shadow Souls ${p.shadowSouls}/${SOULS_MAX}.`); emit(g, 'souls', { side, delta: p.shadowSouls - was, value: p.shadowSouls }); return p.shadowSouls - was;
}
export const enemyDied = (g, side) => g.players[side].enemyDiedTurn === g.turn; // did an enemy minion of `side` die this turn?
export const slReady = (g, side, id) => (id === 'sl_shadow_infantry' ? enemyDied(g, side) : id === 'sl_igris' ? g.players[side].shadowSouls >= SOULS_IGRIS : false); // the glow in hand

// ---------- hooks ----------
// a minion of `side` left the board dead (combat.js, sweepDeaths)
export function slOnDeath(g, side) { const o = foe(side); g.players[o].enemyDiedTurn = g.turn; if (isShadowMonarch(g, o)) gainSouls(g, o, 1); }
// Iron: every hit it takes turns into Armor (combat.js, dealDamage)
export function slAfterHit(g, m) { const n = (g.cards[m.id] || {}).armorOnHit; if (n && !m.silenced) g.players[m.side].armor += n; }
// Beru: whoever falls to it in combat, on either side's turn, feeds it. a and b have just struck each other
export function slAfterCombat(g, a, b) {
  for (const [m, prey] of [[a, b], [b, a]]) { const n = (g.cards[m.id] || {}).feast; if (!n || m.silenced || m.hp <= 0 || prey.hp > 0) continue; byItself(g, m, () => { m.atk += n; m.hp += n; m.maxHp += n; }); note(g, `${m.name} feeds: +${n}/+${n}.`); emit(g, 'feast', { uid: m.uid, side: m.side, n }); heal(g, R(m.side), 3, m.side); }
}
export const weaponSwings = (w) => (w ? (w.windfury ? 2 : 1) : 0); // a Windfury weapon strikes twice
export function weaponBonus(g, w, target) { // Knight Killer: more against a shield wall
  const n = (g.cards[w.id] || {}).guardBreaker; if (!n) return 0;
  if (target.kind === 'hero') return g.players[target.side].armor > 0 ? n : 0; const f = findMinion(g, target.uid); return f && f.m.taunt ? n : 0;
}
export function slAfterHeroAttack(g, side, weaponId, target) {
  const d = g.cards[weaponId] || {};
  if (d.venomStrike) { const f = target.kind === 'minion' ? findMinion(g, target.uid) : null; if (f && f.m.hp > 0) f.m.atk = lowerAtk(f.m.atk, d.venomStrike); if (target.kind === 'hero' || (f && f.m.hp > 0)) { emit(g, 'weaponfx', { side, id: weaponId }); dealDamage(g, target, d.venomStrike, side, {}); } }
  if (d.afterHeroWave) { emit(g, 'weaponfx', { side, id: weaponId }); for (const r of enemyCands(g, side)) dealDamage(g, r, d.afterHeroWave, side, {}); }
}

// ---------- one handler per card (`key` in cards.json) ----------
const SL_EFFECTS = {
  daily({ g, side, p, draw }) { draw(g, side); gainSouls(g, side, 1); p.dailyQuests++; if (p.dailyQuests >= 2) heal(g, R(side), 4, side); },
  extract({ g, side }) { summonN(g, side, enemyDied(g, side) ? KNIGHT : INFANTRY, 2); },
  stealth({ g, side, tm, buff }) {
    if (tm) { buff(tm.m, 2, 1); tm.m.stealth = true; }
    const r = pick(g, liveMinions(g, foe(side)).map(MR)); if (!r) return; const m = findMinion(g, r.uid).m, n = m.atk - lowerAtk(m.atk, 2); if (!n) return; // back at the end of the turn (slTurnEnd)
    m.atk -= n; m.bloodlust = (m.bloodlust || 0) + n; emit(g, 'weaken', { ref: r, n });
  },
  exchange({ g, side, tm, p }) {
    if (tm) { const m = tm.m; emit(g, 'exile', { uid: m.uid, side: tm.side }); g.players[tm.side].board = g.players[tm.side].board.filter((x) => x !== m); if (p.hand.length < MAX_HAND) { p.hand.push({ ...mk(g, m.id), costMod: -2, ...(m.golden && { golden: true }) }); note(g, `${m.name} returns to ${p.name}'s hand.`); } }
    summonN(g, side, MAGE, 1, tm ? tm.idx : undefined);
  },
  vital({ g, side, target, sd, hit }) { const e = target.kind === 'hero' ? g.players[target.side] : (findMinion(g, target.uid) || {}).m, whole = !!e && e.hp >= e.maxHp; hit(target, (whole ? 4 : 3) + sd); if (whole) gainSouls(g, side, 1); },
  mutilate({ g, side, o, sd, hit }) { for (let k = 0; k < 4 && o.hp > 0; k++) { sweepDeaths(g); const t = pick(g, enemyCands(g, side)); if (t) hit(t, 2 + sd); } },
  ruler({ g, side, sd, hit, enemyMin }) { const t = enemyMin().map(MR); t.forEach((r) => hit(r, 3 + sd)); t.forEach((r) => freezeRef(g, r)); gainSouls(g, side, 2); },
  tusk({ hit, enemyMin }) { enemyMin().forEach((m) => hit(MR(m), 2, { elem: 'fire' })); },
  igris({ p, self }) { if (self && p.shadowSouls >= SOULS_IGRIS) grantWindfury(self.m); },
  kaisel({ g, side, p, draw }) { // the topmost Spell or minion comes up first
    for (let i = p.deck.length - 1; i >= 0; i--) if (['spell', 'minion'].includes(g.cards[p.deck[i].id].type)) { const [c] = p.deck.splice(i, 1); p.deck.push(c); const got = draw(g, side); if (got) got.costMod = (got.costMod || 0) - 2; return; }
  },
  bellion({ g, side, self, buff }) { summonN(g, side, KNIGHT, 2, self ? self.idx + 1 : undefined); liveMinions(g, side).filter((m) => !self || m.uid !== self.m.uid).forEach((m) => buff(m, 2, 2)); },
  domain({ g, e, side, p, sd, hit, buff, all }) { // e.raise, e.up, e.dmg: on the card
    const fallen = p.graveyard.map((id, i) => [id, i]).sort((a, b) => g.cards[b[0]].cost - g.cards[a[0]].cost || b[1] - a[1]).slice(0, e.raise);
    for (const [id] of fallen) if (p.board.length < MAX_BOARD) enterBoard(g, side, makeMinion(g, id, side));
    liveMinions(g, side).forEach((m) => { buff(m, e.up, e.up); m.rush = true; }); all().forEach((r) => hit(r, e.dmg + sd));
  }
};
export function runSl(ctx, draw) { // ctx: what effects.js hands every handler
  const { g, e, side, target, source } = ctx, run = SL_EFFECTS[e.key]; if (!run) { UNSUPPORTED.add('sl:' + e.key); return; }
  const self = source && source.kind === 'minion' ? findMinion(g, source.uid) : null, tm = target && target.kind === 'minion' ? findMinion(g, target.uid) : null;
  run({ ...ctx, draw, self, tm, all: () => enemyCands(g, side), buff: (m, a, h) => { m.atk += a; m.hp += h; m.maxHp += h; } });
}
export function slTurnEnd(g) { for (const P of g.players) for (const m of P.board) if (m.bloodlust) { m.atk += m.bloodlust; m.bloodlust = 0; } } // "this turn"
// Hero Power: a Knight when an enemy minion died this turn (free) or for one soul, else an Infantry
export const SL_POWERS = {
  jinwooArise({ g, side, p }) { const free = enemyDied(g, side), pay = !free && p.shadowSouls > 0; if (pay) gainSouls(g, side, -1); summonN(g, side, free || pay ? KNIGHT : INFANTRY, 1); }
};
export const powerBlocked = (g, side, pw) => g.players[side].burnout > 0 || !!pw.effect && pw.effect.kind === 'jinwooArise' && g.players[side].board.length >= MAX_BOARD; // no room: the Mana is not wasted
