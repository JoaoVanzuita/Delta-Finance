import { currentCivilMonth, monthBounds } from '@/lib/format'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DashboardPage } from '@/features/dashboard/pages/DashboardPage'
import type { Connection, SyncStatus } from '@/lib/api/finance'
import { expectNoA11yViolations } from '@/test/axe'
import { renderWithProviders } from '@/test/render'

const BASE_QUALITY = {
  coverageState: 'NOT_APPLICABLE',
  coverageReason: 'NO_CONNECTED_ACCOUNTS',
  connectionCount: 0,
  completeCount: 0,
  partialCount: 0,
  unknownCount: 0,
  errorCount: 0,
  actionRequiredCount: 0,
  temporaryErrorCount: 0,
  manualAccountCount: 1,
  freshnessState: 'CURRENT',
  freshnessReason: null,
} as const

const SUMMARY = {
  periodStart: '2026-10-01',
  periodEnd: '2026-10-31',
  periodResult: '390.00',
  currentBalance: '1100.00',
  currentBalanceReferenceAt: '2026-10-23T12:00:00Z',
  income: '1000.00',
  expenses: '610.00',
  pendingCount: 0,
  pendingIncome: '0.00',
  pendingExpenses: '0.00',
  pendingInternalMatches: 0,
  lastSuccessfulSyncAt: '2026-10-23T12:00:00Z',
  cardOutstandingBalance: '310.00',
  investmentContributions: '53473.17',
  investmentWithdrawals: '0.00',
  netInvestmentContributions: '53473.17',
  investmentTrackingAvailable: true,
  balanceQuality: { ...BASE_QUALITY },
  nextInvoice: null,
  openInvoices: [],
} as const

const CATEGORIES = [
  { categoryId: 'cat-1', categoryName: 'Feira', amount: '200.00', transactionCount: 1 },
  {
    categoryId: '00000000-0000-0000-0000-000000000000',
    categoryName: 'Sem categoria',
    amount: '410.00',
    transactionCount: 3,
  },
]

const INCOME_CATEGORIES = [
  { categoryId: 'income-salary', categoryName: 'Salário', amount: '1000.00', transactionCount: 1 },
  { categoryId: 'income-others', categoryName: 'Outros', amount: '50.00', transactionCount: 1 },
]

const TIMESERIES = [
  {
    label: '03/10',
    start: '2026-10-03',
    end: '2026-10-04',
    income: '1000.00',
    expenses: '500.00',
    result: '500.00',
  },
  {
    label: '08/10',
    start: '2026-10-08',
    end: '2026-10-09',
    income: '0.00',
    expenses: '110.00',
    result: '-110.00',
  },
]

const ENTRIES = {
  items: [
    {
      id: 'entry-1',
      source: 'TRANSACTION',
      sourceId: 'entry-1',
      origin: 'MANUAL',
      occurredOn: '2026-10-03',
      amount: '-200.00',
      description: 'Feira da semana',
      categoryId: 'cat-1',
      accountId: 'acc-1',
      type: 'DEBIT',
    },
    {
      id: 'entry-2',
      source: 'INVOICE_ITEM',
      sourceId: 'entry-2',
      origin: 'MANUAL',
      occurredOn: '2026-10-07',
      amount: '-20.00',
      description: 'Juros da fatura',
      accountId: 'card-1',
      invoiceId: 'invoice-1',
      type: 'INTEREST',
    },
  ],
  hasMore: false,
}

const ACCOUNTS = {
  items: [
    {
      id: 'acc-1',
      type: 'CASH',
      origin: 'MANUAL',
      alias: 'Carteira',
      currency: 'BRL',
      currentBalance: '100.00',
      status: 'ACTIVE',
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

const CATEGORY_LIST = {
  items: [
    { id: 'cat-1', name: 'Feira', kind: 'EXPENSE', predefined: false, active: true },
    { id: 'cat-2', name: 'Salário', kind: 'INCOME', predefined: true, active: true },
  ],
}

const CONNECTION: Connection = {
  id: 'conn-1',
  institutionName: 'Banco Alfa',
  status: 'SYNCED',
  lastSyncAt: '2026-10-23T12:00:00Z',
  accountCount: 2,
}

const SYNC_STATUS: SyncStatus = {
  integrations: [
    {
      id: 'integration-1',
      provider: 'MEU_PLUGGY',
      status: 'SYNCED',
      lastSuccessfulSyncAt: '2026-10-23T12:00:00Z',
      connectionCount: 1,
    },
  ],
  connections: [CONNECTION],
  pendingJobs: 0,
  pendingInternalMatches: 0,
}

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  })
}

function LocationProbe() {
  const location = useLocation()
  return <output data-testid="location">{location.search}</output>
}

