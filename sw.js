// ─── PesaIn Service Worker ───────────────────────────────────────────
const CACHE_NAME = 'pesain-v1';
const ASSETS_TO_CACHE = [
  '/',
  '/index.html',
  '/personal-info.html',
  '/work-income.html',
  '/disbursement.html',
  '/under-review.html',
  '/style.css',
  '/script.js',
  '/personal-info.js',
  '/work-income.js',
  '/disbursement.js',
  '/manifest.json',
  '/assets/icon-512.png',
  '/assets/rocket.png',
  '/assets/jar-coins.png',
  '/assets/clock-coin.png',
  '/assets/money-stack.png',
  '/assets/character.png'
];

// ── Install: cache all core assets ──────────────────────────────────
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE);
    })
  );
  self.skipWaiting();
});

// ── Activate: clean up old caches ───────────────────────────────────
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

// ── Fetch: network-first for API calls, cache-first for assets ──────
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Network-first for API / external requests
  if (url.origin !== location.origin) {
    event.respondWith(
      fetch(event.request).catch(() => caches.match(event.request))
    );
    return;
  }

  // Cache-first for local assets
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const fetchPromise = fetch(event.request).then((networkResponse) => {
        // Update cache with fresh version in background
        if (networkResponse && networkResponse.status === 200) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return networkResponse;
      }).catch(() => cached);

      return cached || fetchPromise;
    })
  );
});
