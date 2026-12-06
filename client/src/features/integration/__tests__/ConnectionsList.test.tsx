import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Connection } from '@/lib/api/finance'
import { ConnectionsList } from '@/features/integration/components/ConnectionsList'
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

function stubApi() {
  const mock = vi.fn((url: string, init: RequestInit = {}) => {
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
    const user = userEvent.setup()
    renderWithProviders(<ConnectionsList connections={[CONNECTION]} configured />)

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
    const user = userEvent.setup()
    renderWithProviders(<ConnectionsList connections={[CONNECTION]} configured />)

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

  it('define o tratamento padrão de saldos reservados da conexão', async () => {
    const fetchMock = stubApi()
    const user = userEvent.setup()
    renderWithProviders(<ConnectionsList connections={[CONNECTION]} configured />)

    await user.selectOptions(screen.getByLabelText('Saldos reservados'), 'SEPARATE_ASSET')

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/connections/conn-1/reserved-balance-treatment'),
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ treatment: 'SEPARATE_ASSET' }),
        }),
      )
    })
  })

  it('renomeia e restaura o item preservando a instituição original', async () => {
    const fetchMock = stubApi()
    const user = userEvent.setup()
    renderWithProviders(<ConnectionsList connections={[CONNECTION]} configured />)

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

  it('mostra as três referências temporais e a cobertura sem prometer atualização bancária', () => {
    stubApi()
    renderWithProviders(<ConnectionsList connections={[CONNECTION]} configured />)

    expect(screen.getByText('Instituição atualizou')).toBeInTheDocument()
    expect(screen.getByText('Delta consultou')).toBeInTheDocument()
    expect(screen.getByText('Importação concluída')).toBeInTheDocument()
    expect(screen.getByText('Dados atualizados')).toBeInTheDocument()
    expect(screen.getByText(/Dados compartilhados parciais/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Verificar dados disponíveis' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sincronizar agora' })).not.toBeInTheDocument()
    expect(
      screen.getByText(
        /Consulta e importa o que a instituição já disponibilizou. Não solicita atualização imediata à instituição./,
      ),
    ).toBeInTheDocument()
  })

  it('abre o detalhe de qualidade e cobertura por produto', async () => {
    stubApi()
    const user = userEvent.setup()
    renderWithProviders(<ConnectionsList connections={[CONNECTION]} configured />)

    await user.click(screen.getByRole('button', { name: 'Ver atualização e dados compartilhados' }))

    expect(
      await screen.findByText('Dados compartilhados e importação por produto'),
    ).toBeInTheDocument()
    expect(screen.getAllByText('Contas').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Cartões').length).toBeGreaterThan(0)
    expect(screen.getByText('Aguardando autorização')).toBeInTheDocument()
    expect(screen.getByText('Detalhes técnicos dos dados compartilhados')).toBeInTheDocument()
  })

  it('não resume cobertura desconhecida como zero produto', () => {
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
    renderWithProviders(<ConnectionsList connections={[unknown]} configured />)

    expect(screen.getByText(/Dados compartilhados não verificados/)).toBeInTheDocument()
    expect(screen.queryByText(/0 produto\(s\) conhecido/)).not.toBeInTheDocument()
  })

  it('usa não informado quando coverageSummary está ausente', () => {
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
    renderWithProviders(<ConnectionsList connections={[withoutSummary]} configured />)

    expect(screen.getByText(/Dados compartilhados não verificados/)).toBeInTheDocument()
    expect(screen.queryByText(/0 produto\(s\) conhecido/)).not.toBeInTheDocument()
  })

  it('explica preservação de dados em erro ou cobertura parcial', () => {
    stubApi()
    const partial: Connection = {
      ...CONNECTION,
      quality: {
        ...CONNECTION.quality!,
        state: 'PARTIAL',
        reasonCode: 'COVERAGE_PARTIAL',
        action: 'CHECK_AVAILABLE_DATA',
        actionRequired: false,
        coverageState: 'ERROR',
      },
    }
    renderWithProviders(<ConnectionsList connections={[partial]} configured />)

    expect(
      screen.getByText(/Os últimos dados compartilhados conhecidos continuam disponíveis/),
    ).toBeInTheDocument()
  })

  it('não tem violações de acessibilidade na CTA e no resumo', async () => {
    stubApi()
    renderWithProviders(<ConnectionsList connections={[CONNECTION]} configured />)
    await expectNoA11yViolations()
  })
})
