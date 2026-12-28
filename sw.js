// Macht die App offline nutzbar. Bei jeder neuen Version VERSION erhöhen.
const VERSION = 'dienstplan-2';
const DATEIEN = [
  './', 'index.html', 'app.css', 'manifest.webmanifest',
  'kalender.js', 'modell.js', 'speicher.js', 'export.js', 'app.js',
  'icon-180.png', 'icon-192.png', 'icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION)
    .then((c) => c.addAll(DATEIEN.map((d) => new Request(d, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((namen) => Promise.all(namen.filter((n) => n.startsWith('dienstplan-') && n !== VERSION).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(VERSION)
    .then((c) => c.match(e.request, { ignoreSearch: true }))
    .then((treffer) => treffer || fetch(e.request)));
});
