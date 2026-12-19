'use strict';

const CACHE = 'repetdic-shell-v15-ios-reminders';
const assets = ['./explapp-reminders.css','./explapp-reminders.js','./', './index.html', './style.css','./explapp-base.v1.css','./explapp-ios.v1.css', './words.js', './app.js', './word-search.js', './spaced.js', './custom-decks.js', './deck-ui.js', './calendar-reminder.js',
  './manifest.webmanifest', './icon-192.png', './icon-512.png'];
const scope = self.registration.scope;
const known = new Set(assets.map(path => new URL(path, scope).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(assets.map(path => new Request(new URL(path, scope), {cache:'reload'})));
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name !== CACHE && name.startsWith('repetdic-shell-')) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  if (!known.has(url.href)) return;
  event.respondWith((async () => {
    // Read the versioned shell as a set; avoid mixing UI and script versions.
    const cache = await caches.open(CACHE);
    const cached = await cache.match(url.href);
    return cached || fetch(event.request);
  })());
});