function stubApi(
  options: {
    summaryStatus?: number
    summaryDetail?: string
    summaryRevision?: string
    summaryRevisions?: readonly string[]
    contributionsConflict?: boolean
    categoriesStatus?: number
    timeseriesStatus?: number
    entriesStatus?: number
    summary?: unknown
    categories?: unknown
    timeseries?: unknown
    entries?: unknown
    syncStatus?: SyncStatus
    accounts?: unknown
    connections?: readonly Connection[]
  } = {},
) {
  let summaryCount = 0
  const mock = vi.fn((url: string) => {
    if (url.includes('/dashboard/summary')) {
      const revision =
        options.summaryRevisions?.[Math.min(summaryCount++, options.summaryRevisions.length - 1)] ??
        options.summaryRevision ??
        'rev-test'
      if (options.summaryStatus && options.summaryStatus >= 400) {
        return jsonResponse(
          {
            type: 'urn:delta-finance:error:validation',
            title: 'Validation Error',
            status: options.summaryStatus,
            code: options.summaryStatus === 422 ? 'VALIDATION_ERROR' : 'INTERNAL_ERROR',
            detail: options.summaryDetail ?? 'Falha no relatório.',
          },
          options.summaryStatus,
        )
      }
      return jsonResponse(options.summary ?? SUMMARY, 200, {
        'Spending-Revision': revision,
      })
    }
    if (url.includes('/dashboard/categories')) {
      if (options.categoriesStatus && options.categoriesStatus >= 400) {
        return jsonResponse({ code: 'INTERNAL_ERROR' }, options.categoriesStatus)
      }
      const direction = new URL(url, 'http://localhost').searchParams.get('direction')
      return jsonResponse(
        options.categories ?? (direction === 'INCOME' ? INCOME_CATEGORIES : CATEGORIES),
      )
    }
    if (url.includes('/dashboard/timeseries')) {
      if (options.timeseriesStatus && options.timeseriesStatus >= 400) {
        return jsonResponse({ code: 'INTERNAL_ERROR' }, options.timeseriesStatus)
      }
      return jsonResponse(options.timeseries ?? TIMESERIES)
    }
    if (url.includes('/reports/entries')) {
      if (
        options.contributionsConflict &&
        url.includes('view=CONTRIBUTIONS') &&
        !url.includes('expectedRevision=rev-2')
      ) {
        return jsonResponse(
          {
            type: 'urn:delta-finance:error:spending_view_changed',
            title: 'Conflict',
            status: 409,
            code: 'SPENDING_VIEW_CHANGED',
            detail: 'Os lançamentos mudaram. Abra a composição atualizada.',
          },
          409,
        )
      }
      if (options.entriesStatus && options.entriesStatus >= 400) {
        return jsonResponse({ code: 'INTERNAL_ERROR' }, options.entriesStatus)
      }
      return jsonResponse(options.entries ?? ENTRIES)
    }
    if (url.includes('/sync/status')) return jsonResponse(options.syncStatus ?? SYNC_STATUS)
    if (url.includes('/connections')) {
      return jsonResponse({ items: options.connections ?? [], hasMore: false })
    }
    if (url.includes('/accounts')) return jsonResponse(options.accounts ?? ACCOUNTS)
    if (url.includes('/categories')) return jsonResponse(CATEGORY_LIST)
    return jsonResponse({}, 404)
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

function renderPage(route = '/dashboard') {
  return renderWithProviders(
    <>
      <DashboardPage />
      <LocationProbe />
    </>,
    { route },
  )
}

function summaryCalls(mock: ReturnType<typeof stubApi>): number {
  return mock.mock.calls.filter(([url]) => String(url).includes('/dashboard/summary')).length
}

afterEach(() => {
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

describe('dashboard', () => {
  it('usa o saldo como âncora, compacta o resultado e mantém a dívida de cartões separada', async () => {
    stubApi()
    renderPage()

    expect(await screen.findByRole('heading', { level: 1, name: 'Início' })).toBeInTheDocument()
    expect(screen.queryByText('Valores em BRL')).not.toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 2, name: 'Saldo e cartões' })).toBeVisible()
    expect(screen.getByRole('heading', { level: 2, name: 'Resultado do mês' })).toBeVisible()

    expect(screen.getAllByText(/R\$\s*1\.100,00/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/R\$\s*390,00/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/R\$\s*610,00/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/R\$\s*310,00/).length).toBeGreaterThan(0)

    // Sem cards redundantes/subtítulos que repetem a área.
    expect(screen.queryByRole('heading', { name: 'Receitas' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Despesas' })).not.toBeInTheDocument()
    expect(screen.queryByText('Aportes no período')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Ver aportes' })).not.toBeInTheDocument()
    expect(screen.getByText(/Entrou/)).toBeInTheDocument()
    expect(screen.getByText(/Saiu/)).toBeInTheDocument()
    expect(screen.getByText(/Sobrou/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Acompanhar cartões' })).toHaveAttribute(
      'href',
      '/cards',
    )
    expect(document.querySelectorAll('[data-dashboard-block]').length).toBeLessThanOrEqual(6)
  })

  it('mostra parcialidade e frescor em selos compactos, sem legenda técnica', async () => {
    stubApi({
      summary: {
        ...SUMMARY,
        expenseQuality: {
          coverage: 'PARTIAL',
          freshness: 'CURRENT',
          reason: 'COVERAGE_PARTIAL',
          sourceCount: 1,
        },
        balanceQuality: {
          ...BASE_QUALITY,
          coverageState: 'PARTIAL',
          coverageReason: 'COVERAGE_PARTIAL',
          connectionCount: 1,
          partialCount: 1,
          freshnessState: 'POSSIBLY_OUTDATED',
          freshnessReason: 'REFERENCE_STALE',
        },
      },
      syncStatus: {
        ...SYNC_STATUS,
        connections: [{ ...CONNECTION, lastSyncAt: new Date().toISOString() }],
      },
    })
    renderPage()

    expect(await screen.findByText('Dados possivelmente desatualizados')).toBeVisible()
    expect(screen.getByText('Dados parciais')).toBeVisible()
    expect(screen.queryByText(/Referência dos saldos/)).not.toBeInTheDocument()
    expect(screen.queryByText('Cobertura parcial')).not.toBeInTheDocument()
    expect(screen.queryByText(/saldo total/i)).not.toBeInTheDocument()
  })

  it('mantém cobertura e frescor independentes na matriz SC-007', async () => {
    stubApi({
      summary: {
        ...SUMMARY,
        balanceQuality: {
          ...BASE_QUALITY,
          coverageState: 'UNKNOWN',
          coverageReason: 'COVERAGE_UNKNOWN',
          connectionCount: 1,
          unknownCount: 1,
          freshnessState: 'UNKNOWN',
          freshnessReason: 'REFERENCE_MISSING',
        },
      },
      syncStatus: {
        ...SYNC_STATUS,
        connections: [{ ...CONNECTION, lastSyncAt: new Date().toISOString() }],
      },
    })
    const { unmount } = renderPage('/dashboard?month=2026-10')

    expect(await screen.findByText('Atualização desconhecida')).toBeVisible()
    expect(screen.queryByText(/saldo total/i)).not.toBeInTheDocument()
    unmount()

    stubApi({
      summary: {
        ...SUMMARY,
        balanceQuality: {
          ...BASE_QUALITY,
          coverageState: 'COMPLETE',
          coverageReason: null,
          connectionCount: 1,
          completeCount: 1,
          freshnessState: 'POSSIBLY_OUTDATED',
          freshnessReason: 'PROVIDER_SYNC_OUTDATED',
        },
      },
      syncStatus: {
        ...SYNC_STATUS,
        connections: [{ ...CONNECTION, lastSyncAt: new Date().toISOString() }],
      },
    })
    renderPage()
    expect(screen.queryByText('Cobertura completa')).not.toBeInTheDocument()
    expect(await screen.findByText('Dados possivelmente desatualizados')).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Revisar cobertura' })).not.toBeInTheDocument()
  })

  it('atenção recebe fatura próxima com uma única ação e não inclui “sem categoria”', async () => {
    stubApi({
      summary: {
        ...SUMMARY,
        nextInvoice: {
          invoiceId: 'invoice-1',
          cardAccountId: 'card-1',
          cardLabel: 'Cartão Alfa',
          dueDate: '2026-10-25',
          outstanding: '220.00',
          status: 'OPEN',
          overdue: false,
          daysUntilDue: 2,
        },
      },
    })
    renderPage()

    const attention = (await screen.findByRole('heading', { name: 'Precisa de atenção' })).closest(
      'section',
    ) as HTMLElement
    expect(within(attention).getByText('Fatura de Cartão Alfa')).toBeVisible()
    expect(within(attention).getByText('Vence em 2 dias.', { exact: false })).toBeVisible()
    expect(within(attention).getByText(/Vencimento em 25\/10\/2026/)).toBeVisible()
    expect(within(attention).getByRole('link', { name: 'Revisar fatura' })).toHaveAttribute(
      'href',
      '/invoices/invoice-1',
    )
    expect(within(attention).queryByText(/sem categoria/i)).not.toBeInTheDocument()
    expect(attention).toHaveAttribute('data-dashboard-block', 'attention')
  })

  it('sem pendências acionáveis mostra status compacto, sem bloco de atenção', async () => {
    stubApi({
      summary: {
        ...SUMMARY,
        pendingCount: 0,
        pendingInternalMatches: 0,
        nextInvoice: null,
        balanceQuality: {
          ...BASE_QUALITY,
          coverageState: 'COMPLETE',
          coverageReason: null,
          connectionCount: 1,
          completeCount: 1,
        },
      },
    })
    renderPage()

    expect(await screen.findByText(/Tudo em dia/)).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'Precisa de atenção' })).not.toBeInTheDocument()
    expect(document.querySelector('[data-dashboard-block="attention"]')).toBeNull()
  })

  it('mostra um único gráfico por vez e alterna evolução, despesas e receitas', async () => {
    const fetchMock = stubApi()
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Ver análise' }))
    expect(
      await screen.findByRole('img', { name: /Evolução de receitas, despesas, resultado/i }),
    ).toBeVisible()
    expect(screen.queryAllByRole('img', { name: /Composição de/ })).toHaveLength(0)

    await user.click(screen.getByRole('tab', { name: 'Despesas' }))
    expect(await screen.findByRole('img', { name: /Composição de despesas/i })).toBeVisible()
    expect(screen.queryByRole('img', { name: /Evolução de receitas/i })).not.toBeInTheDocument()
    expect(screen.queryByText(/Total de despesas no período/)).not.toBeInTheDocument()
    expect(screen.getByRole('table', { name: /Despesas por categoria/i })).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Receitas' }))
    expect(await screen.findByRole('img', { name: /Composição de receitas/i })).toBeVisible()
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url]) =>
            String(url).includes('/dashboard/categories') &&
            String(url).includes('direction=INCOME'),
        ),
      ).toBe(true)
    })
  })

  it('abre drill-down por categoria sem refazer o resumo', async () => {
    const fetchMock = stubApi()
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Ver análise' }))
    await user.click(await screen.findByRole('tab', { name: 'Despesas' }))
    const callsBefore = summaryCalls(fetchMock)
    await user.click(await screen.findByRole('button', { name: /Feira/ }))

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'Categoria: Feira' })).toBeInTheDocument()
    })
    const categoryDialog = screen.getByRole('dialog', { name: 'Categoria: Feira' })
    expect(within(categoryDialog).getByText(/das despesas/)).toBeVisible()
    expect(within(categoryDialog).getByText('Feira da semana')).toBeVisible()
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('categoryId=cat-1'))).toBe(
      true,
    )
    expect(summaryCalls(fetchMock)).toBe(callsBefore)
  })

  it('drawer de despesa mostra +50/−30, origem e detalhes sem repetir total', async () => {
    stubApi({
      entries: {
        items: [
          {
            id: 'line-1',
            lineId: 'line-1',
            source: 'TRANSACTION',
            sourceType: 'TRANSACTION',
            sourceId: 'tx-1',
            transactionId: 'tx-1',
            origin: 'MANUAL',
            occurredOn: '2026-10-03',
            amount: '-50.00',
            contribution: '50.00',
            originalAmount: '-50.00',
            originalCurrency: 'BRL',
            description: 'Compra 50',
            categoryId: 'cat-1',
            allocatedCategoryId: 'cat-1',
            sourceCategoryId: 'cat-1',
          },
          {
            id: 'line-2',
            lineId: 'line-2',
            source: 'TRANSACTION',
            sourceType: 'TRANSACTION',
            sourceId: 'tx-2',
            transactionId: 'tx-2',
            origin: 'MANUAL',
            occurredOn: '2026-10-04',
            amount: '30.00',
            contribution: '-30.00',
            originalAmount: '30.00',
            originalCurrency: 'BRL',
            description: 'Estorno 30',
            categoryId: 'cat-1',
            allocatedCategoryId: 'cat-1',
            sourceCategoryId: 'cat-1',
            purchaseId: 'tx-1',
            received: '50.00',
            acceptedAgainstPurchase: '30.00',
            appliedToMonth: '30.00',
            unappliedAmount: '20.00',
          },
        ],
        hasMore: false,
      },
    })
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Ver análise' }))
    await user.click(await screen.findByRole('tab', { name: 'Despesas' }))
    await user.click(await screen.findByRole('button', { name: /Feira/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Categoria: Feira' })

    expect(within(dialog).getByText('Compra 50')).toBeVisible()
    expect(within(dialog).getByText('Estorno 30')).toBeVisible()
    expect(within(dialog).getByText(/\+R\$\s*50,00/)).toBeVisible()
    expect(within(dialog).getByText(/[−-]R\$\s*30,00/)).toBeVisible()
    const details = within(dialog).getAllByText('Detalhes')
    expect(details.length).toBeGreaterThanOrEqual(1)
    await user.click(details[details.length - 1] as HTMLElement)
    expect(within(dialog).getByText('Valor recebido')).toBeInTheDocument()
    expect(within(dialog).getByText('Excedente')).toBeInTheDocument()
    expect(within(dialog).queryByText(/total/i)).not.toBeInTheDocument()
  })

  it('recarrega indicador e primeira página após 409 na composição', async () => {
    const fetchMock = stubApi({
      contributionsConflict: true,
      summaryRevisions: ['rev-1', 'rev-2'],
      entries: {
        items: [
          {
            id: 'line-1',
            lineId: 'line-1',
            source: 'TRANSACTION',
            sourceType: 'TRANSACTION',
            sourceId: 'tx-1',
            transactionId: 'tx-1',
            origin: 'MANUAL',
            occurredOn: '2026-10-03',
            amount: '-50.00',
            contribution: '50.00',
            originalAmount: '-50.00',
            originalCurrency: 'BRL',
            description: 'Compra 50',
            categoryId: 'cat-1',
            allocatedCategoryId: 'cat-1',
            sourceCategoryId: 'cat-1',
          },
        ],
        hasMore: false,
      },
    })
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Ver análise' }))
    await user.click(await screen.findByRole('tab', { name: 'Despesas' }))
    await user.click(await screen.findByRole('button', { name: /Feira/ }))
    expect(
      await screen.findByText('Os lançamentos mudaram. Abra a composição atualizada.'),
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Abrir composição atualizada' }))

    await waitFor(() => expect(summaryCalls(fetchMock)).toBeGreaterThanOrEqual(2))
    expect(
      await within(screen.getByRole('dialog', { name: 'Categoria: Feira' })).findByText(
        'Compra 50',
      ),
    ).toBeVisible()
    expect(
      screen.queryByText('Os lançamentos mudaram. Abra a composição atualizada.'),
    ).not.toBeInTheDocument()
  })

  it('mantém filtros na URL, aplica período e permite remover chips', async () => {
    const fetchMock = stubApi()
    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('heading', { level: 2, name: 'Saldo e cartões' })

    await user.click(screen.getByRole('button', { name: /Mais filtros/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Filtros do dashboard' })
    await user.selectOptions(within(dialog).getByLabelText('Período'), 'YEAR')
    await user.click(within(dialog).getByRole('checkbox', { name: /Carteira/ }))
    await user.selectOptions(within(dialog).getByLabelText('Categoria'), 'cat-1')
    await user.selectOptions(within(dialog).getByLabelText('Tipo'), 'DEBIT')
    await user.click(within(dialog).getByRole('button', { name: 'Aplicar filtros' }))

    await waitFor(() => {
      const location = screen.getByTestId('location').textContent ?? ''
      expect(location).toContain('period=YEAR')
      expect(location).toContain('accountId=acc-1')
      expect(location).toContain('categoryId=cat-1')
      expect(location).toContain('type=DEBIT')
    })

    expect(await screen.findByText('Conta: Carteira')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Saldo e cartões' })).toBeVisible()
    await waitFor(() => {
      const calls = fetchMock.mock.calls.filter(([url]) =>
        String(url).includes('/dashboard/summary'),
      )
      expect(
        calls.some(
          ([url]) =>
            String(url).includes('accountId=acc-1') &&
            String(url).includes('categoryId=cat-1') &&
            String(url).includes('period=YEAR'),
        ),
      ).toBe(true)
    })
  })

  it('lê filtros de uma URL recarregada e marca filtros ativos', async () => {
    stubApi()
    renderPage('/dashboard?period=YEAR&accountId=acc-1&categoryId=cat-1&minAmount=10.00')

    expect(await screen.findByText('Conta: Carteira')).toBeInTheDocument()
    expect(screen.getByText('Categoria: Feira')).toBeInTheDocument()
    expect(screen.getByText('Valor mínimo: R$ 10,00')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remover filtro Ano' })).toBeVisible()
  })

  it('distingue período sem dados de filtros sem resultado sem exibir zero artificial no hero', async () => {
    stubApi({
      summary: {
        ...SUMMARY,
        income: '0.00',
        expenses: '0.00',
        periodResult: '0.00',
        pendingCount: 0,
        pendingExpenses: '0.00',
        pendingInternalMatches: 0,
        cardOutstandingBalance: '0.00',
        investmentContributions: '0.00',
        investmentWithdrawals: '0.00',
        netInvestmentContributions: '0.00',
        investmentTrackingAvailable: true,
        balanceQuality: {
          ...BASE_QUALITY,
          coverageState: 'COMPLETE',
          coverageReason: null,
          connectionCount: 1,
          completeCount: 1,
        },
      },
      entries: { items: [], hasMore: false },
      categories: [],
      timeseries: [],
    })

    const { unmount } = renderPage('/dashboard?month=2026-10')
    expect(
      await screen.findByRole('heading', { name: 'Nenhuma movimentação no período' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Sem movimentações neste mês')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Ver setembro de 2026' })).toBeInTheDocument()
    unmount()

    renderPage('/dashboard?categoryId=cat-1')
    expect(
      await screen.findByRole('heading', { name: 'Nenhum resultado para estes filtros' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Limpar filtros' })).toBeInTheDocument()
  })

  it('mostra erro parcial do gráfico sem derrubar o hero', async () => {
    stubApi({ categoriesStatus: 500 })
    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('heading', { level: 2, name: 'Saldo e cartões' })
    await user.click(await screen.findByRole('button', { name: 'Ver análise' }))
    await user.click(await screen.findByRole('tab', { name: 'Despesas' }))
    expect(await screen.findByText('Distribuição de despesas indisponível')).toBeInTheDocument()
    expect(screen.getAllByText(/R\$\s*390,00/).length).toBeGreaterThan(0)
  })

  it('mostra erro recuperável quando o resumo falha', async () => {
    stubApi({ summaryStatus: 500 })
    renderPage()

    expect(
      await screen.findByRole('heading', { name: 'Não foi possível carregar o dashboard' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
  })

  it('mostra ação necessária de sincronização considerando as conexões', async () => {
    stubApi({
      summary: {
        ...SUMMARY,
        balanceQuality: {
          ...BASE_QUALITY,
          coverageState: 'COMPLETE',
          coverageReason: null,
          connectionCount: 1,
          completeCount: 1,
          actionRequiredCount: 1,
        },
      },
      syncStatus: {
        ...SYNC_STATUS,
        connections: [
          { ...CONNECTION, status: 'SYNCED' },
          {
            id: 'conn-2',
            institutionName: 'Banco Beta',
            status: 'AUTHORIZATION_EXPIRED',
            lastErrorCode: 'CONSENT_EXPIRED',
            accountCount: 1,
          },
        ],
      },
    })
    renderPage()

    expect((await screen.findAllByText(/Banco Beta/)).length).toBeGreaterThan(0)
    expect(screen.getByText(/autorização bancária expirou/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Revisar conexões' })).toHaveAttribute(
      'href',
      '/settings/integration',
    )
  })

  it('não trata integração ausente como pendência para quem só tem contas manuais', async () => {
    stubApi({
      summary: {
        ...SUMMARY,
        pendingCount: 0,
        pendingInternalMatches: 0,
        nextInvoice: null,
        balanceQuality: { ...BASE_QUALITY },
      },
      accounts: { items: [ACCOUNTS.items[0]] },
      syncStatus: { integrations: [], connections: [], pendingJobs: 0 },
    })
    renderPage()

    expect(await screen.findByText(/Tudo em dia/)).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'Precisa de atenção' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Configure a integração/i)).not.toBeInTheDocument()
  })

  it('não tem violações WCAG 2.1 A/AA', async () => {
    stubApi()
    renderPage()

    await screen.findByRole('heading', { level: 2, name: 'Saldo e cartões' })
    await expectNoA11yViolations()
  })

  it('não renderiza R$ 0,00 quando não há conta de caixa elegível (apenas cartões)', async () => {
    stubApi({
      summary: {
        ...SUMMARY,
        currentBalance: '0.00',
        balanceQuality: {
          ...BASE_QUALITY,
          manualAccountCount: 0,
          coverageState: 'NOT_APPLICABLE',
        },
      },
      accounts: {
        items: [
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
      },
    })
    renderPage()

    expect(await screen.findByText('Nenhuma conta ativa em BRL atende ao filtro')).toBeVisible()
    const hero = screen
      .getByRole('heading', { level: 2, name: 'Saldo e cartões' })
      .closest('section') as HTMLElement
    expect(within(hero).queryByText('R$ 0,00')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Criar conta manual' })).toHaveAttribute(
      'href',
      '/accounts/new',
    )
  })

  it('mantém o onboarding quando não há contas mesmo com filtro ativo', async () => {
    stubApi({
      summary: {
        ...SUMMARY,
        income: '0.00',
        expenses: '0.00',
        periodResult: '0.00',
        pendingCount: 0,
        pendingInternalMatches: 0,
        balanceQuality: {
          ...BASE_QUALITY,
          manualAccountCount: 0,
          coverageState: 'NOT_APPLICABLE',
        },
      },
      accounts: { items: [] },
      categories: [],
      timeseries: [],
      entries: { items: [], hasMore: false },
    })
    renderPage('/dashboard?categoryId=cat-1')

    expect(
      await screen.findByRole('heading', { name: 'Comece conectando uma instituição' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('R$ 0,00')).not.toBeInTheDocument()
  })

  it('preserva período, conta e categoria no link de ação de transações', async () => {
    stubApi({
      summary: { ...SUMMARY, pendingCount: 1, pendingExpenses: '30.00' },
    })
    renderPage('/dashboard?period=YEAR&accountId=acc-1&categoryId=cat-1')

    const link = await screen.findByRole('link', { name: 'Revisar transações' })
    const href = link.getAttribute('href') ?? ''
    expect(href).toContain('/transactions?')
    expect(href).toContain('from=2026-10-01')
    expect(href).toContain('to=2026-10-31')
    expect(href).toContain('accountId=acc-1')
    expect(href).toContain('categoryId=cat-1')
  })

  it('explica o que continua válido quando cobertura/frescor exigem revisão', async () => {
    stubApi({
      summary: {
        ...SUMMARY,
        expenseQuality: {
          coverage: 'PARTIAL',
          freshness: 'CURRENT',
          reason: 'COVERAGE_PARTIAL',
          sourceCount: 1,
        },
        balanceQuality: {
          ...BASE_QUALITY,
          coverageState: 'PARTIAL',
          coverageReason: 'COVERAGE_PARTIAL',
          connectionCount: 1,
          partialCount: 1,
          freshnessState: 'POSSIBLY_OUTDATED',
          freshnessReason: 'REFERENCE_STALE',
        },
      },
      syncStatus: {
        ...SYNC_STATUS,
        connections: [{ ...CONNECTION, lastSyncAt: new Date().toISOString() }],
      },
    })
    renderPage()

    expect(await screen.findByText('Dados parciais')).toBeVisible()
    expect(await screen.findByText('Dados possivelmente desatualizados')).toBeVisible()
    expect(screen.queryByText(/estados independentes/)).not.toBeInTheDocument()
  })

  it('retira as últimas movimentações da primeira dobra e abre o mês em Transações', async () => {
    stubApi()
    renderPage()

    expect(screen.queryByRole('heading', { name: 'Últimas movimentações' })).not.toBeInTheDocument()
    expect(
      (await screen.findByRole('link', { name: /Ver transações do mês/ })).getAttribute('href'),
    ).toMatch(/\/transactions\?month=/)
  })

  it('cai em erro explicável para intervalo inválido sem descartar conta válida', async () => {
    stubApi({
      summaryStatus: 422,
      summaryDetail: 'A data inicial deve ser anterior à data final.',
    })
    const { unmount } = renderPage('/dashboard?from=2026-11-20&to=2026-11-01&accountId=acc-1')

    expect(
      await screen.findByRole('heading', { name: 'Não foi possível carregar o dashboard' }),
    ).toBeVisible()
    expect(
      screen.getAllByText('A data inicial deve ser anterior à data final.').length,
    ).toBeGreaterThan(0)
    expect(screen.getByTestId('location').textContent).toContain('accountId=acc-1')
    unmount()

    stubApi({
      summaryStatus: 422,
      summaryDetail: 'O intervalo máximo é de 366 dias.',
    })
    renderPage('/dashboard?from=2025-01-01&to=2026-12-31')
    expect(
      await screen.findByText('O intervalo máximo é de 366 dias. Estreite o período.'),
    ).toBeVisible()
  })

  it('usa período padrão seguro quando period é inválido, preservando a conta', async () => {
    const fetchMock = stubApi()
    renderPage('/dashboard?period=INVALID&accountId=acc-1')

    await screen.findByRole('heading', { level: 2, name: 'Saldo e cartões' })
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url]) =>
            String(url).includes('/dashboard/summary') &&
            String(url).includes('period=MONTH') &&
            String(url).includes('accountId=acc-1'),
        ),
      ).toBe(true)
    })
    expect(screen.getByTestId('location').textContent).toContain('accountId=acc-1')
  })

  it('mantém no máximo seis blocos primários nos estados principais', async () => {
    stubApi({ summary: { ...SUMMARY, pendingCount: 1, pendingExpenses: '30.00' } })
    const normal = renderPage()
    await screen.findByRole('heading', { level: 2, name: 'Saldo e cartões' })
    expect(document.querySelectorAll('[data-dashboard-block]').length).toBeLessThanOrEqual(6)
    normal.unmount()

    stubApi({
      summary: {
        ...SUMMARY,
        income: '0.00',
        expenses: '0.00',
        periodResult: '0.00',
        pendingCount: 0,
        pendingInternalMatches: 0,
        investmentContributions: '0.00',
        investmentWithdrawals: '0.00',
        netInvestmentContributions: '0.00',
        nextInvoice: null,
      },
      entries: { items: [], hasMore: false },
      categories: [],
      timeseries: [],
    })
    const empty = renderPage()
    await screen.findByRole('heading', { name: 'Nenhuma movimentação no período' })
    expect(document.querySelectorAll('[data-dashboard-block]').length).toBeLessThanOrEqual(5)
    empty.unmount()

    stubApi({ summaryStatus: 500 })
    renderPage()
    await screen.findByRole('heading', { name: 'Não foi possível carregar o dashboard' })
    expect(document.querySelectorAll('[data-dashboard-block]').length).toBe(0)
  })

  it('mostra “Comece conectando uma instituição” quando não há contas nem dados importados', async () => {
    const emptySummary = {
      ...SUMMARY,
      income: '0.00',
      expenses: '0.00',
      periodResult: '0.00',
      investmentContributions: '0.00',
      investmentWithdrawals: '0.00',
      netInvestmentContributions: '0.00',
      pendingCount: 0,
      pendingInternalMatches: 0,
      balanceQuality: {
        ...BASE_QUALITY,
        manualAccountCount: 0,
        coverageState: 'NOT_APPLICABLE',
      },
    }
    stubApi({
      summary: emptySummary,
      categories: [],
      timeseries: [],
      entries: { items: [], hasMore: false },
      accounts: { items: [] },
      connections: [],
    })
    renderPage()

    expect(
      await screen.findByRole('heading', { name: 'Comece conectando uma instituição' }),
    ).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Conectar instituição' })).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Criar conta manual' })).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { level: 2, name: 'Saldo e cartões' }),
    ).not.toBeInTheDocument()
  })

  it('UNKNOWN de despesas omite despesas e resultado e orienta a cobertura', async () => {
    stubApi({
      summary: {
        ...SUMMARY,
        income: '1000.00',
        expenses: '50.00',
        periodResult: '950.00',
        expenseQuality: {
          coverage: 'UNKNOWN',
          freshness: 'UNKNOWN',
          reason: 'NO_PROVEN_COVERAGE',
          sourceCount: 0,
        },
      },
    })
    renderPage()

    const resultCard = (
      await screen.findByRole('heading', { level: 2, name: 'Resultado do mês' })
    ).closest('section') as HTMLElement
    expect(within(resultCard).getByText('Entrou')).toBeVisible()
    expect(within(resultCard).getAllByText('Indisponível')).toHaveLength(2)
    expect(
      within(resultCard).getByText(/Saiu e Sobrou dependem da cobertura das fontes/),
    ).toBeVisible()
    expect(within(resultCard).getByRole('link', { name: 'Revisar conexões' })).toBeVisible()
    expect(screen.queryByText('Sem movimentações neste mês')).not.toBeInTheDocument()
  })

  it('PARTIAL de despesas qualifica os valores uma única vez', async () => {
    stubApi({
      summary: {
        ...SUMMARY,
        income: '1000.00',
        expenses: '610.00',
        periodResult: '390.00',
        expenseQuality: {
          coverage: 'PARTIAL',
          freshness: 'CURRENT',
          reason: 'COVERAGE_PARTIAL',
          sourceCount: 1,
        },
      },
    })
    renderPage()

    const resultCard = (
      await screen.findByRole('heading', { level: 2, name: 'Resultado do mês' })
    ).closest('section') as HTMLElement
    expect(within(resultCard).getByText('Saiu')).toBeVisible()
    expect(within(resultCard).getAllByText('Dados parciais')).toHaveLength(1)
  })

  it('não mostra o onboarding quando há contas carregadas', async () => {
    stubApi()
    renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Início' })
    expect(
      screen.queryByRole('heading', { name: 'Comece conectando uma instituição' }),
    ).not.toBeInTheDocument()
  })
})

it.each([
  ['/dashboard?month=2024-02&accountId=acc-1&accountId=acc-2', 'MONTH', '2024-02-01', '2024-02-29'],
  ['/dashboard?month=2024-02&period=WEEK', 'WEEK', null, null],
  ['/dashboard?period=YEAR&to=2024-02-29', 'YEAR', null, '2024-02-29'],
])('consulta o recorte da URL %s', async (route, period, from, to) => {
  const fetchMock = stubApi()
  renderPage(route)
  await waitFor(() => {
    const call = fetchMock.mock.calls.find(([url]) => String(url).includes('/dashboard/summary'))
    const params = new URL(String(call?.[0]), 'http://localhost').searchParams
    expect(params.get('period')).toBe(period)
    expect(params.get('from')).toBe(from)
    expect(params.get('to')).toBe(to)
    expect(params.getAll('accountId')).toEqual(
      new URL(route, 'http://localhost').searchParams.getAll('accountId'),
    )
  })
})

it('usa o mês civil padrão e conserva o mês no atalho de atenção', async () => {
  const fetchMock = stubApi({ summary: { ...SUMMARY, pendingCount: 1, pendingExpenses: '10.00' } })
  renderPage('/dashboard')
  const month = currentCivilMonth()
  await waitFor(() => {
    const call = fetchMock.mock.calls.find(([url]) => String(url).includes('/dashboard/summary'))
    const params = new URL(String(call?.[0]), 'http://localhost').searchParams
    expect(params.get('from')).toBe(`${month}-01`)
    expect(params.get('to')).toBe(monthBounds(month).to)
  })
  const link = await screen.findByRole('link', { name: 'Revisar transações' })
  expect(link.getAttribute('href')).toContain(`month=${month}`)
  expect(link.getAttribute('href')).not.toContain('from=')
})
