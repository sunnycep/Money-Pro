const CACHE = 'azv-ledger-v1';
const SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/util.js',
  './js/db.js',
  './js/seed.js',
  './js/drive.js',
  './js/charts.js',
  './js/views.js',
  './js/modals.js',
  './js/app.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
  );
  self.clients.claim();
});

// Cache-first for the app shell; network for everything else (Drive/Google APIs, CDN libs get network + runtime cache).
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin === location.origin) {
    e.respondWith(
      caches.match(e.request).then(cached => cached || fetch(e.request))
    );
  } else {
    e.respondWith(
      caches.open(CACHE).then(async cache => {
        try {
          const res = await fetch(e.request);
          if (res.ok && e.request.method === 'GET') cache.put(e.request, res.clone());
          return res;
        } catch (err) {
          const cached = await cache.match(e.request);
          if (cached) return cached;
          throw err;
        }
      })
    );
  }
});

// Best-effort periodic background sync (Chrome/Android, installed PWA only).
// Not guaranteed to fire on a fixed schedule — the foreground timers in drive.js
// are the reliable path. This is a bonus for when the app is installed but closed.
self.addEventListener('periodicsync', (e) => {
  if (e.tag === 'azv-daily-backup') {
    e.waitUntil(self.clients.matchAll().then(clients => {
      clients.forEach(c => c.postMessage({ type: 'trigger-sync' }));
    }));
  }
});
