// A server-owned 1v1 match (no sockets, no Workers APIs: tested in Node).
// The server holds the only real game. Players send intents ("play this card on that target"); the engine decides what is
// legal; each player gets a view with everything they may not know removed. In a view, side 0 is always "you".
import * as E from '../../../packages/game-engine/src/index.js';
import { deckProblem } from '../../../packages/shared-data/src/deckRules.js';

const flip = (side) => 1 - side;
// players: [{ heroId, deck: [30 ids], owns? }, ...]; data: { cards, heroes, quests, kafra }. Throws on an illegal hero or deck.
export function createMatch(data, players, seed) {
  players.forEach((p, i) => {
    const h = p && typeof p.heroId === 'string' && Object.hasOwn(data.heroes, p.heroId) ? data.heroes[p.heroId] : null;
    if (!h || !h.selectable) throw new Error(`player ${i}: unknown hero`);
    const why = deckProblem(p.heroId, p.deck, data.cards, p.owns); if (why) throw new Error(`player ${i}: illegal deck (${why})`);
  });
  const g = E.createGame({ ...data, hero0: players[0].heroId, hero1: players[1].heroId, deck0: players[0].deck.slice(), deck1: players[1].deck.slice(), seed });
  g.human1 = true; g.events.length = 0; g.log.length = 0;
  return { g, mulligan: [false, false] };
}
export const isOver = (m) => m.g.over;
export function concede(m, side) {
  const { g } = m; if (g.over) return;
  g.over = true; g.winner = flip(side); g.pending = null; g.events.push({ type: 'over', winner: g.winner });
}

const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
// a target as the player sees it (side 0 = you) -> the real reference, or null
function realRef(side, t) {
  if (!t || typeof t !== 'object' || !int(t.side, 0, 1)) return null;
  const s = side === 0 ? t.side : flip(t.side);
  return t.kind === 'hero' ? { side: s, kind: 'hero' } : t.kind === 'minion' && Number.isInteger(t.uid) ? { side: s, kind: 'minion', uid: t.uid } : null;
}
// What happens at a forge happens in the hand. Its log line belongs to the player who stands there; the other one reads `told` (viewLog tells them apart).
const PRIVATE = '\u0001';
function atForge(g, side, told, act) {
  const n = g.log.length, r = act(); if (!r) return false;
  for (let i = n; i < g.log.length; i++) g.log[i] = `${PRIVATE}${side}${told(r)}${PRIVATE}${g.log[i]}`;
  return true;
}
// One player intent. Returns '' when it was carried out, else why it was refused (the game is then unchanged).
export function submit(m, side, a) {
  const { g } = m; if (!a || typeof a !== 'object') return 'bad message';
  if (g.over) return 'match is over';
  if (a.type === 'concede') { concede(m, side); return ''; }
  if (a.type === 'mulligan') {
    if (m.mulligan[side]) return 'mulligan already done';
    if (!Array.isArray(a.cards) || a.cards.length > E.GAME_RULES.MAX_HAND) return 'bad message';
    const hand = g.players[side].hand; E.mulligan(g, side, hand.map((c, i) => i).filter((i) => a.cards.includes(hand[i].uid)));
    m.mulligan[side] = true; return '';
  }
  if (!m.mulligan[0] || !m.mulligan[1]) return 'waiting for the mulligan';
  if (g.active !== side) return 'not your turn';
  if (a.type === 'choose') {
    const pd = g.pending; if (!pd || pd.side !== side) return 'nothing to choose';
    if (pd.type === 'discover' ? !pd.choices.includes(a.choice) : !int(a.choice, 0, (pd.type === 'predict' ? pd.uids : pd.choices).length - 1)) return 'bad choice';
    return E.resolvePending(g, a.choice) ? '' : 'bad choice';
  }
  if (g.pending) return 'answer the open choice first';
  const handIdx = () => g.players[side].hand.findIndex((c) => c.uid === a.uid), target = a.target ? realRef(side, a.target) : null;
  if (a.target && !target) return 'bad target';
  switch (a.type) {
    case 'play': { const i = handIdx(); return i >= 0 && E.playCard(g, side, i, target, int(a.pos, 0, 6) ? a.pos : undefined) ? '' : 'cannot play that'; }
    case 'power': return E.usePower(g, side, target) ? '' : 'cannot use the Hero Power';
    case 'attack': { const from = realRef(side, a.from); return from && from.side === side && target && E.attack(g, side, from, target) ? '' : 'cannot attack'; }
    case 'location': return Number.isInteger(a.uid) && E.activateLocation(g, side, a.uid, target) ? '' : 'cannot use that Location';
    case 'titan': return Number.isInteger(a.uid) && E.useTitan(g, side, a.uid, a.k) ? '' : 'cannot use that skill';
    case 'refine': { const i = handIdx(), who = g.players[side].name; return i >= 0 && atForge(g, side, (r) => (r.ok ? `${who} refines a weapon in hand.` : `${who} breaks a weapon at the Forge.`), () => E.doRefine(g, side, i, a.enriched === true)) ? '' : 'cannot refine that'; }
    case 'forge': { const i = handIdx(); return i >= 0 && atForge(g, side, () => `${g.players[side].name} forges a card.`, () => E.forgeCard(g, side, i)) ? '' : 'cannot forge that'; }
    case 'endTurn': E.endTurn(g); return '';
    default: return 'unknown action';
  }
}
// The turn timer ran out: open choices are made for the player and the turn ends (same rule as the single-player timer).
export function timeUp(m) {
  const { g } = m; if (g.over) return;
  if (!m.mulligan[0] || !m.mulligan[1]) { m.mulligan = [true, true]; return; }
  for (let n = 10; g.pending && !g.over && n > 0; n--) E.resolvePending(g, E.aiPendingChoice(g));
  E.endTurn(g);
}

