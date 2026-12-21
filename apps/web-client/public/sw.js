// Offline cache. Pages, scripts and data: network first (falls back to cache offline) so a new deploy is picked up at once.
// Images and audio: cache first (refreshed in the background).
const C = 'ro-duel-v2-3'; // bumped: HD art bundle replaced images in place
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  const media = /\.(webp|png|jpe?g|gif|svg|mp3|ogg|wav)(\?|$)/i.test(new URL(r.url).pathname);
  e.respondWith(caches.open(C).then(async (c) => {
    const hit = await c.match(r);
    const net = fetch(r).then((res) => { if (res.ok) c.put(r, res.clone()); return res; });
    if (media) { if (hit) { net.catch(() => {}); return hit; } return net; }
    return net.catch(() => hit || Response.error());
  }));
});
