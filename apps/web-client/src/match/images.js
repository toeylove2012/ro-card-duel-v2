import { IS_IOS } from '../platform.js';

// Warm image cache. The Image objects are KEPT (strong refs) and decoded, so a card that appears later paints its art on
// the first frame instead of a dark box. It is a small LRU: decoded bitmaps are big and phones run out of memory first.
const LIMIT = IS_IOS ? 60 : typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 96 : 140;
const kept = new Map(); // url -> Image, oldest first
const pinned = new Map(); // the parts every card is made of (frames, badges, card back): never dropped
const held = new Set(); // the pictures of the running match (loadout.js): they stay until it ends
const touch = (url) => { const im = kept.get(url); if (!im) return null; kept.delete(url); kept.set(url, im); return im; };
function trim() { for (const [url, im] of kept) { if (kept.size <= LIMIT) return; if (im.ready && !held.has(url)) kept.delete(url); } } // the browser's HTTP cache still has the file
export const imageCacheSize = () => kept.size;
// loaded already: an <img decoding="sync"> of it paints together with the element around it
export const isReady = (url) => { const im = pinned.get(url) || kept.get(url); return !!(im && im.ready); };
// Loaded is not decoded: the browser drops what it has not painted for a while, and then decodes it again on the frame that needs it. This does it beforehand, off the main thread
export const wake = (urls, ms = 400) => Promise.race([Promise.all(urls.map((u) => { const im = pinned.get(u) || kept.get(u); return im && im.ready && im.decode ? im.decode().catch(() => {}) : null; })), new Promise((r) => setTimeout(r, ms))]);
// a card that was just built: resolves when every picture in it can be painted at once, frame included (`ms`: it is never waited for longer)
export const painted = (root, ms = 250) => Promise.race([Promise.all([...root.querySelectorAll('img')].map((i) => (i.decode && i.getClientRects().length ? i.decode().catch(() => {}) : null))), new Promise((r) => setTimeout(r, ms))]);
// a lost connection is not the end of a picture: it is asked for again after 0.5 and 2 seconds
const AGAIN = [500, 2000];
function load(url, map, high) {
  const old = pinned.get(url) || touch(url); if (old) return old.job; // also waits for one that is still on its way
  const im = new Image(); im.decoding = 'async'; if (high) im.fetchPriority = 'high'; map.set(url, im);
  im.job = new Promise((res) => {
    const done = () => { im.ready = true; if (map === kept) trim(); res(); };
    im.onload = () => { if (im.decode && !(IS_IOS && map === pinned)) im.decode().catch(() => {}).then(done); else done(); }; // Safari: loaded, but not all decoded at once
    let tries = 0; im.onerror = () => { if (tries >= AGAIN.length) { map.delete(url); return res(); } setTimeout(() => { if (map.get(url) === im) im.src = url; else res(); }, AGAIN[tries++]); };
    im.drop = res;
  });
  im.src = url; return im.job;
}
// the pictures of a match: kept until releaseMatch(). What the menus had decoded is let go first, so a phone never holds both
export function holdMatch(urls) { held.clear(); for (const u of urls) if (u) held.add(u); if (IS_IOS || LIMIT < 140) for (const [url, im] of kept) if (im.ready && !held.has(url)) kept.delete(url); }
export function releaseMatch() { held.clear(); trim(); }
export const loadOne = (url, high = true) => load(url, kept, high);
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
// the last net, for every screen: an <img> whose file did not come is asked for twice more, then it shows the card back instead of a dark hole
export function healImages(root, spare) {
  root.addEventListener('error', (e) => {
    const im = e.target; if (!im || im.tagName !== 'IMG') return; const src = im.dataset.src0 || im.currentSrc || im.src, n = +(im.dataset.tries || 0); if (!src || src.startsWith('data:') || n > 2) return;
    im.dataset.src0 = src; im.dataset.tries = n + 1; const next = n === 2 ? spare : src; if (n === 2 && src === spare) return; setTimeout(() => { if (im.isConnected && im.dataset.src0 === src) { im.removeAttribute('src'); im.src = next; } }, [400, 1500, 0][n]);
  }, true);
}
// every card id a card can bring into play (tokens, generated / related cards): any string field that names a card
export function relatedIds(d, cards, out = new Set()) {
  const walk = (v) => { if (typeof v === 'string') { if (cards[v] && !out.has(v)) out.add(v); } else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(d); return out;
}
