// Keeps a copy of the app on the device, so it opens with no connection.
// A new version downloads in the background and waits until Update now is tapped.
// tools/stamp.mjs fills in the next two values.
const VERSION = 'e9e789714cdd';
const FILES = [
  './',
  'styles.css',
  'manifest.json',
  'logo.svg',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'apple-touch-icon.png',
  'fonts/gabarito-latin-ext.woff2',
  'fonts/gabarito-latin.woff2',
  'js/app.js',
  'js/backup.js',
  'js/rules.js',
  'js/scoring.js',
  'js/state.js',
  'js/stats.js',
  'js/store.js',
  'js/ui/backup.js',
  'js/ui/chart.js',
  'js/ui/dom.js',
  'js/ui/game-detail.js',
  'js/ui/history.js',
  'js/ui/home.js',
  'js/ui/install.js',
  'js/ui/new-game.js',
  'js/ui/number-pad.js',
  'js/ui/player-stats.js',
  'js/ui/players.js',
  'js/ui/quit.js',
  'js/ui/round.js',
  'js/ui/rules.js',
  'js/ui/scoreboard.js',
];

// Other apps can share this web address, so only ever touch our own copies.
const PREFIX = 'ohhell-scorebook-';
const CACHE = PREFIX + VERSION;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => { if (event.data === 'update') self.skipWaiting(); });

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const { pathname } = new URL(request.url);
    const home = new URL(self.registration.scope).pathname;
    const found = pathname === home || pathname === home + 'index.html' ? await cache.match('./') : await cache.match(request, { ignoreSearch: true });
    return found ?? fetch(request);
  })());
});
