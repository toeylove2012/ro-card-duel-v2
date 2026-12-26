// The two Jujutsu Kaisen crossover classes: Limitless (Satoru Gojo) and King of Curses (Ryomen Sukuna).
//   Gojo:   Six Eyes (0-3), Infinity (the next damage hit to the Hero is negated), Blue + Red cast this match -> Hollow Purple hits for 10
//   Sukuna: Cursed Fingers (0-5), Dismantle + Cleave cast this match -> Fuga hits for 9, Binding Vow
//   Both: a Domain (domain.js), by their 9-Mana card or, once per match, by a Hero Power that awakens after five spells
// Two damage options of combat.js belong here: `pierce` goes through Armor and Divine Shield, `pierceInfinity` also through Infinity.
import { dealDamage, heal, silenceMinion, summonN, resolveDeaths, bleedMinion } from './combat.js';
import { domainHit, domainTurnEnd, domainTurnStart, openDomain, shrineCut, shrineDamage } from './domain.js';
import { UNSUPPORTED, runEffect } from './effects.js';
import { GAME_RULES } from './rules.js';
import { MAX_HAND, emit, note, withSource, pick, shuffle, foe, mk, R, MR, makeMinion, findMinion, liveMinions, enemyCands, setFrozen, freezeRef, spellBonus, byItself } from './state.js';
import { draw } from './turns.js';

export const SIX_EYES_MAX = GAME_RULES.SIX_EYES_MAX, FINGERS_MAX = GAME_RULES.CURSED_FINGERS_MAX;
export const isLimitless = (g, side) => !!(g.heroes[g.players[side].heroId] || {}).limitless;
export const isCurseKing = (g, side) => !!(g.heroes[g.players[side].heroId] || {}).curseking;
export const isJjk = (g, side) => isLimitless(g, side) || isCurseKing(g, side);
// every player has these, so an effect never reads undefined (a card can be Discovered or copied by any class)
export const jjkState = () => ({ sixEyes: 0, infinityShield: false, castBlue: false, castRed: false, fingers: 0, castDismantle: false, castCleave: false, bindingVowDiscount: 0, domain: null, domainUsed: false, domainCharge: 0, burnout: 0, attackTurn: 0, guard: 0 });

// ---------- resources ----------
const bump = (g, side, key, max, n, label, type) => {
  const p = g.players[side], was = p[key]; p[key] = Math.max(0, Math.min(max, was + n)); if (p[key] === was) return 0;
  note(g, `${p.name}: ${label} ${p[key]}/${max}.`); emit(g, type, { side, delta: p[key] - was, value: p[key] }); return p[key] - was;
};
export const gainSixEyes = (g, side, n) => bump(g, side, 'sixEyes', SIX_EYES_MAX, n, 'Six Eyes', 'sixeyes');
export const gainFingers = (g, side, n) => bump(g, side, 'fingers', FINGERS_MAX, n, 'Cursed Fingers', 'finger');
function mark(g, side, key) { const p = g.players[side]; if (p[key]) return; p[key] = true; emit(g, 'mark', { side, key }); }
export const purpleReady = (p) => p.castBlue && p.castRed;
export const fugaReady = (p) => p.castDismantle && p.castCleave;
// is this card's stronger version live for `side` right now? (the glow in hand)
export const jjkReady = (g, side, id) => (id === 'jjk_hollow_purple' ? purpleReady(g.players[side]) : id === 'sk_fuga' ? fugaReady(g.players[side]) : id === 'jjk_rct' && g.players[side].sixEyes > 0);
export { shrineDamage };

// ---------- costs (queries.js asks, actions.js pays) ----------
// One Six Eyes is spent per Limitless spell: it takes (1) off the cost, or pays for the bonus printed on the card (Reverse Cursed
// Technique). A spell that already costs nothing keeps the charge.
const eyesBonus = (c) => !!(c.effect && c.effect.key === 'rct');
const usesEyes = (p, c, cost) => p.sixEyes > 0 && c.type === 'spell' && c.cardClass === 'limitless' && (eyesBonus(c) || cost > 0);
// cost: the price after every other discount
export function jjkCost(g, side, c, cost) {
  const p = g.players[side]; if (c.type !== 'spell') return cost;
  const vow = Math.max(0, cost - p.bindingVowDiscount);
  return usesEyes(p, c, vow) && !eyesBonus(c) ? vow - 1 : vow;
}
// called once the card is certain to be played, before its effect; returns true when a Six Eyes was spent on it
export function jjkPay(g, side, c, costBefore) {
  const p = g.players[side]; if (c.type !== 'spell') return false;
  const vow = Math.max(0, costBefore - p.bindingVowDiscount), eyes = usesEyes(p, c, vow);
  p.bindingVowDiscount = 0; if (eyes) gainSixEyes(g, side, -1);
  if (isJjk(g, side) && !p.domainUsed) p.domainCharge = Math.min(GAME_RULES.DOMAIN_CHARGE, p.domainCharge + 1); // every spell brings the Domain closer
  return eyes;
}

