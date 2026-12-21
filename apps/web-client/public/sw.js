// RO Card Duel service worker (offline play + fast start).
// The build (vite.config.js -> pwaPrecache) fills BUILD, SHELL and MEDIA below.
const BUILD = '__BUILD__';
const SHELL = [/*__SHELL__*/];
const MEDIA = [/*__MEDIA__*/];
const SHELL_CACHE = 'ro-shell-' + BUILD;   // new every deploy (hashed JS/CSS)
const MEDIA_CACHE = 'ro-media-v6';         // kept across deploys; bump when an image is replaced in place
const FONT_CACHE = 'ro-fonts-v1';
const KEEP = [SHELL_CACHE, MEDIA_CACHE, FONT_CACHE];
const isMedia = (u) => /\.(webp|png|jpe?g|gif|svg|mp3|ogg|wav)$/i.test(u.pathname);
const isFont = (u) => u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function cacheFirst(req, name) {
  const c = await caches.open(name), hit = await c.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') c.put(req, res.clone());
  return res;
}
async function staleWhileRevalidate(req, name) {
  const c = await caches.open(name), hit = await c.match(req);
  const net = fetch(req).then((res) => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
  return hit || net;
}
async function navigate(req) {
  try {
    const res = await fetch(req, { cache: 'no-cache' }); // revalidate: the HTTP cache must not serve an old index.html (old JS)
    if (res.ok) (await caches.open(SHELL_CACHE)).put('./', res.clone());
    return res;
  } catch {
    return (await caches.match('./', { ignoreSearch: true })) || (await caches.match('./index.html', { ignoreSearch: true })) || Response.error();
  }
}

self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (isFont(u)) return e.respondWith(staleWhileRevalidate(r, FONT_CACHE));
  if (u.origin !== location.origin) return;
  if (r.mode === 'navigate') return e.respondWith(navigate(r));
  if (isMedia(u)) return e.respondWith(cacheFirst(r, MEDIA_CACHE));
  e.respondWith(cacheFirst(r, SHELL_CACHE)); // hashed JS/CSS + manifest: immutable per build
});

// The page asks for the whole art set once it is idle, so the game also works offline later.
self.addEventListener('message', (e) => {
  if (!e.data || e.data.type !== 'warm-media') return;
  e.waitUntil((async () => {
    const c = await caches.open(MEDIA_CACHE);
    let done = 0;
    for (const url of MEDIA) {
      try { if (!(await c.match(url, { ignoreSearch: true }))) { const res = await fetch(url); if (res.ok) await c.put(url, res); } } catch { /* offline: try next time */ }
      done++;
    }
    const all = await self.clients.matchAll();
    all.forEach((cl) => cl.postMessage({ type: 'warm-done', count: done }));
  })());
});
