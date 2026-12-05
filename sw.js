/* RNOL Plotting Trainer — offline cache.
   Network first: when online, students always get the latest files, and
   the cache is refreshed as a side effect. Offline, the cached copy is
   served. Bump CACHE (and APP_VERSION in app.js) with every release so
   old caches are removed on activation. */
const CACHE = 'rnol-plot-v2026.2.5';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './plotmath.js',
  './exercises.js',
  './board.js',
  './app.js',
  './i18n.js',
  './lang/en.js',
  './lang/nl.js',
  './lang/de.js',
  './manifest.json',
  './RNOL-Errata.md',
  './RNOL-Errata.nl.md',
  './RNOL-Errata.de.md',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png',
];

self.addEventListener('install', (event) => {
  // No catch here: if precaching fails the install fails and the browser
  // retries later, instead of activating a worker with an empty cache.
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((resp) => {
        if (resp && resp.ok) {
          const copy = resp.clone();
          event.waitUntil(caches.open(CACHE).then((cache) => cache.put(req, copy)));
        }
        return resp;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: true }).then((cached) =>
          cached || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)
        ).then((r) => r || Response.error())
      )
  );
});
