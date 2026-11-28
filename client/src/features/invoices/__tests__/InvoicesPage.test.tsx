import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { InvoicesPage } from '@/features/invoices/pages/InvoicesPage'
import { expectNoA11yViolations } from '@/test/axe'
import { renderWithProviders } from '@/test/render'

const ACCOUNT = {
  id: 'card-1',
  type: 'CREDIT',
  origin: 'IMPORTED',
  alias: 'Cartão Alfa',
  institutionName: 'Banco Alfa',
  currency: 'BRL',
  currentBalance: '0.00',
  status: 'ACTIVE',
  cardProfile: { accountId: 'card-1', closingDay: 5, dueDay: 15, creditLimit: '5000.00' },
}

const OPEN_INVOICE = {
  id: 'invoice-open',
  cardAccountId: 'card-1',
  cycleStart: '2026-10-06',
  cycleEnd: '2026-11-05',
  closingDate: '2026-11-05',
  dueDate: '2026-11-15',
  status: 'OPEN',
  total: '50.00',
  paymentsTotal: '0.00',
  outstanding: '50.00',
  appliedCredit: '0.00',
  source: 'LOCAL',
  hasAdjustments: false,
  adjustmentCount: 0,
}

const CLOSED_INVOICE = {
  ...OPEN_INVOICE,
  id: 'invoice-closed',
  cycleStart: '2026-09-06',
  cycleEnd: '2026-10-05',
  status: 'PAID',
  total: '180.00',
  paymentsTotal: '180.00',
  outstanding: '0.00',
}

