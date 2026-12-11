import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CardDetailPage } from '@/features/cards/pages/CardDetailPage'
import { renderWithProviders } from '@/test/render'

const ACCOUNT = {
  id: 'card-1',
  type: 'CREDIT',
  origin: 'IMPORTED',
  alias: 'Cartão Alfa',
  providerName: 'Cartão Original',
  nameCustomized: true,
  institutionName: 'Banco Alfa',
  currency: 'BRL',
  currentBalance: '100.00',
  status: 'ACTIVE',
  cardProfile: {
    accountId: 'card-1',
    closingDay: 5,
    dueDay: 15,
    creditLimit: '5000.00',
    creditBalance: '0.00',
    brand: 'VISA',
    level: 'PLATINUM',
    last4: '1234',
    availableCreditLimit: '4900.00',
  },
}

const CARD = {
  accountId: 'card-1',
  alias: 'Cartão Alfa',
  institutionName: 'Banco Alfa',
  status: 'ACTIVE',
  currency: 'BRL',
  hasCycle: true,
  closingDay: 5,
  dueDay: 15,
  creditLimit: '5000.00',
  creditBalance: '0.00',
  availableCreditLimit: '4900.00',
  brand: 'VISA',
  level: 'PLATINUM',
  last4: '1234',
  usedAmountEstimated: false,
  creditLimitSource: 'PROVIDER',
  cycleSource: 'PROVIDER',
  lastSyncAt: '2026-12-03T12:00:00Z',
  utilization: '2.00',
  availableLimit: '4900.00',
  invoiceSummary: { amount: '100.00', dueDate: '2026-12-15', status: 'OPEN' },
  overdueAmount: null,
  unallocatedCount: 1,
  unallocatedPurchaseCount: 1,
  unallocatedCreditCount: 0,
}

const OVERVIEW = {
  totalOutstanding: '100.00',
  totalLimit: '5000.00',
  totalUsed: '100.00',
  nextDueDate: '2026-12-15',
  items: [CARD],
}

const ITEM = {
  id: 'item-1',
  invoiceId: 'invoice-dec',
  transactionId: 'tx-1',
  kind: 'PURCHASE',
  reportingEffect: 'EXPENSE_INCREASE',
  source: 'IMPORTED',
  description: 'Compra de novembro',
  amount: '100.00',
  occurredOn: '2026-11-20',
  correctionCount: 0,
}

const PAYMENT = {
  id: 'payment-1',
  invoiceId: 'invoice-dec',
  paymentAccountId: 'acc-bank',
  source: 'MANUAL',
  status: 'CONFIRMED',
  amount: '40.00',
  paidOn: '2026-12-10',
}

function monthDetail(overrides: Record<string, unknown> = {}) {
  return {
    id: 'invoice-dec',
    cardAccountId: 'card-1',
    cycleStart: '2026-11-06',
    cycleEnd: '2026-12-05',
    closingDate: '2026-12-05',
    dueDate: '2026-12-15',
    status: 'PARTIALLY_PAID',
    total: '100.00',
    paymentsTotal: '40.00',
    outstanding: '60.00',
    appliedCredit: '0.00',
    minimumPayment: '10.00',
    source: 'LOCAL',
    hasAdjustments: false,
    adjustmentCount: 0,
    providerBill: null,
    missingPurchases: false,
    officialOnly: false,
    items: [ITEM],
    payments: [PAYMENT],
    paymentPairs: [],
    sameMonthInvoices: [{ id: 'invoice-dec', dueDate: '2026-12-15', cycleStart: '2026-11-06' }],
    purchasesTotal: '100.00',
    ...overrides,
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json' },
  })
}

function problem(status: number, code: string, extra: Record<string, unknown> = {}) {
  return jsonResponse(
    {
      type: `urn:delta-finance:error:${code.toLowerCase()}`,
      title: 'Not Found',
      status,
      detail: 'Sem fatura neste mês.',
      code,
      ...extra,
    },
    status,
  )
}

function renderPage(route = '/cards/card-1?month=2026-12') {
  return renderWithProviders(
    <Routes>
      <Route path="/cards/:accountId" element={<CardDetailPage />} />
    </Routes>,
    { route },
  )
}

function installFetch(handler: (url: string, init: RequestInit) => Response) {
  const mock = vi.fn(handler)
  vi.stubGlobal('fetch', mock)
  return mock
}

