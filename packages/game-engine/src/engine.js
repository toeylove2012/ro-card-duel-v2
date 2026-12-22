// Headless duel engine (no DOM) — port of the classic ro-card-duel.html rules.
// Data (cards/heroes/quests/kafra pools) is injected so it runs in browser, Node and server.
import { createSeededRng } from './rng.js';
import { GAME_RULES } from './rules.js';

const MAX_HAND = 10, MAX_BOARD = 7;
const ELEM_META = {
  fire: { beats: 'wind' }, water: { beats: 'fire' }, wind: { beats: 'water' },
  holy: { beats: 'shadow' }, shadow: { beats: 'holy' }
};
export const UNSUPPORTED = new Set();

export function elementOf(d) {
  if (!d) return null;
  if (d.elem) return d.elem;
  const k = d.artKey || '';
  if (['fire', 'art_dragon_fire', 'sig_meteor_storm', 'sig_eddga_wolf', 'art_elder_willow', 'art_moonlight_flower'].includes(k)) return 'fire';
  if (['ice', 'art_ice_wall', 'sig_storm_gust'].includes(k)) return 'water';
  if (['lightning', 'art_warg', 'archer'].includes(k)) return 'wind';
  return null;
}

export function createGame({ cards, heroes, quests = {}, kafra = {}, hero0, hero1, seed = Date.now(), deck0, deck1, aiDiff }) {
  const rng = createSeededRng(seed);
  const g = {
    cards: { ...cards, ...buildJobCards(heroes, quests) }, heroes, quests, kafra, rng, uid: 1, turn: 0, active: 0, over: false, winner: null,
    log: [], logSeq: 0, events: [], pending: null, pendingQ: [], players: [null, null], aiDiff: aiDiff || (heroes[hero1] && heroes[hero1].boss ? 'mvp' : 'normal'),
    otherSpells: Object.keys(cards).filter((id) => { const c = cards[id]; return c.type === 'spell' && !c.token && !c.isSecret && c.effect && !/^(nv_|mc_|gs_|rz_)/.test(id); })
  };
  g.players[0] = makePlayer(g, 0, hero0, deck0);
  g.players[1] = makePlayer(g, 1, hero1, deck1);
  g.players.forEach((p) => { const h = heroes[p.heroId]; if (h.faction === 'ro' && h.startQuest) p.hand.push(mk(g, h.startQuest)); });
  for (let i = 0; i < 2; i++) { draw(g, 0, true); draw(g, 1, true); }
  draw(g, 1, true);
  g.players[1].hand.push(mk(g, 'ember_coin'));
  note(g, `The duel begins! ${g.players[0].name} vs ${g.players[1].name}.`);
  if (heroes[hero1].boss) note(g, `MVP BOSS ENCOUNTER! ${g.players[1].name} enters with ${g.players[1].hp} HP & ${g.players[1].armor} Armor!`);
  startTurn(g, 0);
  return g;
}