// ---------- turns ----------
export function jjkTurnStart(g, side) {
  g.players[side].bindingVowDiscount = 0; domainTurnStart(g, side);
  for (const P of g.players) for (const m of P.board) if (m.tauntOffUntil === side) { m.tauntOffUntil = null; if (!m.silenced) m.taunt = true; } // Inumaki's word wears off
}
// end of `side`'s turn: minions with an `endTurn` effect, then the Shrine cuts again. Returns true when the duel ended here.
export function jjkTurnEnd(g, side) {
  const p = g.players[side]; p.bindingVowDiscount = 0;
  for (const m of [...p.board]) { const d = g.cards[m.id]; if (d && d.endTurn && !m.silenced && m.hp > 0) withSource(g, m.name, () => runEffect(g, d.endTurn, side, null, MR(m), false, false)); }
  domainTurnEnd(g, side);
  resolveDeaths(g);
  return g.over;
}

// ---------- combat hooks ----------
// Mahoraga: whatever does not kill it is learned. Called by dealDamage right after the hit.
export function adaptAfterHit(g, m) {
  const n = (g.cards[m.id] || {}).adapt; if (!n || m.silenced || m.hp <= 0) return;
  byItself(g, m, () => { m.atk += n; m.hp += n; m.maxHp += n; m.shield = true; }); note(g, `${m.name} adapts: +${n}/+${n} and Divine Shield.`); emit(g, 'adapt', { uid: m.uid, side: m.side, n });
}
// a minion's own rider after it attacked a minion (Yuji's second impact comes even if he fell)
export function afterMinionAttack(g, side, a, target) {
  const n = (g.cards[a.id] || {}).afterAttack; if (!n || a.silenced || target.kind !== 'minion') return;
  const f = findMinion(g, target.uid); if (f && f.m.hp > 0) dealDamage(g, target, n, side, {});
}
export function afterHeroAttack(g, side, weaponId) {
  const d = g.cards[weaponId] || {}; if (!d.afterHeroAttack) return;
  if (d.afterHeroAll) { const l = liveMinions(g, foe(side)); if (l.length) emit(g, 'weaponfx', { side, id: weaponId }); l.forEach((m) => dealDamage(g, MR(m), d.afterHeroAttack, side, { elem: d.elem || null })); return; } // forged
  const t = pick(g, liveMinions(g, foe(side))); if (t) { emit(g, 'weaponfx', { side, id: weaponId }); dealDamage(g, MR(t), d.afterHeroAttack, side, { elem: d.elem || null }); }
}
// spells Falling Blossom Emotion answers: the ones that damage the other side
const DAMAGE_KINDS = new Set(['damage', 'damageAndHeal', 'damageAndSummon', 'damageAndMulti', 'aoe', 'aoeAll', 'randomMulti', 'randomEnemyDamage', 'asuraStrike', 'acidDemo', 'shatterArmor', 'tetraVortex', 'unlimit', 'divestWeapon',
  'spendZenyDmg', 'spendZenyAoE', 'spendCoinsMulti', 'spendCoinsAoE', 'spendCoinsDmg']);
const DAMAGE_KEYS = new Set(['el_minya', 'shamac', 'emilia', 'final_loop', 'black_flash', 'blue', 'red', 'flash_domain', 'purple', 'dismantle', 'cleave', 'amp', 'fuga', 'world_slash', 'shrine', 'vital', 'mutilate', 'ruler', 'domain']);
export function isDamageSpell(c) {
  const e = c && c.type === 'spell' && !c.isSecret && c.effect; if (!e) return false;
  return DAMAGE_KINDS.has(e.kind) || (e.kind === 'freezeEnemy' && !!e.amount) || (e.kind === 'gainArmor' && !!e.aoe) || (e.kind === 'summon' && !!e.aoe) || (['rz', 'jjk', 'sl'].includes(e.kind) && DAMAGE_KEYS.has(e.key));
}

