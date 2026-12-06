import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  clearAppCaches,
  clearShellCaches,
  registerServiceWorker,
  subscribeToSessionCacheCleanup,
} from '@/lib/pwa'

describe('integração da instalação', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('remove apenas os caches do shell Delta, inclusive versões antigas', async () => {
    const deleted: string[] = []
    vi.stubGlobal('caches', {
      keys: vi.fn().mockResolvedValue(['delta-shell-a', 'outro-app', 'delta-shell-b']),
      delete: vi.fn((key: string) => {
        deleted.push(key)
        return Promise.resolve(true)
      }),
    })

    await clearShellCaches()

    expect(deleted.sort()).toEqual(['delta-shell-a', 'delta-shell-b'])
  })

  it('limpa sem controlador ativo e sem Cache Storage', async () => {
    vi.stubGlobal('caches', {
      keys: vi.fn().mockResolvedValue(['delta-shell-a']),
      delete: vi.fn().mockResolvedValue(true),
    })
    await expect(clearAppCaches({ broadcast: false })).resolves.toBeUndefined()

    vi.stubGlobal('caches', undefined)
    await expect(clearAppCaches({ broadcast: false })).resolves.toBeUndefined()
  })

  it('apaga o cache diretamente mesmo quando o worker não responde', async () => {
    const deleteMock = vi.fn().mockResolvedValue(true)
    vi.stubGlobal('caches', {
      keys: vi.fn().mockResolvedValue(['delta-shell-a']),
      delete: deleteMock,
    })
    vi.stubGlobal('navigator', {
      serviceWorker: {
        controller: { postMessage: vi.fn() },
      },
    })

    await clearAppCaches({ broadcast: false, timeoutMs: 10 })

    expect(deleteMock).toHaveBeenCalledWith('delta-shell-a')
  })

  it('propaga a limpeza entre abas quando BroadcastChannel existe', () => {
    const posted: unknown[] = []
    const listeners: Array<(event: MessageEvent) => void> = []
    class FakeBroadcastChannel {
      postMessage(message: unknown) {
        posted.push(message)
      }
      addEventListener(_type: string, listener: (event: MessageEvent) => void) {
        listeners.push(listener)
      }
      removeEventListener(_type: string, listener: (event: MessageEvent) => void) {
        const index = listeners.indexOf(listener)
        if (index >= 0) listeners.splice(index, 1)
      }
      close() {}
    }
    vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel)

    let cleaned = 0
    const unsubscribe = subscribeToSessionCacheCleanup(() => {
      cleaned += 1
    })
    for (const listener of listeners) {
      listener({ data: { type: 'CLEAR_CACHES' } } as MessageEvent)
    }
    unsubscribe()

    expect(cleaned).toBe(1)
  })

  it('não registra worker no ambiente de teste/desenvolvimento', () => {
    const register = vi.fn()
    vi.stubGlobal('navigator', { serviceWorker: { register } })

    registerServiceWorker()

    expect(register).not.toHaveBeenCalled()
  })
})
