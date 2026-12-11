import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Connection } from '@/lib/api/finance'
import { ConnectionRows } from '@/features/integration/components/ConnectionRows'
import { expectNoA11yViolations } from '@/test/axe'
import { renderWithProviders } from '@/test/render'

const CONNECTION: Connection = {
  id: 'conn-1',
  itemIdMasked: 'item…0001',
  institutionName: 'Banco Alfa',
  displayName: 'Banco principal',
  nameCustomized: true,
  status: 'SYNCED',
  lastSyncAt: '2026-10-23T12:00:00Z',
  accountCount: 1,
  reservedBalanceTreatment: 'UNKNOWN',
  quality: {
    state: 'UPDATED',
    reasonCode: 'PROVIDER_SYNC_RECENT',
    action: 'NONE',
    actionRequired: false,
    providerLastUpdatedAt: '2026-10-23T11:00:00Z',
    metadataCheckedAt: '2026-10-23T12:00:00Z',
    lastImportCompletedAt: '2026-10-23T12:00:05Z',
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
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function stubApi(override?: (url: string, init: RequestInit) => Response | null) {
  const mock = vi.fn((url: string, init: RequestInit = {}) => {
    const custom = override?.(url, init)
    if (custom) return custom
    if (url.includes('/auth/csrf')) return new Response(null, { status: 204 })
    if (url.includes('/connections/conn-1/quality')) {
      return jsonResponse({
        summary: CONNECTION.quality,
        products: [
          {
            product: 'ACCOUNTS',
            originAvailability: 'AVAILABLE',
            importStatus: 'IMPORTED',
            resourceCount: 1,
            availableResourceCount: 1,
            pendingResourceCount: 0,
            unavailableResourceCount: 0,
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
            reasonCode: 'COVERAGE_PENDING_AUTHORIZATION',
            action: 'AUTHORIZE_AT_BANK',
          },
        ],
      })
    }
    if (url.includes('/connections/conn-1/reserved-balance-treatment') && init.method === 'PUT') {
      const body = JSON.parse(String(init.body)) as {
        treatment: NonNullable<Connection['reservedBalanceTreatment']>
      }
      return jsonResponse({ ...CONNECTION, reservedBalanceTreatment: body.treatment })
    }
    if (url.includes('/connections/conn-1/display-name') && init.method === 'PUT') {
      const body = JSON.parse(String(init.body)) as { displayName: string }
      return jsonResponse({ ...CONNECTION, displayName: body.displayName })
    }
    if (url.includes('/connections/conn-1/display-name') && init.method === 'DELETE') {
      return jsonResponse({
        ...CONNECTION,
        displayName: CONNECTION.institutionName,
        nameCustomized: false,
      })
    }
    if (url.includes('/connections/conn-1') && init.method === 'DELETE') {
      return new Response(null, { status: 204 })
    }
    return new Response('{}', { status: 404 })
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

async function renderRows(connection: Connection = CONNECTION) {
  const user = userEvent.setup()
  const view = renderWithProviders(<ConnectionRows connections={[connection]} configured />)
  await user.click(
    screen.getByRole('button', {
      name: `Abrir ${connection.displayName ?? connection.institutionName}`,
    }),
  )
  return { user, ...view }
}

describe('remoção de conexão', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('desativa a conexão preservando histórico e dados', async () => {
    const fetchMock = stubApi()
    const { user } = await renderRows()

    await user.click(screen.getByRole('button', { name: 'Remover' }))
    await user.click(screen.getByRole('button', { name: 'Desativar e manter dados' }))

    expect(await screen.findByText(/Conexão desativada/)).toBeInTheDocument()
    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([url, init]) => String(url).includes('/connections/conn-1') && init?.method === 'DELETE',
      )
      expect(String(call?.[0])).not.toContain('deleteHistory=true')
    })
  })

  it('exclui a conexão e apenas os dados importados por ela', async () => {
    const fetchMock = stubApi()
    const { user } = await renderRows()

    await user.click(screen.getByRole('button', { name: 'Remover' }))
    await user.click(
      screen.getByRole('checkbox', {
        name: /Entendo que as transações importadas serão apagadas/i,
      }),
    )
    await user.click(screen.getByRole('button', { name: 'Excluir conexão e dados' }))

    expect(await screen.findByText(/Conexão e dados importados removidos/)).toBeInTheDocument()
    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([url, init]) => String(url).includes('/connections/conn-1') && init?.method === 'DELETE',
      )
      expect(String(call?.[0])).toContain('deleteHistory=true')
    })
  })

  it('não oferece mais o seletor de saldos reservados na conexão', async () => {
    const fetchMock = stubApi()
    renderWithProviders(<ConnectionRows connections={[CONNECTION]} configured />)

    expect(screen.queryByLabelText('Saldos reservados')).not.toBeInTheDocument()
    expect(
      fetchMock.mock.calls.filter(([url]) => String(url).includes('/reserved-balance-treatment')),
    ).toHaveLength(0)
  })

  it('renomeia e restaura o item preservando a instituição original', async () => {
    const fetchMock = stubApi()
    const { user } = await renderRows()

    expect(screen.getByText('Instituição no Pluggy: Banco Alfa')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Renomear' }))
    const input = screen.getByLabelText('Nome de exibição')
    await user.clear(input)
    await user.type(input, 'Banco novo')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(await screen.findByText('Nome de exibição atualizado.')).toBeInTheDocument()
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/connections/conn-1/display-name'),
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ displayName: 'Banco novo' }),
        }),
      )
    })

    await user.click(screen.getByRole('button', { name: 'Restaurar nome original do Pluggy' }))

    expect(await screen.findByText('Nome original restaurado.')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/connections/conn-1/display-name'),
      expect.objectContaining({ method: 'DELETE' }),
    )
  })

  it('mostra as três referências temporais e a cobertura sem prometer atualização bancária', async () => {
    stubApi()
    await renderRows()

    expect(screen.getByText('Instituição atualizou')).toBeInTheDocument()
    expect(screen.getByText('Delta consultou')).toBeInTheDocument()
    expect(screen.getByText('Importação concluída')).toBeInTheDocument()
    expect(screen.getByText('Dados atualizados')).toBeInTheDocument()
    expect(screen.getByText(/Dados compartilhados parciais/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Verificar dados disponíveis' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sincronizar agora' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Consulta e importa o que a instituição/)).not.toBeInTheDocument()
  })

  it('abre o detalhe de qualidade e cobertura por produto', async () => {
    stubApi()
    const { user } = await renderRows()

    await user.click(screen.getByRole('button', { name: 'Ver atualização e dados compartilhados' }))

    expect(
      await screen.findByText('Dados compartilhados e importação por produto'),
    ).toBeInTheDocument()
    expect(screen.getAllByText('Contas').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Cartões').length).toBeGreaterThan(0)
    expect(screen.getByText('Aguardando autorização')).toBeInTheDocument()
    expect(screen.getByText('Detalhes técnicos dos dados compartilhados')).toBeInTheDocument()
  })

  it('não resume cobertura desconhecida como zero produto', async () => {
    stubApi()
    const unknown: Connection = {
      ...CONNECTION,
      quality: {
        ...CONNECTION.quality!,
        state: 'UNKNOWN',
        reasonCode: 'COVERAGE_UNKNOWN',
        action: 'CHECK_AVAILABLE_DATA',
        actionRequired: false,
        coverageState: 'UNKNOWN',
        coverageSummary: {
          knownProducts: 0,
          availableProducts: 0,
          pendingProducts: 0,
          unavailableProducts: 0,
          unknownProducts: 4,
        },
      },
    }
    await renderRows(unknown)

    expect(screen.getByText(/Dados compartilhados não verificados/)).toBeInTheDocument()
    expect(screen.queryByText(/0 produto\(s\) conhecido/)).not.toBeInTheDocument()
  })

  it('usa não informado quando coverageSummary está ausente', async () => {
    stubApi()
    const withoutSummary: Connection = {
      ...CONNECTION,
      quality: {
        ...CONNECTION.quality!,
        state: 'UPDATED',
        reasonCode: 'PROVIDER_SYNC_RECENT',
        action: 'NONE',
        actionRequired: false,
        coverageState: 'COMPLETE',
        coverageSummary: undefined,
      },
    }
    await renderRows(withoutSummary)

    expect(screen.getByText(/Dados compartilhados não verificados/)).toBeInTheDocument()
    expect(screen.queryByText(/0 produto\(s\) conhecido/)).not.toBeInTheDocument()
  })

  it('lista as conexões em uma só lista e abre a folha ao tocar na linha', async () => {
    stubApi()
    await renderRows()

    expect(screen.getAllByRole('list', { name: /Conexões/ })).toHaveLength(1)
    expect(screen.getByRole('dialog', { name: 'Banco principal' })).toBeInTheDocument()
  })

  it('mostra o resultado da consulta dentro da folha aberta', async () => {
    stubApi((url, init) =>
      url.includes('/connections/conn-1/sync') && init.method === 'POST'
        ? new Response(null, { status: 202 })
        : null,
    )
    const { user } = await renderRows()
    await user.click(screen.getByRole('button', { name: 'Verificar dados disponíveis' }))
    const dialog = screen.getByRole('dialog')
    expect(await within(dialog).findByText(/Consulta enfileirada/)).toBeInTheDocument()
  })

  it('mostra o erro da consulta dentro da folha aberta', async () => {
    stubApi((url, init) =>
      url.includes('/connections/conn-1/sync') && init.method === 'POST'
        ? new Response(
            JSON.stringify({ title: 'x', status: 500, detail: 'Falha ao enfileirar.' }),
            { status: 500, headers: { 'content-type': 'application/problem+json' } },
          )
        : null,
    )
    const { user } = await renderRows()
    await user.click(screen.getByRole('button', { name: 'Verificar dados disponíveis' }))
    const dialog = screen.getByRole('dialog')
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument()
  })

  it('não tem violações de acessibilidade na CTA e no resumo', async () => {
    stubApi()
    await renderRows()
    await expectNoA11yViolations()
  })
})
