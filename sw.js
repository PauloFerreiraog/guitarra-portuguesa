// Mudar a versão em cada publicação: é isso que leva os ficheiros novos ao telemóvel.
const VERSION = 'v4';
const PREFIX = 'guitarra-portuguesa-';
const CACHE = PREFIX + VERSION;
const FILES = [
  './', 'index.html', 'style.css', 'app.js', 'music.js',
  'fonts/barlow-semi-condensed-500.woff2', 'fonts/barlow-semi-condensed-600.woff2', 'fonts/barlow-semi-condensed-700.woff2',
  'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      // cache: 'reload' ignora a cache HTTP (o GitHub Pages guarda 10 minutos).
      .then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      // Só apaga caches desta app: a origem é partilhada com outros sites do mesmo utilizador.
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith(
    caches.open(CACHE)
      .then((cache) => cache.match(request, { ignoreSearch: true }))
      .then((cached) => cached || fetch(request)),
  );
});
