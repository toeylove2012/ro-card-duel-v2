// Does the bot play each deck the way it is meant to be played? It watches real matches and counts what a good player would not do.
//   node apps/balance-cli/src/bot.mjs                  all 42 recommended decks, look-ahead bot (AUTO and the balance runs)
//   node apps/balance-cli/src/bot.mjs ninja            one class      --style=control      --n=2 matches against each other class
//   node apps/balance-cli/src/bot.mjs bosses           the bosses' own bot        --cards: every card with a condition, not only the bad ones
// kill   turns that could have won for sure and did not       mana   Mana left while something useful to pay for was legal
// idle   minions that could hit an open Hero and stood still  bad    share of cards played without the condition that makes them good
import { fork } from 'node:child_process';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { CARDS, HEROES, DECKS, QUESTS, KAFRA_POOLS, MVP_BOSSES } from '../../../packages/shared-data/src/index.js';
import { STARTER_CLASSES, DECK_STYLES, buildRecommended } from '../../../packages/shared-data/src/starterDecks.js';
import * as E from '../../../packages/game-engine/src/index.js';
import { lookaheadChoose, finishMove, killingMove, rzCandidates, rzApply, titanStep, aiStep } from '../../../packages/game-engine/src/ai.js';
import { previewCopy } from '../../../packages/game-engine/src/preview.js';
import { aiPendingChoice, memoryActive } from '../../../packages/game-engine/src/returner.js';
import { slReady } from '../../../packages/game-engine/src/sl.js';
import { jjkReady } from '../../../packages/game-engine/src/jjk.js';

