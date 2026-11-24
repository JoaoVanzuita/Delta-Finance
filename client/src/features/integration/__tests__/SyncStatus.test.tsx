import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Connection, SyncRunPage, SyncStatus } from '@/lib/api/finance'
import { SyncStatusPanel } from '@/features/integration/components/SyncStatusPanel'
import { renderWithProviders } from '@/test/render'

const CONNECTION: Connection = {
  id: 'conn-1',
  itemIdMasked: 'item…0001',
  institutionName: 'Banco Alfa',
  status: 'SYNCED',
  lastSyncAt: '2026-10-23T12:00:00Z',
  accountCount: 1,
}

const STATUS: SyncStatus = {
  integrations: [
    {
      id: 'integration-1',
      provider: 'MEU_PLUGGY',
      clientIdMasked: 'clie…0001',
      status: 'SYNCED',
      lastSyncAttemptAt: '2026-10-23T12:00:00Z',
      lastSuccessfulSyncAt: '2026-10-23T12:00:00Z',
      connectionCount: 1,
    },
  ],
  connections: [CONNECTION],
  pendingJobs: 2,
  pendingInternalMatches: 2,
}

const RUNS: SyncRunPage = {
  items: [
    {
      id: 'run-1',
      integrationId: 'integration-1',
      connectionId: 'conn-1',
      status: 'SUCCESS',
      startedAt: '2026-10-23T12:00:00Z',
      finishedAt: '2026-10-23T12:00:05Z',
      readCount: 12,
      createdCount: 3,
      updatedCount: 9,
      skippedCount: 0,
      failedCount: 0,
    },
  ],
  hasMore: false,
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

function stubApi(options: {
  readonly status?: SyncStatus
  readonly runs?: SyncRunPage
  readonly fail?: boolean
}) {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (options.fail) {
        return new Response(JSON.stringify({ code: 'INTERNAL_ERROR' }), {
          status: 500,
          headers: { 'content-type': 'application/problem+json' },
        })
      }
      if (url.includes('/sync/status')) {
        return jsonResponse(options.status ?? STATUS)
      }
      if (url.includes('/sync/runs')) {
        return jsonResponse(options.runs ?? RUNS)
      }
      return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } })
    }),
  )
}

