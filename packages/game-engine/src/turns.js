// Match setup and turn flow: create a game, mulligan, draw, start / end turn, Freeze thaw.
import { dealDamage, resolveDeaths, tickBleed } from './combat.js';
import { jjkTurnStart, jjkTurnEnd } from './jjk.js';
import { slTurnEnd, weaponSwings } from './sl.js';
import { resolveQuests } from './quests.js';
import { isReturner, returnerTurnStart } from './returner.js';
import { createSeededRng } from './rng.js';
import { GAME_RULES } from './rules.js';
import { MAX_MANA, MAX_HAND, credit, emit, buildJobCards, note, withSource, shuffle, foe, mk, R, makePlayer } from './state.js';

// spells a random "spell of another class" may be
export const spellPool = (cards) => Object.keys(cards).filter((id) => { const c = cards[id]; return c.type === 'spell' && !c.token && !c.isSecret && c.effect && !/^(nv_|mc_|gs_|rz_|jjk_|sk_|sl_)/.test(id); });
// first: the side that starts. The other one gets a third card and The Coin
export function createGame({ cards, heroes, quests = {}, kafra = {}, hero0, hero1, seed = Date.now(), deck0, deck1, aiDiff, first = 0 }) {
  const rng = createSeededRng(seed);
  const g = {
    cards: { ...cards, ...buildJobCards(heroes, quests) }, heroes, quests, kafra, rng, uid: 1, turn: 0, active: 0, over: false, winner: null,
    log: [], logSeq: 0, events: [], pending: null, pendingQ: [], players: [null, null], aiDiff: aiDiff || (heroes[hero1] && heroes[hero1].boss ? 'mvp' : 'normal'),
    otherSpells: spellPool(cards)
  };
  g.players[0] = makePlayer(g, 0, hero0, deck0);
  g.players[1] = makePlayer(g, 1, hero1, deck1);
  g.players.forEach((p) => { const h = heroes[p.heroId]; if (h.faction === 'ro' && h.startQuest) p.hand.push(mk(g, h.startQuest)); });
  for (let i = 0; i < 2; i++) { draw(g, 0, true); draw(g, 1, true); }
  draw(g, foe(first), true);
  g.players[foe(first)].hand.push(mk(g, 'ember_coin'));
  note(g, `The duel begins! ${g.players[0].name} vs ${g.players[1].name}.`);
  if (heroes[hero1].boss) note(g, `Overlord BOSS ENCOUNTER! ${g.players[1].name} enters with ${g.players[1].hp} HP & ${g.players[1].armor} Armor!`);
  startTurn(g, first);
  return g;
}
// ---------- draw / turns ----------
// damage of the next draw from an empty deck
export function nextFatigue(g, side) { const n = g.players[side].fatigue + 1; return (g.heroes[g.players[foe(side)].baseHeroId] || {}).boss ? Math.min(n, GAME_RULES.TOWER_FATIGUE_CAP) : n; }
export function draw(g, side, silent) {
  const p = g.players[side];
  if (!p.deck.length) { const n = nextFatigue(g, side); p.fatigue++; note(g, `${p.name} is out of cards! ${p.infinityShield ? 'Tempered Glass stops the Fatigue damage' : `Fatigue deals ${n} damage`}.`); emit(g, 'fatigue', { side, dmg: n }); withSource(g, null, () => dealDamage(g, R(side), n, null, {})); return null; }
  const card = { ...p.deck.pop() }; // a card of its own from here on: the AI's copies of the game share the cards still in the deck (preview.js)
  if (p.hand.length >= MAX_HAND) { note(g, `${p.name}'s hand is full — ${g.cards[card.id].name} burned.`); emit(g, 'burn', { side, id: card.id }); return null; } // burned cards are shown to both players
  p.hand.push(card);
  if (!silent) emit(g, 'draw', side === 0 || g.human1 ? { side, id: card.id, uid: card.uid } : { side }); // the AI's card stays hidden (with two humans the server hides it per player)
  return card;
}
export function startTurn(g, side) {
  if (g.over) return;
  g.active = side; g.turn++;
  const p = g.players[side];
  p.maxMana = Math.min(MAX_MANA, p.maxMana + 1); p.overloaded = Math.min(p.maxMana, p.overload || 0); p.overload = 0; p.mana = p.maxMana - p.overloaded; p.powerUsed = false; p.played = 0; p.spellDiscount = 0; p.heroAttacked = false; p.riskyRefines = 0;
  p.heroAttacks = weaponSwings(p.weapon); // a Frozen hero / minion still cannot attack: canHeroAttack / minionCanAttack check it
  returnerTurnStart(g, side); jjkTurnStart(g, side);
  p.board.forEach((m) => {
    if (m.isLocation) { if (m.cooldown > 0) m.cooldown--; return; }
    m.sick = false;
    m.attacks = m.windfury ? 2 : 1;
  });
  note(g, side === 0 ? `Your turn · Turn ${Math.ceil(g.turn / 2)}` : `${p.name}'s turn`);
  emit(g, 'turn', { side });
  draw(g, side);
  resolveDeaths(g);
  resolveQuests(g); // a quest finished during the opponent's turn asks for its job path now
  credit(g, null); // what wore off with the turn
}
// Hearthstone thaw: at the end of its owner's turn, a character that missed its attack because of Freeze thaws.
// One that was Frozen this very turn after it had already attacked stays Frozen through its owner's next turn.
function thawSide(g, side) {
  const p = g.players[side], thaws = (ent, attacked) => ent.frozen && !(attacked && ent.frozenTurn === g.turn);
  if (thaws(p, p.heroAttacked)) p.frozen = false;
  for (const m of p.board) if (thaws(m, m.attackedTurn === g.turn)) m.frozen = false;
}
export function endTurn(g) {
  if (g.over || g.pending) return;
  if (jjkTurnEnd(g, g.active)) return; // "at the end of your turn"
  slTurnEnd(g); tickBleed(g); if (g.over) return;
  thawSide(g, g.active);
  g.players[g.active].spellDiscount = 0;
  if (isReturner(g, g.active)) g.players[g.active].minionDiedSinceLastTurn = false; // window: opponent's turn + this turn
  startTurn(g, foe(g.active));
}
// ---------- Mulligan ----------
export const mulliganable = (g, c) => g.cards[c.id].type !== 'quest' && c.id !== 'ember_coin'; // The Coin is a gift, it never goes into the deck
export function mulligan(g, side, handIdxs) {
  const p = g.players[side];
  const set = new Set(handIdxs);
  const out = p.hand.filter((c, i) => set.has(i) && mulliganable(g, c));
  const keep = p.hand.filter((c) => !out.includes(c));
  const fresh = [];
  for (let i = 0; i < out.length && p.deck.length; i++) fresh.push(p.deck.pop());
  p.hand = [...keep, ...fresh];
  p.deck.push(...out); shuffle(g, p.deck);
  if (out.length) emit(g, 'shuffle', { side, count: out.length });
  note(g, `${p.name} mulligans ${out.length} card(s).`);
}
