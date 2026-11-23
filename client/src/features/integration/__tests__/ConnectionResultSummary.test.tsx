import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Connection } from '@/lib/api/finance'
import { ConnectionResultSummary } from '@/features/integration/components/ConnectionResultSummary'
import { expectNoA11yViolations } from '@/test/axe'
import { renderWithProviders } from '@/test/render'

const CONNECTION: Connection = {
  id: 'conn-1',
  itemIdMasked: 'item…0001',
  institutionName: 'Banco Alfa',
  displayName: 'Banco Alfa',
  nameCustomized: false,
  status: 'ACTIVE',
  accountCount: 0,
  quality: {
    state: 'IMPORT_PENDING',
    reasonCode: 'IMPORT_PENDING',
    action: 'WAIT_IMPORT',
    actionRequired: false,
    providerLastUpdatedAt: null,
    metadataCheckedAt: '2026-11-23T10:00:00Z',
    lastImportCompletedAt: null,
    lastImportCompletedStatus: null,
    nextAutoSyncAt: null,
    coverageState: 'UNKNOWN',
  },
}

function stubQuality(detail: unknown, status = 200) {
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify(detail), {
          status,
          headers: { 'content-type': 'application/json' },
        }),
      ),
    ),
  )
}

function product(name: string, resourceCount: number) {
  return {
    product: name,
    originAvailability: 'AVAILABLE',
    importStatus: 'IMPORTED',
    resourceCount,
    availableResourceCount: resourceCount,
    pendingResourceCount: 0,
    unavailableResourceCount: 0,
    action: 'NONE',
  }
}

describe('ConnectionResultSummary', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('mostra contagens separadas e estado de importação em andamento', async () => {
    stubQuality({
      summary: CONNECTION.quality,
      products: [product('ACCOUNTS', 2), product('CREDIT_CARDS', 3)],
    })

    renderWithProviders(<ConnectionResultSummary connection={CONNECTION} />)

    expect(await screen.findByText('Importação inicial em andamento')).toBeInTheDocument()
    expect(screen.getByText('Contas encontradas no provedor')).toBeInTheDocument()
    expect(screen.getByText('Cartões encontrados no provedor')).toBeInTheDocument()
    expect(screen.getAllByText('em andamento').length).toBeGreaterThanOrEqual(3)
    expect(screen.getByText('não informado')).toBeInTheDocument()
  })

  it('não converte cobertura desconhecida em zero artificial', async () => {
    stubQuality({
      summary: { ...CONNECTION.quality, state: 'UNKNOWN', coverageState: 'UNKNOWN' },
      products: [
        {
          ...product('ACCOUNTS', 0),
          originAvailability: 'UNKNOWN',
          importStatus: 'UNKNOWN',
          resourceCount: undefined,
          availableResourceCount: undefined,
          pendingResourceCount: undefined,
          unavailableResourceCount: undefined,
        },
      ],
    })

    renderWithProviders(<ConnectionResultSummary connection={CONNECTION} />)

    expect(await screen.findByText('Dados não informados')).toBeInTheDocument()
    expect(screen.getAllByText('não informado').length).toBeGreaterThan(0)
    expect(screen.queryByText(/0 contas encontradas/i)).not.toBeInTheDocument()
  })

  it('explica importação parcial sem apagar dados', async () => {
    stubQuality({
      summary: {
        ...CONNECTION.quality,
        state: 'PARTIAL',
        action: 'CHECK_AVAILABLE_DATA',
        coverageState: 'PARTIAL',
        lastImportCompletedAt: '2026-11-23T10:05:00Z',
        lastImportCompletedStatus: 'PARTIAL',
      },
      products: [product('ACCOUNTS', 1), product('CREDIT_CARDS', 1)],
    })

    renderWithProviders(<ConnectionResultSummary connection={CONNECTION} />)

    expect(await screen.findByText('Importação parcial')).toBeInTheDocument()
    expect(
      screen.getByText(/Cobertura parcial ou desconhecida não significa ausência/),
    ).toBeInTheDocument()
  })

  it('mantém o resumo disponível quando o detalhe falha', async () => {
    stubQuality({ code: 'INTERNAL_ERROR' }, 500)

    renderWithProviders(<ConnectionResultSummary connection={CONNECTION} />)

    expect(await screen.findByText(/O detalhe de qualidade está indisponível/)).toBeInTheDocument()
    expect(screen.getByText('Banco Alfa')).toBeInTheDocument()
  })

  it('é acessível nos estados principais', async () => {
    stubQuality({ summary: CONNECTION.quality, products: [] })
    const { container } = renderWithProviders(<ConnectionResultSummary connection={CONNECTION} />)
    await screen.findByText('Resultado da conexão')
    await expectNoA11yViolations(container)
  })
})