const TRANSACTIONS = {
  items: [
    {
      id: 'tx-pending',
      accountId: 'card-1',
      source: 'IMPORTED',
      type: 'DEBIT',
      status: 'PENDING',
      postedOn: '2026-10-20',
      amount: '-30.00',
      currency: 'BRL',
      description: 'Compra pendente',
    },
    {
      id: 'tx-unallocated-purchase',
      accountId: 'card-1',
      source: 'IMPORTED',
      type: 'DEBIT',
      status: 'POSTED',
      postedOn: '2026-10-18',
      amount: '-40.00',
      currency: 'BRL',
      description: 'Compra sem fatura',
    },
    {
      id: 'tx-unallocated-credit',
      accountId: 'card-1',
      source: 'IMPORTED',
      type: 'CREDIT',
      status: 'POSTED',
      postedOn: '2026-10-19',
      amount: '15.00',
      currency: 'BRL',
      description: 'Estorno sem fatura',
    },
  ],
  hasMore: false,
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function stubApi() {
  const mock = vi.fn((url: string) => {
    if (url.includes('/accounts/card-1')) return jsonResponse(ACCOUNT)
    if (url.includes('/cards/card-1/invoices')) {
      return jsonResponse({ items: [OPEN_INVOICE, CLOSED_INVOICE], hasMore: false })
    }
    if (url.includes('/transactions')) return jsonResponse(TRANSACTIONS)
    return jsonResponse({}, 404)
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

function renderPage(route = '/cards/card-1/invoices') {
  return renderWithProviders(
    <Routes>
      <Route path="/cards/:accountId/invoices" element={<InvoicesPage />} />
    </Routes>,
    { route },
  )
}

describe('faturas do cartão', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    stubApi()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('não consulta movimentos na aba de configurações', async () => {
    const mock = stubApi()
    renderPage('/cards/card-1/invoices?tab=settings')
    await screen.findByRole('heading', { level: 1, name: /Faturas/ })

    expect(mock.mock.calls.some(([url]) => String(url).includes('/transactions'))).toBe(false)
  })

  it('distingue cartão inexistente de falha transitória', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => jsonResponse({ title: 'Não encontrado', status: 404 }, 404)),
    )
    renderPage()

    expect(await screen.findByText('Cartão não encontrado')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar aos cartões' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument()
  })

  it('oferece pagamento da fatura vencida quando a aberta do ciclo está zerada', async () => {
    const zeroOpen = { ...OPEN_INVOICE, total: '0.00', outstanding: '0.00' }
    const overdue = {
      ...CLOSED_INVOICE,
      id: 'invoice-overdue',
      status: 'OVERDUE',
      total: '100.00',
      paymentsTotal: '0.00',
      outstanding: '100.00',
      cycleStart: '2026-08-06',
      cycleEnd: '2026-09-05',
      dueDate: '2026-09-15',
    }
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/accounts/card-1')) return jsonResponse(ACCOUNT)
        if (url.includes('/cards/card-1/invoices')) {
          return jsonResponse({ items: [zeroOpen, overdue], hasMore: false })
        }
        if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { level: 1, name: /Faturas/ })

    await user.click(screen.getByRole('button', { name: /Registrar pagamento/ }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/06\/08\/2026 a 05\/09\/2026/)).toBeInTheDocument()
    expect(within(dialog).getByText(/Restante atual: R\$\s*100,00/)).toBeInTheDocument()
  })

  it('não anuncia lista vazia quando o domínio conta pendências fora do recorte', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/accounts/card-1')) return jsonResponse(ACCOUNT)
        if (url.includes('/cards/card-1/invoices')) {
          return jsonResponse({ items: [OPEN_INVOICE], hasMore: false })
        }
        if (url.includes('/cards/overview')) {
          return jsonResponse({
            totalOutstanding: '50.00',
            totalLimit: '5000.00',
            totalUsed: '50.00',
            nextDueDate: '2026-11-15',
            items: [
              {
                accountId: 'card-1',
                currency: 'BRL',
                currentInvoice: { ...OPEN_INVOICE, id: 'invoice-open' },
                pendingPurchaseCount: 2,
                pendingPurchaseTotal: '30.00',
                pendingCount: 2,
                unallocatedCount: 0,
              },
            ],
          })
        }
        if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: true })
        return jsonResponse({}, 404)
      }),
    )
    renderPage()
    await screen.findByRole('heading', { level: 1, name: /Faturas/ })

    expect(await screen.findByText(/2 compras pendentes/)).toBeInTheDocument()
    const user = userEvent.setup()
    await user.click(screen.getByRole('tab', { name: 'Compras pendentes' }))
    expect(await screen.findByText(/Mostrando 0 de 2/)).toBeInTheDocument()
    expect(screen.queryByText('Nenhuma compra pendente neste ciclo.')).not.toBeInTheDocument()
  })

  it('não usa a página de movimentos como total quando o overview falha', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/accounts/card-1')) return jsonResponse(ACCOUNT)
        if (url.includes('/cards/card-1/invoices')) {
          return jsonResponse({ items: [OPEN_INVOICE], hasMore: false })
        }
        if (url.includes('/cards/overview')) return jsonResponse({}, 500)
        if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
        return jsonResponse({}, 404)
      }),
    )
    renderPage('/cards/card-1/invoices?tab=pending')
    await screen.findByRole('heading', { level: 1, name: /Faturas/ })

    expect(await screen.findByText('Resumo do cartão indisponível')).toBeInTheDocument()
    expect(screen.getAllByText(/Total não informado/).length).toBeGreaterThan(0)
    expect(screen.queryByText('Nenhum item.')).not.toBeInTheDocument()
  })

  it('distingue recorte parcial de vazio confirmado nos itens não alocados', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/accounts/card-1')) return jsonResponse(ACCOUNT)
        if (url.includes('/cards/card-1/invoices')) {
          return jsonResponse({ items: [OPEN_INVOICE], hasMore: false })
        }
        if (url.includes('/cards/overview')) return jsonResponse({ items: [] })
        if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: true })
        return jsonResponse({}, 404)
      }),
    )
    renderPage('/cards/card-1/invoices?tab=pending')
    await screen.findByRole('heading', { level: 1, name: /Faturas/ })

    expect((await screen.findAllByText(/Há mais itens em Transações/)).length).toBeGreaterThan(0)
    expect(screen.queryByText('Nenhum item.')).not.toBeInTheDocument()
  })

  it('informa carregamento dos itens não alocados antes de concluir o vazio', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/accounts/card-1')) return jsonResponse(ACCOUNT)
        if (url.includes('/cards/card-1/invoices')) {
          return jsonResponse({ items: [OPEN_INVOICE], hasMore: false })
        }
        if (url.includes('/cards/overview')) return jsonResponse({ items: [] })
        if (url.includes('/transactions')) return new Promise<Response>(() => {})
        return jsonResponse({}, 404)
      }),
    )
    renderPage('/cards/card-1/invoices?tab=pending')
    await screen.findByRole('heading', { level: 1, name: /Faturas/ })

    expect((await screen.findAllByText(/Carregando itens…/)).length).toBeGreaterThan(0)
    expect(screen.queryByText('Nenhum item.')).not.toBeInTheDocument()
  })

  it('separa compras pendentes, compras não alocadas e créditos não alocados', async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByRole('heading', { level: 1, name: /Faturas/ })
    await user.click(screen.getByRole('tab', { name: 'Compras pendentes' }))

    expect(await screen.findByText(/Compra pendente/)).toBeInTheDocument()
    const purchaseGroup = screen
      .getByRole('heading', { name: /Compras não alocadas/ })
      .closest('div')
    expect(purchaseGroup).not.toBeNull()
    expect(screen.getByText(/Compra sem fatura/)).toBeInTheDocument()

    const creditHeading = screen.getByRole('heading', { name: /Créditos não alocados/ })
    expect(creditHeading).toBeInTheDocument()
    expect(screen.getByText(/Estorno sem fatura/)).toBeInTheDocument()
    expect(screen.getByText(/R\$\s*15,00/)).toBeInTheDocument()
  })

  it('permite tentar novamente quando as faturas falham', async () => {
    let fail = true
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/accounts/card-1')) return jsonResponse(ACCOUNT)
        if (url.includes('/cards/card-1/invoices')) {
          return fail
            ? jsonResponse({}, 500)
            : jsonResponse({ items: [OPEN_INVOICE, CLOSED_INVOICE], hasMore: false })
        }
        if (url.includes('/transactions')) return jsonResponse(TRANSACTIONS)
        if (url.includes('/cards/overview')) return jsonResponse({ items: [] })
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByText('Não foi possível carregar as faturas')).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    expect(await screen.findByRole('link', { name: 'Abrir fatura atual' })).toBeInTheDocument()
  })

  it('permite tentar novamente quando as transações falham', async () => {
    let fail = true
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/accounts/card-1')) return jsonResponse(ACCOUNT)
        if (url.includes('/cards/card-1/invoices')) {
          return jsonResponse({ items: [OPEN_INVOICE, CLOSED_INVOICE], hasMore: false })
        }
        if (url.includes('/transactions')) {
          return fail ? jsonResponse({}, 500) : jsonResponse(TRANSACTIONS)
        }
        if (url.includes('/cards/overview')) return jsonResponse({ items: [] })
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderPage('/cards/card-1/invoices?tab=pending')

    expect(
      await screen.findByText('Não foi possível carregar as transações do cartão'),
    ).toBeInTheDocument()
    fail = false
    await user.click(screen.getAllByRole('button', { name: 'Tentar novamente' })[0]!)

    expect(await screen.findByText(/Compra pendente/)).toBeInTheDocument()
  })

  it('permite tentar novamente quando o resumo do cartão falha', async () => {
    let fail = true
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/accounts/card-1')) return jsonResponse(ACCOUNT)
        if (url.includes('/cards/card-1/invoices')) {
          return jsonResponse({ items: [OPEN_INVOICE, CLOSED_INVOICE], hasMore: false })
        }
        if (url.includes('/transactions')) return jsonResponse(TRANSACTIONS)
        if (url.includes('/cards/overview')) {
          return fail ? jsonResponse({}, 500) : jsonResponse({ items: [] })
        }
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByText('Resumo do cartão indisponível')).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    await waitFor(() =>
      expect(screen.queryByText('Resumo do cartão indisponível')).not.toBeInTheDocument(),
    )
  })

  it('não tem violações WCAG 2.1 A/AA', async () => {
    renderPage('/cards/card-1/invoices?tab=pending')
    await screen.findByText(/Compra pendente/)
    await expectNoA11yViolations()
  })

  it('alcança a fatura da página seguinte e mantém o pagamento no ciclo exibido', async () => {
    const pageOne = Array.from({ length: 20 }, (_, index) => ({
      ...CLOSED_INVOICE,
      id: `paid-${index}`,
      cycleStart: `2026-${String(9 - Math.floor(index / 4)).padStart(2, '0')}-06`,
      cycleEnd: `2026-${String(10 - Math.floor(index / 4)).padStart(2, '0')}-05`,
      dueDate: `2026-${String(10 - Math.floor(index / 4)).padStart(2, '0')}-15`,
    }))
    const pageTwo = {
      ...CLOSED_INVOICE,
      id: 'invoice-page-2',
      cycleStart: '2025-08-06',
      cycleEnd: '2025-09-05',
      dueDate: '2025-09-15',
      status: 'CLOSED',
      total: '25.00',
      paymentsTotal: '0.00',
      outstanding: '25.00',
    }
    const requested: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        requested.push(url)
        if (url.includes('/cards/overview')) {
          return jsonResponse({
            items: [
              {
                accountId: 'card-1',
                currentInvoice: null,
                latestInvoice: pageTwo,
                nextDueInvoice: pageTwo,
              },
            ],
          })
        }
        if (url.includes('/cards/card-1/invoices')) {
          if (url.includes('cursor=page-2')) {
            return jsonResponse({ items: [pageTwo], hasMore: false })
          }
          return jsonResponse({ items: pageOne, nextCursor: 'page-2', hasMore: true })
        }
        if (url.includes('/accounts/card-1')) return jsonResponse(ACCOUNT)
        if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderPage('/cards/card-1/invoices?tab=history')

    await screen.findByRole('heading', { name: 'Histórico de faturas' })
    expect(screen.queryByText('06/08/2025 a 05/09/2025')).not.toBeInTheDocument()
    expect(requested.filter((url) => url.endsWith('/invoices/invoice-page-2'))).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Carregar mais faturas' }))
    expect(await screen.findByText('06/08/2025 a 05/09/2025')).toBeInTheDocument()
    expect(screen.getAllByText(/R\$\s*25,00/).length).toBeGreaterThan(0)
    expect(requested.filter((url) => url.endsWith('/invoices/invoice-page-2'))).toHaveLength(0)

    await user.click(screen.getByRole('tab', { name: 'Fatura atual' }))
    await user.click(screen.getByRole('button', { name: 'Registrar pagamento' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/06\/08\/2025 a 05\/09\/2025/)).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Valor (R$)')).toHaveValue('25.00')
  })
})