// ---------- what one player may see ----------
const viewRef = (you, r) => (r && typeof r === 'object' ? { ...r, side: you === 0 ? r.side : flip(r.side) } : r);
function viewEvent(you, e) {
  const v = { ...e }, mine = e.side === you;
  if (typeof e.side === 'number') v.side = mine ? 0 : 1;
  for (const k of ['ref', 'from', 'to', 'target']) if (e[k]) v[k] = viewRef(you, e[k]);
  if (e.type === 'over' && e.winner !== -1) v.winner = e.winner === you ? 0 : 1;
  if (!mine && ['draw', 'forged', 'refine'].includes(e.type)) { delete v.id; delete v.uid; delete v.was; } // which card it is stays in that player's hand
  if (e.type === 'handbuff' && !mine) v.uids = []; // how many cards were buffed is public, which ones is not
  return v;
}
function viewLog(g, you, line) { // the engine writes its log from side 0's point of view
  if (line[0] === PRIVATE) { const [, told, own] = line.split(PRIVATE); line = +told[0] === you ? own : told.slice(1); }
  if (you === 0) return line;
  if (/^Your turn · Turn \d+$/.test(line)) return `${g.players[0].name}'s turn`;
  if (line === `${g.players[1].name}'s turn`) return `Your turn · Turn ${Math.ceil(g.turn / 2)}`;
  return line.replace(/\byour hero\b|\bthe enemy hero\b/g, (x) => (x === 'your hero' ? 'the enemy hero' : 'your hero'));
}
// Everything `you` may know: your hand and choices in full; of the opponent only counts, the board and what was revealed.
export function viewFor(m, you, events = [], log = []) {
  const { g } = m, cardOf = (c) => g.cards[c.id];
  const side = (s) => {
    const p = g.players[s], mine = s === you, own = s === you ? 0 : 1;
    const pub = { side: own, heroId: p.heroId, baseHeroId: p.baseHeroId, name: p.name, hp: p.hp, maxHp: p.maxHp, armor: p.armor, frozen: p.frozen, mana: p.mana, maxMana: p.maxMana, weapon: p.weapon, quest: p.quest,
      powerUsed: p.powerUsed, heroAttacks: p.heroAttacks, zeny: p.zeny, coins: p.coins, memory: p.memory, totalMemorySpent: p.totalMemorySpent, sixEyes: p.sixEyes, infinityShield: p.infinityShield, castBlue: p.castBlue, castRed: p.castRed, shadowSouls: p.shadowSouls, dailyQuests: p.dailyQuests, enemyDiedTurn: p.enemyDiedTurn, fingers: p.fingers, castDismantle: p.castDismantle, castCleave: p.castCleave, bindingVowDiscount: p.bindingVowDiscount, domain: p.domain, domainUsed: p.domainUsed, domainCharge: p.domainCharge, burnout: p.burnout, overload: p.overload, graveyard: p.graveyard, deckCount: p.deck.length, fatigue: p.fatigue,
      board: p.board.map((x) => ({ ...x, side: own })) };
    if (mine) return { ...pub, hand: p.hand, secrets: p.secrets, spellDiscount: p.spellDiscount, played: p.played };
    // no uid either: uids follow the deck list, so they could give a card away
    return { ...pub, hand: p.hand.map((c) => (c.revealed ? { id: c.id, revealed: true } : {})), secrets: p.secrets.map(() => ({})) };
  };
  const pd = g.pending && g.pending.side === you ? { ...g.pending, side: 0 } : null;
  if (pd && pd.type === 'branch') pd.q = undefined;
  // a Secret the opponent plays is only "a Secret"
  const evs = events.map((e) => (e.type === 'play' && e.side !== you && e.id && cardOf(e).isSecret ? { type: 'play', side: 1, id: null, hidden: true } : viewEvent(you, e)));
  return { you: side(you), foe: side(flip(you)), yourTurn: g.active === you, turn: g.turn, mulligan: { you: m.mulligan[you], foe: m.mulligan[flip(you)] }, pending: pd, waiting: !!g.pending && !pd,
    over: g.over, result: g.over ? (g.winner === -1 ? 'draw' : g.winner === you ? 'win' : 'loss') : null, events: evs, log: log.map((l) => viewLog(g, you, l)) };
}
// Views for both players, and empties the event / log queues they were built from.
export function flush(m) {
  const { g } = m, evs = g.events.splice(0), log = g.log.splice(0);
  return [viewFor(m, 0, evs, log), viewFor(m, 1, evs, log)];
}
