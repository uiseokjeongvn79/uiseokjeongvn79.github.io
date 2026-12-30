/* =====================================================================
   STREET JIN - offline service worker (PWA)
   ---------------------------------------------------------------------
   - Precaches the app shell on install so the game opens instantly and
     works with no network at all.
   - Navigations: network-first, falling back to the cached index.html.
   - Same-origin static files: cache-first, refreshed in the background
     (stale-while-revalidate).
   - Never touches cross-origin requests, non-GET requests, or non-http(s)
     schemes.
   Bump VERSION when you ship new web assets (old caches are deleted on
   activate).
   ===================================================================== */
'use strict';

const VERSION = 'v1';
const CACHE_PREFIX = 'street-jin-';
const CACHE = CACHE_PREFIX + VERSION;

/* Resolve a path relative to the worker's scope (the folder sw.js sits in). */
const scope = self.registration.scope;
const at = (p) => new URL(p, scope).href;

const PRECACHE = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon_192.png',
  './icons/icon_512.png',
  './icons/icon_maskable_512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) =>
        Promise.all(
          PRECACHE.map((path) =>
            cache.add(new Request(at(path), { cache: 'reload' })).catch(() => {
              /* a missing optional file must not block installation */
            })
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.indexOf(CACHE_PREFIX) === 0 && key !== CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;

  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }
  if (url.origin !== self.location.origin) return;                 // third-party: leave alone
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return;

  /* ---- App navigations: fresh HTML when online, cached shell when not ---- */
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(at('./index.html'), copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match(at('./index.html'), { ignoreSearch: true })
            .then((cached) => cached || caches.match(at('./')))
        )
    );
    return;
  }

  /* ---- Static files: cache-first, refresh in the background ---- */
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
