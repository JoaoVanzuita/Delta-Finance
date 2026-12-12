import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { HomePage } from '@/features/dashboard/pages/HomePage'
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
  { categoryId: 'c1', categoryName: 'Moradia', amount: '2500.00', transactionCount: 1 },
  { categoryId: 'c2', categoryName: 'Alimentação', amount: '1500.00', transactionCount: 4 },
  { categoryId: 'c3', categoryName: 'Mercado', amount: '1000.00', transactionCount: 4 },
  { categoryId: 'c4', categoryName: 'Transporte', amount: '600.00', transactionCount: 4 },
  { categoryId: 'c5', categoryName: 'Saúde', amount: '300.00', transactionCount: 2 },
  { categoryId: 'c6', categoryName: 'Lazer', amount: '100.00', transactionCount: 1 },
]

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
  ],
}

const CARDS = {
  totalOutstanding: '0.00',
  totalLimit: '5000.00',
  totalUsed: '0.00',
  nextDueDate: '2026-12-15',
  items: [
    {
      accountId: 'card-1',
      alias: 'Cartão Alfa',
      institutionName: 'Banco Alfa',
      status: 'ACTIVE',
      currency: 'BRL',
      invoiceSummary: { amount: '310.00', dueDate: '2026-12-15', status: 'OPEN' },
      availableLimit: '4540.00',
      overdueAmount: null,
      creditLimit: '5000.00',
    },
  ],
}

