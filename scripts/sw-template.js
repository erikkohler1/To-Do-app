/* Service worker for Task Tracker.
 * This file is a template: `npm run build` fills in VERSION and PRECACHE
 * and writes the result to dist/sw.js. It only handles this site's own files —
 * requests to Supabase (sign-in, data, file storage) always go to the network.
 */
const VERSION = __VERSION__
const PRECACHE = __PRECACHE__
const CACHE = 'task-tracker-' + VERSION

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key.startsWith('task-tracker-') && key !== CACHE).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Page loads: try the network first so new deploys show up, fall back to
  // the cached app shell when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/index.html').then((cached) => cached || Response.error())),
    )
    return
  }

  // Built files have content hashes in their names, so the cached copy is always right.
  event.respondWith(caches.match(request).then((cached) => cached || fetch(request)))
})
