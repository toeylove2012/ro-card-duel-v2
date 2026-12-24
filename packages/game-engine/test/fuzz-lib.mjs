// Random legal play + AI matches with invariant checks (used by fuzz.test.mjs and `pnpm sim:verify`).
import * as E from '../src/index.js';
import { CARDS, HEROES, QUESTS, KAFRA_POOLS } from '../../shared-data/src/index.js';

const SELECTABLE = Object.keys(HEROES).filter((k) => HEROES[k].selectable), BOSSES = Object.keys(HEROES).filter((k) => HEROES[k].boss);
const POOL = Object.keys(CARDS).filter((k) => !CARDS[k].token && CARDS[k].type !== 'quest');
const { MAX_HAND, MAX_BOARD } = E.GAME_RULES;

export function newGame(hero0, hero1, seed, over = {}) {
  return E.createGame({ cards: CARDS, heroes: HEROES, quests: QUESTS, kafra: KAFRA_POOLS, hero0, hero1, seed, ...over });
}
// everything that must hold after EVERY action
export function checkInvariants(g, where, bad) {
  const add = (what) => bad.push(`${what} @ ${where}`);
  const down = g.players.map((p) => p.hp <= 0);
  if ((down[0] || down[1]) !== g.over) add('game over flag does not match hero Health');
  if (g.over && g.winner !== (down[0] && down[1] ? -1 : down[0] ? 1 : 0)) add('wrong winner');
  if (g.pending && g.pending.side !== g.active) add(`${g.pending.type} choice open on the other player's turn`);
  for (const p of g.players) {
    if (p.board.length > MAX_BOARD) add('board too big'); if (p.hand.length > MAX_HAND) add('hand too big');
    if (![p.hp, p.armor, p.mana].every(Number.isFinite) || p.mana < 0 || p.armor < 0 || p.hp > p.maxHp) add('bad hero numbers');
    for (const m of p.board) {
      if (m.hp <= 0) add(`dead minion on board: ${m.id}`);
      if (![m.atk, m.hp, m.maxHp, m.attacks].every(Number.isFinite) || m.atk < 0 || m.hp > m.maxHp || m.attacks < 0) add(`bad minion numbers: ${m.id}`);
      if (m.side !== p.side) add(`minion on the wrong side: ${m.id}`);
    }
    const ids = [...p.hand, ...p.deck, ...p.board].map((x) => x.uid); if (new Set(ids).size !== ids.length) add('duplicate uid');
  }
}
// every minion that appears / disappears must be announced, or the UI cannot animate it
function checkEvents(g, before, where, bad) {
  const now = new Set(g.players.flatMap((p) => p.board.filter((m) => !m.isLocation).map((m) => m.uid)));
  const summoned = new Set(), died = new Set();
  for (const e of g.events) {
    if (e.type === 'summon') summoned.add(e.uid);
    if (e.type === 'die') { if (died.has(e.uid)) bad.push(`died twice @ ${where}`); died.add(e.uid); }
  }
  for (const uid of now) if (!before.has(uid) && !summoned.has(uid)) bad.push(`minion appeared without a summon event @ ${where}`);
  return now;
}
export function legalActions(g) {
  const s = g.active, p = g.players[s], acts = [];
  const each = (spec, name, run, magic = false) => { if (spec) E.validTargets(g, s, spec, magic).forEach((t) => acts.push([name, () => run(t)])); else acts.push([name, () => run(null)]); };
  p.hand.forEach((c, k) => { if (E.canPlay(g, s, k)) each(E.needsTarget(g, s, k), `play ${c.id}`, (t) => E.playCard(g, s, k, t), g.cards[c.id].type === 'spell'); });
  if (E.powerUsable(g, s)) each(E.heroPower(g, s).target, `power ${p.heroId}`, (t) => E.usePower(g, s, t), true);
  for (const m of p.board) {
    if (m.isLocation) { if (m.durability > 0 && m.cooldown === 0) { const spec = E.locationTargetSpec(g, m); if (!spec || E.validTargets(g, s, spec).length) each(spec, `location ${m.id}`, (t) => E.activateLocation(g, s, m.uid, t)); } } else if (E.minionCanAttack(g, m)) E.minionTargets(g, m).forEach((t) => acts.push([`attack ${m.id}`, () => E.attack(g, s, { side: s, kind: 'minion', uid: m.uid }, t)]));
  }
  for (const m of p.board) for (let k = 0; k < 3; k++) if (E.titanReady(g, m, k)) acts.push([`titan ${m.id} ${k}`, () => E.useTitan(g, s, m.uid, k)]);
  if (E.canHeroAttack(g, s)) E.attackTargets(g, s).forEach((t) => acts.push(['hero attack', () => E.attack(g, s, { side: s, kind: 'hero' }, t)]));
  return acts;
}
// `games` matches of random legal play. Returns { games, bad: [text], trace } (trace: a fingerprint of everything that happened)
export function fuzz(games, { seed = 42, human1 = false, onGame = null, swap = null } = {}) {
  const rnd = E.createSeededRng(seed), one = (a) => a[Math.floor(rnd() * a.length)], bad = [];
  let trace = 0; const mix = (str) => { for (let i = 0; i < str.length; i++) trace = (Math.imul(trace, 31) + str.charCodeAt(i)) | 0; };
  for (let i = 0; i < games && bad.length < 20; i++) {
    const deck = () => Array.from({ length: 30 }, () => one(POOL)), h0 = one(SELECTABLE), h1 = rnd() < 0.3 ? one(BOSSES) : one(SELECTABLE);
    let g = newGame(h0, h1, i + 1, { deck0: rnd() < 0.5 ? deck() : undefined, deck1: rnd() < 0.5 && !HEROES[h1].boss ? deck() : undefined });
    g.human1 = human1; if (onGame) onGame(g);
    let steps = 0, where = 'start', seen = new Set();
    while (!g.over && steps++ < 3000) {
      if (swap) g = swap(g); // e.g. saved and loaded again before every action
      try {
        if (g.pending) { const pd = g.pending; where = `choice ${pd.type}`; E.resolvePending(g, pd.type === 'discover' ? one(pd.choices) : 0); } else {
          const acts = legalActions(g);
          if (!acts.length || rnd() < 0.12) { where = 'end turn'; E.endTurn(g); } else { const a = one(acts); where = a[0]; if (a[1]() === false) bad.push(`legal action refused @ ${where}`); }
        }
      } catch (e) { bad.push(`${e.message} @ ${where} (${h0} vs ${h1}, game ${i + 1})`); break; }
      checkInvariants(g, `${where} (${h0} vs ${h1}, game ${i + 1}, turn ${g.turn})`, bad);
      seen = checkEvents(g, seen, where, bad);
      mix(where + g.events.map((e) => JSON.stringify(e)).join('')); g.events.length = 0;
    }
    if (!g.over) bad.push(`endless game: ${h0} vs ${h1}, game ${i + 1}`);
    mix(g.log.join('|') + g.winner);
  }
  return { games, bad, trace: trace >>> 0 };
}
// full matches played by the real AI on both sides
export function aiMatches(games, { boss = 0.3 } = {}) {
  const bad = []; let turns = 0; const wins = { p0: 0, p1: 0, draw: 0 };
  for (let i = 0; i < games; i++) {
    const h0 = SELECTABLE[i % SELECTABLE.length], h1 = i % 10 < boss * 10 ? BOSSES[i % BOSSES.length] : SELECTABLE[(i * 7 + 3) % SELECTABLE.length];
    const g = newGame(h0, h1, i + 1); g.ai0 = true;
    try {
      for (let t = 0; t < 200 && !g.over; t++) { const s = g.active; E.aiTurn(g, s); checkInvariants(g, `AI ${h0} vs ${h1}, turn ${g.turn}`, bad); g.events.length = 0; if (!g.over && g.active === s) { bad.push(`AI did not end its turn: ${h0} vs ${h1}`); break; } }
    } catch (e) { bad.push(`${e.message} @ AI ${h0} vs ${h1}`); }
    if (!g.over) bad.push(`AI match did not finish: ${h0} vs ${h1}`);
    turns += g.turn; wins[g.winner === -1 ? 'draw' : g.winner === 0 ? 'p0' : 'p1']++;
  }
  return { games, bad, avgTurns: turns / games, wins };
}
