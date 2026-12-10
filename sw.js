const CACHE_NAME = 'shadowcast-v35';
const AUDIO_CACHE_NAME = 'shadowcast-audio-v1';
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
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== AUDIO_CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const request = e.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // 음성은 브라우저가 Range 요청(206)으로 가져오기 때문에 그대로는 캐시할 수 없다.
  // 한 번 재생된 문장은 전체 파일로 받아 저장해 두고, 다음부터는 캐시에서 바로 재생한다.
  if (url.origin === self.location.origin && url.pathname.indexOf('/audio/') !== -1) {
    e.respondWith(serveAudio(request, url));
    return;
  }

  e.respondWith(
    caches.match(request).then((res) => res || fetch(request))
  );
});

async function serveAudio(request, url) {
  const cache = await caches.open(AUDIO_CACHE_NAME);
  const cached = await cache.match(url.href);
  if (cached) return cached;

  try {
    const response = await fetch(url.href);
    if (response.ok && response.status === 200) {
      cache.put(url.href, response.clone()).catch(() => {});
    }
    return response;
  } catch (err) {
    return fetch(request);
  }
}