const emit = (g, type, data = {}) => { g.events.push({ type, ...data }); };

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
function note(g, msg) { g.log.push(msg); g.logSeq = (g.logSeq || 0) + 1; if (g.log.length > 120) g.log.shift(); }
// a choice the human has to make (Discover / Predict / job path). Several can come from one action: they are asked one by one.
const isHuman = (g, side) => (side === 0 ? !g.ai0 : !!g.human1);
function askPlayer(g, pd) { if (g.pending) g.pendingQ.push(pd); else g.pending = pd; }
function shuffle(g, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(g.rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const pick = (g, a) => (a.length ? a[Math.floor(g.rng() * a.length)] : null);
const foe = (s) => 1 - s;
const mk = (g, id) => ({ uid: g.uid++, id });
const R = (side) => ({ side, kind: 'hero' });
const MR = (m) => ({ side: m.side, kind: 'minion', uid: m.uid });
export const sameRef = (a, b) => a && b && a.side === b.side && a.kind === b.kind && (a.kind === 'hero' || a.uid === b.uid);

function makePlayer(g, side, heroId, customDeck) {
  const h = g.heroes[heroId];
  const ids = [];
  if (customDeck) ids.push(...customDeck);
  else for (const [id, n] of Object.entries(h.deck)) for (let i = 0; i < n; i++) ids.push(id);
  const deck = shuffle(g, ids.map((e) => (typeof e === 'string' ? { id: e } : e)).filter((e) => e && g.cards[e.id]).map((e) => (e.golden ? { ...mk(g, e.id), golden: true } : mk(g, e.id))));
  const hp = h.bossHp || 30;
  return {
    side, heroId, baseHeroId: heroId, name: h.name, hp, maxHp: hp, armor: h.bossArmor || 0, frozen: false, frozenTurn: 0,
    mana: 0, maxMana: 0, deck, hand: [], board: [], graveyard: [], secrets: [], weapon: null, quest: null,
    powerUsed: false, fatigue: 0, heroAttacks: 0, heroAttacked: false, played: 0, zeny: 0, coins: 0, spellDiscount: 0, enraged: false,
    // Returner (Re:Zero) state — kept for every player so effects never read undefined; only a Returner hero gains Memory from deaths
    memory: 0, memoryGainedThisTurn: false, minionDiedSinceLastTurn: false, totalMemorySpent: 0, healthAtStartOfLastTurn: hp, deadFriendlyHistory: []
  };
}

export const heroPower = (g, side) => { const h = g.heroes[g.players[side].heroId]; return g.players[side].enraged && h.phase2Power ? h.phase2Power : h.power; };
const tribeOf = (d) => (d && d.type === 'minion' ? d.tribe || null : null);

function makeMinion(g, id, side) {
  const d = g.cards[id], loc = d.type === 'location';
  return {
    uid: g.uid++, id, side, name: d.name, isLocation: loc,
    durability: loc ? d.durability || 3 : 0, cooldown: 0,
    atk: loc ? 0 : d.atk, hp: loc ? d.durability || 3 : d.hp, maxHp: loc ? d.durability || 3 : d.hp,
    taunt: !!d.taunt, shield: !!d.shield, charge: !!d.charge, rush: !!d.rush, lifesteal: !!d.lifesteal,
    cleave: !!d.cleave, counter: d.counter || 0, poison: !!d.poison, stealth: !!d.stealth, windfury: !!d.windfury,
    spellDmg: d.spellDmg || 0, spellGrow: !!d.spellGrow, spellShuriken: !!d.spellShuriken, freezeAttacker: !!d.freezeAttacker,
    frozen: false, frozenTurn: 0, attackedTurn: 0, silenced: false, dr: d.deathrattle || null, sick: !loc, attacks: loc ? 0 : d.windfury ? 2 : 1, refine: d.refine || 0,
    golden: !!g.goldCtx // cosmetic: set while a golden card (or golden minion's Last Breath) resolves
  };
}

export function findMinion(g, uid) {
  for (const p of g.players) { const i = p.board.findIndex((m) => m.uid === uid); if (i >= 0) return { m: p.board[i], side: p.side, idx: i }; }
  return null;
}
const liveMinions = (g, side) => g.players[side].board.filter((m) => !m.isLocation && m.hp > 0);
const spellBonus = (g, side) => g.players[side].board.reduce((s, m) => s + (m.hp > 0 ? m.spellDmg || 0 : 0), 0);
const enemyCands = (g, side) => [...liveMinions(g, foe(side)).map(MR), R(foe(side))];

// ---------- status helpers that also tell the UI (freeze / Zeny / coins) ----------
const refOf = (ent) => (!g0isPlayer(ent) ? { kind: 'minion', uid: ent.uid, side: ent.side } : { kind: 'hero', side: ent.side });
function g0isPlayer(ent) { return ent.heroId !== undefined; }
function setFrozen(g, ent) { if (!ent) return; const was = ent.frozen; ent.frozen = true; ent.frozenTurn = g.turn; if (!was) emit(g, 'freeze', { ref: refOf(ent) }); }
// Freeze whoever survived the hit (a Divine Shield stops the damage, not the Freeze)
function freezeRef(g, ref) {
  if (ref.kind === 'hero') { const p = g.players[ref.side]; if (p.hp > 0) setFrozen(g, p); return; }
  const f = findMinion(g, ref.uid); if (f && f.m.hp > 0 && !f.m.isLocation) setFrozen(g, f.m);
}
// Windfury grants ONE more attack this turn (a minion that already swung gets its second, never a third)
function grantWindfury(m) { if (m.windfury) return; m.windfury = true; m.attacks += 1; }
function gainZeny(g, p, n) { const b = p.zeny; p.zeny = Math.min(20, p.zeny + n); if (p.zeny > b) emit(g, 'coin', { side: p.side, kind: 'zeny', n: p.zeny - b }); }
function gainCoins(g, p, n) { const b = p.coins; p.coins = Math.min(10, p.coins + n); if (p.coins > b) emit(g, 'coin', { side: p.side, kind: 'coins', n: p.coins - b }); }

// ---------- draw / turns ----------
export function draw(g, side, silent) {
  const p = g.players[side];
  if (!p.deck.length) { p.fatigue++; note(g, `${p.name} is out of cards! Fatigue deals ${p.fatigue} damage.`); emit(g, 'fatigue', { side, dmg: p.fatigue }); dealDamage(g, R(side), p.fatigue, null, {}); return null; }
  const card = p.deck.pop();
  if (p.hand.length >= MAX_HAND) { note(g, `${p.name}'s hand is full — ${g.cards[card.id].name} burned.`); emit(g, 'burn', { side, id: card.id }); return null; } // burned cards are shown to both players
  p.hand.push(card);
  if (!silent) emit(g, 'draw', side === 0 ? { side, id: card.id, uid: card.uid } : { side }); // the enemy's card stays hidden
  return card;
}

export function startTurn(g, side) {
  if (g.over) return;
  g.active = side; g.turn++;
  const p = g.players[side];
  p.maxMana = Math.min(10, p.maxMana + 1); p.mana = p.maxMana; p.powerUsed = false; p.played = 0; p.spellDiscount = 0; p.heroAttacked = false; p.riskyRefines = 0;
  p.heroAttacks = p.weapon ? 1 : 0; // a Frozen hero / minion still cannot attack: canHeroAttack / minionCanAttack check it
  returnerTurnStart(g, side);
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
  thawSide(g, g.active);
  g.players[g.active].spellDiscount = 0;
  if (isReturner(g, g.active)) g.players[g.active].minionDiedSinceLastTurn = false; // window: opponent's turn + this turn
  startTurn(g, foe(g.active));
}

// ---------- damage / heal ----------
function heroElem(g, side) { return g.heroes[g.players[side].heroId].elem || null; }
export function dealDamage(g, ref, amt, srcSide, opts = {}) {
  if (amt <= 0) return 0;
  let weak = false;
  const ae = opts.elem || null;
  if (ae && ELEM_META[ae]) {
    let te = null;
    if (ref.kind === 'hero') te = heroElem(g, ref.side); else { const f = findMinion(g, ref.uid); if (f) te = elementOf(g.cards[f.m.id]); }
    if (te && ELEM_META[ae].beats === te) { amt = Math.max(amt + 1, Math.ceil(amt * 1.5)); weak = true; }
  }
  let dealt = 0, targetSide; // events carry Health / Armor before (hp0, armor0) and after the hit, so the UI can show each hit land
  if (ref.kind === 'hero') {
    targetSide = ref.side; const p = g.players[ref.side], hp0 = p.hp, armor0 = p.armor; let rem = amt;
    if (p.armor > 0) { const a = Math.min(p.armor, rem); p.armor -= a; rem -= a; }
    p.hp -= rem; dealt = amt;
    emit(g, 'dmg', { ref, amt, weak, hp0, armor0, hp: p.hp, armor: p.armor });
  } else {
    const f = findMinion(g, ref.uid); if (!f) return 0;
    targetSide = f.side; const m = f.m;
    if (m.shield) { m.shield = false; emit(g, 'pop', { uid: m.uid }); return 0; }
    const hp0 = m.hp; m.hp -= amt;
    const hp = m.hp;
    if (opts.poison && m.hp > 0) { m.hp = 0; emit(g, 'poison', { ref: { kind: 'minion', uid: m.uid, side: m.side } }); }
    if (opts.freeze && m.hp > 0) setFrozen(g, m);
    dealt = amt; emit(g, 'dmg', { ref, amt, weak, hp0, hp });
  }
  if (dealt > 0 && opts.lifesteal && srcSide !== null && srcSide !== undefined) heal(g, R(srcSide), dealt, srcSide);
  if (dealt > 0 && srcSide !== null && srcSide !== undefined && targetSide !== srcSide) trackQuest(g, srcSide, 'damage_dealt', dealt);
  return dealt;
}
export function heal(g, ref, amt, srcSide = null) {
  let ent, ts;
  if (ref.kind === 'hero') { ent = g.players[ref.side]; ts = ref.side; } else { const f = findMinion(g, ref.uid); if (!f) return 0; ent = f.m; ts = f.side; }
  const gain = Math.max(0, Math.min(amt, ent.maxHp - ent.hp));
  const hp0 = ent.hp; ent.hp += gain; emit(g, 'heal', { ref, amt: gain, hp0, hp: ent.hp });
  if (srcSide !== null && ts === srcSide) trackQuest(g, srcSide, 'heal_or_buff', 1);
  return gain;
}
export function silenceMinion(g, ref) {
  const f = findMinion(g, ref.uid); if (!f) return;
  const m = f.m, d = g.cards[m.id];
  emit(g, 'silence', { ref: { kind: 'minion', uid: m.uid, side: m.side } });
  m.atkDebuff = 0; m.atkDebuffUntil = null; m.tempWindfury = false;
  if (m.windfury) m.attacks = Math.max(0, m.attacks - 1); // the extra attack goes with Windfury
  Object.assign(m, { charge: false, taunt: false, shield: false, poison: false, stealth: false, rush: false, lifesteal: false, cleave: false, counter: 0, windfury: false, spellDmg: 0, spellGrow: false, spellShuriken: false, freezeAttacker: false, frozen: false, dr: null, silenced: true });
  m.atk = d.atk; m.maxHp = d.hp; m.hp = Math.min(m.hp, m.maxHp);
}

// ---------- quests ----------
export function trackQuest(g, side, ev, amount = 1) {
  if (g.over) return;
  const p = g.players[side];
  if (g.heroes[p.heroId].faction !== 'ro' || !p.quest) return;
  const q = g.quests[p.quest.id];
  if (q && q.track.includes(ev)) p.quest.progress = Math.min(q.goal, p.quest.progress + amount);
}
function resolveQuests(g) {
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
function giveJobCard(g, side, q, branchIdx) {
  const p = g.players[side], branch = branchIdx >= 0 ? q.branches[branchIdx] : null;
  const to = branch ? branch.evolveTo : q.evolveTo, id = jobCardId(to);
  const qid = Object.keys(g.quests).find((k) => g.quests[k] === q) || null;
  if (!g.cards[id] || p.hand.length >= MAX_HAND) { finishJobChange(g, side, q, branch); return; } // full hand: change job right away so it is never lost
  p.hand.push({ uid: g.uid++, id, job: { q: qid, branch: branchIdx }, ...(p.goldenHero ? { golden: true } : {}) }); // Golden Hero -> golden Hero (job) card
  note(g, `QUEST COMPLETE! ${p.name} receives the ${g.heroes[to].name} Job Card.`);
  emit(g, 'questdone', { side, id });
}
function finishJobChange(g, side, q, branch) {
  const p = g.players[side], old = p.name;
  p.heroId = branch ? branch.evolveTo : q.evolveTo; p.powerUsed = false;
  const nh = g.heroes[p.heroId]; p.name = nh.name;
  note(g, `JOB CHANGE! ${old} evolved to ${nh.name}! Hero Power upgraded to ${nh.power.name}.`);
  emit(g, 'jobchange', { side, to: p.heroId });
  if (branch && branch.sigs && branch.sigs.length) {
    for (const cid of branch.sigs) if (g.cards[cid] && p.hand.length < MAX_HAND) p.hand.push(mk(g, cid));
  } else if (q.reward) {
    const r = q.reward;
    if (r.kind === 'addCard') { if (p.hand.length < MAX_HAND) p.hand.push(mk(g, r.card)); }
    else if (r.kind === 'heal' && r.selfHero) runEffect(g, { kind: 'heal', amount: r.amount }, side, R(side), null, false, false);
    else runEffect(g, r, side, null, null, false, false);
  }
}

// ---------- effects ----------
function addMods(g, e, side, p) {
  if (e.armor) p.armor += e.armor;
  if (e.zeny) gainZeny(g, p, e.zeny);
  if (e.coins) gainCoins(g, p, e.coins);
  if (e.healSelf) heal(g, R(side), e.healSelf, side);
  if (e.addCard && p.hand.length < MAX_HAND) p.hand.push(mk(g, e.addCard));
  if (e.addRandomSpell && p.hand.length < MAX_HAND && g.otherSpells.length) p.hand.push(mk(g, pick(g, g.otherSpells)));
  if (e.draw) for (let i = 0; i < e.draw; i++) draw(g, side);
  if (e.summonToken) enterBoard(g, side, makeMinion(g, e.summonToken, side));
}
// every minion that enters the board goes through here, so the UI always gets its 'summon' event
function enterBoard(g, side, m, at) {
  const p = g.players[side]; if (p.board.length >= MAX_BOARD) return null;
  p.board.splice(at == null ? p.board.length : Math.min(at, p.board.length), 0, m);
  emit(g, 'summon', { uid: m.uid, side, id: m.id });
  return m;
}
function summonN(g, side, token, n, at) {
  const p = g.players[side];
  for (let i = 0; i < n; i++) {
    if (p.board.length >= MAX_BOARD) { note(g, 'The board is full.'); break; }
    enterBoard(g, side, makeMinion(g, token, side), at);
  }
}
function discoverPool(g, side, poolType) {
  if (poolType === 'kafra') {
    const key = g.players[side].baseHeroId;
    return (g.kafra[key] || g.kafra.swordsman || []).filter((id) => g.cards[id]);
  }
  const out = [];
  for (const [id, c] of Object.entries(g.cards)) {
    if (c.token || c.type === 'quest' || c.isSecret) continue;
    if (poolType === 'minion' && c.type !== 'minion') continue;
    if (poolType === 'spell' && (c.type !== 'spell' || (c.effect && c.effect.kind === 'discover'))) continue;
    if (poolType !== 'minion' && poolType !== 'spell' && c.type !== 'minion' && c.type !== 'spell') continue;
    out.push(id);
  }
  return out;
}

export function runEffect(g, e, side, target, source, isCombo, isSpell, at, elemHint) {
  if (!e || g.over) return;
  const p = g.players[side], o = g.players[foe(side)];
  const sd = (isSpell || e.isSpell) ? spellBonus(g, side) : 0;
  const elem = e.elem || elemHint || null;
  const hit = (ref, amt, op = {}) => dealDamage(g, ref, amt, side, { elem, ...op });
  const enemyMin = () => liveMinions(g, foe(side));
  switch (e.kind) {
    case 'buffTribe': {
      let n = 0;
      for (const m of p.board) {
        if (m.isLocation || m.hp <= 0 || (source && m.uid === source.uid)) continue;
        const tr = tribeOf(g.cards[m.id]);
        if (tr && e.tribes.includes(tr)) { m.atk += e.atk || 0; m.hp += e.hp || 0; m.maxHp += e.hp || 0; n++; }
      }
      if (n) { trackQuest(g, side, 'heal_or_buff'); trackQuest(g, side, 'attack_or_buff'); }
      break;
    }
    case 'holdTribe': {
      if (!target) break;
      const holding = p.hand.some((c) => tribeOf(g.cards[c.id]) === e.tribe);
      if (holding) hit(target, e.amount, { freeze: !!e.freeze, elem: 'water' });
      else { const f = target.kind === 'minion' ? findMinion(g, target.uid) : null; if (f) setFrozen(g, f.m); }
      break;
    }
    case 'discover': {
      const pool = shuffle(g, discoverPool(g, side, e.pool || 'minion').slice());
      const choices = pool.slice(0, 3);
      if (!choices.length) break;
      if (isHuman(g, side)) askPlayer(g, { type: 'discover', side, choices, title: e.title || 'Discover' });
      else if (p.hand.length < MAX_HAND) p.hand.push(mk(g, pick(g, choices)));
      break;
    }
    case 'bragi': {
      p.spellDiscount += e.amount || 2; if (!e.noRefresh) p.powerUsed = false;
      if (e.draw) for (let i = 0; i < (e.draw === true ? 1 : e.draw); i++) draw(g, side);
      break;
    }
    case 'divestWeapon': {
      const had = !!o.weapon;
      if (had) {
        const stolen = { ...o.weapon }; o.weapon = null; o.heroAttacks = 0;
        if (e.steal) { p.weapon = stolen; p.heroAttacks = p.heroAttacked ? 0 : 1; }
      }
      if (!had || e.alwaysDmg) {
        const mins = e.silenceFallback ? enemyMin().map(MR) : []; // "... and Silence a random enemy minion": prefers a minion
        const t = pick(g, mins.length ? mins : enemyCands(g, side));
        hit(t, (e.fallbackDmg || 3) + sd);
        if (!had && e.silenceFallback && t.kind === 'minion') silenceMinion(g, t);
      }
      if (e.draw) draw(g, side);
      if (e.zeny) gainZeny(g, p, e.zeny);
      if (e.coins) gainCoins(g, p, e.coins);
      break;
    }
    case 'asuraStrike': {
      if (!target) return;
      const spend = Math.min(e.maxSpend || 6, p.mana); p.mana -= spend;
      hit(target, (e.base || 4) + spend + sd, { elem: 'fire' });
      break;
    }
    case 'landProtector': {
      o.board = o.board.filter((m) => !m.isLocation);
      p.board.forEach((m) => { if (!m.isLocation && m.hp > 0) m.shield = true; });
      if (e.armor) p.armor += e.armor;
      if (e.draw) draw(g, side);
      break;
    }
    case 'acidDemo': {
      if (!target) return;
      let bonus = 0;
      if (target.kind === 'minion') { const f = findMinion(g, target.uid); if (f) bonus = Math.min(5, Math.floor((f.m.maxHp || f.m.hp) / 2)); }
      else bonus = Math.min(5, Math.floor(((g.players[target.side].armor || 0) + 4) / 2));
      hit(target, (e.base || 3) + bonus + sd, { elem: 'shadow' });
      if (e.zeny) gainZeny(g, p, e.zeny);
      break;
    }
    case 'shatterArmor': { // no target: strip the enemy Hero's Armor, then hit the enemy Hero
      o.armor = 0;
      hit(R(foe(side)), (e.amount || 3) + sd, { elem: 'shadow' });
      break;
    }
    case 'quagmire': {
      enemyMin().forEach((m) => { setFrozen(g, m); m.atk = lowerAtk(m.atk, e.atkDebuff || 1); });
      if (e.draw) draw(g, side);
      break;
    }
    case 'tetraVortex': { for (let k = 0; k < (e.hits || 4) + sd; k++) { if (o.hp <= 0) break; sweepDeaths(g); const t = pick(g, enemyCands(g, side)); if (t) hit(t, e.amount || 2); } sweepDeaths(g); const f = pick(g, enemyCands(g, side)); if (f) freezeRef(g, f); break; }
    case 'unlimit': {
      p.board.forEach((m) => { if (!m.isLocation && m.hp > 0) { m.atk += e.atk || 2; m.hp += e.hp || 1; m.maxHp += e.hp || 1; } });
      for (let k = 0; k < (e.hits || 3); k++) { if (o.hp <= 0) break; sweepDeaths(g); const t = pick(g, enemyCands(g, side)); if (t) hit(t, (e.hitAmt || 1) + sd); }
      break;
    }
    case 'assumptio': {
      p.board.forEach((m) => { if (!m.isLocation && m.hp > 0) { m.atk += e.atk || 1; m.hp += e.hp || 2; m.maxHp += e.hp || 2; m.shield = true; } });
      if (e.healHero) heal(g, R(side), e.healHero, side);
      if (e.armor) p.armor += e.armor;
      break;
    }
    case 'noviceMiracle': {
      if (e.healHero) heal(g, R(side), e.healHero, side);
      if (e.armor) p.armor += e.armor;
      runEffect(g, { kind: 'castRandomSpell', times: 1 }, side, null, source, false, true);
      break;
    }
    case 'kaupe': {
      if (e.healHero) heal(g, R(side), e.healHero, side);
      if (e.armor) p.armor += e.armor;
      const t = pick(g, liveMinions(g, side).filter((m) => !m.shield)); if (t) t.shield = true;
      break;
    }
    case 'cicadaShed': { if (e.armor) p.armor += e.armor; enterBoard(g, side, makeMinion(g, 'tok_cicada_clone', side)); if (e.draw) draw(g, side); break; }
    case 'damage': {
      if (!target) return;
      let amt = e.amount + sd; if (isCombo && e.comboBonus) amt += e.comboBonus;
      if (e.giantBonus && isBig(g, target)) amt += e.giantBonus;
      hit(target, amt);
      if (e.freeze) freezeRef(g, target);
      if (e.silence && target.kind === 'minion') silenceMinion(g, target);
      addMods(g, e, side, p);
      break;
    }
    case 'damageAndHeal': {
      if (!target) return;
      hit(target, e.amount + sd);
      heal(g, R(side), e.heal || e.healHero || e.amount, side);
      break;
    }
    case 'damageAndSummon': {
      if (target) hit(target, e.amount + sd);
      if (e.token) enterBoard(g, side, makeMinion(g, e.token, side));
      break;
    }
    case 'damageAndMulti': {
      if (target) hit(target, e.amount + sd);
      for (let h = 0; h < e.hits; h++) { if (g.over || o.hp <= 0) break; sweepDeaths(g); const t = pick(g, enemyCands(g, side)); if (t) hit(t, (e.hitAmt || e.amount) + sd); }
      break;
    }
    case 'randomMulti': {
      const hits = e.hits + (sd > 0 && e.hits > 0 ? sd : 0);
      for (let h = 0; h < hits; h++) { if (g.over || o.hp <= 0) break; const t = pick(g, enemyCands(g, side)); if (t) hit(t, e.amount); }
      if (e.coins) gainCoins(g, p, e.coins);
      break;
    }
    case 'heal': {
      const tg = e.selfHero ? R(side) : target; if (!tg) return;
      heal(g, tg, e.amount, side);
      if (e.armor) p.armor += e.armor;
      if (e.draw) for (let i = 0; i < e.draw; i++) draw(g, side);
      break;
    }
    case 'gainArmor': {
      p.armor += e.amount;
      if (e.armor) p.armor += e.armor;
      if (e.aoe) enemyMin().forEach((m) => hit(MR(m), e.aoe));
      if (e.draw) for (let i = 0; i < e.draw; i++) draw(g, side);
      break;
    }
    case 'silence': { if (!target || target.kind !== 'minion') return; silenceMinion(g, target); if (e.draw) for (let i = 0; i < e.draw; i++) draw(g, side); break; }
    case 'castRandomSpell': {
      const safe = g.otherSpells.filter((id) => {
        const d = g.cards[id]; if (!d || d.isSecret || !d.effect) return false;
        if (d.effect.kind === 'resurrect' && (!p.graveyard.length || p.board.length >= MAX_BOARD)) return false;
        if (d.effect.kind === 'copyFriendly' && p.board.length >= MAX_BOARD) return false;
        return true;
      });
      for (let i = 0; i < (e.times || 1) && safe.length; i++) {
        if (g.over) break;
        const d = g.cards[pick(g, safe)]; let tg = null;
        if (d.target) {
          const vt = validTargets(g, side, d.target); if (!vt.length) continue;
          const eo = vt.filter((r) => r.side === foe(side));
          tg = pick(g, d.effect.kind === 'damage' && eo.length ? eo : vt);
        }
        runEffect(g, d.effect, side, tg, source, false, true);
      }
      break;
    }
    case 'noviceLuck': {
      if (p.board.length < MAX_BOARD && g.rng() < 0.55) summonN(g, side, 'tok_poring', 1);
      else runEffect(g, { kind: 'addRandomClassSpell', n: 1 }, side, null, source);
      break;
    }
    case 'addRandomClassSpell': { for (let i = 0; i < (e.n || 1); i++) { if (p.hand.length >= MAX_HAND) break; const id = pick(g, g.otherSpells); if (id) p.hand.push(mk(g, id)); } break; }
    case 'addCard': { if (p.hand.length < MAX_HAND) p.hand.push(mk(g, e.card)); break; }
    case 'comboSelfBuff': { if (isCombo && source) { const f = findMinion(g, source.uid); if (f) { f.m.atk += e.atk; f.m.hp += e.hp; f.m.maxHp += e.hp; } } break; }
    case 'buff': {
      if (!target) return;
      const f = findMinion(g, target.uid); if (!f) return;
      const a = (e.atk || 0) + (isCombo && e.comboAtk ? e.comboAtk : 0), h = (e.hp || 0) + (isCombo && e.comboHp ? e.comboHp : 0), m = f.m;
      m.atk += a; m.hp += h; m.maxHp += h;
      if (e.grantTaunt) m.taunt = true; if (e.grantShield) m.shield = true; if (e.grantCounter) m.counter = (m.counter || 0) + e.grantCounter;
      if (e.grantPoison) m.poison = true; if (e.grantSpellDmg) m.spellDmg = (m.spellDmg || 0) + e.grantSpellDmg; if (e.grantStealth) m.stealth = true;
      if ((e.grantWindfury && isCombo) || e.grantWindfuryAlways) grantWindfury(m);
      if (e.armor) p.armor += e.armor;
      if (e.buffWeapon && p.weapon) { p.weapon.atk += e.buffWeapon; p.weapon.durability += e.buffWeapon; p.weapon.maxDurability = (p.weapon.maxDurability || p.weapon.durability) + e.buffWeapon; }
      if (e.zeny) gainZeny(g, p, e.zeny); if (e.coins) gainCoins(g, p, e.coins);
      if (f.side === side) { trackQuest(g, side, 'heal_or_buff'); trackQuest(g, side, 'attack_or_buff'); }
      if (e.draw) for (let i = 0; i < e.draw; i++) draw(g, side);
      break;
    }
    case 'buffAll': {
      let n = 0;
      p.board.forEach((m) => { if (m.isLocation || m.hp <= 0) return; m.atk += e.atk || 0; m.hp += e.hp || 0; m.maxHp += e.hp || 0; n++; });
      if (n) { trackQuest(g, side, 'heal_or_buff'); trackQuest(g, side, 'attack_or_buff'); }
      if (e.draw) for (let i = 0; i < e.draw; i++) draw(g, side);
      break;
    }
    case 'draw': {
      for (let i = 0; i < (e.n || 1); i++) draw(g, side);
      if (e.armor) p.armor += e.armor;
      if (e.healHero) heal(g, R(side), e.healHero, side);
      break;
    }
    case 'summon': {
      if (e.healHero) heal(g, R(side), e.healHero, side);
      if (e.armor) p.armor += e.armor;
      summonN(g, side, e.token, e.n || 1, at);
      if (e.aoe) enemyMin().forEach((m) => hit(MR(m), e.aoe));
      if (e.draw) for (let i = 0; i < e.draw; i++) draw(g, side);
      break;
    }
    case 'aoe': {
      const amt = e.amount + sd + (isCombo && e.comboBonus ? e.comboBonus : 0);
      const tg = enemyMin();
      if (e.silenceAll) tg.forEach((m) => silenceMinion(g, MR(m)));
      tg.forEach((m) => hit(MR(m), amt));
      if (e.freeze) tg.forEach((m) => freezeRef(g, MR(m)));
      if (e.healHero) heal(g, R(side), e.healHero, side);
      if (e.armor) p.armor += e.armor;
      if (e.zeny) gainZeny(g, p, e.zeny); if (e.coins) gainCoins(g, p, e.coins);
      if (e.summonToken) enterBoard(g, side, makeMinion(g, e.summonToken, side));
      if (e.addCard && p.hand.length < MAX_HAND) p.hand.push(mk(g, e.addCard));
      if (e.draw) for (let i = 0; i < e.draw; i++) draw(g, side);
      break;
    }
    case 'aoeAll': { const amt = e.amount + sd; [...enemyMin().map(MR), R(foe(side))].forEach((r) => hit(r, amt)); break; }
    case 'randomEnemyDamage': { const t = pick(g, enemyCands(g, side)); if (t) hit(t, e.amount); break; }
    case 'freezeAttackerAndArmor': {
      p.armor += e.armor || 3;
      if (target) freezeRef(g, target);
      break;
    }
    case 'resurrect': {
      if (!p.graveyard.length) break;
      for (let i = 0; i < e.n; i++) { if (p.board.length >= MAX_BOARD) break; enterBoard(g, side, makeMinion(g, pick(g, p.graveyard), side)); }
      break;
    }
    case 'steal': {
      for (let i = 0; i < e.n; i++) { if (!o.deck.length || p.hand.length >= MAX_HAND) break; p.hand.push(mk(g, pick(g, o.deck).id)); }
      break;
    }
    case 'copyFriendly': {
      if (!target || target.kind !== 'minion' || p.board.length >= MAX_BOARD) return;
      const f = findMinion(g, target.uid); if (!f) return;
      for (let i = 0; i < (e.n || 1) && p.board.length < MAX_BOARD; i++) enterBoard(g, side, { ...f.m, uid: g.uid++, side, sick: true, attacks: f.m.windfury ? 2 : 1, attackedTurn: 0 });
      break;
    }
    case 'freezeEnemy': {
      if (e.all) { enemyMin().forEach((m) => { if (e.amount) hit(MR(m), e.amount + sd, { freeze: true, elem: 'water' }); setFrozen(g, m); }); break; }
      const t = pick(g, enemyMin().filter((m) => !m.frozen)); if (t) setFrozen(g, t); break;
    }
    case 'gainZeny': { gainZeny(g, p, e.n); if (e.draw) for (let i = 0; i < e.draw; i++) draw(g, side); break; }
    case 'gainManaAndZeny': { p.mana = Math.min(10, p.mana + e.n); gainZeny(g, p, (e.zeny || 0)); break; }
    case 'spendZenyDmg': { if (!target) return; const sp = Math.min(p.zeny, e.maxSpend); p.zeny -= sp; hit(target, e.base + sp * e.perZeny + sd); break; }
    case 'spendZenyBuff': {
      if (!target) return; const f = findMinion(g, target.uid); if (!f) return;
      let a = e.baseAtk, h = e.baseHp; if (p.zeny >= e.costZeny) { p.zeny -= e.costZeny; a += e.bonusAtk; h += e.bonusHp; }
      f.m.atk += a; f.m.hp += h; f.m.maxHp += h;
      if (f.side === side) { trackQuest(g, side, 'heal_or_buff'); trackQuest(g, side, 'attack_or_buff'); }
      break;
    }
    case 'spendZenyAoE': { let amt = e.base; if (p.zeny >= e.costZeny) { p.zeny -= e.costZeny; amt += e.bonus; } enemyMin().forEach((m) => hit(MR(m), amt + sd)); break; }
    case 'gainCoins': { gainCoins(g, p, e.n); if (e.draw) for (let i = 0; i < e.draw; i++) draw(g, side); break; }
    case 'spendCoinsMulti': {
      const sp = p.coins; p.coins = 0; const hits = e.minHits + sp * (e.perCoin || 1) + sd;
      for (let h = 0; h < hits; h++) { if (g.over || o.hp <= 0) break; const t = pick(g, enemyCands(g, side)); if (t) hit(t, e.dmg); }
      break;
    }
    case 'spendCoinsAoE': { const sp = Math.min(p.coins, e.maxSpend); p.coins -= sp; const amt = e.base + sp * e.perCoin + sd; enemyMin().forEach((m) => hit(MR(m), amt)); break; }
    case 'spendCoinsDmg': { if (!target) return; let amt = e.base + sd; if (p.coins >= e.costCoins) { p.coins -= e.costCoins; amt += e.bonus; } hit(target, amt); break; }
    case 'locProntera': {
      if (!target) break;
      if (target.kind === 'hero') heal(g, target, 3, side);
      else { const f = findMinion(g, target.uid); if (f) { f.m.atk += 1; f.m.maxHp += 1; f.m.hp += 1; heal(g, target, 3, side); } }
      break;
    }
    case 'locPayon': {
      enterBoard(g, side, makeMinion(g, 'tok_falcon_charge', side));
      p.board.forEach((m) => { if (!m.isLocation && m.hp > 0) m.atk += 1; });
      break;
    }
    case 'locJuperos': {
      gainZeny(g, p, 2); gainCoins(g, p, 2);
      const t = pick(g, enemyCands(g, side)); if (t) hit(t, 2, { elem: 'fire' });
      break;
    }
    case 'rz': runReturner(g, e, side, target, source, isSpell, elem, sd); break;
    case 'rzRemember': { const P = g.players[side]; predict(g, side, 2, { kind: 'remember', drawInstead: !!P.minionDiedSinceLastTurn }); break; }
    default: UNSUPPORTED.add(e.kind); note(g, `(effect "${e.kind}" not ported)`);
  }
}
// Attack reductions stop at 1, but never raise a 0-Attack minion
const lowerAtk = (atk, n) => Math.min(atk, Math.max(1, atk - n));
function isBig(g, ref) {
  if (ref.kind === 'hero') return false;
  const f = findMinion(g, ref.uid); return !!(f && (f.m.hp >= 6 || f.m.atk >= 5));
}

// ---------- death / game over ----------
// Hearthstone death step: everything that died is removed first (active player's side first, then board order), so a
// Deathrattle sees the real free space; then the Deathrattles run in that order. Repeats until nobody is dead.
// Used on its own in the middle of an effect; resolveDeaths (end of an action) also checks Phase 2 and the winner.
function sweepDeaths(g) {
  for (let guard = 60; guard > 0; guard--) {
    const dead = [];
    for (const s of [g.active, foe(g.active)]) {
      const p = g.players[s], gone = p.board.filter((m) => m.hp <= 0); if (!gone.length) continue;
      p.board = p.board.filter((m) => m.hp > 0); gone.forEach((m) => dead.push({ m, s }));
    }
    if (!dead.length) return;
    for (const { m, s } of dead) emit(g, 'die', { uid: m.uid, side: s });
    for (const { m, s } of dead) if (!m.isLocation) { g.players[s].graveyard.push(m.id); recordFriendlyDeath(g, s, m); }
    for (const { m, s } of dead) if (m.dr && !m.isLocation) runDeathrattle(g, m, s);
  }
}
function runDeathrattle(g, m, s) {
  const d = m.dr, prevGold = g.goldCtx; g.goldCtx = !!m.golden;
  emit(g, 'deathrattle', { uid: m.uid, side: s, id: m.id });
  try {
    if (d.kind === 'summon') summonN(g, s, d.token, d.n || 1);
    else if (d.kind === 'randomEnemyDamage') { const t = pick(g, enemyCands(g, s)); if (t) dealDamage(g, t, d.amount, s, {}); }
    else if (d.kind === 'aoeAll') [...liveMinions(g, foe(s)).map(MR), R(foe(s))].forEach((r) => dealDamage(g, r, d.amount, s, {}));
    else runEffect(g, d, s, null, m, false, false);
  } finally { g.goldCtx = prevGold; }
}
// End of an action: deaths, the boss's Phase 2 (its own damage can kill, so deaths run again), then who won.
// The winner is decided only here: both heroes at 0 or less in the same resolution is a draw.
export function resolveDeaths(g) {
  if (g.over) return;
  sweepDeaths(g);
  if (checkBossPhase2(g)) sweepDeaths(g);
  checkOver(g);
}
function checkOver(g) {
  if (g.over) return;
  const d0 = g.players[0].hp <= 0, d1 = g.players[1].hp <= 0;
  if (d0 || d1) { g.over = true; g.winner = d0 && d1 ? -1 : d0 ? 1 : 0; emit(g, 'over', { winner: g.winner }); }
}
function checkBossPhase2(g) { // true when Phase 2 just started
  if (g.over) return false;
  const p = g.players[1], e = g.players[0], h = g.heroes[p.heroId];
  if (!h.boss || p.enraged || p.hp <= 0 || e.hp <= 0 || p.hp > Math.floor(p.maxHp * GAME_RULES.PHASE2_HP_THRESHOLD)) return false;
  p.enraged = true;
  note(g, `⚠ ${h.p2Name || 'PHASE 2'} — ${h.name} POWER UP! ${h.p2Desc || ''}`);
  emit(g, 'phase2', {});
  const fx = h.p2Effect || {};
  if (fx.stripWeapon && e.weapon) { e.weapon = null; e.heroAttacks = 0; emit(g, 'weaponbreak', { side: e.side }); }
  if (fx.destroyLocations) e.board = e.board.filter((m) => !m.isLocation);
  if (fx.heal) heal(g, R(1), fx.heal, 1);
  if (fx.armor) p.armor += fx.armor;
  if (fx.buffAllies) { const [a, b] = fx.buffAllies; p.board.filter((m) => m.hp > 0 && !m.isLocation).forEach((m) => { m.atk += a; m.hp += b; m.maxHp += b; }); }
  if (fx.silenceEnemies) liveMinions(g, 0).forEach((m) => silenceMinion(g, MR(m)));
  if (fx.freezeEnemies) liveMinions(g, 0).forEach((m) => { setFrozen(g, m); m.atk = lowerAtk(m.atk, 1); });
  if (fx.aoe) liveMinions(g, 0).forEach((m) => dealDamage(g, MR(m), fx.aoe, 1, { elem: fx.elem || 'shadow' }));
  if (fx.heroDmg) dealDamage(g, R(0), fx.heroDmg, 1, { elem: fx.elem || 'shadow' });
  if (fx.summonToken) enterBoard(g, 1, makeMinion(g, fx.summonToken, 1));
  return true;
}

// ---------- queries ----------
export function effectiveCost(g, side, card) {
  const c = g.cards[card.id]; const p = g.players[side];
  const mod = (card.costMod || 0) + (card.tmpCostMod && card.tmpCostTurn === g.turn ? card.tmpCostMod : 0);
  return Math.max(0, c.cost - (c.type === 'spell' ? p.spellDiscount : 0) + mod);
}
const tauntOf = (g, side) => g.players[side].board.filter((m) => !m.isLocation && m.hp > 0 && m.taunt && !m.stealth);
export function targetSpec(c, g, side) {
  // Memory (X) cards may change (or drop) their target once the upgrade is active: `memTarget` (null = no target)
  if (g && side != null && 'memTarget' in c && memoryActive(g, side, c)) return c.memTarget || null;
  return c.type === 'spell' ? c.target || null : (c.battlecry && c.battlecry.target) || null;
}
export function validTargets(g, side, spec) {
  const o = foe(side), res = [];
  const live = (s, hideStealth) => liveMinions(g, s).filter((m) => !(hideStealth && m.stealth)).map(MR);
  switch (spec) {
    case 'any': res.push(...live(side), ...live(o, true), R(side), R(o)); break;
    case 'friendlyMinion': res.push(...live(side)); break;
    case 'enemyMinion': res.push(...live(o, true)); break;
    case 'damagedEnemyMinion': res.push(...liveMinions(g, o).filter((m) => !m.stealth && m.hp < m.maxHp).map(MR)); break;
    case 'enemy': res.push(...live(o, true), R(o)); break;
    case 'friendly': res.push(...live(side), R(side)); break;
    case 'minion': res.push(...live(side), ...live(o, true)); break;
    case 'hero': res.push(R(side), R(o)); break;
    default: break;
  }
  return res;
}
export function attackTargets(g, side) {
  const o = foe(side), t = tauntOf(g, o);
  if (t.length) return t.map(MR);
  return [...liveMinions(g, o).filter((m) => !m.stealth).map(MR), R(o)];
}
export function canPlay(g, side, idx) {
  const p = g.players[side], inst = p.hand[idx];
  if (!inst || g.over || g.active !== side || g.pending) return false;
  const c = g.cards[inst.id];
  if (p.mana < effectiveCost(g, side, inst)) return false;
  if (c.type === 'quest' && (p.quest || g.heroes[p.heroId].faction !== 'ro')) return false;
  if ((c.type === 'minion' || c.type === 'location') && p.board.length >= MAX_BOARD) return false;
  if (c.isSecret && (p.secrets.length >= 5 || p.secrets.some((s) => s.id === inst.id))) return false;
  const spec = targetSpec(c, g, side);
  if (spec && c.type === 'spell' && !c.targetOptional && !validTargets(g, side, spec).length) return false;
  return true;
}
export function needsTarget(g, side, idx) {
  const c = g.cards[g.players[side].hand[idx].id]; const spec = targetSpec(c, g, side);
  return spec && validTargets(g, side, spec).length ? spec : null;
}

// ---------- secrets ----------
function triggerSecrets(g, defSide, kind, ctx = {}) {
  if (g.over) return;
  const D = g.players[defSide];
  const matching = D.secrets.filter((s) => { const d = g.cards[s.id]; if (!d || !d.secret) return false; const tr = d.secret.trigger; return tr === kind || (kind === 'hero_attacked' && tr === 'enemy_attack'); });
  for (const sec of matching) {
    if (g.over) break;
    const i = D.secrets.findIndex((x) => x.uid === sec.uid); if (i < 0) continue;
    if (ctx.target && ctx.target.kind === 'minion') { const f = findMinion(g, ctx.target.uid); if (!f || f.m.hp <= 0) continue; }
    D.secrets.splice(i, 1);
    const d = g.cards[sec.id];
    note(g, `TRAP ACTIVATED! ${D.name}'s ${d.name} springs!`);
    emit(g, 'secret', { side: defSide, id: sec.id });
    { const prevGold = g.goldCtx; g.goldCtx = !!sec.golden; try { runEffect(g, d.secret.effect, defSide, ctx.target || null, null, false, true); } finally { g.goldCtx = prevGold; } }
    resolveDeaths(g);
  }
}

// ---------- actions ----------
export function playCard(g, side, idx, target, pos) {
  const inst = g.players[side].hand[idx], prev = g.goldCtx;
  g.goldCtx = !!(inst && inst.golden);
  try { return playCardInner(g, side, idx, target, pos); } finally { g.goldCtx = prev; }
}
function playCardInner(g, side, idx, target, pos) {
  if (!canPlay(g, side, idx)) return false;
  const p = g.players[side], inst = p.hand[idx], c = g.cards[inst.id];
  const spec = targetSpec(c, g, side); let useTarget = null;
  if (spec) { const vt = validTargets(g, side, spec); if (vt.length) { if (!target || !vt.some((r) => sameRef(r, target))) return false; useTarget = target; } }
  const combo = p.played > 0;
  const memUp = memoryActive(g, side, c); // decided before paying, so the badge in hand always matches what happens
  p.mana -= effectiveCost(g, side, inst); p.hand.splice(idx, 1); p.played++;
  note(g, c.isSecret && side === 1 ? `${p.name} arms a Secret Trap!` : `${p.name} plays ${c.name}${useTarget ? ' (targeted)' : ''}${combo && c.combo ? ' (COMBO!)' : ''}.`);
  // an enemy Secret stays hidden in the event stream too (the UI shows 'Set a Secret (?)' until it triggers)
  emit(g, 'play', c.isSecret && side === 1 ? { side, id: null, hidden: true } : { side, id: inst.id, target: useTarget || null });
  if (memUp) spendMemory(g, side, c.memory);
  const prevUp = g.rzUp; g.rzUp = memUp;
  try { return playResolve(g, side, p, inst, c, useTarget, combo, pos); } finally { g.rzUp = prevUp; }
}
function playResolve(g, side, p, inst, c, useTarget, combo, pos) {
  if (c.type === 'quest') { p.quest = { id: c.questId, progress: 0 }; return true; }
  if (c.type === 'hero') {
    const j = inst.job || {}, q = (j.q && g.quests[j.q]) || Object.values(g.quests).find((x) => x.evolveTo === c.heroKey || (x.branches || []).some((b) => b.evolveTo === c.heroKey));
    const branch = q && q.branches && j.branch >= 0 ? q.branches[j.branch] : (q && (q.branches || []).find((b) => b.evolveTo === c.heroKey)) || null;
    trackQuest(g, side, 'play_card');
    if (q) finishJobChange(g, side, q, branch); else { p.heroId = c.heroKey; p.name = g.heroes[c.heroKey].name; p.powerUsed = false; emit(g, 'jobchange', { side, to: c.heroKey }); }
    resolveDeaths(g); resolveQuests(g);
    return true;
  }
  trackQuest(g, side, 'play_card');
  if (c.isSecret) { trackQuest(g, side, 'play_spell'); p.secrets.push({ uid: g.uid++, id: inst.id, golden: !!inst.golden }); onSpellCast(g, side); resolveDeaths(g); resolveQuests(g); return true; }
  if (c.type === 'weapon') {
    const lv = inst.refine || 0;
    const atk = c.atk + (combo && c.comboAtk ? c.comboAtk : 0) + (inst.bonusAtk || 0), dur = (c.durability || 2) + (inst.bonusDur || 0);
    p.weapon = { id: inst.id, name: (lv > 0 ? `+${lv} ` : '') + c.name, atk, durability: dur, maxDurability: dur, refine: lv, elem: c.elem || null, lifesteal: !!c.lifesteal, immuneAttack: !!c.immuneAttack };
    p.heroAttacks = p.heroAttacked ? 0 : 1;
    if (c.onEquip) runEffect(g, c.onEquip, side, null, null, combo, false);
  } else if (c.type === 'location') {
    p.board.splice(Math.min(pos ?? p.board.length, p.board.length), 0, makeMinion(g, inst.id, side));
  } else if (c.type === 'minion') {
    trackQuest(g, side, 'play_minion'); if (c.shield) trackQuest(g, side, 'play_shield');
    const m = makeMinion(g, inst.id, side);
    enterBoard(g, side, m, pos);
    if (c.battlecry) runEffect(g, c.battlecry, side, useTarget, MR(m), combo, false, undefined, c.elem);
    resolveDeaths(g);
    if (m.hp > 0 && !g.over) triggerSecrets(g, foe(side), 'enemy_play_minion', { target: MR(m) });
  } else {
    trackQuest(g, side, 'play_spell');
    runEffect(g, c.effect, side, useTarget, null, combo, true, undefined, c.elem);
    onSpellCast(g, side);
  }
  resolveDeaths(g); resolveQuests(g);
  return true;
}
function onSpellCast(g, side) {
  const p = g.players[side];
  for (const m of p.board) {
    if (m.hp <= 0) continue;
    if (m.spellGrow) { m.atk++; m.hp++; m.maxHp++; }
    if (m.spellShuriken) { const t = pick(g, [...g.players[foe(side)].board.filter((x) => x.hp > 0 && !x.isLocation).map(MR), R(foe(side))]); if (t) dealDamage(g, t, 2, side, {}); }
  }
}

export function powerUsable(g, side) {
  const p = g.players[side], pw = heroPower(g, side);
  return !g.over && !g.pending && g.active === side && !p.powerUsed && p.mana >= pw.cost;
}
export function usePower(g, side, target) {
  if (!powerUsable(g, side)) return false;
  const p = g.players[side], pw = heroPower(g, side);
  if (pw.target) { const vt = validTargets(g, side, pw.target); if (!target || !vt.some((r) => sameRef(r, target))) return false; }
  const combo = p.played > 0;
  p.mana -= pw.cost; p.powerUsed = true;
  note(g, `${p.name} uses ${pw.name}.`);
  emit(g, 'power', { side, target: pw.target ? target : null });
  // cosmetic: a Golden Hero's Hero Power summons golden tokens (makeMinion reads g.goldCtx)
  const prevGold = g.goldCtx; g.goldCtx = !!p.goldenHero;
  try { runEffect(g, pw.effect, side, pw.target ? target : null, R(side), combo, !!pw.effect.isSpell); } finally { g.goldCtx = prevGold; }
  resolveDeaths(g); resolveQuests(g);
  return true;
}

export function minionCanAttack(g, m) {
  if (!m || m.isLocation || m.hp <= 0 || m.frozen || m.attacks <= 0 || m.atk <= 0) return false;
  if (g.over || g.pending || g.active !== m.side) return false;
  if (!m.sick || m.charge) return true;
  if (m.rush) return attackTargets(g, m.side).some((t) => t.kind === 'minion');
  return false;
}
export function canHeroAttack(g, side) {
  const p = g.players[side];
  return !!(p.weapon && p.weapon.atk > 0 && p.weapon.durability > 0 && p.heroAttacks > 0 && p.hp > 0 && !p.frozen && g.active === side && !g.over && !g.pending);
}
export function minionTargets(g, m) {
  let t = attackTargets(g, m.side);
  if (m.sick && m.rush && !m.charge) t = t.filter((r) => r.kind === 'minion');
  return t;
}
export function attack(g, side, attackerRef, target) {
  if (g.over || g.pending || g.active !== side) return false;
  if (attackerRef.kind === 'hero') return heroAttack(g, side, target);
  const f = findMinion(g, attackerRef.uid); if (!f || f.side !== side) return false;
  const a = f.m; if (!minionCanAttack(g, a)) return false;
  if (!minionTargets(g, a).some((r) => sameRef(r, target))) return false;
  a.attacks--; a.attackedTurn = g.turn; a.stealth = false;
  trackQuest(g, side, 'attack'); trackQuest(g, side, 'attack_or_buff');
  if (target.kind === 'hero' && target.side !== side) trackQuest(g, side, 'face_or_kill');
  note(g, `${a.name} attacks ${refName(g, target)}.`);
  triggerSecrets(g, foe(side), target.kind === 'hero' ? 'hero_attacked' : 'enemy_attack', { target: MR(a) });
  if (g.over || a.hp <= 0 || a.frozen) { resolveDeaths(g); resolveQuests(g); return true; } // the trap stopped it; the attack still counted for quests
  emit(g, 'attack', { from: attackerRef, to: target }); // after traps, so the UI shows the trap before the swing
  const ae = elementOf(g.cards[a.id]);
  if (target.kind === 'hero') dealDamage(g, target, a.atk, side, { elem: ae, lifesteal: a.lifesteal });
  else {
    const tf = findMinion(g, target.uid);
    if (tf) {
      const dm = tf.m, atkA = a.atk, atkB = dm.atk;
      dealDamage(g, target, atkA, side, { poison: a.poison, freeze: a.freezeAttacker, elem: ae, lifesteal: a.lifesteal });
      if (a.cleave) {
        const eb = g.players[tf.side].board;
        [eb[tf.idx - 1], eb[tf.idx + 1]].forEach((adj) => { if (adj && adj.hp > 0 && !adj.isLocation) dealDamage(g, MR(adj), atkA, side, { poison: a.poison, elem: ae }); });
      }
      if (atkB > 0) dealDamage(g, MR(a), atkB, foe(side), { poison: dm.poison, freeze: dm.freezeAttacker, elem: elementOf(g.cards[dm.id]) });
      if (dm.counter > 0 && a.hp > 0) dealDamage(g, MR(a), dm.counter, foe(side), {});
    }
  }
  resolveDeaths(g); resolveQuests(g);
  return true;
}
function heroAttack(g, side, target) {
  if (!canHeroAttack(g, side)) return false;
  if (!attackTargets(g, side).some((r) => sameRef(r, target))) return false;
  const p = g.players[side], w = p.weapon;
  p.heroAttacks--; p.heroAttacked = true;
  trackQuest(g, side, 'attack');
  if (target.kind === 'hero' && target.side !== side) trackQuest(g, side, 'face_or_kill');
  note(g, `${p.name} strikes ${refName(g, target)} with ${w.name} (${w.atk} dmg)!`);
  triggerSecrets(g, foe(side), target.kind === 'hero' ? 'hero_attacked' : 'enemy_attack', { target: R(side) });
  if (g.over || p.frozen || p.hp <= 0) { resolveDeaths(g); resolveQuests(g); return true; }
  emit(g, 'attack', { from: R(side), to: target });
  if (target.kind === 'hero') dealDamage(g, target, w.atk, side, { elem: w.elem, lifesteal: w.lifesteal });
  else {
    const tf = findMinion(g, target.uid);
    if (tf) { const atkB = tf.m.atk; dealDamage(g, target, w.atk, side, { elem: w.elem, lifesteal: w.lifesteal }); if (atkB > 0 && !w.immuneAttack) dealDamage(g, R(side), atkB, foe(side), { elem: elementOf(g.cards[tf.m.id]) }); } // Immune while attacking (Dragon Sword Reid)
  }
  w.durability--;
  if (w.durability <= 0) { note(g, `${w.name} shatters!`); p.weapon = null; emit(g, 'weaponbreak', { side }); }
  resolveDeaths(g); resolveQuests(g);
  return true;
}
export function activateLocation(g, side, uid, target) {
  if (g.over || g.pending || g.active !== side) return false;
  const f = findMinion(g, uid); if (!f || f.side !== side) return false;
  const m = f.m; if (!(m.isLocation && m.durability > 0 && m.cooldown === 0 && m.hp > 0)) return false;
  const d = g.cards[m.id];
  if (d.locTarget) { const vt = validTargets(g, side, d.locTarget); if (!target || !vt.some((r) => sameRef(r, target))) return false; }
  m.durability--; m.hp = m.durability; m.cooldown = 2;
  note(g, `${g.players[side].name} activates ${m.name} (${m.durability} left).`);
  runEffect(g, d.locEffect, side, d.locTarget ? target : null, MR(m), false, false, undefined, d.elem);
  resolveDeaths(g); resolveQuests(g);
  return true;
}
export const locationTargetSpec = (g, m) => g.cards[m.id].locTarget || null;

export function resolvePending(g, choice) {
  const pd = g.pending; if (!pd) return false;
  const p = g.players[pd.side]; g.pending = null;
  if (pd.type === 'discover') {
    if (p.hand.length < MAX_HAND && g.cards[choice]) { const inst = mk(g, choice); if (pd.discount) { inst.tmpCostMod = -pd.discount; inst.tmpCostTurn = g.turn; } p.hand.push(inst); }
  }
  else if (pd.type === 'predict') { const i = typeof choice === 'number' && choice >= 0 && choice < pd.uids.length ? choice : Math.max(0, pd.uids.indexOf(choice)); applyPredict(g, pd.side, pd.uids, i, pd.hook); }
  else if (pd.type === 'branch') { const bi = pd.choices[choice] ? choice : 0; giveJobCard(g, pd.side, pd.q, bi); }
  if (!g.pending && g.pendingQ.length) g.pending = g.pendingQ.shift(); // the next choice of the same action
  resolveDeaths(g); resolveQuests(g);
  return true;
}
function refName(g, r) {
  if (r.kind === 'hero') return r.side === 0 ? 'your hero' : 'the enemy hero';
  const f = findMinion(g, r.uid); return f ? f.m.name : 'a minion';
}

// ---------- Returner (RE:ZERO class, Balanced Draft 2.1) ----------
// Memory: a Returner hero gains 1 the first time a friendly minion dies on its own turn and 1 the first time
// on the opponent's turn (memoryGainedThisTurn resets at the start of EVERY turn); hard cap MEMORY_MAX.
// Memory (X) cards spend X automatically when played with at least X Memory and run their upgraded effect.
export const MEMORY_MAX = GAME_RULES.RETURNER_MEMORY_MAX;
export const isReturner = (g, side) => !!(g.heroes[g.players[side].heroId] || {}).returner;
export function memoryActive(g, side, c) { return !!(c && c.memory > 0 && g.players[side].memory >= c.memory); }
// UI helper: is this hand card's upgrade live right now? (Memory (X) cards, and Reinhard's "spent at least N" check)
export function memoryUpgradeActive(g, side, inst) {
  const c = g.cards[inst.id]; if (!c) return false;
  if (c.rzSpentReq) return g.players[side].totalMemorySpent >= c.rzSpentReq;
  return memoryActive(g, side, c);
}
export function gainMemory(g, side, n) {
  const p = g.players[side], before = p.memory;
  p.memory = Math.min(MEMORY_MAX, p.memory + n);
  if (p.memory !== before) { note(g, `${p.name} gains ${p.memory - before} Memory (${p.memory}/${MEMORY_MAX}).`); emit(g, 'memory', { side, delta: p.memory - before, value: p.memory }); }
  return p.memory - before;
}
export function spendMemory(g, side, x) {
  const p = g.players[side];
  if (!(x > 0) || p.memory < x) return false;
  p.memory -= x; p.totalMemorySpent += x;
  note(g, `${p.name} spends ${x} Memory (${p.memory}/${MEMORY_MAX}).`);
  emit(g, 'memory', { side, delta: -x, value: p.memory });
  // Beatrice: the first time you spend Memory each turn -> restore 3 Health to your hero and gain +1/+1 (each Beatrice once per turn)
  for (const m of p.board) {
    if (m.hp <= 0 || m.silenced || !(g.cards[m.id] || {}).rzBeatrice || m.beaTurn === g.turn) continue;
    m.beaTurn = g.turn; heal(g, R(side), 3, side); m.atk += 1; m.hp += 1; m.maxHp += 1;
  }
  return true;
}
function returnerTurnStart(g, side) {
  for (const P of g.players) P.memoryGainedThisTurn = false;           // both players, every turn
  const p = g.players[side];
  if (isReturner(g, side)) p.healthAtStartOfLastTurn = p.hp;            // for Return by Death
  for (const P of g.players) for (const m of P.board) {
    if (m.atkDebuff && m.atkDebuffUntil === side) { m.atk += m.atkDebuff; m.atkDebuff = 0; m.atkDebuffUntil = null; } // Shamac wears off
  }
  for (const m of p.board) if (m.tempWindfury) { m.tempWindfury = false; m.windfury = !!(g.cards[m.id] || {}).windfury; } // Wilhelm: "this turn"
}
function recordFriendlyDeath(g, side, m) {
  const p = g.players[side];
  p.minionDiedSinceLastTurn = true;
  const h = p.deadFriendlyHistory, i = h.indexOf(m.id);
  if (i >= 0) h.splice(i, 1); h.push(m.id); if (h.length > 20) h.shift(); // distinct ids, most recent last
  if (isReturner(g, side) && !p.memoryGainedThisTurn) { p.memoryGainedThisTurn = true; gainMemory(g, side, 1); }
}

// Predict (N): look at the top N cards; one goes on top, the rest to the bottom. The human picks in a modal,
// AI / auto-play picks immediately. hook: { kind: 'appa'|'julius'|'otto'|'gospel'|'remember', drawInstead? }
export function predict(g, side, n, hook = {}) {
  const p = g.players[side];
  const top = p.deck.slice(-n).reverse();                               // index 0 = current top card
  note(g, `${p.name} predicts the top ${top.length} card${top.length === 1 ? '' : 's'}.`);
  if (!top.length) { applyPredict(g, side, [], -1, hook); return; }
  const uids = top.map((c) => c.uid);
  if (top.length >= 2 && isHuman(g, side)) { askPlayer(g, { type: 'predict', side, uids, ids: top.map((c) => c.id), n, hook }); return; }
  applyPredict(g, side, uids, aiPredictPick(g, side, top, hook), hook);
}
function aiPredictPick(g, side, top, hook) {
  const p = g.players[side], next = Math.min(10, p.maxMana + (hook.drawInstead || hook.kind === 'otto' ? 0 : 1));
  let best = 0, bs = -1e9;
  top.forEach((c, i) => { const d = g.cards[c.id] || {}; const cost = d.cost || 0; const s = cost <= next ? cost * 2 + (d.type === 'minion' ? 1 : 0) : -cost; if (s > bs) { bs = s; best = i; } });
  return best;
}
export function aiPendingChoice(g) {
  const pd = g.pending; if (!pd) return 0;
  if (pd.type === 'discover') return pick(g, pd.choices);
  if (pd.type === 'predict') { const p = g.players[pd.side]; const top = pd.uids.map((u) => p.deck.find((c) => c.uid === u)).filter(Boolean); return aiPredictPick(g, pd.side, top, pd.hook || {}); }
  return 0;
}
function applyPredict(g, side, uids, chosenIdx, hook = {}) {
  const p = g.players[side]; p.knownTop = null;
  const shown = uids.map((u) => p.deck.find((c) => c.uid === u)).filter(Boolean);
  const chosen = chosenIdx >= 0 ? shown[chosenIdx] || shown[0] : null;
  if (shown.length) {
    p.deck = p.deck.filter((c) => !shown.includes(c));
    for (const c of shown) if (c !== chosen) p.deck.unshift(c);         // others -> bottom
    if (chosen) { p.deck.push(chosen); p.knownTop = chosen.uid; }                                     // chosen -> top
  }
  emit(g, 'predict', { side, n: shown.length });
  switch (hook.kind) {
    case 'gospel': if (chosen) chosen.costMod = (chosen.costMod || 0) - 1; break;
    case 'otto': if (p.memory >= 2 && p.deck.length) draw(g, side); break;
    case 'remember':
      if (hook.drawInstead && chosen) { draw(g, side); note(g, `${p.name} remembers: draws the chosen card and takes 1 damage.`); dealDamage(g, R(side), 1, null, {}); }
      break;
    default: break;
  }
  if (hook.after) runReturnerAfter(g, side, hook.after);
}
function runReturnerAfter(g, side, after) {
  if (after === 'julius') summonN(g, side, 'rz_tok_wisp', 2);
}

function runReturner(g, e, side, target, source, isSpell, elem, sd) {
  const p = g.players[side], o = g.players[foe(side)], up = !!g.rzUp;
  const hit = (ref, amt, op = {}) => dealDamage(g, ref, amt, side, { elem, ...op });
  const enemyMin = () => liveMinions(g, foe(side));
  const self = source && source.kind === 'minion' ? findMinion(g, source.uid) : null;
  const tm = target && target.kind === 'minion' ? findMinion(g, target.uid) : null;
  const buff = (m, a, h) => { m.atk += a; m.hp += h; m.maxHp += h; };
  switch (e.key) {
    // A. early loop & memory builders
    case 'appa': predict(g, side, 2, { kind: 'appa' }); break;
    case 'felt': { // Last Breath: a Stolen Insignia into the top 3 cards of the deck
      const n = p.deck.length, at = n - Math.floor(g.rng() * Math.min(3, n + 1)); // top = end of the array
      p.deck.splice(Math.max(0, at), 0, mk(g, 'rz_tok_insignia')); emit(g, 'shuffle', { side, id: 'rz_tok_insignia', count: 1 }); break;
    }
    case 'witch_scent': if (tm) { buff(tm.m, 1, 1); tm.m.taunt = true; } if (up) draw(g, side); break;
    case 'otto': predict(g, side, 2, { kind: 'otto' }); break;
    case 'ram': {
      const pool = o.hand.filter((c) => !c.revealed), shown = [];
      for (let i = 0; i < 2 && pool.length; i++) { const c = pool.splice(Math.floor(g.rng() * pool.length), 1)[0]; c.revealed = true; shown.push(c); }
      if (shown.length) { note(g, `${p.name} reveals ${shown.map((c) => g.cards[c.id].name).join(' & ')} in ${o.name}'s hand.`); emit(g, 'reveal', { side, ids: shown.map((c) => c.id) }); }
      if (up && tm) hit(target, 2);
      break;
    }
    case 'rom': gainMemory(g, side, 1); break;                           // bypasses the once-per-turn gain, still capped
    case 'failed_loop': if (tm) tm.m.hp = 0; sweepDeaths(g); gainMemory(g, side, 2); draw(g, side); break;
    case 'patrasche': if (up && self) { buff(self.m, 1, 1); self.m.taunt = true; } break;
    // B. rewrite fate
    case 'shamac': if (tm) {
      if (up) silenceMinion(g, target);
      const m = tm.m; if (m.atk > 1) { m.atkDebuff = (m.atkDebuff || 0) + (m.atk - 1); m.atk = 1; m.atkDebuffUntil = side; }
      if (up) hit(target, 2 + sd);
    } break;
    case 'rem': if (up) enemyMin().forEach((m) => hit(MR(m), 2)); else if (tm) hit(target, 2); break;
    case 'invisible_providence': dealDamage(g, R(side), 3, null, {}); if (tm) { tm.m.hp = 0; } break;
    case 'crusch': if (tm) {
      const board = g.players[tm.side].board, adj = [board[tm.idx - 1], board[tm.idx + 1]].filter((m) => m && !m.isLocation && m.hp > 0);
      hit(target, 3); if (up) adj.forEach((m) => hit(MR(m), 2));
    } break;
    case 'wilhelm': if (up && self && !self.m.windfury) { self.m.tempWindfury = true; grantWindfury(self.m); } break;
    case 'garfiel': if (up && self) { buff(self.m, 2, 2); heal(g, R(side), 4, side); } break;
    case 'el_minya': { const tg = enemyMin(); const amt = (up ? 5 : 3) + sd; tg.forEach((m) => hit(MR(m), amt)); if (up) tg.forEach((m) => { if (m.hp > 0) setFrozen(g, m); }); break; }
    // C. information, draw & contracts
    case 'gospel': predict(g, side, 3, { kind: 'gospel' }); break;
    case 'roswaal': draw(g, foe(side)); draw(g, side); draw(g, side); gainMemory(g, side, 1); break;
    case 'puck': {
      if (tm) setFrozen(g, tm.m);
      if (up && p.hand.length < MAX_HAND) { const i = p.deck.map((c, k) => k).filter((k) => (g.cards[p.deck[k].id] || {}).type === 'spell').pop(); if (i != null) (() => { const c = p.deck.splice(i, 1)[0]; p.hand.push(c); emit(g, 'draw', side === 0 ? { side, id: c.id, uid: c.uid } : { side }); })(); }
      break;
    }
    case 'cor_leonis': heal(g, R(side), 5, side); if (up && tm && tm.side === side) { buff(tm.m, 2, 2); tm.m.lifesteal = true; } break;
    case 'crossroads': {
      const pool = shuffle(g, Object.keys(g.cards).filter((id) => { const c = g.cards[id]; return c.memory > 0 && !c.token; }));
      const choices = pool.slice(0, 3); if (!choices.length) break;
      if (isHuman(g, side)) askPlayer(g, { type: 'discover', side, choices, title: 'Discover', titleTH: 'ค้นพบ', discount: 1 });
      else if (p.hand.length < MAX_HAND) { const inst = mk(g, pick(g, choices)); inst.tmpCostMod = -1; inst.tmpCostTurn = g.turn; p.hand.push(inst); }
      break;
    }
    case 'echidna': draw(g, side); draw(g, side); dealDamage(g, R(side), 3, null, {}); if (up) draw(g, side); break;
    case 'julius': predict(g, side, 2, { kind: 'julius', after: up ? 'julius' : null }); break;
    case 'white_whale_fog': {
      enemyMin().forEach((m) => silenceMinion(g, MR(m)));
      if (up) { const t = pick(g, enemyMin()); if (t) { o.board = o.board.filter((x) => x !== t); note(g, `${t.name} is erased from the timeline.`); emit(g, 'exile', { uid: t.uid, side: foe(side) }); } }
      break;
    }
    // D. loop payoffs & finishers
    case 'checkpoint': {
      const ids = p.deadFriendlyHistory.slice(-2).reverse();
      for (const id of ids) {
        if (p.board.length >= MAX_BOARD || !g.cards[id]) break;
        const m = makeMinion(g, id, side); m.dr = null; m.drSilenced = true; if (up) m.rush = true;
        enterBoard(g, side, m);
      }
      break;
    }
    case 'emilia': {
      enemyMin().forEach((m) => { setFrozen(g, m); });
      if (up) { [...enemyMin().filter((m) => m.frozen).map(MR), R(foe(side))].forEach((r) => hit(r, 4)); }
      break;
    }
    case 'true_plan': draw(g, side); draw(g, side); if (up) p.hand.forEach((c) => { c.tmpCostMod = (c.tmpCostTurn === g.turn ? c.tmpCostMod || 0 : 0) - 2; c.tmpCostTurn = g.turn; }); break;
    case 'satella': {
      for (const P of g.players) for (const m of P.board) {
        if (m.isLocation || m.hp <= 0 || (self && m.uid === self.m.uid)) continue;
        m.atk = 1; m.hp = 1; m.maxHp = 1; m.atkDebuff = 0; m.atkDebuffUntil = null; setFrozen(g, m);
      }
      if (up && p.hand.length < MAX_HAND) p.hand.push(mk(g, 'rz_tok_rbd'));
      break;
    }
    case 'rbd': { const to = Math.min(p.maxHp, p.healthAtStartOfLastTurn); if (to > p.hp) heal(g, R(side), to - p.hp, side); break; }
    case 'reinhard': {
      if (p.totalMemorySpent >= (g.cards.rz_reinhard || {}).rzSpentReq) {
        const w = g.cards.rz_wpn_reid;
        p.weapon = { id: 'rz_wpn_reid', name: w.name, atk: w.atk, durability: w.durability, maxDurability: w.durability, refine: 0, elem: null, lifesteal: false, immuneAttack: true };
        p.heroAttacks = p.heroAttacked ? 0 : 1;
        note(g, `${p.name} equips ${w.name}!`);
      }
      break;
    }
    case 'final_loop': {
      const total = Math.min(GAME_RULES.FINAL_LOOP_CAP, GAME_RULES.FINAL_LOOP_BASE + p.totalMemorySpent); // hard cap 16 (no Spell Damage on top)
      for (let k = 0; k < total; k++) { if (o.hp <= 0) break; const t = pick(g, [...enemyMin().map(MR), R(foe(side))]); if (t) hit(t, 1); }
      if (up && o.hp > 0) hit(R(foe(side)), 4);
      break;
    }
    default: UNSUPPORTED.add('rz:' + e.key);
  }
}

// ---------- AI (scoring ported from the classic) ----------
const AI = {
  value(m) { return m.atk * 1.5 + m.hp + (m.taunt ? 1 : 0) + (m.shield ? 2 : 0) + (m.poison ? 2.5 : 0) + (m.windfury ? 2 : 0) + (m.spellDmg || 0) * 1.8 + (m.cleave ? 2 : 0); }
};
export function autoStep(g, side) {
  if (g.over || g.active !== side) return false;
  if (g.pending && g.pending.side === side) resolvePending(g, aiPendingChoice(g));
  if (g.pending) return false;
  const p = g.players[side];
  const ji = p.hand.findIndex((c, i) => g.cards[c.id].type === 'hero' && canPlay(g, side, i));
  if (ji >= 0 && playCard(g, side, ji, null)) return true;
  const qi = p.hand.findIndex((c, i) => g.cards[c.id].type === 'quest' && canPlay(g, side, i));
  if (qi >= 0 && playCard(g, side, qi, null)) return true;
  for (const m of p.board) {
    if (!m.isLocation || !(m.durability > 0 && m.cooldown === 0)) continue;
    const spec = g.cards[m.id].locTarget; let t = null;
    if (spec) {
      const vt = validTargets(g, side, spec); if (!vt.length) continue;
      const pref = vt.filter((r) => (spec === 'enemyMinion' ? true : r.side === side));
      t = pick(g, pref.length ? pref : vt);
    }
    if (activateLocation(g, side, m.uid, t)) return true;
  }
  const opts = p.hand.map((_, i) => i).filter((i) => canPlay(g, side, i) && g.cards[p.hand[i].id].type !== 'quest');
  opts.sort((a, b) => effectiveCost(g, side, p.hand[b]) - effectiveCost(g, side, p.hand[a]));
  for (const i of opts) {
    const c = g.cards[p.hand[i].id], spec = needsTarget(g, side, i); let tgt = null;
    if (spec) {
      const ts = validTargets(g, side, spec), ef = c.effect || c.battlecry || {};
      const friendly = ['heal', 'buff', 'spendZenyBuff', 'copyFriendly'].includes(ef.kind) || (ef.kind === 'rz' && ['witch_scent', 'failed_loop', 'cor_leonis'].includes(ef.key));
      const good = ts.filter((t) => (friendly ? t.side === side : t.side !== side));
      if (!good.length && friendly) continue;
      const pool = good.length ? good : ts;
      const mins = pool.filter((t) => t.kind === 'minion');
      tgt = friendly ? pick(g, mins.length ? mins : pool) : bestDamageTarget(g, side, pool) || pick(g, pool);
      if (!tgt) continue;
    }
    if (playCard(g, side, i, tgt)) return true;
  }
  if (canHeroAttack(g, side)) {
    const w = p.weapon, ts = attackTargets(g, side); let best = null;
    for (const r of ts) {
      let s;
      if (r.kind === 'hero') s = w.atk * (g.players[foe(side)].hp <= w.atk ? 40 : 1.3);
      else { const m = findMinion(g, r.uid).m; s = ((!m.shield && w.atk >= m.hp) ? AI.value(m) + 2 : w.atk * 0.6) - m.atk * (p.hp <= 12 ? 1.5 : 0.7); }
      if (!best || s > best.s) best = { s, r };
    }
    if (best && best.s > 0.5 && attack(g, side, R(side), best.r)) return true;
  }
  for (const m of p.board) {
    if (!minionCanAttack(g, m)) continue;
    const ts = minionTargets(g, m); if (!ts.length) continue;
    const e = g.players[foe(side)]; let best = null;
    for (const r of ts) {
      let s;
      if (r.kind === 'hero') s = m.atk * (e.hp <= m.atk ? 40 : 1.1);
      else {
        const d = findMinion(g, r.uid).m;
        const kills = m.poison || (!d.shield && m.atk >= d.hp), survives = d.atk < m.hp || m.shield;
        s = (kills ? AI.value(d) + 1 : m.atk * 0.4) - (survives ? 0 : AI.value(m) * 0.9) + (d.taunt ? 2 : 0);
      }
      if (!best || s > best.s) best = { s, r };
    }
    if (best && best.s > -1 && attack(g, side, MR(m), best.r)) return true;
  }
  if (powerUsable(g, side)) {
    const pw = heroPower(g, side); let tgt = null, ok = true;
    if (pw.target) {
      const ts = validTargets(g, side, pw.target), k = ['heal', 'buff'].includes(pw.effect.kind);
      const pool = ts.filter((t) => (k ? t.side === side : t.side !== side));
      tgt = bestDamageTarget(g, side, pool) || pick(g, pool.length ? pool : ts); ok = !!tgt;
    }
    if (ok && usePower(g, side, tgt)) return true;
    p.powerUsed = true;
  }
  return false;
}

// ---------- Classic AI (faithful port of the original scoring AI; used for the opponent) ----------
function classicChoose(g, side) {
  const me = g.players[side], en = g.players[foe(side)], mvp = g.aiDiff === 'mvp';
  const meHero = R(side), enHero = R(foe(side));
  const val = AI.value;
  const hasMin = (uid) => findMinion(g, uid);
  const canLoc = (m) => m.isLocation && m.durability > 0 && m.cooldown === 0 && m.hp > 0;
  const damageTarget = (amount, canFace) => {
    let best = { ref: null, bonus: 0 };
    for (const m of en.board) {
      if (m.hp <= 0 || m.stealth || m.isLocation) continue;
      const b = m.shield ? val(m) * 0.4 : (amount >= m.hp ? val(m) + (m.taunt ? 3 : 0) : amount * 0.6);
      if (b > best.bonus) best = { ref: MR(m), bonus: b };
    }
    if (canFace) { const fb = amount * (en.hp <= 12 ? 1.4 : 0.85); if (!best.ref || best.bonus < fb) best = { ref: enHero, bonus: fb }; }
    return best;
  };
  const aoeValue = (amount) => { let v = 0; for (const m of en.board) { if (m.isLocation || m.hp <= 0) continue; if (m.shield) v += 1; else if (amount >= m.hp) v += val(m) + 1; else v += amount * 0.6; } return v; };
  const buffTarget = () => {
    const mine = me.board.filter((m) => !m.isLocation && m.hp > 0); if (!mine.length) return null;
    mine.sort((a, b) => ((minionCanAttack(g, b) ? 5 : 0) + val(b)) - ((minionCanAttack(g, a) ? 5 : 0) + val(a)));
    return MR(mine[0]);
  };
  const healTarget = (amount) => {
    let best = null; const miss = me.maxHp - me.hp;
    if (miss >= amount - 1 || (me.hp <= 14 && miss >= 2)) best = { ref: meHero, gain: Math.min(amount, miss) };
    for (const m of me.board) { const mm = m.maxHp - m.hp; if (!m.isLocation && m.hp > 0 && mm >= 2) { const gn = Math.min(amount, mm) + 1; if (!best || gn > best.gain) best = { ref: MR(m), gain: gn }; } }
    return best;
  };
  // 0. job card (job change)
  { const i = me.hand.findIndex((c, hi) => g.cards[c.id].type === 'hero' && canPlay(g, side, hi)); if (i >= 0) return { type: 'play', i, target: null }; }
  // 1. quest
  if (!me.quest) { const i = me.hand.findIndex((c) => g.cards[c.id].type === 'quest' && g.cards[c.id].cost <= me.mana); if (i >= 0) return { type: 'play', i, target: null }; }
  // 2. location
  for (const m of me.board) {
    if (!canLoc(m)) continue;
    const d = g.cards[m.id];
    if (!d.locTarget) return { type: 'location', uid: m.uid, target: null };
    const vt = validTargets(g, side, d.locTarget); if (!vt.length) continue;
    if (d.locTarget === 'enemyMinion') { const t = damageTarget(2, false); if (t.ref) return { type: 'location', uid: m.uid, target: t.ref }; }
    else if (d.locTarget === 'friendlyMinion') { const t = buffTarget(); if (t) return { type: 'location', uid: m.uid, target: t }; }
    else if (d.locTarget === 'friendly') { const t = healTarget(3); return { type: 'location', uid: m.uid, target: t ? t.ref : vt[0] }; }
    return { type: 'location', uid: m.uid, target: vt[0] };
  }
  // 3. best play
  {
    let best = null;
    const consider = (score, act) => { if (score > 0 && (!best || score > best.score)) best = { score, act }; };
    me.hand.forEach((c, i) => {
      const d = g.cards[c.id];
      if (d.type === 'quest' || !canPlay(g, side, i)) return;
      const A = (t) => ({ type: 'play', i, target: t });
      if (d.isSecret) consider(17 + d.cost * 3, A(null));
      else if (d.type === 'location') consider(21, A(null));
      else if (d.type === 'weapon') { if (!me.weapon || (d.atk || 1) > me.weapon.atk) consider(16 + (d.atk || 1) * 3 + (d.durability || 2) * 1.5, A(null)); }
      else if (d.type === 'minion') {
        let score = 12 + d.cost * 9 + (d.atk + d.hp) * 0.5, target = null; const bc = d.battlecry;
        if (bc && bc.target) {
          if (bc.kind === 'damage') { const t = damageTarget(bc.amount, true); target = t.ref; score += t.bonus; }
          else if (bc.kind === 'buff') { target = buffTarget(); if (target) score += 4; }
        }
        const spec = targetSpec(d, g, side);
        if (target === null && spec === 'enemyMinion' && bc && bc.kind === 'rz') { const t = damageTarget(bc.key === 'crusch' ? 3 : 2, false); target = t.ref; if (target) score += t.bonus; } // Returner battlecries
        if (target === null && spec && validTargets(g, side, spec).length) return;
        consider(score, A(target));
      } else {
        const e = d.effect; if (!e) return; const k = e.kind;
        if (k === 'rz') { const a = rzSpellChoice(g, side, d, e, { damageTarget, aoeValue, buffTarget, val }); if (a) consider(a.score, A(a.target)); return; }
        if (k === 'gainZeny' || k === 'gainCoins' || k === 'gainManaAndZeny') consider(18, A(null));
        else if (['damage', 'spendZenyDmg', 'spendCoinsDmg', 'damageAndMulti', 'asuraStrike', 'acidDemo'].includes(k)) {
          const amt = k === 'asuraStrike' ? ((e.base || 4) + Math.min(6, me.mana - effectiveCost(g, side, c))) : k === 'acidDemo' ? 6 : (e.amount || e.base || 2);
          const t = damageTarget(amt, d.target === 'any' || d.target === 'enemy');
          if (t.ref && t.bonus >= 2) consider(10 + t.bonus * 2, A(t.ref));
        } else if (k === 'aoe' || k === 'spendCoinsAoE' || k === 'quagmire') {
          const v = k === 'quagmire' ? en.board.filter((m) => !m.isLocation).length * 3 : aoeValue(e.amount || e.base || 2);
          if (v >= 4) consider(12 + v * 3, A(null));
        } else if (k === 'randomMulti' || k === 'spendCoinsMulti' || k === 'tetraVortex') consider(12 + en.board.length * 3, A(null));
        else if (k === 'heal') { const t = healTarget(e.amount); if (t) consider(7 + t.gain, A(t.ref)); }
        else if (k === 'buff' || k === 'spendZenyBuff' || k === 'copyFriendly') { const t = buffTarget(); if (t) consider(14 + d.cost * 4, A(t)); }
        else if (k === 'bragi') { const sp = me.hand.filter((hc, hi) => hi !== i && g.cards[hc.id] && g.cards[hc.id].type === 'spell').length; if (sp >= 1 || me.powerUsed) consider(20 + sp * 5, A(null)); }
        else if (k === 'divestWeapon') { if (en.weapon) consider(28, A(null)); else if (en.board.length > 0) consider(15, A(null)); }
        else if (k === 'silence') {
          const vt = validTargets(g, side, 'enemyMinion').map((r) => hasMin(r.uid).m).filter((m) => m.taunt || m.shield || m.poison || m.windfury || m.spellDmg || m.spellGrow || m.counter);
          if (vt.length) { vt.sort((a, b) => (b.atk + b.hp + (b.taunt ? 4 : 0) + (b.windfury ? 4 : 0) + (b.poison ? 4 : 0)) - (a.atk + a.hp + (a.taunt ? 4 : 0) + (a.windfury ? 4 : 0) + (a.poison ? 4 : 0))); consider(mvp ? 24 : 15, A(MR(vt[0]))); }
        } else if (['resurrect', 'summon', 'gainArmor', 'steal', 'addRandomClassSpell', 'castRandomSpell', 'buffAll', 'landProtector', 'unlimit', 'assumptio', 'noviceMiracle', 'kaupe', 'cicadaShed'].includes(k)) consider(14 + d.cost * 4, A(null));
        else if (k === 'draw') { if (me.hand.length <= 5) consider(8 + (me.hand.length <= 2 ? 10 : 0), A(null)); }
      }
    });
    if (best) return best.act;
  }
  // 4. weapon attack
  if (canHeroAttack(g, side)) {
    const w = me.weapon, targets = attackTargets(g, side); let best = null;
    for (const r of targets) {
      let s;
      if (r.kind === 'hero') s = w.atk * (en.hp <= w.atk ? 40 : 1.3);
      else { const m = hasMin(r.uid).m; const kill = !m.shield && w.atk >= m.hp; s = (kill ? val(m) + 2 : w.atk * 0.6) - m.atk * (me.hp <= 12 ? 1.5 : 0.7); }
      if (!best || s > best.s) best = { s, target: r };
    }
    if (best && best.s > 0.5) return { type: 'heroAttack', target: best.target };
  }
  // 5. minion attack
  {
    const attackers = me.board.filter((m) => minionCanAttack(g, m));
    if (attackers.length) {
      const total = attackers.reduce((sum, a) => sum + a.atk * a.attacks, 0);
      if (total >= en.hp + (en.armor || 0)) { const a = attackers.find((x) => minionTargets(g, x).some((r) => r.kind === 'hero')); if (a) return { type: 'attack', uid: a.uid, target: enHero }; }
      const faceW = mvp ? (en.hp <= 16 ? 1.85 : 1.15) : (en.hp <= 12 ? 1.6 : 1.0);
      let best = null;
      for (const a of attackers) {
        for (const r of minionTargets(g, a)) {
          let s;
          if (r.kind === 'hero') s = a.atk * faceW;
          else {
            const m = hasMin(r.uid).m, kill = !m.shield && (a.atk >= m.hp || a.poison), survive = a.shield || (m.atk < a.hp && !m.poison);
            if (kill && survive) s = 6 + val(m) * 2; else if (kill) s = (val(m) - val(a)) * 2 + (m.taunt ? 4 : 0) + 1; else s = survive ? a.atk * 0.8 : -4;
            if (m.taunt) s += 2;
          }
          if (!best || s > best.s) best = { s, a, r };
        }
      }
      if (best && best.s >= -2) return { type: 'attack', uid: best.a.uid, target: best.r };
    }
  }
  // 6. hero power
  if (powerUsable(g, side)) {
    const pw = heroPower(g, side), k = pw.effect.kind;
    if (!pw.target) return { type: 'power', target: null };
    if (k === 'buff') { const t = buffTarget(); return t ? { type: 'power', target: t } : null; }
    if (k === 'heal') { const t = healTarget(pw.effect.amount); return t ? { type: 'power', target: t.ref } : null; }
    const t = damageTarget(pw.effect.amount || 1, true);
    return { type: 'power', target: t.ref || enHero };
  }
  return null;
}
// Classic-AI scoring for Returner spells: returns { score, target } or null (skip)
function rzSpellChoice(g, side, d, e, h) {
  const me = g.players[side], en = g.players[foe(side)], up = memoryActive(g, side, d);
  const spec = targetSpec(d, g, side), vt = spec ? validTargets(g, side, spec) : [];
  const enemyMins = vt.filter((r) => r.kind === 'minion' && r.side !== side).map((r) => findMinion(g, r.uid).m);
  const best = (arr, f) => arr.reduce((b, x) => (!b || f(x) > f(b) ? x : b), null);
  switch (e.key) {
    case 'witch_scent': { const t = h.buffTarget(); return t ? { score: 10 + (up ? 4 : 0), target: t } : null; }
    case 'failed_loop': {
      if (me.memory >= 4) return null;
      const mine = vt.map((r) => findMinion(g, r.uid).m), t = best(mine, (m) => (m.dr ? 6 : 0) - h.val(m));
      return t && (t.dr || h.val(t) <= 4) ? { score: 12, target: MR(t) } : null;
    }
    case 'shamac': { const t = best(enemyMins, (m) => m.atk + (up ? 2 : 0)); return t && t.atk >= 3 ? { score: 10 + t.atk, target: MR(t) } : null; }
    case 'invisible_providence': { const t = best(enemyMins, h.val); return t && h.val(t) >= 5 && me.hp > 8 ? { score: 10 + h.val(t), target: MR(t) } : null; }
    case 'el_minya': { const v = h.aoeValue(up ? 5 : 3); return v >= 4 ? { score: 12 + v * 3, target: null } : null; }
    case 'white_whale_fog': { const n = en.board.filter((m) => !m.isLocation && m.hp > 0).length; return n >= 2 || (up && n >= 1) ? { score: 12 + n * 3, target: null } : null; }
    case 'gospel': return { score: 6, target: null };
    case 'roswaal': return me.hand.length <= 6 ? { score: 10, target: null } : null;
    case 'cor_leonis': { const miss = me.maxHp - me.hp; if (miss < 4 && !up) return null; return { score: 7 + Math.min(5, miss) + (up ? 4 : 0), target: up ? h.buffTarget() : null }; }
    case 'crossroads': return me.hand.length <= 8 ? { score: 9, target: null } : null;
    case 'checkpoint': return me.deadFriendlyHistory.length && me.board.length < MAX_BOARD ? { score: 14 + me.deadFriendlyHistory.length * 4, target: null } : null;
    case 'true_plan': return me.hand.length <= 6 ? { score: 14, target: null } : null;
    case 'final_loop': return { score: 30, target: null };
    case 'rbd': { const gain = Math.min(me.maxHp, me.healthAtStartOfLastTurn) - me.hp; return gain >= 4 ? { score: 10 + gain, target: null } : null; }
    default: return null;
  }
}
export function aiStep(g, side) {
  if (g.over || g.active !== side) return false;
  if (g.pending && g.pending.side === side) resolvePending(g, aiPendingChoice(g));
  if (g.pending) return false;
  // AUTO (the player's side) always uses the look-ahead AI; the enemy uses it for the Returner (Memory/Predict/Contract)
  if (side === 0 || isReturner(g, side)) { const act = lookaheadChoose(g, side); return act ? doAiAction(g, side, act) : false; }
  let act; try { act = classicChoose(g, side); } catch { return autoStep(g, side); }
  if (!act) return false;
  return doAiAction(g, side, act);
}
function doAiAction(g, side, act) {
  if (act.type === 'play') return !!playCard(g, side, act.i, act.target);
  if (act.type === 'attack') return !!attack(g, side, { side, kind: 'minion', uid: act.uid }, act.target);
  if (act.type === 'heroAttack') return !!attack(g, side, R(side), act.target);
  if (act.type === 'location') return !!activateLocation(g, side, act.uid, act.target);
  if (act.type === 'power') return !!usePower(g, side, act.target);
  return false;
}
function bestDamageTarget(g, side, pool) {
  let best = null, bs = -1;
  for (const r of pool) {
    let s;
    if (r.kind === 'hero') s = g.players[r.side].hp <= 12 ? 6 : 2.5;
    else { const m = findMinion(g, r.uid).m; s = m.taunt ? 5 : AI.value(m) * 0.6; }
    if (s > bs) { bs = s; best = r; }
  }
  return best;
}
// ---------- Look-ahead AI (AUTO for every class; the enemy Returner) ----------
// Memory (X), Predict and Contract cards are too situational for the score table above, so a Returner AI
// simulates every legal action on a throw-away copy (previewCopy) and keeps the one that improves its
// position the most. Hidden info stays hidden: the copy drops enemy secrets, and the evaluation only uses
// the enemy hand size, never its cards.
export const RZ_W = { myHp: 0.9, myHpLow: 1.7, enHp: 1.05, board: 1.0, hand: 2.5, enHand: 0.6, memory: 1.1, spent: 0.25, weapon: 0.5, tempo: 0.4 };
function rzMinionValue(m, own) {
  if (m.isLocation) return own && m.durability > 0 ? m.durability * 1.5 : 0;
  if (m.hp <= 0) return 0;
  let v = m.atk * 1.2 + m.hp + (m.taunt ? 1.5 : 0) + (m.shield ? m.atk * 0.6 + 1 : 0) + (m.windfury ? m.atk * 0.5 : 0) + (m.poison ? 2 : 0) + (m.lifesteal ? m.atk * 0.4 : 0) + (m.spellDmg || 0) * 1.5 + (m.dr ? 1.2 : 0);
  if (m.frozen) v *= own ? 0.85 : 0.7;
  return v;
}
function rzEval(c, side) {
  if (c.over) return c.winner === side ? 1e6 : c.winner === -1 ? -5e5 : -1e6;
  const me = c.players[side], en = c.players[foe(side)], W = RZ_W;
  const eh = me.hp + me.armor, oh = en.hp + en.armor;
  const myHp = Math.min(eh, 12) * W.myHpLow + Math.max(0, eh - 12) * W.myHp;
  const enHp = -(oh * W.enHp) - (oh <= 10 ? (10 - oh) * 0.6 : 0);
  const myBoard = me.board.reduce((s, m) => s + rzMinionValue(m, true), 0), enBoard = en.board.reduce((s, m) => s + rzMinionValue(m, false), 0);
  // enemy threat on board vs our life: lethal next turn is very bad
  const enAtk = en.board.reduce((s, m) => s + (m.isLocation || m.hp <= 0 ? 0 : m.atk * (m.windfury ? 2 : 1)), 0) + (en.weapon ? en.weapon.atk : 0);
  const myTaunt = me.board.some((m) => m.taunt && m.hp > 0 && !m.isLocation);
  const danger = !myTaunt && enAtk >= eh ? -60 : enAtk >= eh ? -15 : 0;
  return myHp + enHp + W.board * (myBoard - enBoard) + W.hand * Math.min(me.hand.length, 9) - W.enHand * en.hand.length
    + W.memory * me.memory + W.spent * Math.min(me.totalMemorySpent, 12) + (me.weapon ? W.weapon * me.weapon.atk * me.weapon.durability : 0) + danger
    + rzClassResources(c, me);
}
// class resources the generic board/hand terms do not see: RO Job Quest + job change, Zeny/Coins, Secrets
function rzClassResources(c, me) {
  let v = (me.secrets ? me.secrets.length * 2.5 : 0) + (me.zeny || 0) * 0.3 + (me.coins || 0) * 0.4;
  if (me.quest) { const q = c.quests[me.quest.id]; v += 4 + (q && q.goal ? (3 * me.quest.progress) / q.goal : 0); }
  if (me.heroId !== me.baseHeroId) v += 9;   // job changed (better Hero Power)
  return v;
}
function rzCandidates(g, side) {
  const p = g.players[side], acts = [];
  const tgts = (spec) => { const vt = validTargets(g, side, spec); return vt.length > 10 ? vt.slice(0, 10) : vt; };
  p.hand.forEach((inst, i) => {
    if (!canPlay(g, side, i)) return;
    const spec = needsTarget(g, side, i);
    if (spec) tgts(spec).forEach((t) => acts.push({ type: 'play', i, target: t }));
    else acts.push({ type: 'play', i, target: null });
  });
  if (powerUsable(g, side)) { const pw = heroPower(g, side); if (pw.target) tgts(pw.target).forEach((t) => acts.push({ type: 'power', target: t })); else acts.push({ type: 'power', target: null }); }
  for (const m of p.board) {
    if (!(m.isLocation && m.durability > 0 && m.cooldown === 0 && m.hp > 0)) continue;
    const spec = g.cards[m.id].locTarget;
    if (spec) tgts(spec).forEach((t) => acts.push({ type: 'location', uid: m.uid, target: t })); else acts.push({ type: 'location', uid: m.uid, target: null });
  }
  if (canHeroAttack(g, side)) attackTargets(g, side).forEach((t) => acts.push({ type: 'heroAttack', target: t }));
  for (const m of p.board) if (minionCanAttack(g, m)) minionTargets(g, m).forEach((t) => acts.push({ type: 'attack', uid: m.uid, target: t }));
  return acts;
}
function rzApply(c, side, act) {
  let ok = false;
  try {
    if (act.type === 'play') ok = playCard(c, side, act.i, act.target);
    else if (act.type === 'power') ok = usePower(c, side, act.target);
    else if (act.type === 'heroAttack') ok = attack(c, side, R(side), act.target);
    else if (act.type === 'attack') ok = attack(c, side, { side, kind: 'minion', uid: act.uid }, act.target);
    else if (act.type === 'location') ok = activateLocation(c, side, act.uid, act.target);
    while (ok && c.pending && c.pending.side === side) resolvePending(c, aiPendingChoice(c));
  } catch { ok = false; }
  return ok;
}
// value of an action = eval after it, or after the best follow-up mana play (2-step plan, so the AI does not
// spend 2 mana on a filler when a 7-mana play was possible, and sees "Witch's Scent, then attack" lines)
function rzSimulate(g, side, act, seed, depth) {
  const c = previewCopy(g, side, seed); c.ai0 = true;
  if (!rzApply(c, side, act)) return null;
  let v = rzEval(c, side);
  if (depth > 1 && !c.over && (act.type === 'play' || act.type === 'power')) {
    for (const nx of rzCandidates(c, side)) {
      if (nx.type !== 'play' && nx.type !== 'power') continue;
      const c2 = previewCopy(c, side, seed + 1); c2.ai0 = true;
      if (!rzApply(c2, side, nx)) continue;
      v = Math.max(v, rzEval(c2, side) + RZ_W.tempo);
    }
  }
  return v;
}
export function lookaheadChoose(g, side) {
  const acts = rzCandidates(g, side);
  if (!acts.length) return null;
  const base = rzEval(previewCopy(g, side, 5), side);
  let best = null;
  for (const act of acts) {
    // random effects (Final Loop, Felt, Crossroads...) are averaged over two seeds
    const a = rzSimulate(g, side, act, 101, 2), b = rzSimulate(g, side, act, 7919, 1);
    if (a === null || b === null) continue;
    let v = (a + b) / 2;
    if (act.type === 'play' || act.type === 'power') v += RZ_W.tempo; // spending mana this turn is worth a little on its own
    if (!best || v > best.v) best = { v, act };
  }
  return best && best.v > base + 0.25 ? best.act : null;
}
export const returnerChoose = lookaheadChoose;
export function aiTurn(g, side) {
  let guard = 80;
  while (guard-- > 0 && aiStep(g, side)) { /* act */ }
  if (!g.over && g.active === side && !g.pending) endTurn(g);
}
export { GAME_RULES };

// ---------- Mulligan ----------
export function mulligan(g, side, handIdxs) {
  const p = g.players[side];
  const set = new Set(handIdxs);
  const out = p.hand.filter((c, i) => set.has(i) && g.cards[c.id].type !== 'quest');
  const keep = p.hand.filter((c) => !out.includes(c));
  const fresh = [];
  for (let i = 0; i < out.length && p.deck.length; i++) fresh.push(p.deck.pop());
  p.hand = [...keep, ...fresh];
  p.deck.push(...out); shuffle(g, p.deck);
  if (out.length) emit(g, 'shuffle', { side, count: out.length });
  note(g, `${p.name} mulligans ${out.length} card(s).`);
}

// ---------- Forge (weapon refine) ----------
export const RO_REFINE_RATES = {
  1: { safe: 7, ore: 'Phracon', normal: [0, 100, 100, 100, 100, 100, 100, 100, 60, 40, 19], enriched: [0, 100, 100, 100, 100, 100, 100, 100, 90, 70, 30] },
  2: { safe: 6, ore: 'Emveretarcon', normal: [0, 100, 100, 100, 100, 100, 100, 60, 40, 20, 19], enriched: [0, 100, 100, 100, 100, 100, 100, 90, 70, 40, 30] },
  3: { safe: 5, ore: 'Oridecon', normal: [0, 100, 100, 100, 100, 100, 60, 50, 20, 20, 19], enriched: [0, 100, 100, 100, 100, 100, 90, 80, 40, 40, 30] },
  4: { safe: 4, ore: 'Oridecon', normal: [0, 100, 100, 100, 100, 60, 40, 40, 20, 20, 9], enriched: [0, 100, 100, 100, 100, 90, 70, 70, 40, 40, 20] }
};
export function refineProfile(g, side, inst, enriched) {
  const p = g.players[side], e = g.players[foe(side)], d = g.cards[inst.id];
  const lv = d.weaponLv || 3, tbl = RO_REFINE_RATES[lv] || RO_REFINE_RATES[3];
  const cur = inst.refine || 0, next = Math.min(10, cur + 1), safe = tbl.safe, isRisky = next > safe;
  const base = (enriched ? tbl.enriched[next] : tbl.normal[next]) || 0;
  const mods = [`Lv.${lv} ${enriched ? 'Enriched' : 'Normal'}: ${base}%`];
  let rate = base;
  if (isRisky) {
    if (p.baseHeroId === 'merchant') { rate += 10; mods.push('Whitesmith +10%'); }
    const hasHoly = p.baseHeroId === 'acolyte' || p.board.some((m) => !m.isLocation && (elementOf(g.cards[m.id]) === 'holy' || tribeOf(g.cards[m.id]) === 'Angel'));
    if (hasHoly) { rate += 5; mods.push('Blessing +5%'); }
    const rc = p.riskyRefines || 0;
    if (rc === 0) { rate += 5; mods.push('Fresh Anvil +5%'); } else { const pen = Math.min(20, rc * 5); rate -= pen; mods.push(`Overheat -${pen}%`); }
    if (e.board.some((m) => !m.isLocation && ['Demon', 'Undead'].includes(tribeOf(g.cards[m.id])))) { rate -= 5; mods.push('Demon/Undead Curse -5%'); }
  }
  rate = isRisky ? Math.max(5, Math.min(100, rate)) : 100;
  return { lv, ore: tbl.ore, safe, cur, next, isRisky, rate, mods, manaCost: enriched ? 2 : 1 };
}
export function doRefine(g, side, handIdx, enriched) {
  const p = g.players[side], inst = p.hand[handIdx];
  if (!inst || g.over || g.pending || g.active !== side) return null;
  const d = g.cards[inst.id]; if (d.type !== 'weapon' || (inst.refine || 0) >= 10) return null;
  const prof = refineProfile(g, side, inst, enriched);
  if (p.mana < prof.manaCost) return null;
  p.mana -= prof.manaCost; if (prof.isRisky) p.riskyRefines = (p.riskyRefines || 0) + 1;
  const roll = g.rng() * 100, ok = !prof.isRisky || roll < prof.rate;
  if (ok) {
    inst.refine = (inst.refine || 0) + 1; inst.bonusAtk = (inst.bonusAtk || 0) + 1;
    if (inst.refine === 7 || inst.refine === 10) inst.bonusDur = (inst.bonusDur || 0) + 1;
    note(g, `Refine SUCCESS! +${inst.refine} ${d.name} [${prof.rate}%]`);
  } else {
    p.hand.splice(handIdx, 1); note(g, `Refine FAILED! ${d.name} shattered! [${prof.rate}%]`);
  }
  return { ok, rate: prof.rate };
}

// ---------- UI previews (pure: simulate on a throwaway copy, never mutate g) ----------
// Hand-written copy (a JSON round trip per simulated action was the AI's main cost). Card data, quests and Deathrattle
// definitions are never mutated, so they are shared.
const copyAll = (a) => a.map((x) => ({ ...x }));
function copyPlayer(p) {
  return { ...p, deck: copyAll(p.deck), hand: copyAll(p.hand), board: copyAll(p.board), secrets: copyAll(p.secrets), graveyard: p.graveyard.slice(),
    deadFriendlyHistory: p.deadFriendlyHistory.slice(), weapon: p.weapon && { ...p.weapon }, quest: p.quest && { ...p.quest } };
}
export function previewCopy(g, side, seed) {
  const c = { ...g, players: g.players.map(copyPlayer), log: [], events: [], pending: g.pending && { ...g.pending }, pendingQ: g.pendingQ.map((x) => ({ ...x })) };
  c.rng = createSeededRng(seed);
  c.players[foe(side)].secrets = []; // never leak hidden enemy traps through a preview
  // nor the order of either deck: only a card the player put on top with Predict is known
  for (const p of c.players) {
    const top = p.deck[p.deck.length - 1], known = p.side === side && top && top.uid === p.knownTop ? p.deck.pop() : null;
    shuffle(c, p.deck); if (known) p.deck.push(known);
  }
  return c;
}
function previewDead(c, ref) {
  if (ref.kind === 'hero') return c.players[ref.side].hp <= 0;
  const f = findMinion(c, ref.uid);
  if (f) return f.m.hp <= 0;
  return !c.players.some((p) => p.hand.some((h) => h.uid === ref.uid)); // bounced back to hand is not a death
}
// Which of {target, attacker} would die if `action` happened now. Uses the real rules (spell damage,
// element bonus, armor, divine shield, poison, counter...). Random outcomes must die in every sampled run.
// action: { type: 'attack', from, target } | { type: 'power', target } | { type: 'play', hand, target } | { type: 'loc', uid, target }
export function previewLethal(g, side, action) { return previewAction(g, side, action).dies; }
// dies: refs that die in every sampled run; weak: refs that take element-advantage damage (dealDamage's +50%, min +1)
export function previewAction(g, side, action) {
  const none = { dies: [], weak: [] };
  if (!action || !action.target) return none;
  const watch = [action.target];
  if (action.type === 'attack' && action.from) watch.push(action.from);
  const runs = [], weak = [];
  for (const seed of [11, 977, 40503]) {
    try {
      const c = previewCopy(g, side, seed);
      let ok = false;
      if (action.type === 'attack') ok = attack(c, side, action.from, action.target);
      else if (action.type === 'power') ok = usePower(c, side, action.target);
      else if (action.type === 'play') ok = playCard(c, side, action.hand, action.target);
      else if (action.type === 'loc') ok = activateLocation(c, side, action.uid, action.target);
      if (ok === false) return none;
      runs.push(watch.map((r) => previewDead(c, r)));
      if (seed === 11) for (const ev of c.events) if (ev.type === 'dmg' && ev.weak && !weak.some((w) => sameRef(w, ev.ref))) weak.push(ev.ref);
    } catch { return none; }
  }
  return { dies: watch.filter((r, i) => runs.every((run) => run[i])), weak };
}
// Damage an effect would deal right now (spell damage included); null if it does not deal damage.
export function effectDamagePreview(g, side, e, isSpell) {
  if (!e || !(e.amount > 0) || (e.kind !== 'damage' && e.kind !== 'aoe')) return null;
  return e.amount + ((isSpell || e.isSpell) ? spellBonus(g, side) : 0);
}
