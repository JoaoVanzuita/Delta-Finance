import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { connectionsApi } from '@/lib/api/finance'

const CONNECTION = {
  id: 'conn-1',
  itemIdMasked: 'item…0001',
  institutionName: 'Banco Alfa',
  displayName: 'Banco Alfa',
  nameCustomized: false,
  status: 'ACTIVE',
  accountCount: 0,
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('connectionsApi.addConnection', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    localStorage.clear()
    sessionStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('envia enqueueInitialImport como query param e o código somente no body', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(jsonResponse(CONNECTION)))
    vi.stubGlobal('fetch', fetchMock)

    await connectionsApi.addConnection('code-123', { enqueueInitialImport: true })

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/v1/connections?enqueueInitialImport=true')
    expect(url).not.toContain('code-123')
    expect(init.method).toBe('POST')
    expect(init.body).toBe(JSON.stringify({ itemId: 'code-123' }))
    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
  })

  it('mantém a chamada antiga compatível, sem query param', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(jsonResponse(CONNECTION)))
    vi.stubGlobal('fetch', fetchMock)

    await connectionsApi.addConnection('code-123')

    const [url] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/v1/connections')
  })
})
