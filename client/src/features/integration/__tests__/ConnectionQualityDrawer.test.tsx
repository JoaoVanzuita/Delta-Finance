import { screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ConnectionQualityDrawer } from '@/features/integration/components/ConnectionQualityDrawer'
import { renderWithProviders } from '@/test/render'

const DETAIL = {
  summary: {
    state: 'PARTIAL',
    reasonCode: 'COVERAGE_PARTIAL',
    action: 'CHECK_AVAILABLE_DATA',
    actionRequired: false,
    providerLastUpdatedAt: '2026-11-23T11:00:00Z',
    metadataCheckedAt: '2026-11-23T12:00:00Z',
    providerResourcesCollectedAt: '2026-11-23T10:30:00Z',
    resourcesCheckedAt: '2026-11-23T12:00:00Z',
    lastImportCompletedAt: '2026-11-23T12:00:05Z',
    nextAutoSyncAt: null,
    coverageState: 'PARTIAL',
    coverageSummary: {
      knownProducts: 3,
      availableProducts: 1,
      pendingProducts: 1,
      unavailableProducts: 1,
      unknownProducts: 1,
    },
  },
  products: [
    {
      product: 'ACCOUNTS',
      originAvailability: 'AVAILABLE',
      importStatus: 'IMPORTED',
      resourceCount: 1,
      availableResourceCount: 1,
      pendingResourceCount: 0,
      unavailableResourceCount: 0,
      observedAt: '2026-11-23T10:30:00Z',
      checkedAt: '2026-11-23T12:00:00Z',
      reasonCode: 'PRODUCT_OK',
      action: 'NONE',
    },
    {
      product: 'CREDIT_CARDS',
      originAvailability: 'PENDING_AUTHORIZATION',
      importStatus: 'PENDING',
      resourceCount: 1,
      availableResourceCount: 0,
      pendingResourceCount: 1,
      unavailableResourceCount: 0,
      observedAt: '2026-11-23T10:30:00Z',
      checkedAt: '2026-11-23T12:00:00Z',
      errorCode: 'COVERAGE_PENDING_AUTHORIZATION',
      reasonCode: 'COVERAGE_PENDING_AUTHORIZATION',
      action: 'AUTHORIZE_AT_BANK',
    },
    {
      product: 'TRANSACTIONS',
      originAvailability: 'NOT_APPLICABLE',
      importStatus: 'IMPORTED',
      resourceCount: 0,
      availableResourceCount: 0,
      pendingResourceCount: 0,
      unavailableResourceCount: 0,
      reasonCode: 'TRANSACTIONS_NOT_A_RESOURCE',
      action: 'NONE',
    },
    {
      product: 'INVESTMENTS',
      originAvailability: 'UNKNOWN',
      importStatus: 'UNKNOWN',
      resourceCount: 0,
      availableResourceCount: 0,
      pendingResourceCount: 0,
      unavailableResourceCount: 0,
      reasonCode: 'COVERAGE_UNKNOWN',
      action: 'CHECK_AVAILABLE_DATA',
    },
  ],
}

function response(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

describe('detalhe de qualidade e cobertura', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/connections/conn-1/quality')) return response(DETAIL)
        if (url.includes('/auth/csrf')) return new Response(null, { status: 204 })
        return new Response('{}', { status: 404 })
      }),
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('mostra produtos, cobertura parcial e detalhe técnico sem zero artificial', async () => {
    renderWithProviders(
      <ConnectionQualityDrawer
        open
        connectionId="conn-1"
        connectionName="Banco Alfa"
        onClose={() => undefined}
      />,
    )

    expect(await screen.findByText('Qualidade e cobertura')).toBeInTheDocument()
    expect((await screen.findAllByText(/Cobertura parcial/)).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Aguardando autorização').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Depende de contas e cartões/).length).toBeGreaterThan(0)
    expect(screen.getByText('Detalhes técnicos da cobertura')).toBeInTheDocument()
    expect(screen.getAllByText('Autorizar produtos no banco').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Coleta:/).length).toBeGreaterThanOrEqual(3)
    expect(screen.getAllByText(/Verificação:/).length).toBeGreaterThanOrEqual(3)
    expect(screen.getByText('Investimentos')).toBeInTheDocument()
    expect(screen.getAllByText(/Cobertura não verificada/).length).toBeGreaterThan(0)
  })

  it('não exibe zero como fato quando a cobertura é desconhecida', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/connections/conn-1/quality')) {
          return response({
            summary: {
              ...DETAIL.summary,
              state: 'UNKNOWN',
              reasonCode: 'COVERAGE_UNKNOWN',
              coverageState: 'UNKNOWN',
              coverageSummary: undefined,
            },
            products: DETAIL.products.map(
              ({
                resourceCount: _resourceCount,
                availableResourceCount: _available,
                pendingResourceCount: _pending,
                unavailableResourceCount: _unavailable,
                ...product
              }) => ({
                ...product,
                originAvailability: product.product === 'ACCOUNTS' ? 'AVAILABLE' : 'UNKNOWN',
                importStatus: 'UNKNOWN',
              }),
            ),
          })
        }
        if (url.includes('/auth/csrf')) return new Response(null, { status: 204 })
        return new Response('{}', { status: 404 })
      }),
    )
    renderWithProviders(
      <ConnectionQualityDrawer
        open
        connectionId="conn-1"
        connectionName="Banco Alfa"
        onClose={() => undefined}
      />,
    )

    expect((await screen.findAllByText(/Cobertura não verificada/)).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Contagens não informadas/).length).toBeGreaterThan(0)
    expect(screen.queryByText(/undefined/)).not.toBeInTheDocument()
    expect(screen.queryByText(/0 de 0 disponível/)).not.toBeInTheDocument()
    expect(
      screen.getAllByText(/última cobertura conhecida continua disponível/i).length,
    ).toBeGreaterThan(0)
  })
})
