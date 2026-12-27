import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARDS, HEROES, DECKS, MVP_BOSSES, ASSETS_MANIFEST, rollHearthstonePack, rollMvpCardDrop, getCardRarity } from '../../../packages/shared-data/src/index.js';
import { buildRecommended, validateStarterRecipe } from '../../../packages/shared-data/src/starterDecks.js';
import { createSeededRng } from '../../../packages/game-engine/src/index.js';
import { fuzz, aiMatches } from '../../../packages/game-engine/test/fuzz-lib.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const assetsDir = join(__dir, '../../web-client/public');

// 1. Integrity: every card of every boss deck exists, every deck is legal, every picture in the manifest is on disk
let badDeckCards = 0, missingAssets = 0;
for (const bk of MVP_BOSSES) {
  for (const cid of Object.keys(HEROES[bk].deck || {})) {
    if (!CARDS[cid]) badDeckCards++;
  }
}
// every deck in heroes.json (the balanced one of a class, and the bosses'): 30 cards, known ids, copy limits (Legendary 1, others 2)
const REMOVED = ['tk_univ_st', 'nv_steel_b', 'neu_maya', 'tk_star_f', 'neu_osiris', 'th_rolling', 'sw_autocount', 'mg_meteor'];
let badDecks = 0;
const removedLeft = REMOVED.filter((id) => CARDS[id]).length;
for (const [hk, h] of Object.entries(HEROES)) {
  if (!h.deck || !(h.selectable || MVP_BOSSES.includes(hk))) continue;
  const total = Object.values(h.deck).reduce((a, b) => a + b, 0);
  const bad = Object.entries(h.deck).some(([cid, n]) => !CARDS[cid] || REMOVED.includes(cid) || n > (getCardRarity(CARDS[cid]) === 'legend' ? 1 : 2));
  if (total !== 30 || bad) { badDecks++; console.log(`  bad deck: ${hk} (${total} cards)`); }
}
// the recommended decks, all three styles of every class: also legal for the class and free of Overlord drops
for (const [k, styles] of Object.entries(buildRecommended(HEROES, DECKS))) for (const [style, recipe] of Object.entries(styles)) {
  const errs = [...validateStarterRecipe(k, recipe, CARDS), ...Object.keys(recipe).filter((id) => REMOVED.includes(id)).map((id) => `${k}: ${id} was removed`)];
  if (errs.length) { badDecks++; console.log(`  bad deck: ${k} ${style}: ${errs.join('; ')}`); }
}
for (const rel of new Set([...Object.values(ASSETS_MANIFEST.CARD_ARTS), ...Object.values(ASSETS_MANIFEST.PORTRAITS)])) {
  if (rel.startsWith('/assets/') && !existsSync(join(assetsDir, rel))) missingAssets++;
}

// 2. Verify Hearthstone Pack Drop Rates & Pity Timers over 10,000 Packs
const rng = createSeededRng(20261220);
const st = { pityEpic: 0, pityLeg: 0, firstLegDone: false, collection: {} };
let packsWithRarePlus = 0, totalEpics = 0, totalLegs = 0, totalGoldens = 0, maxGapLeg = 0, curGapLeg = 0;
const N_PACKS = 10000;
for (let i = 0; i < N_PACKS; i++) {
  const pack = rollHearthstonePack(st, CARDS, rng);
  if (pack.some(c => c.rarity !== 'common')) packsWithRarePlus++;
  const hasLeg = pack.some(c => c.rarity === 'legend');
  if (hasLeg) { maxGapLeg = Math.max(maxGapLeg, curGapLeg + 1); curGapLeg = 0; }
  else curGapLeg++;
  for (const c of pack) {
    if (c.rarity === 'epic') totalEpics++;
    if (c.rarity === 'legend') totalLegs++;
    if (c.golden) totalGoldens++;
  }
}

// 3. Verify 0.01% RO Overlord Drop Rate over 100,000 Kills
let mvpDrops = 0;
for (let i = 0; i < 100000; i++) if (rollMvpCardDrop(rng)) mvpDrops++;

console.log('=== RO CARD DUEL v2 MONOREPO VERIFICATION ===');
console.log(`Cards: ${Object.keys(CARDS).length} | ET Overlord Bosses: ${MVP_BOSSES.length} | Bad Boss Deck Cards: ${badDeckCards} | Bad Decks: ${badDecks} | Removed Overlord-name cards left: ${removedLeft} | Missing Assets: ${missingAssets}`);
console.log(`10,000 Packs -> Rare+ Guarantee: ${(packsWithRarePlus/N_PACKS*100).toFixed(2)}% | Epics/Pack: ${(totalEpics/N_PACKS*100).toFixed(2)}% | Legs/Pack: ${(totalLegs/N_PACKS*100).toFixed(2)}% | Max Leg Pity Gap: ${maxGapLeg} (limit 40) | Golden Cards: ${totalGoldens}`);
console.log(`100,000 ET Boss Kills -> 0.01% Overlord Drops: ${mvpDrops} (${(mvpDrops/100000*100).toFixed(4)}%)`);

// 4. Real play: random legal matches + full AI matches, checking the board after every action
const rnd = fuzz(400, { seed: 20261220 }), ai = aiMatches(33), broken = [...rnd.bad, ...ai.bad];
console.log(`${rnd.games} random matches + ${ai.games} AI matches -> Broken rules: ${broken.length} | AI match length: ${ai.avgTurns.toFixed(1)} turns | Player/Enemy/Draw: ${ai.wins.p0}/${ai.wins.p1}/${ai.wins.draw}`);
broken.slice(0, 10).forEach((x) => console.log(`  ${x}`));
if (broken.length > 0 || badDeckCards > 0 || badDecks > 0 || removedLeft > 0 || missingAssets > 0 || packsWithRarePlus !== N_PACKS || maxGapLeg > 40 || mvpDrops < 1 || mvpDrops > 35) process.exit(1); // 10 Overlord drops expected
