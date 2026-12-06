import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AccountsPage } from '@/features/accounts/pages/AccountsPage'
import { expectNoA11yViolations } from '@/test/axe'
import { renderWithProviders } from '@/test/render'

const ACCOUNTS = {
  items: [
    {
      id: 'acc-bank',
      type: 'BANK',
      origin: 'IMPORTED',
      institutionName: 'Banco Alfa',
      alias: 'Conta Corrente',
      currency: 'BRL',
      currentBalance: '100.00',
      status: 'ACTIVE',
      connectionStatus: 'ACTIVE',
      balanceCoverageState: 'PARTIAL',
      balanceFreshnessState: 'CURRENT',
    },
    {
      id: 'acc-cash',
      type: 'CASH',
      origin: 'MANUAL',
      institutionName: null,
      alias: 'Carteira',
      currency: 'BRL',
      currentBalance: '50.00',
      referenceBalance: '50.00',
      balanceReferenceAt: '2026-10-01T12:00:00Z',
      status: 'ACTIVE',
    },
    {
      id: 'acc-usd',
      type: 'BANK',
      origin: 'IMPORTED',
      institutionName: 'Banco Dólar',
      alias: 'Conta Dólar',
      currency: 'USD',
      currentBalance: '25.00',
      balanceReferenceAt: '2026-10-30T12:00:00Z',
      lastSyncAt: '2026-11-25T12:00:00Z',
      status: 'ACTIVE',
    },
    {
      id: 'acc-unknown',
      type: 'UNKNOWN',
      origin: 'IMPORTED',
      institutionName: 'Banco Desconhecido',
      alias: 'Conta desconhecida',
      currency: 'BRL',
      currentBalance: '999.00',
      status: 'ACTIVE',
    },
    {
      id: 'acc-inactive',
      type: 'WALLET',
      origin: 'MANUAL',
      institutionName: null,
      alias: 'Carteira antiga',
      currency: 'BRL',
      currentBalance: '999.00',
      referenceBalance: '999.00',
      status: 'INACTIVE',
    },
    {
      id: 'card-1',
      type: 'CREDIT',
      origin: 'IMPORTED',
      alias: 'Cartão',
      currency: 'BRL',
      currentBalance: '0.00',
      status: 'ACTIVE',
    },
  ],
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

const SUMMARY = {
  periodStart: '2026-10-01',
  periodEnd: '2026-10-31',
  periodResult: '0.00',
  currentBalance: '150.00',
  currentBalanceReferenceAt: '2026-10-01T12:00:00Z',
  income: '0.00',
  expenses: '0.00',
  balanceQuality: {
    coverageState: 'COMPLETE',
    coverageReason: null,
    connectionCount: 1,
    completeCount: 1,
    partialCount: 0,
    unknownCount: 0,
    errorCount: 0,
    actionRequiredCount: 0,
    temporaryErrorCount: 0,
    manualAccountCount: 1,
    freshnessState: 'CURRENT',
    freshnessReason: null,
  },
  nextInvoice: null,
  openInvoices: [],
}

function stubApi(summary = SUMMARY, accounts: unknown = ACCOUNTS) {
  const mock = vi.fn((url: string) => {
    if (url.includes('/dashboard/summary')) {
      if (url.includes('accountId=acc-cash')) {
        return jsonResponse({ ...summary, currentBalance: '50.00' })
      }
      return jsonResponse(summary)
    }
    if (url.includes('/accounts')) return jsonResponse(accounts)
    if (url.includes('/cards/overview')) {
      return jsonResponse({
        totalOutstanding: '0.00',
        totalLimit: '0.00',
        totalUsed: '0.00',
        nextDueDate: null,
        items: [],
      })
    }
    if (url.includes('/sync/status')) {
      return jsonResponse({ integrations: [], connections: [], pendingJobs: 0 })
    }
    return jsonResponse({}, 404)
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

describe('lista de contas', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    stubApi()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('consolida apenas contas ativas em BRL e agrupa por instituição', async () => {
    const user = userEvent.setup()
    renderWithProviders(<AccountsPage />, { route: '/accounts' })

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Contas e cartões' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Meu dinheiro')).not.toBeInTheDocument()
    expect(await screen.findByText(/R\$\s*150,00/)).toBeInTheDocument()
    expect(screen.getByText('Banco Alfa')).toBeInTheDocument()
    expect(screen.getAllByText('Sem instituição informada').length).toBeGreaterThan(0)
    expect(screen.getByText('Conta Corrente')).toBeInTheDocument()
    expect(screen.getByText('Carteira')).toBeInTheDocument()
    expect(screen.queryByText('Cartão')).not.toBeInTheDocument()

    await user.click(screen.getByText('Outras contas'))
    expect(screen.getByText('Conta Dólar')).toBeInTheDocument()
    expect(screen.getByText('Moeda USD')).toBeInTheDocument()
    expect(screen.getByText('Carteira antiga')).toBeInTheDocument()
    expect(screen.getByText('Conta desconhecida')).toBeInTheDocument()
    // A instituição identifica também as contas excluídas do total.
    expect(screen.getAllByText('Banco Dólar').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Banco Desconhecido').length).toBeGreaterThan(0)

    const dollarCard = screen.getByText('Conta Dólar').closest('article') as HTMLElement
    expect(within(dollarCard).getByText(/Banco Dólar/)).toBeInTheDocument()
    expect(within(dollarCard).getByText('Moeda USD')).toBeInTheDocument()
    expect(
      within(dollarCard).getAllByText(/Saldo em \d{2}\/\d{2}\/\d{4}|Data do saldo indisponível/)[0],
    ).toBeInTheDocument()
    expect(within(dollarCard).getByText('Consulta local')).toBeInTheDocument()
    expect(within(dollarCard).getByText(/30\/10\/2026/)).toBeInTheDocument()
    expect(within(dollarCard).getByText(/25\/11\/2026/)).toBeInTheDocument()

    const unknownCard = screen.getByText('Conta desconhecida').closest('article') as HTMLElement
    expect(within(unknownCard).getByText(/Banco Desconhecido/)).toBeInTheDocument()
    expect(within(unknownCard).getByText('Fora do saldo em BRL')).toBeInTheDocument()

    expect(screen.queryByText('R$ 1.249,00')).not.toBeInTheDocument()
    expect(screen.getByText(/fora do total/)).toBeInTheDocument()
  })

  it('usa o total oficial e informa referência e cobertura', async () => {
    stubApi({ ...SUMMARY, currentBalance: '175.00' })
    renderWithProviders(<AccountsPage />, { route: '/accounts' })

    expect(await screen.findByText('R$ 175,00')).toBeInTheDocument()
    expect(screen.queryByText('R$ 150,00')).not.toBeInTheDocument()
    expect(
      screen.getAllByText(/Atualizado|Atualização|Dados manuais|Dados compartilhados/).length,
    ).toBeGreaterThan(0)
    expect(screen.getAllByText(/Saldo em \d{2}\/\d{2}\/\d{4}/).length).toBeGreaterThan(0)
    expect(screen.queryByText('Disponível declarado')).not.toBeInTheDocument()
  })

  it('não tem violações WCAG 2.1 A/AA', async () => {
    renderWithProviders(<AccountsPage />, { route: '/accounts' })
    await screen.findByText(/R\$\s*150,00/)
    await expectNoA11yViolations()
  })

  it('usa “Conectar instituição” como CTA primária e preserva a conta manual', async () => {
    stubApi()
    renderWithProviders(<AccountsPage />)

    await screen.findByRole('heading', { level: 1, name: 'Contas e cartões' })
    const connect = screen.getAllByRole('link', { name: 'Conectar instituição' })[0]!
    expect(connect).toHaveAttribute(
      'href',
      '/settings/integration/connect?from=accounts&step=intro',
    )
    expect(screen.getAllByRole('link', { name: 'Nova conta manual' }).length).toBeGreaterThan(0)
  })
})

describe('cobertura por linha e seleção do agregado', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('mostra cobertura e referência na própria linha, sem derivar do estado da conexão', async () => {
    const accounts = {
      items: [
        {
          ...ACCOUNTS.items[0]!,
          id: 'acc-partial',
          alias: 'Conta parcial',
          connectionStatus: 'ACTIVE',
          balanceCoverageState: 'PARTIAL',
          balanceFreshnessState: 'POSSIBLY_OUTDATED',
        },
        {
          ...ACCOUNTS.items[0]!,
          id: 'acc-disconnected',
          alias: 'Conta desconectada',
          connectionStatus: 'ITEM_UNAVAILABLE',
          balanceCoverageState: 'ERROR',
          balanceFreshnessState: 'UNKNOWN',
          lastSyncAt: '2026-10-20T12:00:00Z',
        },
      ],
    }
    stubApi(SUMMARY, accounts)
    renderWithProviders(<AccountsPage />, { route: '/accounts' })

    const partial = (
      await screen.findByRole('heading', { level: 4, name: 'Conta parcial' })
    ).closest('article') as HTMLElement
    expect(within(partial).getByText('Dados compartilhados parciais')).toBeInTheDocument()
    expect(
      within(partial).getByText(/Atualização do banco não confirmada|Data do saldo indisponível/),
    ).toBeInTheDocument()
    expect(within(partial).getByText('Conectado')).toBeInTheDocument()

    const offline = screen
      .getByRole('heading', { level: 4, name: 'Conta desconectada' })
      .closest('article') as HTMLElement
    expect(
      within(offline).getByText('Dados compartilhados com erro de verificação'),
    ).toBeInTheDocument()
    expect(
      within(offline).getByText(/Atualização do banco não confirmada|Data do saldo indisponível/),
    ).toBeInTheDocument()
    expect(within(offline).getByText('Conexão indisponível')).toBeInTheDocument()
    expect(within(offline).getByText(/R\$\s*100,00/)).toBeInTheDocument()

    // Uma única leitura da lista e uma única leitura do agregado, independentemente do tamanho.
    const fetchMock = vi.mocked(fetch)
    const accountCalls = fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/accounts'))
    const summaryCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes('/dashboard/summary'),
    )
    expect(accountCalls).toHaveLength(1)
    expect(summaryCalls).toHaveLength(1)
  })

  it('aplica a seleção de contas ao mesmo filtro do resumo do domínio', async () => {
    const fetchMock = stubApi()
    const user = userEvent.setup()
    renderWithProviders(<AccountsPage />, { route: '/accounts' })

    expect(await screen.findByText('R$ 150,00')).toBeInTheDocument()
    expect(screen.getByText(/2 de 2 conta/)).toBeInTheDocument()

    await user.click(screen.getByLabelText('Incluir Conta Corrente no total'))

    expect((await screen.findAllByText('R$ 50,00')).length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText(/1 de 2 conta/)).toBeInTheDocument()
    expect(screen.queryByText('R$ 150,00')).not.toBeInTheDocument()
    const summaryCall = fetchMock.mock.calls.find(([url]) =>
      String(url).includes('/dashboard/summary?accountId=acc-cash'),
    )
    expect(summaryCall).toBeDefined()
  })

  it('permite tentar novamente quando a lista de contas falha', async () => {
    let fail = true
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/accounts')) {
          return fail ? jsonResponse({}, 500) : jsonResponse(ACCOUNTS)
        }
        if (url.includes('/dashboard/summary')) return jsonResponse(SUMMARY)
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderWithProviders(<AccountsPage />, { route: '/accounts' })

    expect(await screen.findByText('Não foi possível carregar as contas')).toBeInTheDocument()
    fail = false
    await user.click(screen.getAllByRole('button', { name: 'Tentar novamente' })[0]!)

    expect(await screen.findByText('R$ 150,00')).toBeInTheDocument()
    expect(screen.getByText('Conta Corrente')).toBeInTheDocument()
  })
})
