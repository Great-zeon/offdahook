// Off Da Hook Salon Suites - Lightweight Network-First Service Worker
const CACHE_NAME = 'odh-static-v6';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/about.html',
  '/services.html',
  '/gallery.html',
  '/shop.html',
  '/contact.html',
  '/careers.html',
  '/privacy.html',
  '/terms.html',
  '/404.html',
  '/styles.css',
  '/main.js',
  '/assets/favicon.svg',
  '/assets/favicon-32x32.png',
  '/assets/logo-emblem.jpg',
  '/assets/offdahooklogo2.avif'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  // Never cache serverless API routes; use network-first for fresh deploys with offline cache fallback
  if (event.request.method === 'GET' && event.request.url.startsWith(self.location.origin)) {
    const reqUrl = new URL(event.request.url);
    if (reqUrl.pathname.startsWith('/api/')) return;
    event.respondWith(
      fetch(event.request).then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const clone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return networkResponse;
      }).catch(() => caches.match(event.request))
    );
  }
});
