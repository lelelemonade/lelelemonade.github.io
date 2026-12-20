/* Stickers PWA — network-first shell so iOS Home Screen apps pick up deploys. */
const CACHE_PREFIX = 'stickers-pwa-'
const RUNTIME_CACHE = 'stickers-pwa-runtime-v2'

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== RUNTIME_CACHE)
          .map((key) => caches.delete(key)),
      )
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
  if (event.data?.type === 'CLEAR_CACHES') {
    event.waitUntil(
      caches.keys().then((keys) =>
        Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX)).map((key) => caches.delete(key))),
      ),
    )
  }
})

async function networkFirst(request) {
  try {
    const fresh = await fetch(request)
    if (fresh && fresh.ok && request.method === 'GET') {
      const cache = await caches.open(RUNTIME_CACHE)
      void cache.put(request, fresh.clone())
    }
    return fresh
  } catch (error) {
    const cached = await caches.match(request)
    if (cached) return cached
    throw error
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request)
  if (cached) return cached
  const fresh = await fetch(request)
  if (fresh && fresh.ok) {
    const cache = await caches.open(RUNTIME_CACHE)
    void cache.put(request, fresh.clone())
  }
  return fresh
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Deploy marker must never be served from Cache Storage.
  if (url.pathname.endsWith('/version.json')) {
    event.respondWith(fetch(request, { cache: 'no-store' }))
    return
  }

  const acceptsHtml = request.headers.get('accept')?.includes('text/html')
  const isDocument =
    request.mode === 'navigate' ||
    acceptsHtml ||
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('/')

  if (isDocument) {
    event.respondWith(networkFirst(request))
    return
  }

  // Fingerprinted Vite assets are safe to cache-first.
  if (url.pathname.includes('/assets/')) {
    event.respondWith(cacheFirst(request))
    return
  }

  event.respondWith(networkFirst(request))
})
