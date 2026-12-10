const CACHE_NAME = 'shadowcast-v38';
// Offline audio downloads live in their own cache and must survive every shell
// update, so activate keeps these prefixes instead of wiping all other caches.
const PRESERVED_CACHE_PREFIXES = ['shadowcast-audio-'];
const ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './manifest.json',
  './icons/logo.png',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './fonts/inter-latin.woff2',
  './fonts/material-symbols-outlined.woff2',
  './vendor/tailwindcss.js',
  './i18n/ko.json',
  './i18n/en.json',
  './js/i18n.js',
  './js/storage.js',
  './js/data-loader.js',
  './js/audio-cache.js',
  './js/offline-audio.js',
  './js/audio-player.js',
  './js/wake-lock.js',
  './js/media-session.js',
  './js/ui-render.js',
  './js/settings.js',
  './js/progress.js',
  './js/modals.js',
  './js/app.js',
  './data/es/a1_part1.json',
  './data/es/a1_part2.json',
  './data/es/a2.json',
  './data/es/b1.json',
  './data/es/b2.json'
];

self.addEventListener('install', (e) => {
  // cache: 'reload' bypasses the browser's HTTP cache, so a new version always
  // installs the files of that deploy instead of a copy still fresh locally.
  // Request() needs an absolute url: a service worker has no document base.
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(
        ASSETS.map((asset) => new Request(new URL(asset, self.location.href).href, { cache: 'reload' }))
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && !PRESERVED_CACHE_PREFIXES.some((prefix) => k.startsWith(prefix)))
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  // Sentence audio is left to the page: cached files are played from a blob url
  // and the rest are ordinary network requests. Media requests ask for byte
  // ranges, which this cache-first handler must not answer.
  if (e.request.url.endsWith('.mp3') || e.request.destination === 'audio') return;

  e.respondWith(
    caches.match(e.request).then((res) => res || fetch(e.request))
  );
});