const SYNC = { integrations: [], connections: [], pendingJobs: 0, pendingInternalMatches: 0 }

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function stubApi(
  summary: unknown = SUMMARY,
  categories: unknown = CATEGORIES,
  budget: unknown = null,
) {
  const mock = vi.fn((url: string) => {
    if (url.includes('/dashboard/summary')) return jsonResponse(summary)
    if (url.includes('/dashboard/categories')) return jsonResponse(categories)
    if (url.includes('/dashboard/timeseries')) return jsonResponse([])
    if (url.includes('/cards/overview')) return jsonResponse(CARDS)
    if (url.includes('/sync/status')) return jsonResponse(SYNC)
    if (url.includes('/accounts')) return jsonResponse(ACCOUNTS)
    if (url.includes('/budgets/months'))
      return budget ? jsonResponse(budget) : jsonResponse({}, 404)
    return jsonResponse({}, 404)
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

function urlsOf(mock: ReturnType<typeof stubApi>, part: string): URL[] {
  return mock.mock.calls
    .map((call) => String(call[0]))
    .filter((url) => url.includes(part))
    .map((url) => new URL(url, 'http://localhost'))
}

afterEach(() => {
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

describe('Início v2', () => {
  it('mostra Sobrou com entrou/saiu, top 5 categorias e cartão, sem os controles removidos', async () => {
    stubApi()
    renderWithProviders(<HomePage />, { route: '/dashboard?month=2026-12' })

    expect(await screen.findByText('Sobrou')).toBeVisible()
    expect(screen.getByText('Entrou')).toBeInTheDocument()
    expect(screen.getByText('Saiu')).toBeInTheDocument()
    // O drill-down das entradas abre o Extrato só com receitas.
    expect(screen.getByText('Entrou').closest('a')).toHaveAttribute(
      'href',
      '/transactions?month=2026-12&direction=IN',
    )

    const spending = await screen.findByRole('heading', { level: 2, name: 'Gastos' })
    const rows = within(spending.closest('section')!).getAllByRole('link')
    // 5 categorias + "Ver todas".
    expect(rows).toHaveLength(6)
    expect(screen.queryByText('Lazer')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver todas' })).toHaveAttribute(
      'href',
      '/transactions?month=2026-12',
    )
    expect(screen.getByRole('link', { name: /Moradia/ })).toHaveAttribute(
      'href',
      '/transactions?month=2026-12&categoryId=c1',
    )

    const cards = await screen.findByRole('heading', { level: 2, name: 'Cartões' })
    expect(within(cards.closest('section')!).getByText(/disponível/)).toBeVisible()
    expect(screen.getAllByText(/R\$\s*310,00/).length).toBeGreaterThan(0)

    for (const removed of [
      /Mais filtros/,
      'Ver análise',
      'Atualizar dados',
      'Ocultar valores',
      'Tudo em dia.',
      /\d{2}\/\d{2}\/\d{4} a /,
    ]) {
      expect(screen.queryByText(removed)).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: removed })).not.toBeInTheDocument()
    }
  })

  it('mostra o donut dos gastos com a legenda ao lado e o percentual em cada categoria', async () => {
    stubApi()
    renderWithProviders(<HomePage />, { route: '/dashboard?month=2026-12' })

    const donut = await screen.findByRole('img', { name: /Gastos por categoria/ })
    // 5 categorias + "Outros" (a sexta); a legenda fica ao lado do anel.
    expect(donut.querySelectorAll('[data-segment]')).toHaveLength(6)
    expect(donut.querySelector('[data-segment="others"]')).not.toBeNull()
    expect(donut.parentElement!.parentElement!.querySelector('dl')).not.toBeNull()
    const link = screen.getByRole('link', { name: /Moradia/ })
    expect(link.closest('div')).toHaveTextContent('42%')
    expect(screen.getByText('Outros').closest('a')).toBeNull()
  })

  it('"Ainda pode gastar" só aparece com menos de 20 % do limite', async () => {
    const budget = (remaining: string) => ({
      general: { limit: '3000.00', remaining },
    })
    stubApi(SUMMARY, CATEGORIES, budget('1500.00'))
    const first = renderWithProviders(<HomePage />, { route: '/dashboard?month=2026-12' })
    await screen.findByText('Sobrou')
    await screen.findByRole('heading', { level: 2, name: 'Gastos' })
    expect(screen.queryByText('Ainda pode gastar')).toBeNull()
    first.unmount()

    stubApi(SUMMARY, CATEGORIES, budget('400.00'))
    renderWithProviders(<HomePage />, { route: '/dashboard?month=2026-12' })
    expect(await screen.findByText('Ainda pode gastar')).toBeVisible()
  })

  it('acima do limite mostra "Acima do limite" com o excedente positivo, sem sinal negativo', async () => {
    stubApi(SUMMARY, CATEGORIES, { general: { limit: '3000.00', remaining: '-250.00' } })
    renderWithProviders(<HomePage />, { route: '/dashboard?month=2026-12' })
    const row = (await screen.findByText('Acima do limite')).closest('a')!
    expect(row).toHaveTextContent(/250/)
    expect(row).not.toHaveTextContent('-')
    expect(screen.queryByText('Ainda pode gastar')).toBeNull()
  })

  it('no celular mostra a barra de composição e a lista de categorias, sem donut', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    stubApi()
    renderWithProviders(<HomePage />, { route: '/dashboard?month=2026-12' })

    const bar = await screen.findByRole('img', { name: /Gastos por categoria/ })
    expect(bar.querySelector('circle')).toBeNull()
    expect(bar.querySelectorAll('[data-segment]')).toHaveLength(6)
    const row = screen.getByRole('link', { name: /Moradia/ })
    expect(row).toHaveTextContent('42% dos gastos')
    expect(row).toHaveAttribute('href', '/transactions?month=2026-12&categoryId=c1')
  })

  it('regressão: título, resumo, categorias e barras usam o mesmo mês do seletor', async () => {
    const mock = stubApi()
    renderWithProviders(<HomePage />, {
      route: '/dashboard?month=2026-12&from=2026-10-01&to=2026-10-31',
    })

    expect(
      await screen.findByRole('button', { name: /Escolher mês, dezembro de 2026/ }),
    ).toBeVisible()
    await screen.findByText('Sobrou')

    const [summary] = urlsOf(mock, '/dashboard/summary')
    expect(summary?.searchParams.get('from')).toBe('2026-12-01')
    expect(summary?.searchParams.get('to')).toBe('2026-12-31')
    const [categories] = urlsOf(mock, '/dashboard/categories')
    expect(categories?.searchParams.get('from')).toBe('2026-12-01')
    const [series] = urlsOf(mock, '/dashboard/timeseries')
    expect(series?.searchParams.get('from')).toBe('2026-07-01')
    expect(series?.searchParams.get('to')).toBe('2026-12-31')
    expect(screen.getByRole('group', { name: 'Últimos seis meses' })).toBeInTheDocument()
  })

  it('usa Faltou quando o resultado é negativo', async () => {
    stubApi({ ...SUMMARY, periodResult: '-110.00', income: '0.00', expenses: '110.00' })
    renderWithProviders(<HomePage />, { route: '/dashboard?month=2026-12' })
    expect(await screen.findByText('Faltou')).toBeVisible()
    expect(screen.getAllByText(/R\$\s*110,00/).length).toBeGreaterThan(0)
  })

  it('"Precisa de você" lista só fatura e itens a confirmar; sem pendência não aparece', async () => {
    stubApi({
      ...SUMMARY,
      toConfirmCount: 2,
      nextInvoice: {
        invoiceId: 'inv-1',
        cardAccountId: 'card-1',
        cardLabel: 'Alfa',
        dueDate: '2026-12-12',
        outstanding: '310.00',
        status: 'OPEN',
        overdue: false,
        daysUntilDue: 3,
      },
    })
    const { unmount } = renderWithProviders(<HomePage />, { route: '/dashboard?month=2026-12' })
    const section = await screen.findByRole('region', { name: 'Precisa de você' })
    expect(within(section).getByRole('link', { name: /Fatura Alfa/ })).toHaveAttribute(
      'href',
      '/invoices/inv-1',
    )
    expect(
      within(section).getByRole('link', { name: /2 lançamentos para confirmar/ }),
    ).toHaveAttribute('href', '/transactions?month=2026-12&toConfirm=true')
    unmount()

    stubApi()
    renderWithProviders(<HomePage />, { route: '/dashboard?month=2026-12' })
    await screen.findByText('Sobrou')
    expect(screen.queryByRole('region', { name: 'Precisa de você' })).not.toBeInTheDocument()
  })

  it('não tem violações de acessibilidade', async () => {
    stubApi()
    const { container } = renderWithProviders(<HomePage />, { route: '/dashboard?month=2026-12' })
    await screen.findByText('Sobrou')
    await screen.findByRole('heading', { level: 2, name: 'Cartões' })
    await expectNoA11yViolations(container)
  })
})
