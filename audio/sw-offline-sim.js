// TEMPORARY TEST FILE — deleted again right after the offline check.
// Registered by hand from the browser console only for the verification run, so
// it is inert in normal use. Its scope is /shadowcast/audio/, so every sentence
// MP3 request fails exactly as it would with no network, while the page itself
// keeps loading through the app's own service worker.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  event.respondWith(
    Promise.resolve(new Response('', { status: 503, statusText: 'offline simulation' }))
  );
});