const REC = buildRecommended(HEROES, DECKS), flat = (r) => Object.entries(r).flatMap(([id, n]) => Array(n).fill(id));
const args = process.argv.slice(2), words = args.filter((a) => !a.startsWith('--')), opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) || `--${k}=${d}`).split('=')[1], BOSS = words[0] === 'bosses', N = +opt('n', BOSS ? 1 : 2);
const live = (p) => p.board.filter((m) => !m.isLocation && m.hp > 0), min = (g, r) => (r && r.kind === 'minion' ? g.players[r.side].board.find((m) => m.uid === r.uid) : null);
// the condition that makes a card good, at the moment it is played: true, false, or null (it has none)
export function condition(g, side, i, target) {
  const p = g.players[side], en = g.players[1 - side], inst = p.hand[i], c = CARDS[inst.id], e = c.effect || c.battlecry || {}, t = min(g, target), foes = live(en);
  if (['jjk_hollow_purple', 'sk_fuga'].includes(c.id)) return !!jjkReady(g, side, c.id); if (['sl_igris', 'sl_shadow_infantry'].includes(c.id)) return !!slReady(g, side, c.id);
  if (c.id === 'sk_cleave') return !!t && t.hp < t.maxHp || !!t && t.hp <= 3; if (c.id === 'jjk_black_flash') return p.played > 0 || p.attackTurn === g.turn; if (c.id === 'jjk_nanami') return !!t && (t.hp % 2 === 0 || t.hp <= 3);
  if (c.id === 'sl_monarchs_domain') return p.graveyard.length >= e.raise; if (c.id === 'rz_reinhard') return p.totalMemorySpent >= 4;
  if (c.memory > 0) return !!memoryActive(g, side, c);
  if (/Combo:/.test(c.text || '')) return p.played > 0; if (c.outcast) return i === 0 || i === p.hand.length - 1;
  if (/^spendCoins/.test(e.kind || '')) return p.coins >= (e.costCoins || 2); if (/^spendZeny/.test(e.kind || '')) return p.zeny >= (e.costZeny || 2);
  if (e.kind === 'aoe' && c.type === 'spell') return foes.length >= 2 || foes.some((m) => m.hp <= (e.amount || 2)); if (e.kind === 'resurrect') return p.graveyard.length > 0;
  if (e.kind === 'heal' && c.type === 'spell') return t ? t.maxHp - t.hp >= 2 : p.maxHp - p.hp >= Math.min(4, e.amount);
  return null;
}
const sureKill = (g, side) => { try { return !!killingMove(g, side); } catch { return false; } };
function play(k, deck, o, odeck, seed, boss, S) {
  const me = boss ? 1 : 0, g = E.createGame({ cards: CARDS, heroes: HEROES, quests: QUESTS, kafra: KAFRA_POOLS, hero0: boss ? o : k, hero1: boss ? k : o, deck0: boss ? odeck : deck, deck1: boss ? deck : odeck, seed, aiDiff: boss ? 'mvp' : 'normal' }); g.ai0 = true;
  const drawn = new Set(), count = (id, w) => { ((S.cards[id] ||= { seen: 0, played: 0, good: 0, bad: 0 })[w])++; };
  for (let t = 0; t < 120 && !g.over; t++) {
    const s = g.active; if (s !== me) { if (boss) E.aiTurn(g, s); else E.smartTurn(g, s); g.events.length = 0; g.log.length = 0; if (!g.over && g.active === s) break; continue; }
    const p = g.players[me], en = g.players[1 - me]; for (const c of p.hand) if (!drawn.has(c.uid)) { drawn.add(c.uid); count(c.id, 'seen'); }
    const could = sureKill(g, me); S.turns++; S.mana += p.mana; let vow = false;
    for (let q = 80; q > 0 && !g.over && g.active === me; q--) {
      if (g.pending && g.pending.side === me) E.resolvePending(g, aiPendingChoice(g)); if (g.pending) break; if (titanStep(g, me)) continue;
      const hand = p.hand.slice(), before = previewCopy(g, me, 1); let act = null;
      if (boss) { const n0 = g.events.length; if (!aiStep(g, me)) break; const e = g.events.slice(n0).find((x) => x.t === 'play' || x.type === 'play'); const gone = hand.findIndex((c) => !p.hand.includes(c)); if (gone >= 0) act = { type: 'play', i: gone, target: e && e.target }; }
      else { act = finishMove(g, me) || lookaheadChoose(g, me); if (!act) break; if (!rzApply(g, me, act)) break; }
      if (act && act.type === 'play') { const id = hand[act.i].id, c = CARDS[id]; before.players[me].hand = hand; count(id, 'played'); if (vow && c.type === 'spell') { S.vow[1]++; vow = false; } if (id === 'sk_binding_vow') { S.vow[0]++; vow = true; } let ok = null; try { ok = condition(before, me, act.i, act.target); } catch {} if (ok !== null) count(id, ok ? 'good' : 'bad'); }
      for (const c of p.hand) if (!drawn.has(c.uid)) { drawn.add(c.uid); count(c.id, 'seen'); }
    }
    if (could && !g.over) { S.missed++; } if (could) S.could++;
    if (!g.over && g.active === me) {
      const rest = rzCandidates(g, me), pay = rest.filter((a) => a.type === 'power' || (a.type === 'play' && E.effectiveCost(g, me, p.hand[a.i]) > 0 && (condition(g, me, a.i, a.target) ?? true) && !CARDS[p.hand[a.i].id].isSecret && p.hand[a.i].id !== 'sk_binding_vow'));
      S.left += p.mana; if (pay.length && p.mana) { S.waste += p.mana; const a = pay[0], id = a.type === 'power' ? 'POWER' : p.hand[a.i].id; S.why[id] = (S.why[id] || 0) + 1; }
      S.idle += new Set(rest.filter((a) => a.type === 'attack' && a.target.kind === 'hero').map((a) => a.uid)).size; S.ready += live(p).length; for (const u of new Set(rest.filter((a) => a.type === 'attack' && a.target.kind === 'hero').map((a) => a.uid))) { const m = p.board.find((x) => x.uid === u); S.still[m.id + (m.stealth ? ' (Stealth)' : '') + (en.secrets.length ? ' (trap)' : '')] = (S.still[m.id + (m.stealth ? ' (Stealth)' : '') + (en.secrets.length ? ' (trap)' : '')] || 0) + 1; }
      if (!g.pending) E.endTurn(g);
    }
    g.events.length = 0; g.log.length = 0;
  }
  S.games++; if (g.over && g.winner === me) S.wins++; const q = g.players[me]; if (q.quest || q.heroId !== q.baseHeroId) { S.quest++; if (q.heroId !== q.baseHeroId) S.done++; }
}
const jobs = BOSS ? MVP_BOSSES.map((b) => [b, 'boss']) : STARTER_CLASSES.filter((k) => !words.length || words.includes(k)).flatMap((k) => DECK_STYLES.filter((s) => opt('style', s) === s).map((s) => [k, s]));
if (process.send) process.on('message', (j) => {
  if (j === null) process.exit(0); const [k, s] = jobs[j], S = { games: 0, wins: 0, turns: 0, could: 0, missed: 0, mana: 0, left: 0, waste: 0, idle: 0, ready: 0, quest: 0, done: 0, vow: [0, 0], still: {}, cards: {}, why: {} };
  STARTER_CLASSES.filter((o) => o !== k).forEach((o, i) => { for (let n = 0; n < N; n++) play(k, flat(s === 'boss' ? HEROES[k].deck : REC[k][s]), o, flat(REC[o].balanced), 700 + i * 131 + n * 7919, s === 'boss', S); }); process.send({ j, S });
});
else {
  const t0 = Date.now(), res = []; let next = 0; await Promise.all(cpus().map(() => new Promise((ok) => { const c = fork(fileURLToPath(import.meta.url), args), go = () => { if (next < jobs.length) c.send(next++); else { c.send(null); ok(); } }; c.on('message', (m) => { res[m.j] = m.S; go(); }); go(); })));
  const pc = (a, b) => (b ? `${((100 * a) / b).toFixed(0)}%` : '-').padStart(5); console.log(`${'deck'.padEnd(24)}  won  kill missed   mana wasted  idle   bad   quest   what looks wrong`); const tot = { could: 0, missed: 0 };
  jobs.forEach(([k, s], j) => { const S = res[j], C = Object.entries(S.cards), good = C.reduce((a, [, c]) => a + c.good, 0), bad = C.reduce((a, [, c]) => a + c.bad, 0); tot.could += S.could; tot.missed += S.missed;
    const odd = C.filter(([, c]) => c.good + c.bad >= 4 && c.bad / (c.good + c.bad) > 0.4).sort((a, b) => b[1].bad - a[1].bad).map(([id, c]) => `${id} ${pc(c.bad, c.good + c.bad).trim()} without`).concat(C.filter(([, c]) => c.seen >= 6 && c.played / c.seen < 0.5).map(([id, c]) => `${id} played ${c.played}/${c.seen}`));
    const why = Object.entries(S.why).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([i, n]) => `${i} left ${n}x`);
    console.log(`${`${k} ${s}`.padEnd(24)}${pc(S.wins, S.games)} ${String(S.missed).padStart(4)} of ${String(S.could).padEnd(3)} ${pc(S.waste, S.mana)}      ${pc(S.idle, S.ready)} ${pc(bad, good + bad)} ${pc(S.done, S.quest)}   ${(args.includes('--cards') ? C.filter(([, c]) => c.good + c.bad).map(([id, c]) => `${id} ${c.good}/${c.good + c.bad}`) : [...odd, ...why, ...Object.entries(S.still).filter(([, n]) => n > 3).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([i, n]) => `${i} stood still ${n}x`), ...(S.vow[0] > 3 && S.vow[1] / S.vow[0] < 0.8 ? [`vow without a spell ${S.vow[0] - S.vow[1]}/${S.vow[0]}`] : [])]).join(' · ')}`); });
  console.log(`sure kills missed: ${tot.missed} of ${tot.could} · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
