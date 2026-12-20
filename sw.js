/* 마이첵 (mycheck) — Service Worker (app-shell cache-first, sync API network-first) */
var CACHE_VERSION = 'mycheck-v3';
var APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './guide/kid-today.jpg',
  './guide/kid-vocab.jpg',
  './guide/kid-rewards.jpg',
  './guide/parent-inbox.jpg',
  './guide/parent-cards.jpg'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(function (cache) {
      return cache.addAll(APP_SHELL);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      // 이전 버전 캐시(mycheck-v1 등)는 모두 삭제하고 새 캐시만 남긴다.
      return Promise.all(keys.map(function (key) {
        if (key !== CACHE_VERSION) return caches.delete(key);
        return null;
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  // Google Sheets / Apps Script sync API: always network-first, never cache the response.
  if (url.hostname.indexOf('script.google.com') >= 0 || url.hostname.indexOf('googleusercontent.com') >= 0) {
    event.respondWith(
      fetch(req).catch(function () {
        return new Response(JSON.stringify({ ok: false, offline: true }), {
          status: 503,
          headers: { 'Content-Type': 'application/json; charset=utf-8' }
        });
      })
    );
    return;
  }

  // Fonts CDN: network-first, fall back to cached copy if offline.
  if (url.hostname.indexOf('cdn.jsdelivr.net') >= 0) {
    event.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE_VERSION).then(function (cache) { cache.put(req, copy); });
        return res;
      }).catch(function () {
        return caches.match(req);
      })
    );
    return;
  }

  // App shell (same origin): cache-first, then network (and refresh cache in background).
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then(function (cached) {
        if (cached) {
          // refresh the cache copy quietly
          fetch(req).then(function (res) {
            if (res && res.ok) {
              caches.open(CACHE_VERSION).then(function (cache) { cache.put(req, res); });
            }
          }).catch(function () {});
          return cached;
        }
        return fetch(req).then(function (res) {
          if (res && res.ok) {
            var copy = res.clone();
            caches.open(CACHE_VERSION).then(function (cache) { cache.put(req, copy); });
          }
          return res;
        }).catch(function () {
          // navigation offline fallback
          if (req.mode === 'navigate') return caches.match('./index.html');
          return new Response('', { status: 504, statusText: 'offline' });
        });
      })
    );
    return;
  }
});
