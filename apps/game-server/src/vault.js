// A player's economy as the server keeps it: gold, packs, pity counters, collection. The client never sends any of these.
import { rollHearthstonePack, PACK_COST_GOLD } from '../../../packages/shared-data/src/economy.js';

export const newVault = () => ({ gold: 300, packs: 2, dust: 0, pityEpic: 0, pityLeg: 0, firstLegDone: false, packsOpened: 0, collection: {} });
// crypto randomness: Math.random() can be predicted from earlier results. Workers and Node 20+ have it as a global; Node 18 only as a module, whose name is
// put together here so that the Workers bundler does not look for it
const crypto = globalThis.crypto ?? (await import(['node', 'crypto'].join(':'))).webcrypto;
export function secureRandom() { const a = new Uint32Array(2); crypto.getRandomValues(a); return ((a[0] >>> 5) * 67108864 + (a[1] >>> 6)) / 9007199254740992; }
export function buyPack(v) {
  if (v.gold < PACK_COST_GOLD) return 'not enough gold';
  v.gold -= PACK_COST_GOLD; v.packs++; return '';
}
export function openPack(v, cards, rand = secureRandom) {
  if (v.packs < 1) return { error: 'no packs' };
  v.packs--;
  const dropped = rollHearthstonePack(v, cards, rand);
  for (const c of dropped) { const e = (v.collection[c.id] ??= { normal: 0, golden: 0 }); e[c.golden ? 'golden' : 'normal']++; }
  return { dropped };
}
export const ownsCard = (v, id) => { const e = Object.hasOwn(v.collection, id) ? v.collection[id] : null; return !!e && (e.normal || 0) + (e.golden || 0) > 0; };
