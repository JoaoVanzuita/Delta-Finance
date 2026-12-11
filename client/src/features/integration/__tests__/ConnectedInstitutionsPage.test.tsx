import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Connection, Integration } from '@/lib/api/finance'
import { IntegrationSetupPage } from '@/features/integration/pages/IntegrationSetupPage'
import { expectNoA11yViolations } from '@/test/axe'
import { renderWithProviders } from '@/test/render'

const INTEGRATION: Integration = {
  id: 'int-1',
  provider: 'MEU_PLUGGY',
  clientIdMasked: 'clie…lice',
  status: 'ACTIVE',
  connectionCount: 1,
  connectionLimit: 5,
  connectionLimitCheckedAt: '2026-11-22',
}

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

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

function stub(connections: Connection[] = [], integration: Integration = INTEGRATION) {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      const value = String(url)
      if (value.includes('/integrations/pluggy')) return Promise.resolve(jsonResponse(integration))
      if (value.includes('/sync/status')) {
        return Promise.resolve(jsonResponse({ integrations: [], connections, pendingJobs: 0 }))
      }
      if (value.includes('/investments/sources')) {
        return Promise.resolve(
          jsonResponse({
            items: [
              {
                connectionId: 'conn-1',
                scope: 'AVAILABLE',
                resourceCount: 3,
                availableResourceCount: 3,
                pendingResourceCount: 0,
                unavailableResourceCount: 0,
                lastSyncedAt: '2026-11-23T10:00:00Z',
                resourcesCollectedAt: '2026-11-23T10:00:00Z',
              },
            ],
          }),
        )
      }
      if (value.includes('/sync/runs'))
        return Promise.resolve(jsonResponse({ items: [], hasMore: false }))
      if (value.includes('/connections/') && value.includes('/quality')) {
        return Promise.resolve(
          jsonResponse({
            summary: CONNECTION.quality,
            products: [
              {
                product: 'ACCOUNTS',
                originAvailability: 'AVAILABLE',
                importStatus: 'PENDING',
                resourceCount: 1,
                action: 'WAIT_IMPORT',
              },
            ],
          }),
        )
      }
      if (value.includes('/connections')) {
        return Promise.resolve(jsonResponse({ items: connections, hasMore: false }))
      }
      return Promise.resolve(new Response('{}', { status: 404 }))
    }),
  )
}

function renderPage(route = '/settings/integration') {
  return renderWithProviders(<IntegrationSetupPage />, { route })
}

describe('ConnectedInstitutionsPage', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('tem uma CTA primária e a configuração avançada recolhível', async () => {
    stub([])
    renderPage()

    expect(await screen.findByRole('heading', { level: 1, name: 'Conexões' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Conectar instituição' })).toHaveLength(1)
    expect(screen.getByText('Configuração Meu Pluggy')).toBeInTheDocument()
    expect(screen.getByText('Revisar credenciais')).toBeInTheDocument()
    // O formulário inline de Item ID foi absorvido pelo wizard.
    expect(screen.queryByLabelText(/itemId da conexão/i)).not.toBeInTheDocument()
    expect(screen.queryByText('Instituições conectadas')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Adicionar conexão' })).not.toBeInTheDocument()
  })

  it('não traz as frases explicativas removidas e tem uma só lista de conexões', async () => {
    const user = userEvent.setup()
    stub([CONNECTION])
    renderPage()

    await user.click(await screen.findByText('Diagnóstico'))
    const removed = [
      /Autorize instituições no Meu Pluggy e acompanhe/,
      /Datas, cobertura, histórico de execuções e credenciais/,
      /Acesso avançado às credenciais da aplicação pessoal/,
      /Consulta e importa o que a instituição já disponibilizou/,
      /últimos dados compartilhados conhecidos continuam disponíveis/,
      /também chamado de Item ID/,
      /Use ‘Conectar instituição’|Use “Conectar instituição”/,
      /Use a aplicação pessoal criada no Meu Pluggy/,
    ]
    for (const phrase of removed) expect(screen.queryByText(phrase)).not.toBeInTheDocument()
    expect(screen.getAllByRole('list', { name: /Conexões/ })).toHaveLength(1)
  })

  it('mostra a cobertura técnica de investimentos dentro do Diagnóstico', async () => {
    const user = userEvent.setup()
    stub([CONNECTION])
    renderPage()

    await user.click(await screen.findByText('Diagnóstico'))
    expect(
      await screen.findByRole('heading', { name: 'Dados compartilhados da importação' }),
    ).toBeInTheDocument()
  })

  it('mostra limite do conector com data de referência', async () => {
    stub([])
    renderPage()
    const notice = await screen.findByText(/1 de 5 conexões da modalidade Meu Pluggy/)
    expect(notice).toBeInTheDocument()
  })

  it('oferece ação de administrar quando o limite do conector é atingido', async () => {
    stub([], { ...INTEGRATION, connectionCount: 5, connectionLimit: 5 })
    renderPage()

    expect(await screen.findByText(/Limite atingido/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Administrar conexões' })).toBeInTheDocument()
  })

  it('após ?connected=1 exibe banner e resumo do resultado', async () => {
    stub([CONNECTION])
    renderPage('/settings/integration?connected=1')

    expect(await screen.findByText('Instituição conectada')).toBeInTheDocument()
    expect(await screen.findByText('Resultado da conexão')).toBeInTheDocument()
    expect(screen.getAllByText('Importação inicial em andamento').length).toBeGreaterThan(0)
  })

  it('sem location.state após reload usa a lista como fonte de verdade', async () => {
    stub([CONNECTION])
    renderPage('/settings/integration')

    expect((await screen.findAllByText('Banco Alfa')).length).toBeGreaterThan(0)
    expect(screen.getByText('Diagnóstico')).toBeInTheDocument()
    expect(screen.queryByText('Instituição conectada')).not.toBeInTheDocument()
  })

  it('não tem violações de acessibilidade', async () => {
    stub([CONNECTION])
    const { container } = renderPage('/settings/integration')
    await screen.findByRole('heading', { level: 1, name: 'Conexões' })
    await expectNoA11yViolations(container)
  })
})