// ---------- one handler per card (`key` in cards.json) ----------
const near = (g, f) => { const b = g.players[f.side].board; return [b[f.idx - 1], b[f.idx + 1]].filter((m) => m && !m.isLocation && m.hp > 0); };
const JJK_EFFECTS = {
  // Gojo
  nobara({ side, target, tm, hit }) { if (tm) hit(target, 1); hit(R(foe(side)), 1); },
  infinity({ g, side, p }) { p.armor += 4; if (!p.infinityShield) { p.infinityShield = true; emit(g, 'infinity', { side, on: true }); } gainSixEyes(g, side, 1); },
  black_flash({ g, side, target, combo, p, sd, hit }) { const up = combo || p.attackTurn === g.turn; hit(target, (up ? 4 : 2) + sd); if (up) gainSixEyes(g, side, 1); },
  blue({ g, side, target, sd, hit, tm }) { const adj = tm ? near(g, tm) : []; hit(target, 3 + sd); adj.forEach((m) => hit(MR(m), 1 + sd)); mark(g, side, 'castBlue'); },
  red({ g, side, target, sd, hit, tm }) { if (tm) hit(target, 4 + sd); hit(R(foe(side)), 2 + sd); mark(g, side, 'castRed'); },
  inumaki({ g, side, tm }) { if (tm) { freezeRef(g, MR(tm.m)); if (tm.m.taunt) { tm.m.taunt = false; tm.m.tauntOffUntil = side; } } dealDamage(g, R(side), 1, null, {}); },
  rct({ g, side, p, eyes }) { heal(g, R(side), 6, side); p.frozen = false; if (eyes) draw(g, side); },
  nanami({ target, tm, hit }) { if (tm) hit(target, tm.m.hp % 2 === 0 ? 5 : 3); },
  todo({ tm, self, buff }) { if (tm) { const m = tm.m, a = m.atk; m.atk = m.hp; m.hp = m.maxHp = a; m.atkDebuff = 0; m.atkDebuffUntil = null; } if (self) buff(self.m, 1, 2); },
  // target: whoever attacked, or the Hero who cast the spell. `guard` is damage this side still ignores during the current action
  blossom({ g, side, target, p, hit }) { p.guard = 3; hit(target || R(foe(side)), 3); emit(g, 'guard', { side }); },
  flash_domain({ g, side, sd, hit, enemyMin }) { const t = enemyMin(); t.forEach((m) => hit(MR(m), 2 + sd)); t.forEach((m) => { if (m.hp > 0) setFrozen(g, m); }); draw(g, side); },
  yuta({ g, side, p }) {
    if (p.hand.length >= MAX_HAND) return; const o = g.players[foe(side)], own = (cls) => Object.keys(g.cards).filter((id) => { const c = g.cards[id]; return c.type === 'spell' && !c.token && c.cardClass === cls; });
    const deckSpells = () => [...o.deck, ...o.hand].map((c) => c.id).filter((id) => { const c = g.cards[id]; return c && c.type === 'spell' && !c.token; }); // an MVP boss has no class of its own: its deck stands in
    const list = own(o.baseHeroId), id = pick(g, list.length ? list : [...new Set(deckSpells())].sort()); if (!id) return;
    p.hand.push({ ...mk(g, id), costMod: -2 }); note(g, side === 0 && !g.human1 ? `${p.name} copies ${g.cards[id].name}.` : `${p.name} copies a spell.`);
  },
  honored({ g, p }) { for (const id of ['jjk_blue', 'jjk_red']) if (p.hand.length < MAX_HAND) p.hand.push(mk(g, id)); },
  purple({ g, side, p, sd, all }) { const amt = (purpleReady(p) ? 10 : 6) + sd; all().forEach((r) => dealDamage(g, r, amt, side, { pierce: true })); },
  void({ g, side, enemyMin }) { if (openDomain(g, side, 'void', GAME_RULES.DOMAIN_BARRIER.void)) enemyMin().forEach((m) => setFrozen(g, m)); gainSixEyes(g, side, 3); draw(g, side); draw(g, side); },
  // Sukuna
  finger({ g, side }) { gainFingers(g, side, 1); draw(g, side); dealDamage(g, R(side), 1, null, {}); },
  finger_bearer({ g, side }) { gainFingers(g, side, 1); },
  vow({ g, side, p }) { dealDamage(g, R(side), 3, null, {}); p.bindingVowDiscount = 3; emit(g, 'vow', { side }); },
  dismantle({ g, side, sd, hit }) { shuffle(g, enemyCands(g, side)).slice(0, 2).forEach((r) => hit(r, 2 + sd)); mark(g, side, 'castDismantle'); },
  cleave({ g, side, target, tm, sd, hit }) { if (tm && tm.m.hp < tm.m.maxHp) hit(target, 6 + sd); else if (tm) { hit(target, 3 + sd); bleedMinion(g, target, 1); } mark(g, side, 'castCleave'); },
  amp({ g, side, target, tm, o, sd, hit }) {
    if (tm) { silenceMinion(g, target); tm.m.shield = false; }
    if (o.infinityShield) { o.infinityShield = false; emit(g, 'infinity', { side: foe(side), on: false, torn: true }); }
    hit(target, 2 + sd, { pierceInfinity: true }); domainHit(g, foe(side), 4);
  },
  uraume({ g, tm }) { if (tm) [tm.m, ...near(g, tm)].forEach((m) => setFrozen(g, m)); },
  mahito({ g, tm }) {
    if (!tm) return; const P = g.players[tm.side]; note(g, `${tm.m.name} is transfigured.`); emit(g, 'exile', { uid: tm.m.uid, side: tm.side });
    P.board = P.board.filter((x) => x !== tm.m); summonN(g, tm.side, 'sk_tok_transfigured', 1, tm.idx); // a new minion in the same place: no Last Breath
  },
  hanami({ g, self, buff }) { if (self) near(g, self).forEach((m) => buff(m, 1, 2)); },
  jogo({ g, side, self, hit }) { [foe(side), side].flatMap((s) => liveMinions(g, s)).filter((m) => !self || m.uid !== self.m.uid).forEach((m) => hit(MR(m), 2)); },
  fuga({ p, sd, hit, all }) { const amt = (fugaReady(p) ? 9 : 5) + sd; all().forEach((r) => hit(r, amt)); },
  world_slash({ g, side, tm, sd, hit }) { if (tm) tm.m.hp = 0; hit(R(foe(side)), 6 + sd, { pierce: true, pierceInfinity: true }); },
  shrine({ g, side, sd }) { if (openDomain(g, side, 'shrine', GAME_RULES.DOMAIN_BARRIER.shrine, 3)) shrineCut(g, side, sd, 3); }
};
export function runJjk(ctx) { // ctx: what effects.js hands every handler
  const { g, e, side, target, source, isCombo } = ctx, run = JJK_EFFECTS[e.key]; if (!run) { UNSUPPORTED.add('jjk:' + e.key); return; }
  const self = source && source.kind === 'minion' ? findMinion(g, source.uid) : null, tm = target && target.kind === 'minion' ? findMinion(g, target.uid) : null;
  run({ ...ctx, combo: isCombo, eyes: !!g.eyesUp, self, tm, all: () => enemyCands(g, side), buff: (m, a, h) => { m.atk += a; m.hp += h; m.maxHp += h; } });
}
// the two Hero Powers
export const JJK_POWERS = {
  // the awakened ones (heroes.json, domainPower): after DOMAIN_CHARGE spells, one time per match
  openVoid({ g, side, p }) { p.domainUsed = true; openDomain(g, side, 'void', GAME_RULES.DOMAIN_POWER_BARRIER.void); },
  openShrine({ g, side, p, sd }) { p.domainUsed = true; if (openDomain(g, side, 'shrine', GAME_RULES.DOMAIN_POWER_BARRIER.shrine, 2)) shrineCut(g, side, sd || 0, 2); },
  gojoSixEyes({ g, side, target, hit }) { if (target) hit(target, 1); gainSixEyes(g, side, 1); },
  sukunaDismantle({ g, target, hit }) {
    if (!target) return; const ent = target.kind === 'hero' ? g.players[target.side] : (findMinion(g, target.uid) || {}).m;
    hit(target, ent && ent.hp < ent.maxHp ? 2 : 1);
  }
};
