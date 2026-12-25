// Game state building blocks: constants, players, minions, references, small status helpers. No rules that change turns.
import { jjkState } from './jjk.js';
import { slState } from './sl.js';
import { GAME_RULES } from './rules.js';

export const MAX_HAND = GAME_RULES.MAX_HAND, MAX_BOARD = GAME_RULES.MAX_BOARD, MAX_MANA = GAME_RULES.MAX_MANA;
export function elementOf(d) {
  if (!d) return null;
  if (d.elem) return d.elem;
  const k = d.artKey || '';
  if (['fire', 'art_dragon_fire', 'sig_meteor_storm', 'sig_eddga_wolf', 'art_elder_willow', 'art_moonlight_flower'].includes(k)) return 'fire';
  if (['ice', 'art_ice_wall', 'sig_storm_gust'].includes(k)) return 'water';
  if (['lightning', 'art_warg', 'archer'].includes(k)) return 'wind';
  return null;
}
export const emit = (g, type, data = {}) => { g.events.push({ type, ...data }); };
// ---------- RO job cards (Hearthstone-style hero cards) ----------
// A finished RO Job Quest puts a job card in hand; playing it (mana) performs the job change.
// It is its own card type ('hero'): not a spell, so it never counts for spell synergies or spell triggers.
export const jobCardId = (heroKey) => 'job_' + heroKey;
export function buildJobCards(heroes, quests) {
  const out = {};
  for (const q of Object.values(quests || {})) {
    const keys = [q.evolveTo, ...(q.branches || []).map((b) => b.evolveTo)].filter((k) => k && heroes[k]);
    for (const k of keys) {
      const h = heroes[k], pw = h.power || {};
      out[jobCardId(k)] = {
        name: h.name, type: 'hero', cost: GAME_RULES.JOB_CARD_COST, token: true, rarity: 'legend', heroKey: k, portrait: k,
        artKey: k, art: { icon: 'crown', c1: '#ffe89e', c2: '#5e3a0a' },
        text: `<b>Job Change:</b> become <b>${h.name}</b>. New Hero Power: <b>${pw.name || '?'}</b>.`,
        textTH: `<b>เปลี่ยนอาชีพ:</b> กลายเป็น <b>${h.name}</b> สกิลฮีโร่ใหม่: <b>${pw.name || '?'}</b>`
      };
    }
  }
  return out;
}
// logSeq counts every line ever written: the log itself is capped, so its length alone cannot tell the UI that it changed
function write(g, msg) { g.log.push(msg); g.logSeq = (g.logSeq || 0) + 1; if (g.log.length > 120) g.log.shift(); }
export function note(g, msg) { flushHits(g); write(g, msg); }
// Every point of damage and healing reaches the log, under the name of what caused it. withSource() names the cause while `fn` runs
// (null: the line above already gives the number); dealDamage / heal call tally(). An attack writes onto its own line instead:
// "Marin attacks Poring (-3, takes -1).", everything else gets a line of its own: "↳ Magnum Break: Poring -2, your hero +1".
export function refName(g, r) { if (r.kind === 'hero') return r.side === 0 ? 'your hero' : 'the enemy hero'; const f = findMinion(g, r.uid); return f ? f.m.name : 'a minion'; }
export function withSource(g, name, fn, attack = null) { // attack: { line: logSeq of its line, from, to }
  flushHits(g); const prev = g.src; credit(g, prev ? prev.name : null); g.src = { name, hits: [], ...attack, ...(attack && { toName: refName(g, attack.to) }) };
  try { return fn(); } finally { flushHits(g); credit(g, name); g.src = prev; }
}
// ---------- what a minion carries (shown under its card, as Hearthstone lists enchantments) ----------
// m.ench: [{ n: name of what gave it ('*hand' = buffed while in hand), a, h: Attack / Health, kw: keywords gained, c: how many times }], in the order it came.
// Nobody writes it by hand: withSource() already knows whose effect is running, so whatever changed on a minion since the last look belongs to it.
// Rows are replaced, never changed in place (copies of the game share them); the AI's copies do not keep the list (g.noEnch).
const ENCH_ON = ['taunt', 'shield', 'charge', 'rush', 'lifesteal', 'cleave', 'poison', 'stealth', 'windfury', 'reborn', 'elusive', 'dodge', 'parry', 'deflect'], ENCH_N = ['thorns', 'block', 'spellDmg'];
const looks = (o, atk, hp) => [atk, hp, ...ENCH_ON.map((k) => (o[k] ? 1 : 0)), ...ENCH_N.map((k) => o[k] || 0)];
export const enchSeen = (m) => { m.seen = looks(m, m.atk, m.maxHp); };
// what a minion does to itself while somebody else's effect runs (Mahoraga adapts, Beru feeds, Spell Growth...)
export function byItself(g, m, fn) { credit(g, g.src ? g.src.name : null); fn(); credit(g, m.name); }
export function credit(g, name) {
  if (g.noEnch) return;
  for (const p of g.players) if (p) for (const m of p.board) {
    if (m.isLocation) continue; const d = g.cards[m.id]; if (!d) continue; const was = m.seen || looks(d, d.atk, d.hp), now = looks(m, m.atk, m.maxHp); if (m.seen && was.every((x, i) => x === now[i])) continue;
    m.seen = now; const a = now[0] - was[0], h = now[1] - was[1], kw = [...ENCH_ON, ...ENCH_N].filter((k, i) => now[i + 2] > was[i + 2]); if (!a && !h && !kw.length) continue;
    const list = m.ench || []; if (name === null || name === undefined) { const j = list.findIndex((e) => e.a === -a && e.h === -h && !e.kw.length && !kw.length); if (j >= 0) { m.ench = list.filter((_, i) => i !== j); continue; } } // something wore off
    const n = name || m.name, i = list.findIndex((e) => e.n === n), old = list[i], row = old ? { n, a: old.a + a, h: old.h + h, kw: [...new Set([...old.kw, ...kw])], c: old.c + 1 } : { n, a, h, kw, c: 1 };
    const next = old ? list.map((e, k) => (k === i ? row : e)) : [...list, row]; m.ench = next.filter((e) => e.a || e.h || e.kw.length);
  }
}
export function tally(g, ref, n, armor = 0) { // n: -damage, +healing, 0 = blocked
  const s = g.src; if (s && s.name === null) return;
  const key = ref.kind === 'hero' ? 'h' + ref.side : 'm' + ref.uid, hits = s ? s.hits : [], old = hits.find((h) => h.key === key && Math.sign(h.n) === Math.sign(n));
  if (old) { old.n += n; old.armor += armor; } else hits.push({ key, ref, name: refName(g, ref), n, armor });
  if (!s) write(g, `↳ ${hits.map(hitText).join(', ')}`);
}
const amount = (h) => (h.n ? `${h.n > 0 ? '+' : ''}${h.n}${h.armor ? ` [Armor ${h.armor}]` : ''}` : 'blocked'), hitText = (h) => `${h.name} ${amount(h)}`;
function flushHits(g) {
  const s = g.src; if (!s || !s.hits.length) return; let rest = s.hits; s.hits = [];
  const on = (r) => (h) => h.n <= 0 && sameRef(h.ref, r), line = (name, l) => { if (l.length) write(g, `↳ ${name}: ${l.map(hitText).join(', ')}`); };
  if (s.to) {
    const back = rest.filter(on(s.from)), main = rest.filter(on(s.to)), at = g.log.length - 1 - (g.logSeq - s.line); rest = rest.filter((h) => !back.includes(h));
    if (main.length && s.line && at >= 0) { // the first flush of the attack: its own line is still open
      const own = [...main.map(amount), ...back.map((h) => `takes ${h.n ? amount(h) : 0}`)].join(', '); g.log[at] = g.log[at].replace(/([.!])$/, (m) => ` (${own})${m}`); s.line = 0; rest = rest.filter((h) => !main.includes(h));
    } else line(s.toName, back);
  }
  line(s.name, rest);
}
// a choice the human has to make (Discover / Predict / job path). Several can come from one action: they are asked one by one.
export const isHuman = (g, side) => (side === 0 ? !g.ai0 : !!g.human1);
export function askPlayer(g, pd) { if (g.pending) g.pendingQ.push(pd); else g.pending = pd; }
export function shuffle(g, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(g.rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const pick = (g, a) => (a.length ? a[Math.floor(g.rng() * a.length)] : null);
export const foe = (s) => 1 - s;
export const mk = (g, id) => ({ uid: g.uid++, id });
export const R = (side) => ({ side, kind: 'hero' });
export const MR = (m) => ({ side: m.side, kind: 'minion', uid: m.uid });
export const sameRef = (a, b) => a && b && a.side === b.side && a.kind === b.kind && (a.kind === 'hero' || a.uid === b.uid);
export function makePlayer(g, side, heroId, customDeck) {
  const h = g.heroes[heroId];
  const ids = [];
  if (customDeck) ids.push(...customDeck);
  else for (const [id, n] of Object.entries(h.deck)) for (let i = 0; i < n; i++) ids.push(id);
  const deck = shuffle(g, ids.map((e) => (typeof e === 'string' ? { id: e } : e)).filter((e) => e && g.cards[e.id]).map((e) => (e.golden ? { ...mk(g, e.id), golden: true } : mk(g, e.id))));
  const hp = h.bossHp || 30;
  return {
    side, heroId, baseHeroId: heroId, name: h.name, hp, maxHp: hp, armor: h.bossArmor || 0, frozen: false, frozenTurn: 0,
    mana: 0, maxMana: 0, deck, hand: [], board: [], graveyard: [], secrets: [], weapon: null, quest: null,
    powerUsed: false, fatigue: 0, heroAttacks: 0, heroAttacked: false, played: 0, zeny: 0, coins: 0, spellDiscount: 0, enraged: false, overload: 0, overloaded: 0, // overload: Mana locked next turn; overloaded: locked now
    // Returner (Re:Zero) state — kept for every player so effects never read undefined; only a Returner hero gains Memory from deaths
    memory: 0, memoryGainedThisTurn: false, minionDiedSinceLastTurn: false, totalMemorySpent: 0, healthAtStartOfLastTurn: hp, deadFriendlyHistory: [],
    ...jjkState(), ...slState() // Gojo / Sukuna (jjk.js), Jinwoo (sl.js)
  };
}
export const heroPower = (g, side) => { const h = g.heroes[g.players[side].heroId]; const p = g.players[side], d = h.domainPower; return p.enraged && h.phase2Power ? h.phase2Power : d && !p.domainUsed && !p.domain && p[d.needs] >= d.at ? d : h.power; }; // full of charges: the Domain
export const tribeOf = (d) => (d && d.type === 'minion' ? d.tribe || null : null);
export function makeMinion(g, id, side) {
  const d = g.cards[id], loc = d.type === 'location';
  return {
    uid: g.uid++, id, side, name: d.name, isLocation: loc,
    durability: loc ? d.durability || 3 : 0, cooldown: 0,
    atk: loc ? 0 : d.atk, hp: loc ? d.durability || 3 : d.hp, maxHp: loc ? d.durability || 3 : d.hp,
    taunt: !!d.taunt, shield: !!d.shield, charge: !!d.charge, rush: !!d.rush, lifesteal: !!d.lifesteal,
    cleave: !!d.cleave, thorns: d.thorns || 0, block: d.block || 0, blockTurn: 0, dodge: !!d.dodge, parry: !!d.parry, deflect: !!d.deflect, poison: !!d.poison, stealth: !!d.stealth, windfury: !!d.windfury,
    spellDmg: d.spellDmg || 0, spellGrow: !!d.spellGrow, spellShuriken: !!d.spellShuriken, freezeAttacker: !!d.freezeAttacker, reborn: !!d.reborn, elusive: !!d.elusive, overheal: d.overheal || null,
    frozen: false, frozenTurn: 0, attackedTurn: 0, bleed: 0, bleedIn: 0, bleedLeft: 0, silenced: false, dr: d.deathrattle || null, sick: !loc, attacks: loc ? 0 : d.windfury ? 2 : 1, refine: d.refine || 0,
    ...(d.titan ? { titan: true, titanUsed: 0, titanTurn: -1 } : {}), // three skills, one per turn; titanUsed = bits of the skills already used
    golden: !!g.goldCtx // cosmetic: set while a golden card (or golden minion's Last Breath) resolves
  };
}
export function findMinion(g, uid) {
  for (const p of g.players) { const i = p.board.findIndex((m) => m.uid === uid); if (i >= 0) return { m: p.board[i], side: p.side, idx: i }; }
  return null;
}
export const liveMinions = (g, side) => g.players[side].board.filter((m) => !m.isLocation && m.hp > 0);
export const spellBonus = (g, side) => g.players[side].board.reduce((s, m) => s + (m.hp > 0 ? m.spellDmg || 0 : 0), 0);
export const enemyCands = (g, side) => [...liveMinions(g, foe(side)).map(MR), R(foe(side))];
// ---------- status helpers that also tell the UI (freeze / Zeny / coins) ----------
const refOf = (ent) => (!g0isPlayer(ent) ? { kind: 'minion', uid: ent.uid, side: ent.side } : { kind: 'hero', side: ent.side });
function g0isPlayer(ent) { return ent.heroId !== undefined; }
export function setFrozen(g, ent) { if (!ent) return; const was = ent.frozen; ent.frozen = true; ent.frozenTurn = g.turn; if (!was) emit(g, 'freeze', { ref: refOf(ent) }); }
// Freeze whoever survived the hit (a Divine Shield stops the damage, not the Freeze)
export function freezeRef(g, ref) {
  if (ref.kind === 'hero') { const p = g.players[ref.side]; if (p.hp > 0) setFrozen(g, p); return; }
  const f = findMinion(g, ref.uid); if (f && f.m.hp > 0 && !f.m.isLocation) setFrozen(g, f.m);
}
// Windfury grants ONE more attack this turn (a minion that already swung gets its second, never a third)
export function grantWindfury(m) { if (m.windfury) return; m.windfury = true; m.attacks += 1; }
export function gainZeny(g, p, n) { const b = p.zeny; p.zeny = Math.min(20, p.zeny + n); if (p.zeny > b) emit(g, 'coin', { side: p.side, kind: 'zeny', n: p.zeny - b }); }
export function gainCoins(g, p, n) { const b = p.coins; p.coins = Math.min(10, p.coins + n); if (p.coins > b) emit(g, 'coin', { side: p.side, kind: 'coins', n: p.coins - b }); }
