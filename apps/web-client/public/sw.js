// RO Card Duel service worker (offline play + fast start).
// The build (vite.config.js -> pwaPrecache) fills BUILD, SHELL and MEDIA below.
const BUILD = '__BUILD__';
const SHELL = [/*__SHELL__*/];
const MEDIA = [/*__MEDIA__*/];
const SHELL_CACHE = 'ro-shell-' + BUILD;   // new every deploy (hashed JS/CSS)
const MEDIA_CACHE = 'ro-media-v12';        // kept across deploys; bump when an image is replaced in place
const FONT_CACHE = 'ro-fonts-v1';
const KEEP = [SHELL_CACHE, MEDIA_CACHE, FONT_CACHE];
const isMedia = (u) => /\.(webp|png|jpe?g|gif|svg|mp3|ogg|wav)$/i.test(u.pathname);
// only a real 200 image / audio file is ever cached: an error page, an HTML fallback or a cut-off body must not
// become permanent black card art
const isAudio = (u) => /\.(mp3|ogg|wav)$/i.test(u.pathname);
function goodMedia(res, u) {
  if (!res || !res.ok || res.status !== 200) return false;
  const ct = (res.headers.get('Content-Type') || '').toLowerCase();
  return ct.startsWith(isAudio(u) ? 'audio/' : 'image/') || (isAudio(u) && ct === 'application/ogg');
}
const isFont = (u) => u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com';

self.addEventListener('install', (e) => {
  // all or nothing: if one file fails, this install fails too and the version already on the device stays in charge (the browser tries
  // again at its next update check). 'no-cache': never pair an old index.html from the HTTP cache with the new JS
  e.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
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
// media: cache-first, but a page retry (?_r=1 after an <img> error) skips the cache and replaces a bad entry
async function mediaFirst(req, u) {
  const c = await caches.open(MEDIA_CACHE), retry = u.searchParams.has('_r');
  const key = u.origin + u.pathname;
  if (!retry) { const hit = await c.match(key, { ignoreSearch: true }); if (hit) return hit; }
  const res = await fetch(key, { cache: retry ? 'reload' : 'default' });
  if (goodMedia(res, u)) await c.put(key, res.clone()).catch(() => {});
  else if (retry) await c.delete(key, { ignoreSearch: true }).catch(() => {});
  return res;
}
async function staleWhileRevalidate(req, name) {
  const c = await caches.open(name), hit = await c.match(req);
  const net = fetch(req).then((res) => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
  return hit || net;
}
async function navigate(req) {
  try {
    let res = await fetch(req, { cache: 'no-cache' }); // revalidate: the HTTP cache must not serve an old index.html (old JS)
    if (res.redirected) res = new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers }); // Safari refuses a redirected answer to a page load
    return res; // not stored: the offline page must stay the one that belongs to this cache's JS
  } catch {
    const c = await caches.open(SHELL_CACHE); return (await c.match('./', { ignoreSearch: true })) || (await c.match('./index.html', { ignoreSearch: true })) || Response.error();
  }
}

self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (isFont(u)) return e.respondWith(staleWhileRevalidate(r, FONT_CACHE));
  if (u.origin !== location.origin) return;
  if (r.mode === 'navigate') return e.respondWith(navigate(r));
  if (/\.(mp4|webm)$|\/audio\/bgm\//i.test(u.pathname)) return; // clips and songs are streamed in ranges: the browser's own cache handles them
  if (isMedia(u)) return e.respondWith(mediaFirst(r, u));
  e.respondWith(cacheFirst(r, SHELL_CACHE)); // hashed JS/CSS + manifest: immutable per build
});

// The page asks for the whole art set once the player has agreed to the download (pwa.js), so every picture is there offline.
self.addEventListener('message', (e) => {
  if (!e.data || e.data.type !== 'warm-media') return;
  e.waitUntil((async () => {
    const c = await caches.open(MEDIA_CACHE);
    let done = 0;
    for (const url of MEDIA) {
      try { if (!(await c.match(url, { ignoreSearch: true }))) { const res = await fetch(url); if (goodMedia(res, new URL(url, location.href))) await c.put(url, res); } } catch { /* offline: try next time */ }
      done++;
    }
    const all = await self.clients.matchAll();
    all.forEach((cl) => cl.postMessage({ type: 'warm-done', count: done }));
  })());
});
