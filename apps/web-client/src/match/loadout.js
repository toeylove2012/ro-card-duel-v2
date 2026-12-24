// What ONE match can show, and nothing else: about 70 pictures of the game's 370. The VS screen stays until they are ready, so nobody sees a
// dark card or a missing frame. It only needs two lists of card ids, so an online match uses it as it is: give it the two decks as soon as an
// opponent is found. (Online, never send the enemy's real list to the browser, it would give the deck away: send every card of that class.)
import { relatedIds } from './images.js';

// decks: the card ids of each side, hands: the ids held at the start. Returns ids in the order they are needed; no id is in two groups.
export function matchLoadout({ decks, hands = [[], []], cards, quests = {}, jobCardId = (k) => 'job_' + k }) {
  const seen = new Set(), take = (ids) => ids.filter((id) => cards[id] && !seen.has(id) && seen.add(id));
  const first = take(hands.flat()), deck = take(decks[0].flatMap((id, i) => [id, decks[1][i]]).concat(decks[1].slice(decks[0].length)));
  const more = new Set(), known = [...first, ...deck]; for (const id of known) relatedIds(cards[id], cards, more); for (const id of [...more]) relatedIds(cards[id], cards, more); // tokens, and what they bring
  for (const id of [...known, ...more]) { const q = quests[cards[id].questId]; if (q) for (const k of [q.evolveTo, ...(q.branches || []).map((b) => b.evolveTo)]) if (k) { more.add(jobCardId(k)); if (q.reward && q.reward.token) more.add(q.reward.token); } } // the jobs a quest leads to
  return { first, deck, made: take([...more]) };
}

// Runs the groups one after the other. load(urls) resolves when all of them are in (it tries again by itself). `ready` opens the board: the first
// group is a must, the decks have `soft` ms more on a slow line, and after `hard` ms the match starts whatever happened. The last group follows quietly.
export function runLoadout({ must, deck, rest }, load, { soft = 5000, hard = 14000, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const total = Math.max(1, must.length + deck.length); let n = 0; const one = (u) => load(u).then(() => { n++; }), group = (l) => Promise.all(l.map(one));
  const a = group(must), b = a.then(() => group(deck)), all = b.then(() => Promise.all(rest.map(load)));
  return { progress: () => Math.min(1, n / total), ready: Promise.race([a.then(() => Promise.race([b, wait(soft)])), wait(hard)]), all };
}
