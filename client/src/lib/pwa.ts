/**
 * Integração com o service worker de instalação.
 *
 * - registro apenas no build de produção, em contexto seguro e com suporte;
 * - limpeza de todos os caches do shell Delta, com ou sem controlador;
 * - coordenação entre worker e outras abas; nenhum dado financeiro é gravado.
 */

export const SHELL_CACHE_PREFIX = 'delta-shell-'
const SESSION_CHANNEL = 'delta-finance-session'
const CLEAR_MESSAGE = 'DELTA_CLEAR_CACHES'
const CLEARED_MESSAGE = 'DELTA_CACHES_CLEARED'

interface ClearAppCachesOptions {
  /** Repassa a limpeza às outras abas abertas. */
  readonly broadcast?: boolean
  readonly timeoutMs?: number
}

function hasCacheStorage(): boolean {
  return typeof caches !== 'undefined'
}

/** Apaga todas as versões do shell, atuais ou antigas. */
export async function clearShellCaches(): Promise<void> {
  if (!hasCacheStorage()) return
  const keys = await caches.keys()
  await Promise.all(
    keys.filter((key) => key.startsWith(SHELL_CACHE_PREFIX)).map((key) => caches.delete(key)),
  )
}

function askWorkerToClear(timeoutMs: number): Promise<void> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.serviceWorker ||
    !navigator.serviceWorker.controller
  ) {
    return Promise.resolve()
  }

  return new Promise((resolve) => {
    const channel = new MessageChannel()
    const timeout = window.setTimeout(() => {
      channel.port1.close()
      resolve()
    }, timeoutMs)
    channel.port1.onmessage = (event) => {
      if (event.data?.type === CLEARED_MESSAGE) {
        window.clearTimeout(timeout)
        channel.port1.close()
        resolve()
      }
    }
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : String(Date.now())
    navigator.serviceWorker.controller?.postMessage({ type: CLEAR_MESSAGE, id }, [channel.port2])
  })
}

function broadcastClear(): void {
  if (typeof BroadcastChannel === 'undefined') return
  try {
    const channel = new BroadcastChannel(SESSION_CHANNEL)
    channel.postMessage({ type: 'CLEAR_CACHES' })
    channel.close()
  } catch {
    // Sem BroadcastChannel: a aba atual ainda limpa seus próprios caches.
  }
}

/**
 * Limpeza completa usada no logout/expiração.
 *
 * A operação só resolve depois de apagar os caches diretamente e, quando há
 * controlador, de ouvir a confirmação do worker (ou atingir o limite curto).
 */
export async function clearAppCaches(options: ClearAppCachesOptions = {}): Promise<void> {
  const { broadcast = true, timeoutMs = 1500 } = options
  if (broadcast) {
    broadcastClear()
  }
  await Promise.allSettled([clearShellCaches(), askWorkerToClear(timeoutMs)])
}

/** Observa a limpeza solicitada por outra aba. */
export function subscribeToSessionCacheCleanup(onCleanup: () => void): () => void {
  if (typeof BroadcastChannel === 'undefined') {
    return () => undefined
  }
  const channel = new BroadcastChannel(SESSION_CHANNEL)
  const listener = (event: MessageEvent) => {
    if (event.data?.type === 'CLEAR_CACHES') {
      onCleanup()
    }
  }
  channel.addEventListener('message', listener)
  return () => {
    channel.removeEventListener('message', listener)
    channel.close()
  }
}

/** Registra `/sw.js` somente no build distribuído e em contexto seguro. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD) return
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  if (typeof window === 'undefined' || !window.isSecureContext) return
  void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
    // Falta de suporte ou falha de registro mantém o fluxo web normal.
  })
}
