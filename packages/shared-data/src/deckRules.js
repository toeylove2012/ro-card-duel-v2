// Deck rules shared by the deck builder and the game server: 30 cards, class or Neutral, 2 copies (Legendary 1).
import { getCardRarity } from './economy.js';

export const DECK_SIZE = 30;
export const maxCopies = (card) => (getCardRarity(card) === 'legend' ? 1 : 2);
export function cardAllowedIn(classId, id, cards) {
  const c = Object.hasOwn(cards, id) ? cards[id] : null;
  return !!c && !c.token && c.type !== 'quest' && !id.startsWith('tok_') && !id.startsWith('sig_') && [classId, 'neutral'].includes(c.cardClass || 'neutral');
}
// ids: the 30 card ids. owns(id): does the player own this Overlord card (0.01% drop)? Returns '' or the reason it is refused.
export function deckProblem(classId, ids, cards, owns = () => false) {
  if (!Array.isArray(ids) || ids.length !== DECK_SIZE) return 'count';
  const n = {};
  for (const id of ids) {
    if (typeof id !== 'string' || !cardAllowedIn(classId, id, cards)) return 'card';
    if ((n[id] = (n[id] || 0) + 1) > maxCopies(cards[id])) return 'copies';
    if (cards[id].mvpDrop && !owns(id)) return 'mvp';
  }
  return '';
}
