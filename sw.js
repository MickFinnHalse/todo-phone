/*
 * Service worker: keeps the app shell (page, script, styles, icons) on the
 * device so the app opens at once, even with a weak signal. Task data is NOT
 * cached here: the app keeps its own last-seen list in localStorage and always
 * asks the server for a fresh one.
 *
 * Cache first (28 Nov 2026): the app used to ask GitHub about every file before
 * showing anything, which took seconds on a phone. Now each release's files are
 * fetched once, all together, when the new worker installs, and served from the
 * device after that. The app looks for a new worker whenever it comes into view
 * and reloads onto it, so a release still lands by itself. Bump VERSION whenever
 * any shell file changes.
 */
var VERSION = 'todo-shell-v33';
var SHELL = ['./', 'index.html', 'app.js', 'qrcode.js', 'app.css', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', function (e) {
  // cache: 'no-cache' asks GitHub for each file's current version, so one
  // release never mixes a fresh page with a script from the browser's cache.
  e.waitUntil(caches.open(VERSION).then(function (c) {
    // ?v= makes each release's request new to GitHub's edge caches too, not just to the browser.
    return c.addAll(SHELL.map(function (u) { return new Request(u + '?v=' + VERSION, { cache: 'no-cache' }); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

// Same-origin shell files: this release's saved copy first, the network only
// for anything not saved. Cross-origin requests (the Apps Script API) are left alone.
self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(caches.open(VERSION).then(function (c) {
    return c.match(e.request, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      // Not one of the app's files: the network, and the app's page only when offline.
      return fetch(e.request).catch(function (err) {
        if (e.request.mode !== 'navigate') throw err;
        return c.match('index.html', { ignoreSearch: true }).then(function (page) { if (page) return page; throw err; });
      });
    });
  }));
});
