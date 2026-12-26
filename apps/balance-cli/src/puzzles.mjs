// Does the bot think like a person? Small boards with one right idea each; both bots play the turn (AUTO's look-ahead bot, and the classic bot of the
// enemy and the bosses).   node apps/balance-cli/src/puzzles.mjs [part of a name] [-v]
// Add one whenever a player says "a person would have ...". packages/game-engine/test/puzzles.test.mjs keeps the solved ones solved.
import { CARDS, HEROES, QUESTS, KAFRA_POOLS } from '../../../packages/shared-data/src/index.js';
import * as E from '../../../packages/game-engine/src/index.js';
import { makeMinion } from '../../../packages/game-engine/src/state.js';

const M = (id, atk, hp, x = {}) => ({ id, atk, hp, ...x }), body = (atk, hp, x = {}) => M('sw_endure', atk, hp, { taunt: false, dr: null, ...x });
const EGG = M('sw_peco_egg', 2, 2, { tag: 'egg' }); // leaves a 1/1 behind when it dies
// mine / foe: boards · hand · mana · hp: [mine, theirs] · right(r): r.foe / r.mine = who is left by tag, r.first = the first move, r.hp
export const PUZZLES = [
  { name: 'kill the 3/2, not the 2/2 that leaves a 1/1', mine: [body(3, 4)], foe: [EGG, body(3, 2, { tag: 'big' })], right: (r) => !r.foe.big && r.foe.egg },
  { name: 'two equal 2/2: kill the one that leaves nothing', mine: [body(3, 4)], foe: [EGG, body(2, 2, { tag: 'plain' })], right: (r) => !r.foe.plain && r.foe.egg },
  { name: 'a small one breaks the Divine Shield, the big one kills', mine: [body(5, 5), body(1, 1, { tag: 'small' })], foe: [body(5, 5, { shield: true, tag: 'wall', taunt: true })], right: (r) => !r.foe.wall },
  { name: 'the smallest attacker that is enough makes the kill', mine: [body(6, 6, { tag: 'big' }), body(2, 3, { tag: 'two' })], foe: [body(4, 2, { tag: 't', taunt: true })], right: (r) => !r.foe.t && r.hp[1] <= 24 },
  { name: 'trade away the 1/1, keep the 5/5 healthy', mine: [body(5, 5, { tag: 'big' }), body(1, 1, { tag: 'one' })], foe: [body(5, 1, { tag: 'glass' })], right: (r) => !r.foe.glass && r.mine.big && r.mine.big.hp === 5 },
  { name: 'spells on the threat, not on the harmless one', mine: [], hand: ['mg_light_b'], mana: 2, foe: [body(1, 3, { tag: 'low' }), body(4, 3, { tag: 'high' })], right: (r) => !r.foe.high },
  { name: 'three damage for the 3 Health, not for the 1 Health', mine: [body(1, 1)], hand: ['mg_light_b'], mana: 2, foe: [body(3, 3, { tag: 'three' }), body(3, 1, { tag: 'one' })], right: (r) => !r.foe.three && !r.foe.one },
  { name: 'buff first, then attack and survive', mine: [body(3, 3, { tag: 'me' })], hand: ['ac_blessing'], mana: 2, foe: [body(4, 5, { tag: 'foe' })], right: (r) => !r.foe.foe && r.mine.me },
  { name: 'my own egg goes into the trade first', mine: [M('sw_peco_egg', 3, 3, { tag: 'egg' }), body(3, 3, { tag: 'plain' })], foe: [body(3, 3, { tag: 'foe' })], right: (r) => !r.foe.foe && r.mine.plain && !r.mine.egg },
  { name: 'Poison takes the giant, not the dwarf', mine: [M('th_dbl_atk', 2, 2)], foe: [body(8, 8, { tag: 'giant' }), body(2, 2, { tag: 'dwarf' })], right: (r) => !r.foe.giant },
  { name: 'the healer of the enemy dies first', mine: [body(5, 7)], foe: [body(5, 5, { lifesteal: true, tag: 'ls' }), body(5, 5, { tag: 'plain' })], right: (r) => !r.foe.ls },
  { name: 'Windfury counts twice: it dies first', mine: [body(4, 4)], foe: [body(3, 4, { windfury: true, tag: 'wind' }), body(3, 4, { tag: 'plain' })], right: (r) => !r.foe.wind },
  { name: 'do not run into the wall for nothing', mine: [body(4, 4, { tag: 'me' })], foe: [body(5, 9, { tag: 'rock' })], right: (r) => r.mine.me && r.hp[1] === 26 },
  { name: 'about to die: clear the board instead of the Hero', mine: [body(4, 4)], hp: [4, 30], foe: [body(4, 4, { tag: 'killer' })], right: (r) => !r.foe.killer },
  { name: 'freeze the big one', mine: [], hand: ['mg_cold_bolt'], mana: 1, foe: [body(1, 4, { tag: 'low' }), body(7, 7, { tag: 'high' })], right: (r) => r.foe.high.frozen },
  { name: 'silence the one that has something to lose', mine: [], hand: ['ac_lex_div'], mana: 1, foe: [body(4, 4, { tag: 'plain' }), body(3, 3, { taunt: true, lifesteal: true, windfury: true, tag: 'full' })], right: (r) => r.foe.full.silenced },
  { name: 'a sweep first, then the attacks finish what is left', mine: [body(2, 4, { tag: 'a' })], hand: ['ac_magnus'], mana: 4, foe: [body(3, 5, { tag: 'x' }), body(3, 3, { tag: 'y' }), body(2, 3, { tag: 'z' })], right: (r) => !r.foe.x && !r.foe.y && !r.foe.z },
  { name: 'my dying minion attacks before it is lost', mine: [body(4, 1, { tag: 'old' }), body(2, 6, { tag: 'fresh' })], foe: [body(3, 4, { tag: 'foe' })], right: (r) => !r.foe.foe && !r.mine.old && r.mine.fresh && r.mine.fresh.hp === 6 },
];
export function solve(p, bot) {
  const side = bot === 'look' ? 0 : 1, o = 1 - side, g = E.createGame({ cards: CARDS, heroes: HEROES, quests: QUESTS, kafra: KAFRA_POOLS, hero0: 'swordsman', hero1: 'swordsman', seed: 11, aiDiff: 'mvp' });
  Object.assign(g, { active: side, turn: 12, ai0: true }); for (const q of g.players) Object.assign(q, { hand: [], board: [], secrets: [], mana: 0, maxMana: 10, armor: 0, quest: null, weapon: null, powerUsed: true });
  const put = (s, l) => g.players[s].board.push(...l.map(({ tag, ...m }) => ({ ...makeMinion(g, m.id, s), maxHp: m.hp, sick: false, attacks: m.windfury ? 2 : 1, ...m, tag })));
  put(side, p.mine); put(o, p.foe); const hp = p.hp || [30, 30]; g.players[side].hp = hp[0]; g.players[o].hp = hp[1]; g.players[side].mana = p.mana || 0; g.players[side].hand = (p.hand || []).map((id) => ({ uid: g.uid++, id })); g.players[o].hand = [];
  const say = []; for (let n = 0; n < 30 && !g.over && g.active === side; n++) { const before = g.logSeq; if (!E.aiStep(g, side)) break; say.push(...g.log.slice(-(g.logSeq - before))); }
  const left = (s) => Object.fromEntries(g.players[s].board.filter((m) => m.tag && m.hp > 0).map((m) => [m.tag, m]));
  return { ok: !!p.right({ mine: left(side), foe: left(o), hp: [g.players[side].hp, g.players[o].hp] }), say };
}
if (process.argv[1] && process.argv[1].endsWith('puzzles.mjs')) {
  const word = process.argv.slice(2).find((a) => !a.startsWith('-')), v = process.argv.includes('-v'), n = { look: 0, classic: 0 }, l = PUZZLES.filter((p) => !word || p.name.includes(word));
  for (const p of l) { const r = { look: solve(p, 'look'), classic: solve(p, 'classic') }; for (const b in r) n[b] += r[b].ok; console.log(`${r.look.ok ? 'ok ' : 'NO '} ${r.classic.ok ? 'ok ' : 'NO '} ${p.name}`); if (v) for (const b in r) if (!r[b].ok) console.log(`      ${b}: ${r[b].say.join(' | ')}`); }
  console.log(`AUTO ${n.look} of ${l.length} · enemy and bosses ${n.classic} of ${l.length}`);
}
