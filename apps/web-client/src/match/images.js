// Warm image cache. The Image objects are KEPT (strong refs) and decoded, so a card that appears later paints its art on
// the first frame instead of a dark box. It is a small LRU: decoded bitmaps are big and phones run out of memory first.
const LIMIT = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 60 : 110;
const kept = new Map(); // url -> Image, oldest first
const touch = (url) => { const im = kept.get(url); if (!im) return null; kept.delete(url); kept.set(url, im); return im; };
function trim() { for (const [url, im] of kept) { if (kept.size <= LIMIT) return; if (im.ready) kept.delete(url); } } // the browser's HTTP cache still has the file
export const imageCacheSize = () => kept.size;
export function preloadImages(urls, timeoutMs = 1500) {
  const jobs = [...new Set(urls.filter(Boolean))].map((u) => new Promise((res) => {
    if (touch(u)) return res();
    const im = new Image(); im.decoding = 'async'; kept.set(u, im);
    const done = () => { im.ready = true; trim(); res(); };
    im.onload = () => { if (im.decode) im.decode().catch(() => {}).then(done); else done(); };
    im.onerror = () => { kept.delete(u); res(); };
    im.src = u;
  }));
  return Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, timeoutMs))]);
}
// every card id a card can bring into play (tokens, generated / related cards): any string field that names a card
export function relatedIds(d, cards, out = new Set()) {
  const walk = (v) => { if (typeof v === 'string') { if (cards[v] && !out.has(v)) out.add(v); } else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(d); return out;
}