describe('painel de sincronização', () => {
  beforeEach(() => {
    stubApi({})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('exibe estado, última tentativa, sucesso e fila sem prometer tempo real', async () => {
    renderWithProviders(<SyncStatusPanel connections={[CONNECTION]} integrationConfigured />)

    expect((await screen.findAllByText('Sincronização local concluída')).length).toBeGreaterThan(0)
    expect(screen.queryByText('Atualizado')).not.toBeInTheDocument()
    expect(
      screen.getByText(/consultar agora não atualiza a instituição de origem/i),
    ).toBeInTheDocument()

    const queue = screen.getByText('Consultas na fila').closest('div')
    expect(queue).not.toBeNull()
    expect(within(queue as HTMLElement).getByText('2')).toBeInTheDocument()

    expect(await screen.findByText('Concluída')).toBeInTheDocument()
    expect(screen.getByText(/12 lida\(s\)/i)).toBeInTheDocument()
    expect(screen.getByText(/3 nova\(s\)/i)).toBeInTheDocument()
  })

  it('mostra orientação acionável para consentimento expirado', async () => {
    const expiredConnection: Connection = {
      ...CONNECTION,
      status: 'AUTHORIZATION_EXPIRED',
      lastErrorCode: 'CONSENT_EXPIRED',
    }
    stubApi({
      status: {
        integrations: [
          {
            id: 'integration-1',
            provider: 'MEU_PLUGGY',
            status: 'AUTHORIZATION_EXPIRED',
            lastSyncAttemptAt: '2026-10-23T12:00:00Z',
            lastErrorCode: 'CONSENT_EXPIRED',
            connectionCount: 1,
          },
        ],
        connections: [expiredConnection],
        pendingJobs: 0,
      },
      runs: {
        items: [
          {
            id: 'run-2',
            status: 'AUTH_ERROR',
            startedAt: '2026-10-23T12:00:00Z',
            errorCode: 'CONSENT_EXPIRED',
          },
        ],
        hasMore: false,
      },
    })

    renderWithProviders(<SyncStatusPanel connections={[expiredConnection]} integrationConfigured />)

    expect(await screen.findByText('Ação necessária')).toBeInTheDocument()
    expect(screen.getAllByText(/consentimento bancário expirou/i).length).toBeGreaterThan(0)
    expect(await screen.findByText('Falha de autorização')).toBeInTheDocument()
    expect(screen.getAllByText(/consentimento bancário expirou/i).length).toBeGreaterThan(0)
  })

  it('não oculta frescor desconhecido real atrás de sincronização local', async () => {
    stubApi({
      status: {
        integrations: STATUS.integrations,
        connections: [CONNECTION],
        pendingJobs: 0,
        overallQuality: {
          state: 'UNKNOWN',
          reasonCode: 'PROVIDER_TIMESTAMP_MISSING',
          connectionCount: 1,
          unknownCount: 1,
        },
      },
    })

    renderWithProviders(<SyncStatusPanel connections={[CONNECTION]} integrationConfigured />)

    expect((await screen.findAllByText('Frescor da origem desconhecido')).length).toBeGreaterThan(0)
    expect(screen.getByText(/provedor não informou/i)).toBeInTheDocument()
    expect(screen.queryAllByText('Sincronização local concluída')).toHaveLength(0)
  })

  it('mantém fallback local quando não há conexões', async () => {
    stubApi({
      status: {
        integrations: STATUS.integrations,
        connections: [],
        pendingJobs: 0,
        overallQuality: {
          state: 'UNKNOWN',
          reasonCode: 'NO_CONNECTIONS',
          connectionCount: 0,
        },
      },
    })

    renderWithProviders(<SyncStatusPanel connections={[]} integrationConfigured />)

    expect((await screen.findAllByText('Sincronização local concluída')).length).toBeGreaterThan(0)
    expect(screen.queryAllByText('Frescor da origem desconhecido')).toHaveLength(0)
  })

  it('não inventa zero quando contadores de overallQuality não vieram', async () => {
    stubApi({
      status: {
        integrations: STATUS.integrations,
        connections: [CONNECTION],
        pendingJobs: 0,
        overallQuality: {
          state: 'UPDATED',
          reasonCode: 'PROVIDER_SYNC_RECENT',
          connectionCount: 1,
        },
      },
    })

    renderWithProviders(<SyncStatusPanel connections={[CONNECTION]} integrationConfigured />)

    expect((await screen.findAllByText('Provedor atualizado')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('não informado').length).toBeGreaterThanOrEqual(8)
  })

  it('exibe estado vazio de histórico e erro de carregamento', async () => {
    stubApi({ runs: { items: [], hasMore: false } })
    const { unmount } = renderWithProviders(
      <SyncStatusPanel connections={[]} integrationConfigured={false} />,
    )

    expect(await screen.findByText('Nenhuma sincronização registrada')).toBeInTheDocument()
    unmount()

    stubApi({ fail: true })
    renderWithProviders(<SyncStatusPanel connections={[]} integrationConfigured={false} />)
    await waitFor(() => expect(screen.getAllByRole('alert').length).toBeGreaterThan(0))
  })

  it('usa overallQuality e ação de cobertura sem recalcular no frontend', async () => {
    const connectionWithAction: Connection = {
      ...CONNECTION,
      quality: {
        state: 'ACTION_REQUIRED',
        reasonCode: 'COVERAGE_PENDING_AUTHORIZATION',
        action: 'AUTHORIZE_AT_BANK',
        actionRequired: true,
        coverageState: 'PARTIAL',
      },
    }
    stubApi({
      status: {
        integrations: STATUS.integrations,
        connections: [connectionWithAction],
        pendingJobs: 0,
        overallQuality: {
          state: 'ACTION_REQUIRED',
          reasonCode: 'COVERAGE_PENDING_AUTHORIZATION',
          connectionCount: 1,
          updatedCount: 0,
          possiblyOutdatedCount: 1,
          unknownCount: 2,
          importPendingCount: 3,
          partialCount: 4,
          temporaryErrorCount: 5,
          actionRequiredCount: 1,
          noDataCount: 6,
        },
      },
    })

    renderWithProviders(
      <SyncStatusPanel connections={[connectionWithAction]} integrationConfigured />,
    )

    expect(await screen.findByText(/Autorizar produtos no banco/)).toBeInTheDocument()
    expect(screen.getAllByText('Ação necessária').length).toBeGreaterThan(0)
    expect(await screen.findByText('Possivelmente desatualizado')).toBeInTheDocument()
    expect(screen.getByText('Importação pendente')).toBeInTheDocument()
    expect(screen.getByText('Sem dados')).toBeInTheDocument()
    expect(screen.queryByText('Atualizado')).not.toBeInTheDocument()
  })
})
