// A running match as plain JSON and back. Card, hero and quest data are not written: they come from the game version that loads it.
import { createSeededRng } from './rng.js';
import { buildJobCards, makePlayer } from './state.js';
import { spellPool } from './turns.js';

const STATIC = ['cards', 'heroes', 'quests', 'kafra', 'otherSpells', 'rng', 'events', 'src'];
export function saveGame(g) {
  const out = { rng: g.rng.state() }; for (const k of Object.keys(g)) if (!STATIC.includes(k)) out[k] = g[k];
  return out; // the caller turns it into text at once: the parts are still the live ones
}
// null when this version cannot play it on (a card, hero or quest that no longer exists)
export function loadGame(data, { cards, heroes, quests = {}, kafra = {} }) {
  const s = JSON.parse(JSON.stringify(data)); if (!s || !Array.isArray(s.players) || s.players.length !== 2 || s.over || !Number.isInteger(s.rng)) return null;
  const g = { cards: { ...cards, ...buildJobCards(heroes, quests) }, heroes, quests, kafra, otherSpells: spellPool(cards), rng: createSeededRng(s.rng), uid: 1, log: [], logSeq: 0, pending: null, pendingQ: [] };
  const known = (l) => Array.isArray(l) && l.every((c) => g.cards[typeof c === 'string' ? c : c && c.id]);
  for (const p of s.players) {
    if (!heroes[p.heroId] || !heroes[p.baseHeroId] || ![p.deck, p.hand, p.board, p.secrets, p.graveyard].every(known) || (p.weapon && !g.cards[p.weapon.id]) || (p.quest && !quests[p.quest.id])) return null;
  }
  const players = s.players.map((p, i) => ({ ...makePlayer(g, i, p.baseHeroId, []), ...p })); // fields added since the save keep their defaults
  delete s.rng; return Object.assign(g, s, { players, events: [] });
}
