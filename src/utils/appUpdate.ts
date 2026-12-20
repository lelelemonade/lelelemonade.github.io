/**
 * Detect a newer GitHub Pages deploy and force a hard reload.
 * Especially important for iOS Home Screen web apps, where Safari can pin
 * an old HTML shell (and thus old hashed JS) despite pull-to-refresh.
 */

declare const __APP_VERSION__: string

const PENDING_KEY = 'zhongli_pending_deploy'
const POLL_MS = 5 * 60 * 1000

type VersionPayload = {
  version?: string
}

function localVersion(): string {
  try {
    return typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev'
  } catch {
    return 'dev'
  }
}

async function clearCacheStorage(): Promise<void> {
  if (!('caches' in window)) return
  const keys = await caches.keys()
  await Promise.all(keys.map((key) => caches.delete(key)))
}

async function unregisterServiceWorkers(): Promise<void> {
  if (!('serviceWorker' in navigator)) return
  const registrations = await navigator.serviceWorker.getRegistrations()
  await Promise.all(registrations.map((registration) => registration.unregister()))
}

async function tellWorkers(message: { type: string }): Promise<void> {
  if (!('serviceWorker' in navigator)) return
  const registrations = await navigator.serviceWorker.getRegistrations()
  for (const registration of registrations) {
    registration.active?.postMessage(message)
    registration.waiting?.postMessage(message)
    registration.installing?.postMessage(message)
  }
}

function withCacheBust(version: string): string {
  const url = new URL(window.location.href)
  url.searchParams.set('_deploy', version)
  return url.toString()
}

async function hardReload(remoteVersion: string): Promise<void> {
  const pending = sessionStorage.getItem(PENDING_KEY)

  await tellWorkers({ type: 'CLEAR_CACHES' })
  await clearCacheStorage()

  if (pending === remoteVersion) {
    // Already reloaded once for this deploy; nuke SW control entirely.
    sessionStorage.removeItem(PENDING_KEY)
    await unregisterServiceWorkers()
    await clearCacheStorage()
    window.location.replace(withCacheBust(remoteVersion))
    return
  }

  sessionStorage.setItem(PENDING_KEY, remoteVersion)

  if ('serviceWorker' in navigator) {
    const registrations = await navigator.serviceWorker.getRegistrations()
    await Promise.all(
      registrations.map(async (registration) => {
        registration.waiting?.postMessage({ type: 'SKIP_WAITING' })
        await registration.update()
      }),
    )
  }

  window.location.reload()
}

async function fetchRemoteVersion(): Promise<string | null> {
  try {
    const response = await fetch(`/version.json?_=${Date.now()}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) return null
    const payload = (await response.json()) as VersionPayload
    return typeof payload.version === 'string' && payload.version.length > 0
      ? payload.version
      : null
  } catch {
    return null
  }
}

async function checkForDeploy(): Promise<void> {
  const remote = await fetchRemoteVersion()
  if (!remote) return

  const local = localVersion()
  if (remote === local) {
    sessionStorage.removeItem(PENDING_KEY)
    return
  }

  await hardReload(remote)
}

async function registerServiceWorker(url: string): Promise<void> {
  const registration = await navigator.serviceWorker.register(url, {
    updateViaCache: 'none',
  })

  registration.addEventListener('updatefound', () => {
    const worker = registration.installing
    if (!worker) return
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) {
        worker.postMessage({ type: 'SKIP_WAITING' })
      }
    })
  })

  // One reload when the new worker takes control.
  let refreshing = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return
    refreshing = true
    window.location.reload()
  })

  await registration.update()
}

export type AppUpdateOptions = {
  /** Register this SW. Pass null/undefined to unregister any existing workers (main site). */
  serviceWorkerUrl?: string | null
}

/**
 * Call once from each HTML entry. Safe to call in Safari / Home Screen PWAs.
 */
export function initAppUpdates(options: AppUpdateOptions = {}): void {
  if (typeof window === 'undefined') return

  const boot = async () => {
    if ('serviceWorker' in navigator) {
      if (options.serviceWorkerUrl) {
        try {
          await registerServiceWorker(options.serviceWorkerUrl)
        } catch (error) {
          console.log('SW registration failed: ', error)
        }
      } else {
        try {
          await unregisterServiceWorkers()
          await clearCacheStorage()
        } catch (error) {
          console.log('SW cleanup failed: ', error)
        }
      }
    }

    await checkForDeploy()
  }

  if (document.readyState === 'complete') {
    void boot()
  } else {
    window.addEventListener('load', () => {
      void boot()
    })
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkForDeploy()
      if ('serviceWorker' in navigator) {
        void navigator.serviceWorker.getRegistration().then((registration) => registration?.update())
      }
    }
  })

  window.addEventListener('focus', () => {
    void checkForDeploy()
  })

  window.setInterval(() => {
    void checkForDeploy()
  }, POLL_MS)
}
