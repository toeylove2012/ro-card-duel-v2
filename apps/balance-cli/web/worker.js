// The balance table's worker: plays whole matches with the game's own engine and data, no drawing. Bundled into sim.js by build.mjs.
// in:  { world: { cards, heroes } }  { job: { id, v, a: { k, deck }, b: { k, deck, boss }, i, salt, watch } }     out: { init } once, then { id, won, turns, seen, film }
import CARDS from '../../../packages/shared-data/src/cards.json';
import HERO from '../../../packages/shared-data/src/heroes.json';
import QUEST from '../../../packages/shared-data/src/quests.json';
import DECKS from '../../../packages/shared-data/src/decks.json';
import { STARTER_CLASSES, buildRecommended } from '../../../packages/shared-data/src/starterDecks.js';
import * as E from '../../../packages/game-engine/src/index.js';
import { trMsg } from '../../web-client/src/classic/i18n.js';
import { setLangRaw } from '../../web-client/src/classic/i18n_data.js';

setLangRaw('th');
const copy = (o) => JSON.parse(JSON.stringify(o)), merge = (o, x) => { for (const [k, v] of Object.entries(x || {})) if (v && typeof v === 'object' && !Array.isArray(v) && o[k]) merge(o[k], v); else o[k] = v; return o; };
const flat = (r) => Object.entries(r).flatMap(([id, n]) => Array(n).fill(id)), W = { base: { cards: CARDS, heroes: HERO.HEROES }, edit: null };

function play({ v, a, b, i, salt, watch }) {
  const w = W[v], f = !b.boss && i % 2, da = flat(a.deck), db = flat(b.deck), film = [];
  const g = E.createGame({ cards: w.cards, heroes: w.heroes, quests: QUEST.QUESTS, kafra: QUEST.KAFRA_POOLS, hero0: f ? b.k : a.k, hero1: f ? a.k : b.k, deck0: f ? db : da, deck1: f ? da : db, seed: 1000 + i * 7919 + salt, aiDiff: b.boss ? 'mvp' : 'normal' });
  g.ai0 = true; let turns = 0; const me = f ? 1 : 0;
  const shot = (s) => { const row = (p) => ({ hp: p.hp, armor: p.armor, hand: p.hand.length, board: p.board.map((m) => `${m.name} ${m.atk}/${m.hp}`) }); film.push({ mine: s === me, a: row(g.players[me]), b: row(g.players[1 - me]), log: g.log.map((m) => trMsg(m)) }); };
  for (; turns < 120 && !g.over; turns++) { const s = g.active; g.log.length = 0; if (b.boss) E.aiTurn(g, s); else E.smartTurn(g, s); g.events.length = 0; if (watch) shot(s); if (!g.over && g.active === s) break; }
  const left = {}; for (const c of g.players[me].deck) left[c.id] = (left[c.id] || 0) + 1;
  return { won: g.over && g.winner >= 0 ? g.winner === me : null, turns, seen: Object.keys(a.deck).filter((id) => (left[id] || 0) < a.deck[id]), film: watch ? film : null };
}
onmessage = ({ data }) => {
  if (data.world) { W.edit = { cards: merge(copy(CARDS), data.world.cards), heroes: merge(copy(HERO.HEROES), data.world.heroes) }; return; }
  let r; try { r = play(data.job); } catch (e) { r = { won: null, error: String(e && e.message || e) }; }
  postMessage({ id: data.job.id, ...r });
};
const slim = Object.fromEntries(Object.entries(CARDS).map(([id, { art, artKey, ...c }]) => [id, c]));
if (self.name === 'first') postMessage({ init: { cards: slim, heroes: HERO.HEROES, bosses: HERO.MVP_BOSSES, classes: STARTER_CLASSES, rec: copy(buildRecommended(HERO.HEROES, DECKS)) } });
