// Official Hearthstone Pack Drop Rates, Pity Timers, Arcane Dust & 0.01% RO Overlord Drop
export const PACK_COST_GOLD = 100;
export const THREE_WIN_GOLD = 10;
export const DAILY_WIN_GOLD_CAP = 100;
export const RO_MVP_CARD_DROP_RATE = 0.0001; // Authentic classic RO 0.01% Overlord drop rate
export const MVP_GOLDEN_RATE = 0.5; // a second roll, only when an Overlord card has dropped: is it golden? (0.005% of kills in all)

export const PITY_TIMERS = {
  EPIC_MAX_PACKS: 10,
  LEGEND_FIRST_PACKS: 10,
  LEGEND_REGULAR_PACKS: 40
};

export const GOLDEN_FOIL_RATES = {
  common: 0.0165,
  rare: 0.0145,
  epic: 0.014,
  legend: 0.006
};

export const ARCANE_DUST = {
  disenchant: {
    common: { normal: 5, golden: 50 },
    rare: { normal: 20, golden: 100 },
    epic: { normal: 100, golden: 400 },
    legend: { normal: 400, golden: 1600 }
  },
  craft: {
    common: { normal: 40, golden: 400 },
    rare: { normal: 100, golden: 800 },
    epic: { normal: 400, golden: 1600 },
    legend: { normal: 1600, golden: 3200 }
  }
};

export function getCardRarity(card) {
  if (!card) return 'common';
  if (card.type === 'quest') return 'legend'; // Hearthstone quests are Legendary (quests are never in packs)
  if (card.rarity === 'legend' || card.rarity === 'legendary' || card.mvpDrop) return 'legend';
  if (card.rarity === 'epic') return 'epic';
  if (card.rarity === 'rare') return 'rare';
  if (card.rarity === 'common') return 'common';
  const cost = Number(card.cost || 0);
  if (cost >= 8) return 'legend';
  if (cost >= 6) return 'epic';
  if (cost >= 4) return 'rare';
  return 'common';
}

export function buildPackPools(cardsMap) {
  const pools = { common: [], rare: [], epic: [], legend: [] };
  for (const [id, c] of Object.entries(cardsMap)) {
    if (!c || c.type === 'quest' || c.token || c.mvpDrop || id.startsWith('tok_') || id.startsWith('sig_')) continue;
    pools[getCardRarity(c)].push(id);
  }
  return pools;
}

export function rollHearthstonePack(state, cardsMap, rand = Math.random) {
  const pools = buildPackPools(cardsMap);
  state.pityEpic = (state.pityEpic || 0) + 1;
  state.pityLeg = (state.pityLeg || 0) + 1;
  const legCap = state.firstLegDone ? PITY_TIMERS.LEGEND_REGULAR_PACKS : PITY_TIMERS.LEGEND_FIRST_PACKS;

  const rarities = [];
  for (let i = 0; i < 5; i++) {
    const r = rand();
    if (r < 0.0102) rarities.push('legend');
    else if (r < 0.0562) rarities.push('epic');
    else if (r < 0.2842) rarities.push('rare');
    else rarities.push('common');
  }
  if (!rarities.includes('legend') && state.pityLeg >= legCap) rarities[0] = 'legend';
  if (!rarities.includes('epic') && state.pityEpic >= PITY_TIMERS.EPIC_MAX_PACKS) {
    const ci = rarities.indexOf('common');
    rarities[ci !== -1 ? ci : 1] = 'epic';
  }
  if (rarities.every(x => x === 'common')) rarities[0] = 'rare';

  if (rarities.includes('legend')) { state.pityLeg = 0; state.firstLegDone = true; }
  if (rarities.includes('epic')) state.pityEpic = 0;

  for (let i = rarities.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [rarities[i], rarities[j]] = [rarities[j], rarities[i]];
  }

  const picked = [];
  for (const rar of rarities) {
    const pool = pools[rar].length ? pools[rar] : pools.common;
    let cardId;
    if (rar === 'legend') {
      const unowned = pool.filter(id => !state.collection?.[id] && !picked.some(p => p.id === id));
      const src = unowned.length ? unowned : pool;
      cardId = src[Math.floor(rand() * src.length)];
    } else {
      cardId = pool[Math.floor(rand() * pool.length)];
    }
    const golden = rand() < GOLDEN_FOIL_RATES[rar];
    picked.push({ id: cardId, rarity: rar, golden });
  }
  state.packsOpened = (state.packsOpened || 0) + 1;
  return picked;
}

export function rollMvpCardDrop(rand = Math.random) {
  return rand() < RO_MVP_CARD_DROP_RATE;
}
export const rollMvpGolden = (rand = Math.random) => rand() < MVP_GOLDEN_RATE;

// Puts a dropped Overlord card into the collection (max 1 copy). A golden one takes the place of a normal copy, which becomes dust;
// anything else over the cap becomes dust itself. Overlord cards cannot be crafted, so a golden drop is never turned into dust while the player only has the normal one.
export function grantMvpCard(s, id, golden) {
  const e = (s.collection[id] = s.collection[id] || { normal: 0, golden: 0 }), D = ARCANE_DUST.disenchant.legend, add = (n) => { s.dust = (s.dust || 0) + n; return n; };
  if (!e.normal && !e.golden) { e[golden ? 'golden' : 'normal']++; (s.newCards = s.newCards || {})[id] = 1; return { dust: 0, upgraded: false }; }
  if (golden && !e.golden) { e.normal--; e.golden++; return { dust: add(D.normal), upgraded: true }; }
  return { dust: add(golden ? D.golden : D.normal), upgraded: false };
}
