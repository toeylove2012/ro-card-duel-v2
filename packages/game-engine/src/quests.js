// RO Job Quests: progress, job path choice, job card, job change.
import { resolveDeaths } from './combat.js';
import { runEffect } from './effects.js';
import { MAX_HAND, emit, jobCardId, note, withSource, isHuman, askPlayer, foe, mk, R } from './state.js';

// ---------- quests ----------
export function trackQuest(g, side, ev, amount = 1) {
  if (g.over) return;
  const p = g.players[side];
  if (g.heroes[p.heroId].faction !== 'ro' || !p.quest) return;
  const q = g.quests[p.quest.id];
  if (q && q.track.includes(ev)) p.quest.progress = Math.min(q.goal, p.quest.progress + amount);
}
export function resolveQuests(g) {
  if (g.over || g.pending) return;
  for (const s of [g.active, foe(g.active)]) {
    const p = g.players[s];
    if (!p.quest) continue;
    const q = g.quests[p.quest.id];
    if (!q || p.quest.progress < q.goal) continue;
    const branches = q.branches && q.branches.length >= 2 ? q.branches : null;
    // a human picks a job path only on their own turn: a choice left open in the opponent's turn would block that turn
    if (branches && isHuman(g, s) && s !== g.active) continue;
    p.quest = null;
    if (branches && isHuman(g, s)) { askPlayer(g, { type: 'branch', side: s, q, choices: branches }); return; }
    giveJobCard(g, s, q, branches ? Math.floor(g.rng() * branches.length) : -1);
    resolveDeaths(g); // a full hand changes job on the spot, and its reward can deal damage
    if (g.over) return;
  }
}
export function giveJobCard(g, side, q, branchIdx) {
  const p = g.players[side], branch = branchIdx >= 0 ? q.branches[branchIdx] : null;
  const to = branch ? branch.evolveTo : q.evolveTo, id = jobCardId(to);
  const qid = Object.keys(g.quests).find((k) => g.quests[k] === q) || null;
  if (!g.cards[id] || p.hand.length >= MAX_HAND) { finishJobChange(g, side, q, branch); return; } // full hand: change job right away so it is never lost
  p.hand.push({ uid: g.uid++, id, job: { q: qid, branch: branchIdx }, ...(p.goldenHero ? { golden: true } : {}) }); // Golden Hero -> golden Hero (job) card
  note(g, `QUEST COMPLETE! ${p.name} receives the ${g.heroes[to].name} Job Card.`);
  emit(g, 'questdone', { side, id });
}
export function finishJobChange(g, side, q, branch) {
  const p = g.players[side], old = p.name, from = p.heroId;
  p.heroId = branch ? branch.evolveTo : q.evolveTo; p.powerUsed = false;
  const nh = g.heroes[p.heroId]; p.name = nh.name;
  note(g, `JOB CHANGE! ${old} evolved to ${nh.name}! Hero Power upgraded to ${nh.power.name}.`);
  emit(g, 'jobchange', { side, from, to: p.heroId }); // from: who stands there until the UI has played this
  withSource(g, nh.name, () => {
  if (branch && branch.sigs && branch.sigs.length) {
    for (const cid of branch.sigs) if (g.cards[cid] && p.hand.length < MAX_HAND) p.hand.push(mk(g, cid));
  } else if (q.reward) {
    const r = q.reward;
    if (r.kind === 'addCard') { if (p.hand.length < MAX_HAND) p.hand.push(mk(g, r.card)); }
    else if (r.kind === 'heal' && r.selfHero) runEffect(g, { kind: 'heal', amount: r.amount }, side, R(side), null, false, false);
    else runEffect(g, r, side, null, null, false, false);
  }
  });
  // the way goes on: a 2nd job starts the quest of its 3rd job on the spot (no card, no Mana). The job change itself does not count for it
  if (nh.nextQuest && g.quests[nh.nextQuest]) { p.quest = { id: nh.nextQuest, progress: 0 }; emit(g, 'queststart', { side, id: nh.nextQuest }); note(g, `NEW QUEST: ${g.quests[nh.nextQuest].name} (${g.quests[nh.nextQuest].desc}).`); }
}
