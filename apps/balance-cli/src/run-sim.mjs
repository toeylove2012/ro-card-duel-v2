import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARDS, HEROES, MVP_BOSSES, ASSETS_MANIFEST, rollHearthstonePack, rollMvpCardDrop } from '../../../packages/shared-data/src/index.js';
import { createSeededRng } from '../../../packages/game-engine/src/index.js';

const __dir = dirname(fileURLToPath(import.meta.url));
const assetsDir = join(__dir, '../../web-client/public');

// 1. Integrity Audit: 283 Cards, 23 Boss Decks, 214 WebP Assets
let badDeckCards = 0, missingAssets = 0;
for (const bk of MVP_BOSSES) {
  for (const cid of Object.keys(HEROES[bk].deck || {})) {
    if (!CARDS[cid]) badDeckCards++;
  }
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

// 3. Verify 0.01% RO MVP Drop Rate over 100,000 Kills
let mvpDrops = 0;
for (let i = 0; i < 100000; i++) if (rollMvpCardDrop(rng)) mvpDrops++;

console.log('=== RO CARD DUEL v2 MONOREPO VERIFICATION ===');
console.log(`Cards: ${Object.keys(CARDS).length} | ET MVP Bosses: ${MVP_BOSSES.length} | Bad Boss Deck Cards: ${badDeckCards} | Missing Assets: ${missingAssets}`);
console.log(`10,000 Packs -> Rare+ Guarantee: ${(packsWithRarePlus/N_PACKS*100).toFixed(2)}% | Epics/Pack: ${(totalEpics/N_PACKS*100).toFixed(2)}% | Legs/Pack: ${(totalLegs/N_PACKS*100).toFixed(2)}% | Max Leg Pity Gap: ${maxGapLeg} (limit 40) | Golden Cards: ${totalGoldens}`);
console.log(`100,000 ET Boss Kills -> 0.01% MVP Drops: ${mvpDrops} (${(mvpDrops/100000*100).toFixed(4)}%)`);
if (badDeckCards > 0 || missingAssets > 0 || packsWithRarePlus !== N_PACKS || maxGapLeg > 40) process.exit(1);
