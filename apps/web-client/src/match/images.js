import { IS_IOS } from '../platform.js';

// Warm image cache. The Image objects are KEPT (strong refs) and decoded, so a card that appears later paints its art on
// the first frame instead of a dark box. It is a small LRU: decoded bitmaps are big and phones run out of memory first.
const LIMIT = IS_IOS ? 60 : typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 96 : 140;
const kept = new Map(); // url -> Image, oldest first
const pinned = new Map(); // the parts every card is made of (frames, badges, card back): never dropped
const touch = (url) => { const im = kept.get(url); if (!im) return null; kept.delete(url); kept.set(url, im); return im; };
function trim() { for (const [url, im] of kept) { if (kept.size <= LIMIT) return; if (im.ready) kept.delete(url); } } // the browser's HTTP cache still has the file
export const imageCacheSize = () => kept.size;
// loaded already: an <img decoding="sync"> of it paints together with the element around it
export const isReady = (url) => { const im = pinned.get(url) || kept.get(url); return !!(im && im.ready); };
function load(url, map, high) {
  const old = pinned.get(url) || touch(url); if (old) return old.job; // also waits for one that is still on its way
  const im = new Image(); im.decoding = 'async'; if (high) im.fetchPriority = 'high'; map.set(url, im);
  im.job = new Promise((res) => {
    const done = () => { im.ready = true; if (map === kept) trim(); res(); };
    im.onload = () => { if (im.decode && !(IS_IOS && map === pinned)) im.decode().catch(() => {}).then(done); else done(); }; // Safari: loaded, but not all decoded at once
    im.onerror = () => { map.delete(url); res(); };
    im.drop = res;
  });
  im.src = url; return im.job;
}
const cap = (jobs, ms) => Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, ms))]);
const uniq = (urls) => [...new Set(urls.filter(Boolean))];
export const preloadImages = (urls, timeoutMs = 1500, high = false) => cap(uniq(urls).map((u) => load(u, kept, high)), timeoutMs);
export function pinImages(urls, timeoutMs = 4000, onStep = null) {
  const list = uniq(urls); let n = 0;
  return cap(list.map((u) => load(u, pinned, true).then(() => { n++; if (onStep) onStep(n / list.length); })), timeoutMs);
}
// pictures nobody waits for any more (pages flipped past): stop them, so the page on screen gets the whole connection
export function dropPending(urls) {
  for (const u of urls) { const im = kept.get(u); if (!im || im.ready) continue; kept.delete(u); im.onload = im.onerror = null; im.removeAttribute('src'); im.drop(); }
}
// every card id a card can bring into play (tokens, generated / related cards): any string field that names a card
export function relatedIds(d, cards, out = new Set()) {
  const walk = (v) => { if (typeof v === 'string') { if (cards[v] && !out.has(v)) out.add(v); } else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(d); return out;
}
