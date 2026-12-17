// Flow Lyrics service worker: keeps the app shell available offline.
// Network-first so a new version of index.html is picked up as soon as you're online.
const V = 'flow-lyrics-v1';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // never touch Spotify / LRCLIB / album-art requests
  const key = e.request.mode === 'navigate' ? 'index.html' : e.request;
  e.respondWith((async () => {
    try {
      const r = await fetch(e.request);
      if (r.ok) (await caches.open(V)).put(key, r.clone());
      return r;
    } catch {
      const hit = await (await caches.open(V)).match(key, { ignoreSearch: true });
      return hit || Response.error();
    }
  })());
});