describe('cartão e fatura em uma página', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('abre a fatura do mês com cabeçalho, resumo, compras e pagamentos', async () => {
    const fetchMock = installFetch((url) => {
      if (url.includes('/cards/overview')) return jsonResponse(OVERVIEW)
      if (url.includes('/cards/card-1/invoices/by-month/2026-12')) {
        return jsonResponse(monthDetail())
      }
      if (url.endsWith('/accounts')) {
        return jsonResponse({ items: [{ ...ACCOUNT, type: 'BANK', alias: 'Conta corrente' }] })
      }
      if (url.includes('/accounts/card-1')) return jsonResponse(ACCOUNT)
      if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
      return jsonResponse({}, 404)
    })

    renderPage()

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Cartão Alfa' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Limite total')).toBeInTheDocument()
    expect(screen.getAllByText('Total da fatura').length).toBeGreaterThan(0)
    expect(screen.getByText(/Total de compras/)).toBeInTheDocument()
    expect(screen.getByText('Fatura do mês')).toBeInTheDocument()
    expect(screen.getAllByText(/15\/12\/2026/).length).toBeGreaterThan(0)
    // A compra conserva a data original de novembro.
    expect(screen.getByText(/20\/11\/2026/)).toBeInTheDocument()
    expect(screen.getByText('Compra de novembro')).toBeInTheDocument()
    expect(screen.getAllByText('R$ 100,00').length).toBeGreaterThan(0)
    expect(screen.getAllByText('R$ 40,00').length).toBeGreaterThan(0)
    expect(screen.getAllByText('R$ 60,00').length).toBeGreaterThan(0)

    // A consulta mensal é a única usada para escolher o ciclo: nunca a listagem.
    expect(
      fetchMock.mock.calls.some(([url]) =>
        String(url).includes('/cards/card-1/invoices/by-month/2026-12'),
      ),
    ).toBe(true)
    expect(
      fetchMock.mock.calls.some(
        ([url]) =>
          String(url).includes('/cards/card-1/invoices') && !String(url).includes('/by-month/'),
      ),
    ).toBe(false)
  })

  it('identifica o cartão sob o título e não usa bordas v1 no conteúdo', async () => {
    installFetch((url) => {
      if (url.includes('/cards/overview')) return jsonResponse(OVERVIEW)
      if (url.includes('/cards/card-1/invoices/by-month/2026-12')) {
        return jsonResponse(monthDetail())
      }
      if (url.endsWith('/accounts')) return jsonResponse({ items: [] })
      if (url.includes('/accounts/card-1')) return jsonResponse(ACCOUNT)
      if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
      return jsonResponse({}, 404)
    })

    const { container } = renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Cartão Alfa' })
    expect(await screen.findByText('Compra de novembro')).toBeInTheDocument()
    expect(screen.getByText('Banco Alfa · VISA · •••• 1234')).toBeInTheDocument()
    expect(container.querySelector('.border-line')).toBeNull()
  })

  it('navega entre meses com a URL e consulta o mês escolhido', async () => {
    installFetch((url) => {
      if (url.includes('/cards/overview')) return jsonResponse(OVERVIEW)
      if (url.includes('/cards/card-1/invoices/by-month/2026-12')) {
        return jsonResponse(monthDetail())
      }
      if (url.includes('/cards/card-1/invoices/by-month/2026-11')) {
        return jsonResponse(
          monthDetail({
            id: 'invoice-nov',
            dueDate: '2026-11-15',
            sameMonthInvoices: [
              { id: 'invoice-nov', dueDate: '2026-11-15', cycleStart: '2026-10-06' },
            ],
          }),
        )
      }
      if (url.endsWith('/accounts')) return jsonResponse({ items: [] })
      if (url.includes('/accounts/card-1')) return jsonResponse(ACCOUNT)
      if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
      return jsonResponse({}, 404)
    })

    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Cartão Alfa' })
    await user.click(screen.getByRole('button', { name: 'Mês anterior' }))
    expect(await screen.findByRole('heading', { name: /Fatura .*2026/ })).toBeInTheDocument()
  })

  it('mantém o mês e oferece a fatura vizinha quando não há fatura', async () => {
    const fetchMock = installFetch((url) => {
      if (url.includes('/cards/overview')) return jsonResponse(OVERVIEW)
      if (url.includes('/cards/card-1/invoices/by-month/2026-01')) {
        return problem(404, 'INVOICE_MONTH_NOT_FOUND', {
          nearestInvoice: {
            id: 'invoice-dec',
            dueDate: '2026-12-15',
            cycleStart: '2026-11-06',
          },
        })
      }
      if (url.includes('/cards/card-1/invoices/by-month/2026-12')) {
        return jsonResponse(monthDetail())
      }
      if (url.endsWith('/accounts')) return jsonResponse({ items: [] })
      if (url.includes('/accounts/card-1')) return jsonResponse(ACCOUNT)
      if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
      return jsonResponse({}, 404)
    })

    const user = userEvent.setup()
    renderPage('/cards/card-1?month=2026-01')

    expect(await screen.findByText('Sem fatura neste mês')).toBeInTheDocument()
    expect(screen.getByText(/Fatura mais próxima/)).toBeInTheDocument()
    expect(screen.queryByText('Compra de novembro')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Abrir fatura de dezembro de 2026/ }))

    expect(await screen.findByText('Compra de novembro')).toBeInTheDocument()
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([url]) =>
          String(url).includes('/by-month/2026-12?invoiceId=invoice-dec'),
        ),
      ).toBe(true)
    })
  })

  it('distingue ciclos coincidentes e permite escolher cada fatura', async () => {
    const fetchMock = installFetch((url) => {
      if (url.includes('/cards/overview')) return jsonResponse(OVERVIEW)
      if (url.includes('/cards/card-1/invoices/by-month/2026-12')) {
        return jsonResponse(
          monthDetail({
            sameMonthInvoices: [
              { id: 'invoice-dec', dueDate: '2026-12-15', cycleStart: '2026-11-06' },
              { id: 'invoice-dec-2', dueDate: '2026-12-15', cycleStart: '2026-11-10' },
            ],
          }),
        )
      }
      if (url.endsWith('/accounts')) return jsonResponse({ items: [] })
      if (url.includes('/accounts/card-1')) return jsonResponse(ACCOUNT)
      if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
      return jsonResponse({}, 404)
    })

    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Cartão Alfa' })
    expect(await screen.findByText(/2 ciclos vencem neste mês/)).toBeInTheDocument()
    const cycles = screen.getAllByRole('button', { name: /Vence 15\/12\/2026/ })
    expect(cycles).toHaveLength(2)
    await user.click(cycles[1]!)
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([url]) =>
          String(url).includes('/by-month/2026-12?invoiceId=invoice-dec-2'),
        ),
      ).toBe(true)
    })
  })

  it('explica fatura exclusivamente oficial sem inventar compras', async () => {
    installFetch((url) => {
      if (url.includes('/cards/overview')) return jsonResponse(OVERVIEW)
      if (url.includes('/cards/card-1/invoices/by-month/2026-12')) {
        return jsonResponse(
          monthDetail({
            status: 'CLOSED',
            officialOnly: true,
            items: [],
            payments: [],
            purchasesTotal: null,
          }),
        )
      }
      if (url.endsWith('/accounts')) return jsonResponse({ items: [] })
      if (url.includes('/accounts/card-1')) return jsonResponse(ACCOUNT)
      if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
      return jsonResponse({}, 404)
    })

    renderPage()

    expect(await screen.findByText('Fatura do banco sem detalhamento local')).toBeInTheDocument()
    expect(screen.getByText('Detalhamento incompleto')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Registrar pagamento' })).not.toBeInTheDocument()
  })

  it('abre o diálogo de pagamento fixando a fatura selecionada', async () => {
    installFetch((url) => {
      if (url.includes('/cards/overview')) return jsonResponse(OVERVIEW)
      if (url.includes('/cards/card-1/invoices/by-month/2026-12')) {
        return jsonResponse(monthDetail({ paymentsTotal: '0.00', outstanding: '100.00' }))
      }
      if (url.endsWith('/accounts')) {
        return jsonResponse({
          items: [{ ...ACCOUNT, id: 'acc-bank', type: 'BANK', alias: 'Conta corrente' }],
        })
      }
      if (url.includes('/accounts/card-1')) return jsonResponse(ACCOUNT)
      if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
      return jsonResponse({}, 404)
    })

    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Cartão Alfa' })
    await user.click(await screen.findByRole('button', { name: 'Registrar pagamento' }))

    expect(await screen.findByRole('heading', { name: 'Registrar pagamento' })).toBeInTheDocument()
    expect(screen.getByText(/ciclo 06\/11\/2026 a 05\/12\/2026/)).toBeInTheDocument()
  })

  it('abre os ajustes legados na gaveta e preserva o nome de exibição', async () => {
    installFetch((url, init) => {
      if (url.includes('/accounts/card-1/display-name') && init.method === 'PUT') {
        return jsonResponse({ ...ACCOUNT, alias: 'Cartão Renomeado' })
      }
      if (url.includes('/cards/overview')) return jsonResponse(OVERVIEW)
      if (url.includes('/cards/card-1/invoices/by-month/2026-12')) {
        return jsonResponse(monthDetail())
      }
      if (url.endsWith('/accounts')) return jsonResponse({ items: [] })
      if (url.includes('/accounts/card-1')) return jsonResponse(ACCOUNT)
      if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
      return jsonResponse({}, 404)
    })

    renderPage('/cards/card-1?month=2026-12&tab=settings')

    expect(await screen.findByRole('heading', { name: 'Ajustes do cartão' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Renomear' })).toBeInTheDocument()
  })
})
