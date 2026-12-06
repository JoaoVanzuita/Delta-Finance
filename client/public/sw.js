/*
 * Service worker do Delta Finance.
 *
 * A lista de pré-cache e a versão são substituídas pelo plugin de build em
 * `vite.config.ts`. Apenas arquivos públicos do build entram no cache.
 * Nenhuma chamada de API, mutação, origem externa ou URL com consulta é
 * armazenada, enfileirada ou servida pelo worker.
 */
/* global self, caches, fetch, Response, URL */

const CACHE_PREFIX = 'delta-shell-'
const CACHE_NAME = `${CACHE_PREFIX}__DELTA_BUILD_VERSION__`
const SHELL_URL = '/index.html'
const PRECACHE = /*__DELTA_PRECACHE__*/ ['/', '/index.html']
const PRECACHE_PATHS = new Set(PRECACHE)
const CLEAR_MESSAGE = 'DELTA_CLEAR_CACHES'
const CLEARED_MESSAGE = 'DELTA_CACHES_CLEARED'

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME)
      try {
        await cache.addAll(PRECACHE)
      } catch (error) {
        // Instalação parcial não pode deixar um shell misturado versionado.
        await caches.delete(CACHE_NAME)
        throw error
      }
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      )
      await self.clients.claim()
    })(),
  )
})

function isApiRequest(pathname) {
  return pathname === '/api' || pathname.startsWith('/api/')
}

function isPublicAsset(pathname) {
  return PRECACHE_PATHS.has(pathname)
}

async function cachedShell() {
  const cache = await caches.open(CACHE_NAME)
  return (await cache.match(SHELL_URL)) || (await cache.match('/'))
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') {
    return
  }

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) {
    return
  }

  // API sai do worker antes de qualquer fallback: nunca recebe HTML offline.
  if (isApiRequest(url.pathname)) {
    return
  }

  // Consultas não viram chave de shell; o cache só usa caminhos públicos fixos.
  if (url.search) {
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          return await fetch(request)
        } catch (error) {
          const shell = await cachedShell()
          if (shell) {
            return shell
          }
          return new Response('A conexão está indisponível.', {
            status: 503,
            headers: { 'content-type': 'text/plain; charset=utf-8' },
          })
        }
      })(),
    )
    return
  }

  if (!isPublicAsset(url.pathname)) {
    return
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME)
      const cached = await cache.match(url.pathname)
      if (cached) {
        return cached
      }
      // Sem gravação em tempo de execução: a lista fechada é a única fonte do cache.
      return fetch(request)
    })(),
  )
})

self.addEventListener('message', (event) => {
  const data = event.data
  if (!data || data.type !== CLEAR_MESSAGE) {
    return
  }
  const port = event.ports && event.ports[0]
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(
        keys.filter((key) => key.startsWith(CACHE_PREFIX)).map((key) => caches.delete(key)),
      )
      if (port) {
        port.postMessage({ type: CLEARED_MESSAGE, id: data.id })
      }
      if (event.source && event.source.postMessage) {
        event.source.postMessage({ type: CLEARED_MESSAGE, id: data.id })
      }
    })(),
  )
})
