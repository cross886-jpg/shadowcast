const CACHE_NAME = 'shadowcast-v71';
// Offline audio downloads live in their own cache and must survive every shell
// update, so activate keeps these prefixes instead of wiping all other caches.
const PRESERVED_CACHE_PREFIXES = ['shadowcast-audio-'];

// 4개 학습 언어 데이터와 UI 언어 파일을 모두 미리 받아 두어, 오프라인에서도
// 언어 전환이 그대로 동작하게 한다.
const LANGS = ['es', 'en', 'ko', 'ja'];
const DATA_FILES = ['a1_part1.json', 'a1_part2.json', 'a2.json', 'b1.json', 'b2.json'];

const ASSETS = [
  './',
  './index.html',
  './privacy.html',
  './terms.html',
  './css/style.css',
  './manifest.json',
  './icons/logo.png',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './fonts/inter-latin.woff2',
  './fonts/material-symbols-outlined.woff2',
  './vendor/tailwindcss.js',
  './js/i18n.js',
  './js/storage.js',
  './js/data-loader.js',
  './js/audio-pack.js',
  './js/audio-pack-ui.js',
  './js/audio-player.js',
  './js/wake-lock.js',
  './js/media-session.js',
  './js/ui-render.js',
  './js/en-detail.js',
  './js/lang.js',
  './js/onboarding.js',
  './js/settings.js',
  './js/progress.js',
  './js/modals.js',
  './js/app.js',
  ...LANGS.map((lang) => `./i18n/${lang}.json`),
  ...LANGS.flatMap((lang) => DATA_FILES.map((file) => `./data/${lang}/${file}`))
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
  if (e.request.method !== 'GET') return;

  // Sentence audio is left to the page: cached files are played from a blob url
  // and the rest are ordinary network requests. Media requests ask for byte
  // ranges, which this cache-first handler must not answer.
  if (e.request.url.endsWith('.mp3') || e.request.destination === 'audio') return;

  e.respondWith(
    caches.match(e.request).then((res) => {
      if (res) return res;
      return fetch(e.request).then((networkRes) => {
        // 온라인에서 처음 연 파일도 다음부터는 오프라인에서 쓰도록 채워 둔다.
        if (networkRes && networkRes.ok && new URL(e.request.url).origin === self.location.origin) {
          const copy = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(e.request, copy)).catch(() => {});
        }
        return networkRes;
      });
    })
  );
});
