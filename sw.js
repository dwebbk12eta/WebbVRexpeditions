/**
 * Expeditions Service Worker (sw.js)
const CACHE_NAME = 'expeditions-classroom-v5';

// Core application files and external vendor libraries
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './student.html',
  './ipod.html',
  './embed.html',
  './teacher.html',
  './manifest.json',
  './teacher-manifest.json',
  './Expeditions VR Icon.png',
  'https://cdn.tailwindcss.com',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'
];

// Installation: Pre-cache core shell and libraries
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        // Use individual item adds with catch so a single offline failure doesn't abort install
        return Promise.allSettled(
          PRECACHE_ASSETS.map((asset) =>
            cache.add(asset).catch((err) => {
              console.warn(`[SW] Pre-cache skipped for: ${asset}`, err);
            })
          )
        );
      })
      .then(() => self.skipWaiting())
  );
});

// Activation: Clean up stale cache versions from previous updates
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((name) => name !== CACHE_NAME)
            .map((name) => {
              console.log(`[SW] Purging outdated cache: ${name}`);
              return caches.delete(name);
            })
        );
      })
      .then(() => self.clients.claim())
  );
});

// Fetch Interceptor: Network-First for HTML documents, Cache-First for vendor libs
self.addEventListener('fetch', (event) => {
  const request = event.request;

  // Ignore non-HTTP/HTTPS requests
  if (!request.url.startsWith('http')) {
    return;
  }

  // Bypass service worker cache for dynamic Google Apps Script API calls or WebRTC signaling
  if (
    request.url.includes('script.google.com') ||
    request.url.includes('peerjs') && request.url.includes('/id')
  ) {
    return;
  }

  const isHtml = request.headers.get('accept')?.includes('text/html') || 
                 request.url.endsWith('.html') || 
                 request.url.endsWith('/');

  if (isHtml) {
    // NETWORK-FIRST FOR HTML: Ensures latest GitHub commits are loaded instantly if online
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        })
        .catch(() => {
          // Offline fallback
          return caches.match(request).then((cached) => {
            if (cached) return cached;
            if (request.url.includes('teacher')) return caches.match('./teacher.html');
            return caches.match('./index.html');
          });
        })
    );
    return;
  }

  // STALE-WHILE-REVALIDATE FOR ASSETS (Scripts, CSS, Icons)
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const fetchPromise = fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && networkResponse.type !== 'opaque') {
            caches.open(CACHE_NAME).then((cache) => cache.put(request, networkResponse.clone()));
          }
          return networkResponse;
        })
        .catch(() => {});

      return cachedResponse || fetchPromise;
    })
  );
});
