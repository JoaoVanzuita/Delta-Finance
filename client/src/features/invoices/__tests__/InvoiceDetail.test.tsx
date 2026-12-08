import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ValueVisibilityProvider } from '@/features/dashboard/visibility'
import { InvoiceDetailPage } from '@/features/invoices/pages/InvoiceDetailPage'
import { renderWithProviders } from '@/test/render'

const INVOICE = {
  id: 'invoice-1',
  cardAccountId: 'card-1',
  cycleStart: '2026-09-06',
  cycleEnd: '2026-10-05',
  closingDate: '2026-10-05',
  dueDate: '2026-11-15',
  status: 'CLOSED',
  total: '120.00',
  totalSource: 'LOCAL_ITEMS',
  paymentsTotal: '20.00',
  outstanding: '100.00',
  appliedCredit: '0.00',
  minimumPayment: undefined,
  source: 'LOCAL',
  hasAdjustments: true,
  adjustmentCount: 1,
  items: [
    {
      id: 'item-1',
      invoiceId: 'invoice-1',
      transactionId: 'tx-1',
      kind: 'PURCHASE',
      reportingEffect: 'NONE',
      source: 'IMPORTED',
      description: 'Compra importada',
      amount: '100.00',
      occurredOn: '2026-10-01',
      correctionCount: 0,
    },
    {
      id: 'item-2',
      invoiceId: 'invoice-1',
      kind: 'INTEREST',
      reportingEffect: 'EXPENSE_INCREASE',
      source: 'MANUAL',
      description: 'Juros',
      amount: '20.00',
      occurredOn: '2026-10-02',
      correctionCount: 2,
    },
    {
      id: 'item-3',
      invoiceId: 'invoice-1',
      kind: 'CREDIT',
      reportingEffect: 'EXPENSE_DECREASE',
      source: 'MANUAL',
      description: 'Estorno',
      amount: '30.00',
      occurredOn: '2026-10-03',
      correctionCount: 0,
    },
  ],
  payments: [
    {
      id: 'payment-1',
      invoiceId: 'invoice-1',
      paymentAccountId: 'acc-bank',
      amount: '20.00',
      paidOn: '2026-10-20',
      status: 'CONFIRMED',
      source: 'MANUAL',
    },
  ],
}

const ACCOUNTS = {
  items: [
    {
      id: 'acc-bank',
      type: 'BANK',
      origin: 'MANUAL',
      alias: 'Conta Casa',
      currency: 'BRL',
      currentBalance: '500.00',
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
      cardProfile: {
        accountId: 'card-1',
        closingDay: 5,
        dueDay: 15,
        creditLimit: '5000.00',
        creditBalance: '35.00',
      },
    },
    {
      id: 'acc-inactive',
      type: 'BANK',
      origin: 'MANUAL',
      alias: 'Conta Inativa',
      currency: 'BRL',
      currentBalance: '0.00',
      status: 'INACTIVE',
    },
    {
      id: 'acc-usd',
      type: 'BANK',
      origin: 'IMPORTED',
      alias: 'Conta Dólar',
      currency: 'USD',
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

function stubApi(invoice: Record<string, unknown> = INVOICE) {
  const mock = vi.fn((url: string, init: RequestInit) => {
    if (url.includes('/invoices/invoice-1/items') && init.method === 'POST') {
      return jsonResponse({ ...INVOICE.items[1], id: 'item-3' }, 201)
    }
    if (url.includes('/invoices/invoice-1/payments') && init.method === 'POST') {
      return jsonResponse({ ...INVOICE.payments[0], id: 'payment-2' }, 201)
    }
    if (url.includes('/invoices/invoice-1/reconcile-provider') && init.method === 'POST') {
      const providerBill = invoice.providerBill as Record<string, unknown> | undefined
      return jsonResponse({
        ...invoice,
        total: providerBill?.total ?? invoice.total,
        providerBill: providerBill
          ? { ...providerBill, totalDifference: '0.00', reconciled: true }
          : undefined,
      })
    }
    if (url.includes('/invoice-items/item-2/corrections')) {
      return jsonResponse([
        {
          id: 'corr-1',
          invoiceItemId: 'item-2',
          fieldName: 'amount',
          oldValue: '20.00',
          newValue: '25.00',
          changedAt: '2026-10-22T12:00:00Z',
        },
      ])
    }
    if (url.includes('/invoices/invoice-1')) return jsonResponse(invoice)
    if (url.includes('/accounts')) return jsonResponse(ACCOUNTS)
    if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
    return jsonResponse({}, 404)
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

function renderPage(route = '/invoices/invoice-1') {
  return renderWithProviders(
    <Routes>
      <Route path="/invoices/:id" element={<InvoiceDetailPage />} />
    </Routes>,
    { route },
  )
}

describe('detalhe da fatura', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
    stubApi()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('não anuncia ausência de pendências quando a consulta de movimentos falha', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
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
                currentInvoice: { ...INVOICE, id: 'invoice-1', status: 'OPEN' },
                pendingPurchaseCount: 2,
                pendingPurchaseTotal: '30.00',
              },
            ],
          })
        }
        if (url.includes('/invoices/invoice-1')) {
          return jsonResponse({
            ...INVOICE,
            status: 'OPEN',
            total: '50.00',
            paymentsTotal: '0.00',
            outstanding: '50.00',
          })
        }
        if (url.includes('/accounts')) return jsonResponse(ACCOUNTS)
        if (url.includes('/transactions')) {
          return jsonResponse({ title: 'Falha', status: 500 }, 500)
        }
        return jsonResponse({}, 404)
      }),
    )
    renderPage()

    expect(await screen.findByText(/2 compras pendentes/)).toBeInTheDocument()
    expect(await screen.findByText('Pendências parcialmente disponíveis')).toBeInTheDocument()
    expect(screen.queryByText('Nenhuma compra pendente neste ciclo.')).not.toBeInTheDocument()
  })

  it('exibe totais, status, ajustes, itens, pagamentos e crédito separado', async () => {
    renderPage()

    expect(await screen.findByRole('heading', { name: /Fatura/ })).toBeInTheDocument()
    expect(screen.getByText('Fechada')).toBeInTheDocument()
    expect(screen.getByText('1 ajuste')).toBeInTheDocument()
    expect(screen.getByText('Compra importada')).toBeInTheDocument()
    expect(screen.getByText('Juros')).toBeInTheDocument()
    expect(screen.getByText('Estorno')).toBeInTheDocument()
    expect(screen.getByText(/Reduz a fatura/)).toBeInTheDocument()
    expect(screen.getByText(/−R\$\s*30,00/)).toBeInTheDocument()
    expect(screen.getByText(/Crédito acumulado do cartão/)).toBeInTheDocument()
    expect(screen.getByText(/R\$\s*35,00/)).toBeInTheDocument()
    expect(screen.getByText('20/10/2026 · Confirmado · Manual')).toBeInTheDocument()
    expect(screen.getByText(/Fatura do banco ainda não informada/)).toBeInTheDocument()
  })

  it('adiciona item manual e abre histórico de correções', async () => {
    const fetchMock = stubApi()
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('Juros')
    await user.click(screen.getByRole('button', { name: 'Adicionar item' }))
    await user.selectOptions(screen.getByLabelText('Tipo'), 'FEE')
    await user.type(screen.getByLabelText('Descrição'), 'Tarifa')
    await user.type(screen.getByLabelText('Valor (R$)'), '9,90')
    await user.click(screen.getByRole('button', { name: 'Salvar item' }))

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([url, init]) =>
          String(url).includes('/invoices/invoice-1/items') && init.method === 'POST',
      )
      expect(call).toBeDefined()
      expect(JSON.parse(String(call?.[1].body))).toMatchObject({
        kind: 'FEE',
        reportingEffect: 'EXPENSE_INCREASE',
        description: 'Tarifa',
        amount: '9.90',
      })
    })

    await user.click(screen.getByRole('button', { name: 'Histórico (2)' }))
    expect(await screen.findByText(/25.00/)).toBeInTheDocument()
  })

  it('fatura paga permanece histórica e oculta ações de alteração', async () => {
    stubApi({
      ...INVOICE,
      status: 'PAID',
      outstanding: '0.00',
      paymentsTotal: '120.00',
    })
    renderPage()

    expect(await screen.findByText('Paga')).toBeInTheDocument()
    expect(
      screen.getByText(/Fatura paga é histórica: itens, valores e pagamentos/),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Adicionar item' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Registrar pagamento' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remover' })).not.toBeInTheDocument()
  })

  it('mostra o total informado pelo provedor, o pagamento mínimo e as divergências', async () => {
    stubApi({
      ...INVOICE,
      providerBill: {
        closingDate: '2026-10-05',
        dueDate: '2026-11-15',
        total: '118.00',
        minimumPayment: '24.00',
        localPayments: '20.00',
        paymentsTotal: '20.00',
        financeCharges: '0.00',
        settled: false,
        totalDifference: '2.00',
        paymentsDifference: '0.00',
        reconciled: false,
        ignoredPayments: 0,
        syncedOn: '2026-10-27',
        payments: [
          {
            paidOn: '2026-10-20',
            amount: '20.00',
            paymentMode: 'PIX',
            valueType: 'PARTIAL_PAYMENT',
          },
        ],
      },
    })
    renderPage()

    expect(await screen.findByText('Fatura do banco')).toBeInTheDocument()
    expect(screen.getByText('Divergente')).toBeInTheDocument()
    // A divergência é um aviso com os dois valores e a diferença; não existe ação de conciliar.
    expect(screen.getByText('Total do banco')).toBeInTheDocument()
    expect(screen.getByText('Compras conhecidas')).toBeInTheDocument()
    expect(screen.getAllByText('Diferença').length).toBeGreaterThan(0)
    expect(screen.getByText('Soma das compras difere do banco')).toBeInTheDocument()
    // Total do banco 118,00 menos a diferença de 2,00: compras conhecidas de 116,00.
    expect(screen.getAllByText(/R\$\s*116,00/).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Conciliar fatura' })).not.toBeInTheDocument()
    expect(screen.getByText('Pagamento mínimo')).toBeInTheDocument()
    expect(screen.getByText('20/10/2026 · Pix · Pagamento parcial')).toBeInTheDocument()
    expect(screen.getByText(/Comparar o total não altera o pagamento/)).toBeInTheDocument()
  })

  it('mostra fatura apenas oficial sem detalhamento local e sem ação de pagamento', async () => {
    stubApi({
      ...INVOICE,
      officialOnly: true,
      source: 'PROVIDER_BILL',
      total: '57.42',
      paymentsTotal: '57.42',
      outstanding: '0.00',
      providerBill: {
        closingDate: '2026-11-03',
        dueDate: '2026-11-11',
        currency: 'BRL',
        comparable: true,
        total: '57.42',
        localPayments: '0.00',
        paymentsTotal: '57.42',
        financeCharges: '0.00',
        settled: true,
        totalDifference: null,
        paymentsDifference: null,
        reconciled: false,
        ignoredPayments: 0,
        attributionState: 'SAME_CYCLE',
        localDetailComplete: false,
        syncedOn: '2026-11-12',
        payments: [],
      },
    })
    renderPage()

    expect(await screen.findByText('Fatura do banco sem detalhamento local')).toBeInTheDocument()
    expect(screen.getByText(/o detalhamento por compras não foi importado/)).toBeInTheDocument()
    expect(screen.getByText('Total oficial')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Registrar pagamento' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Adicionar item' })).not.toBeInTheDocument()
  })

  it('expõe atribuição ambígua para revisão sem quitar automaticamente', async () => {
    stubApi({
      ...INVOICE,
      providerBill: {
        closingDate: '2026-10-05',
        dueDate: '2026-11-15',
        currency: 'BRL',
        comparable: true,
        total: '118.00',
        minimumPayment: '24.00',
        localPayments: '0.00',
        paymentsTotal: '118.00',
        financeCharges: '0.00',
        settled: false,
        totalDifference: '2.00',
        paymentsDifference: '0.00',
        reconciled: false,
        ignoredPayments: 0,
        attributionState: 'AMBIGUOUS',
        localDetailComplete: true,
        syncedOn: '2026-10-27',
        payments: [],
      },
    })
    renderPage()

    expect(await screen.findByText('Revisão de pagamento necessária')).toBeInTheDocument()
    expect(screen.getByText(/Revise a origem e a data do pagamento/)).toBeInTheDocument()
  })

  it('não soma pagamento oficial em outra moeda e identifica a evidência', async () => {
    stubApi({
      ...INVOICE,
      providerBill: {
        closingDate: '2026-10-05',
        dueDate: '2026-11-15',
        currency: 'BRL',
        comparable: true,
        total: '118.00',
        minimumPayment: '24.00',
        localPayments: '0.00',
        paymentsTotal: '0.00',
        financeCharges: '0.00',
        settled: false,
        totalDifference: '2.00',
        paymentsDifference: '0.00',
        reconciled: false,
        ignoredPayments: 1,
        syncedOn: '2026-10-27',
        payments: [
          {
            paidOn: '2026-10-20',
            amount: '300.00',
            currency: 'USD',
            paymentMode: 'PIX',
            valueType: 'FULL_PAYMENT',
          },
        ],
      },
    })
    renderPage()

    expect(await screen.findByText('Fatura do banco')).toBeInTheDocument()
    expect(screen.getByText(/não somado ao ciclo/)).toBeInTheDocument()
    expect(screen.getByText(/US\$\s*300,00/)).toBeInTheDocument()
    expect(screen.getByText('Divergente')).toBeInTheDocument()
  })

  it('não oferece conciliação: a divergência vira aviso com os dois totais', async () => {
    stubApi({
      ...INVOICE,
      providerBill: {
        closingDate: '2026-10-05',
        dueDate: '2026-11-15',
        total: '140.00',
        minimumPayment: '24.00',
        localPayments: '20.00',
        paymentsTotal: '20.00',
        financeCharges: '0.00',
        settled: false,
        totalDifference: '-20.00',
        paymentsDifference: '0.00',
        reconciled: false,
        ignoredPayments: 0,
        syncedOn: '2026-10-27',
        payments: [],
      },
    })
    renderPage()

    await screen.findByText('Divergente')
    expect(screen.queryByRole('button', { name: 'Conciliar fatura' })).not.toBeInTheDocument()
    expect(screen.getByText('Soma das compras difere do banco')).toBeInTheDocument()
    expect(screen.getByText(/R\$\s*120,00/)).toBeInTheDocument()
    expect(screen.getByText(/R\$\s*140,00/)).toBeInTheDocument()
  })

  it('mascara os valores da divergência quando a preferência está oculta', async () => {
    window.localStorage.setItem('delta.dashboard.visibility.invoice-hidden', 'true')
    stubApi({
      ...INVOICE,
      providerBill: {
        closingDate: '2026-10-05',
        dueDate: '2026-11-15',
        total: '140.00',
        minimumPayment: '24.00',
        localPayments: '20.00',
        paymentsTotal: '20.00',
        financeCharges: '0.00',
        settled: false,
        totalDifference: '-20.00',
        paymentsDifference: '0.00',
        reconciled: false,
        ignoredPayments: 0,
        syncedOn: '2026-10-27',
        payments: [],
      },
    })
    renderWithProviders(
      <ValueVisibilityProvider namespace="invoice-hidden">
        <Routes>
          <Route path="/invoices/:id" element={<InvoiceDetailPage />} />
        </Routes>
      </ValueVisibilityProvider>,
      { route: '/invoices/invoice-1' },
    )

    expect(await screen.findByText('Soma das compras difere do banco')).toBeInTheDocument()
    expect(screen.getAllByLabelText('Valor oculto').length).toBeGreaterThan(0)
    expect(screen.queryByText(/R\$\s*140,00/)).not.toBeInTheDocument()
    window.localStorage.removeItem('delta.dashboard.visibility.invoice-hidden')
  })

  it('esconde item e pagamento manual em fatura informada pelo banco', async () => {
    stubApi({
      ...INVOICE,
      total: '140.00',
      totalSource: 'PROVIDER_BILL',
      providerBill: {
        closingDate: '2026-10-05',
        dueDate: '2026-11-15',
        total: '140.00',
        minimumPayment: '24.00',
        localPayments: '20.00',
        paymentsTotal: '20.00',
        financeCharges: '0.00',
        settled: false,
        totalDifference: '-20.00',
        paymentsDifference: '0.00',
        reconciled: false,
        ignoredPayments: 0,
        syncedOn: '2026-10-27',
        payments: [],
      },
    })
    renderPage()

    expect(await screen.findByText('Itens da fatura')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Adicionar item' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Registrar pagamento' })).not.toBeInTheDocument()
    // O histórico de correções continua acessível: corrigir categoria não altera o total cobrado.
    expect(screen.getByRole('button', { name: /Histórico \(2\)/ })).toBeInTheDocument()
  })

  it('sinaliza possível duplicidade e confirma a mesma liquidação ou mantém separados', async () => {
    const manual = {
      id: 'p-manual',
      invoiceId: 'invoice-1',
      paymentAccountId: 'acc-bank',
      amount: '100.00',
      paidOn: '2026-10-20',
      status: 'CONFIRMED',
      source: 'MANUAL',
    }
    const imported = {
      ...manual,
      id: 'p-imported',
      paymentAccountId: 'card-1',
      source: 'IMPORTED',
    }
    const pair = {
      manualPaymentId: 'p-manual',
      importedPaymentId: 'p-imported',
      amount: '100.00',
      paidOn: '2026-10-20',
      status: 'POSSIBLE',
    }
    let current: Record<string, unknown> = {
      ...INVOICE,
      total: '300.00',
      paymentsTotal: '200.00',
      outstanding: '100.00',
      status: 'OPEN',
      items: [],
      payments: [manual, imported],
      paymentPairs: [pair],
    }
    const fetchMock = vi.fn((url: string, init: RequestInit = {}) => {
      if (url.includes('/payment-pairs/decision') && init.method === 'POST') {
        const body = JSON.parse(String(init.body)) as { decision: string }
        const same = body.decision === 'SAME_PAYMENT'
        current = {
          ...current,
          paymentsTotal: same ? '100.00' : '200.00',
          outstanding: same ? '200.00' : '100.00',
          paymentPairs: [
            { ...pair, id: 'decision-1', status: body.decision, decidedAt: '2026-10-21T12:00:00Z' },
          ],
        }
        return jsonResponse(current)
      }
      if (url.includes('/invoices/invoice-1')) return jsonResponse(current)
      if (url.includes('/accounts')) return jsonResponse(ACCOUNTS)
      if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    renderPage()

    expect((await screen.findAllByText('Possível duplicidade')).length).toBeGreaterThan(0)
    expect(screen.getByText(/Manual · 20\/10\/2026 · R\$ 100,00 · Conta Casa/)).toBeInTheDocument()
    expect(
      screen.getByText(/Importado · 20\/10\/2026 · R\$ 100,00 · Conta debitada não identificada/),
    ).toBeInTheDocument()
    expect(screen.getByText('R$ 200,00')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Confirmar mesmo pagamento' }))
    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([url, init]) =>
          String(url).includes('/invoices/invoice-1/payment-pairs/decision') &&
          init?.method === 'POST',
      )
      expect(call).toBeDefined()
      expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({
        manualPaymentId: 'p-manual',
        importedPaymentId: 'p-imported',
        decision: 'SAME_PAYMENT',
      })
    })
    expect((await screen.findAllByText(/Mesma liquidação confirmada/)).length).toBeGreaterThan(0)
    expect(screen.queryByText('Possível duplicidade')).not.toBeInTheDocument()
  })

  it('distingue chargeback de estorno e não presume conta de pagamento importada', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/invoices/invoice-1')) {
        return jsonResponse({
          ...INVOICE,
          items: [
            {
              id: 'item-cb',
              invoiceId: 'invoice-1',
              transactionId: 'tx-cb',
              kind: 'PURCHASE',
              reportingEffect: 'NONE',
              source: 'IMPORTED',
              description: 'Contestação',
              amount: '80.00',
              occurredOn: '2026-10-01',
            },
          ],
          payments: [
            {
              id: 'p-imported',
              invoiceId: 'invoice-1',
              paymentAccountId: 'card-1',
              amount: '100.00',
              paidOn: '2026-10-20',
              status: 'CONFIRMED',
              source: 'IMPORTED',
            },
          ],
        })
      }
      if (url.includes('/transactions')) {
        return jsonResponse({
          items: [
            {
              id: 'tx-cb',
              accountId: 'card-1',
              type: 'CHARGEBACK',
              status: 'POSTED',
              amount: '80.00',
              currency: 'BRL',
              postedOn: '2026-10-01',
            },
          ],
          hasMore: false,
        })
      }
      if (url.includes('/accounts')) return jsonResponse(ACCOUNTS)
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)
    renderPage()

    expect(await screen.findByText(/Chargeback \(contestação\)/)).toBeInTheDocument()
    expect(screen.getByText(/Conta debitada não identificada/)).toBeInTheDocument()
  })

  it('anuncia o crédito apurado pelo domínio após pagar acima do restante', async () => {
    let outstanding = '100.00'
    const fetchMock = vi.fn((url: string, init: RequestInit) => {
      if (url.includes('/invoices/invoice-1/payments') && init.method === 'POST') {
        outstanding = '0.00'
        return jsonResponse({ ...INVOICE.payments[0], id: 'payment-over' }, 201)
      }
      if (url.includes('/cards/overview')) {
        return jsonResponse({
          totalOutstanding: '0.00',
          totalLimit: '5000.00',
          totalUsed: '0.00',
          nextDueDate: null,
          items: [{ accountId: 'card-1', currency: 'BRL', creditBalance: '0.01' }],
        })
      }
      if (url.includes('/invoices/invoice-1')) {
        return jsonResponse({
          ...INVOICE,
          total: '100.00',
          paymentsTotal: '100.01',
          outstanding,
          status: outstanding === '0.00' ? 'PAID' : 'OPEN',
        })
      }
      if (url.includes('/accounts')) return jsonResponse(ACCOUNTS)
      if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('Juros')
    await user.click(screen.getByRole('button', { name: 'Registrar pagamento' }))
    const dialog = screen.getByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText('Conta de pagamento'), 'acc-bank')
    await user.clear(within(dialog).getByLabelText('Valor (R$)'))
    await user.type(within(dialog).getByLabelText('Valor (R$)'), '100,01')
    await user.click(within(dialog).getByRole('button', { name: 'Registrar pagamento' }))

    const notice = await screen.findByRole('status')
    expect(notice).toHaveTextContent(/Restante: R\$\s*0,00/)
    expect(notice).toHaveTextContent(/Crédito: R\$\s*0,01/)
    expect(
      JSON.parse(
        String(
          fetchMock.mock.calls.find(
            ([url, init]) => String(url).includes('/payments') && init.method === 'POST',
          )?.[1].body,
        ),
      ),
    ).toMatchObject({ amount: '100.01' })
  })

  it('distingue dois registros manuais da mesma conta, data e valor', async () => {
    const payment = {
      invoiceId: 'invoice-1',
      paymentAccountId: 'acc-bank',
      amount: '100.00',
      paidOn: '2026-10-20',
      status: 'CONFIRMED',
    }
    const fetchMock = vi.fn((url: string, init: RequestInit) => {
      if (url.includes('/payment-pairs/decision') && init.method === 'POST') {
        return jsonResponse({}, 200)
      }
      if (url.includes('/invoices/invoice-1')) {
        return jsonResponse({
          ...INVOICE,
          total: '300.00',
          paymentsTotal: '200.00',
          outstanding: '100.00',
          status: 'OPEN',
          payments: [
            { ...payment, id: 'p-manual-1', source: 'MANUAL' },
            { ...payment, id: 'p-manual-2', source: 'MANUAL' },
            {
              ...payment,
              id: 'p-imported',
              source: 'IMPORTED',
              paymentAccountId: 'card-1',
            },
          ],
          paymentPairs: [
            {
              manualPaymentId: 'p-manual-1',
              importedPaymentId: 'p-imported',
              amount: '100.00',
              paidOn: '2026-10-20',
              status: 'POSSIBLE',
            },
            {
              manualPaymentId: 'p-manual-2',
              importedPaymentId: 'p-imported',
              amount: '100.00',
              paidOn: '2026-10-20',
              status: 'POSSIBLE',
            },
          ],
        })
      }
      if (url.includes('/accounts')) return jsonResponse(ACCOUNTS)
      if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    renderPage()

    expect((await screen.findAllByText('Possível duplicidade')).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/registro 1 de 2/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/registro 2 de 2/).length).toBeGreaterThan(0)

    const secondPair = screen
      .getAllByRole('listitem')
      .find(
        (item) =>
          item.textContent?.includes('Registro manual') &&
          item.textContent?.includes('registro 2 de 2'),
      ) as HTMLElement
    await user.click(within(secondPair).getByRole('button', { name: /Confirmar mesmo pagamento/ }))

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([url, init]) => String(url).includes('/payment-pairs/decision') && init.method === 'POST',
      )
      expect(JSON.parse(String(call?.[1].body))).toMatchObject({
        manualPaymentId: 'p-manual-2',
        importedPaymentId: 'p-imported',
      })
    })
  })

  it('explica o excedente do pagamento sem calcular a quantia no cliente', async () => {
    stubApi({
      ...INVOICE,
      total: '100.00',
      paymentsTotal: '0.00',
      outstanding: '100.00',
      status: 'OPEN',
    })
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('Juros')
    await user.click(screen.getByRole('button', { name: 'Registrar pagamento' }))
    const dialog = screen.getByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText('Conta de pagamento'), 'acc-bank')
    await user.clear(within(dialog).getByLabelText('Valor (R$)'))
    await user.type(within(dialog).getByLabelText('Valor (R$)'), '100,01')

    expect(await within(dialog).findByText(/O valor supera o restante/)).toBeInTheDocument()
    expect(within(dialog).queryByText(/R\$\s*0,01/)).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('registra pagamento parcial na conta escolhida', async () => {
    const fetchMock = stubApi()
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('Juros')
    await user.click(screen.getByRole('button', { name: 'Registrar pagamento' }))
    const dialog = screen.getByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText('Conta de pagamento'), 'acc-bank')
    await user.clear(within(dialog).getByLabelText('Valor (R$)'))
    await user.type(within(dialog).getByLabelText('Valor (R$)'), '40,00')
    await user.click(within(dialog).getByRole('button', { name: 'Registrar pagamento' }))

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([url, init]) =>
          String(url).includes('/invoices/invoice-1/payments') && init.method === 'POST',
      )
      expect(call).toBeDefined()
      expect(JSON.parse(String(call?.[1].body))).toMatchObject({
        paymentAccountId: 'acc-bank',
        amount: '40.00',
      })
    })
  })

  it('destaca e foca o item exato vindo da composição', async () => {
    renderPage('/invoices/invoice-1?itemId=item-2')
    await screen.findByText('Juros')
    const target = document.getElementById('invoice-item-item-2')
    expect(target).not.toBeNull()
    expect(target).toHaveFocus()
    expect(target).toHaveAttribute('aria-current', 'true')
  })

  it('destaca e foca o pagamento exato e trata par incompatível', async () => {
    const { unmount } = renderPage('/invoices/invoice-1?paymentId=payment-1')
    await screen.findByText('Pagamentos')
    const target = document.getElementById('payment-row-payment-1')
    expect(target).not.toBeNull()
    expect(target).toHaveFocus()
    unmount()

    renderPage('/invoices/invoice-1?itemId=item-externo')
    await screen.findByText('Pagamentos')
    expect(screen.getByText('Lançamento indisponível')).toBeInTheDocument()
  })
})

describe('convergência de pagamento e evidências', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-teste; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  })

  it('recupera a mesma intenção após resultado incerto e anuncia o restante relido', async () => {
    let attempts = 0
    let outstanding = '100.00'
    const keys: string[] = []
    const order: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init: RequestInit = {}) => {
        if (url.includes('/invoices/invoice-1/payments') && init.method === 'POST') {
          attempts++
          keys.push(new Headers(init.headers).get('Idempotency-Key') ?? '')
          order.push('POST')
          if (attempts === 1) return jsonResponse({}, 500)
          outstanding = '60.00'
          return jsonResponse({ ...INVOICE.payments[0], id: 'payment-2', amount: '40.00' }, 201)
        }
        if (url.includes('/invoices/invoice-1')) {
          order.push('GET')
          return jsonResponse({ ...INVOICE, outstanding, paymentsTotal: '40.00' })
        }
        if (url.includes('/accounts')) return jsonResponse(ACCOUNTS)
        if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('Juros')
    await user.click(screen.getByRole('button', { name: 'Registrar pagamento' }))
    let dialog = screen.getByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText('Conta de pagamento'), 'acc-bank')
    await user.clear(within(dialog).getByLabelText('Valor (R$)'))
    await user.type(within(dialog).getByLabelText('Valor (R$)'), '40,00')
    await user.click(within(dialog).getByRole('button', { name: 'Registrar pagamento' }))

    expect(await within(dialog).findByText(/Não foi possível confirmar o resultado/)).toBeVisible()
    expect(within(dialog).getByLabelText('Conta de pagamento')).toBeDisabled()
    expect(within(dialog).getByLabelText('Valor (R$)')).toBeDisabled()
    expect(within(dialog).getByLabelText('Data do pagamento')).toBeDisabled()
    expect(within(dialog).getByRole('button', { name: 'Confirmar novamente' })).toBeVisible()

    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Registrar pagamento' }))
    dialog = screen.getByRole('dialog')
    expect(within(dialog).getByLabelText('Valor (R$)')).toHaveValue('40,00')
    expect(within(dialog).getByLabelText('Conta de pagamento')).toHaveValue('acc-bank')
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar novamente' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(keys).toHaveLength(2)
    expect(keys[1]).toBe(keys[0])
    expect(screen.getByText(/Pagamento registrado\. Restante: R\$\s*60,00/)).toBeInTheDocument()
    const postIndex = order.lastIndexOf('POST')
    expect(order.slice(postIndex + 1)).toContain('GET')
  })

  it('relê o histórico e bloqueia a repetição após a janela de proteção', async () => {
    let attempts = 0
    let paidOn = ''
    const amount = '40.00'
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init: RequestInit = {}) => {
        if (url.includes('/invoices/invoice-1/payments') && init.method === 'POST') {
          attempts++
          return Promise.reject(new TypeError('Failed to fetch'))
        }
        if (url.includes('/invoices/invoice-1')) {
          return jsonResponse({
            ...INVOICE,
            total: '100.00',
            outstanding: '60.00',
            paymentsTotal: '40.00',
            payments: [
              {
                ...INVOICE.payments[0],
                id: 'payment-created',
                amount,
                paidOn: paidOn || '2026-10-20',
                status: 'CONFIRMED',
              },
            ],
          })
        }
        if (url.includes('/accounts')) return jsonResponse(ACCOUNTS)
        if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('Juros')
    await user.click(screen.getByRole('button', { name: 'Registrar pagamento' }))
    const dialog = screen.getByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText('Conta de pagamento'), 'acc-bank')
    await user.clear(within(dialog).getByLabelText('Valor (R$)'))
    await user.type(within(dialog).getByLabelText('Valor (R$)'), '40,00')
    paidOn = (within(dialog).getByLabelText('Data do pagamento') as HTMLInputElement).value
    await user.click(within(dialog).getByRole('button', { name: 'Registrar pagamento' }))

    expect(await within(dialog).findByText(/Não foi possível confirmar o resultado/)).toBeVisible()
    expect(attempts).toBe(1)

    // Janela de replay de 24 h expirada: a mesma intenção não é reenviada automaticamente.
    const now = Date.now()
    const spy = vi.spyOn(Date, 'now').mockReturnValue(now + 25 * 60 * 60 * 1000)
    await user.click(within(dialog).getByRole('button', { name: 'Conferir resultado' }))
    expect(
      await within(dialog).findByText('1 registro manual confirmado com este valor e data.'),
    ).toBeVisible()
    expect(within(dialog).getByText(/Restante R\$\s*60,00/)).toBeInTheDocument()
    expect(within(dialog).getByText(/A proteção de repetição de 24 h expirou/)).toBeVisible()
    expect(within(dialog).getByRole('button', { name: 'Confirmar novamente' })).toBeDisabled()
    expect(attempts).toBe(1)

    await user.click(within(dialog).getByRole('button', { name: 'Iniciar novo registro' }))
    expect(within(dialog).getByLabelText('Valor (R$)')).not.toBeDisabled()
    expect(within(dialog).getByRole('button', { name: 'Registrar pagamento' })).toBeVisible()
    spy.mockRestore()
  })

  it('mantém a intenção quando a repetição encontra a chave em processamento', async () => {
    let attempts = 0
    let created = 0
    let outstanding = '100.00'
    const keys: string[] = []
    const bodies: Array<Record<string, unknown>> = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init: RequestInit = {}) => {
        if (url.includes('/invoices/invoice-1/payments') && init.method === 'POST') {
          attempts++
          keys.push(new Headers(init.headers).get('Idempotency-Key') ?? '')
          bodies.push(JSON.parse(String(init.body)))
          if (attempts === 1) {
            // A resposta da primeira tentativa não chega; a gravação pode ter ocorrido.
            return Promise.reject(new TypeError('Failed to fetch'))
          }
          if (attempts === 2) {
            return jsonResponse(
              {
                type: 'urn:delta-finance:error:conflict',
                title: 'Conflict',
                status: 409,
                detail: 'A requisição com esta Idempotency-Key ainda está em processamento.',
                code: 'IDEMPOTENCY_IN_PROGRESS',
              },
              409,
            )
          }
          created++
          outstanding = '60.00'
          return jsonResponse({ ...INVOICE.payments[0], id: 'payment-2', amount: '40.00' }, 201)
        }
        if (url.includes('/invoices/invoice-1')) {
          return jsonResponse({ ...INVOICE, outstanding, paymentsTotal: '40.00' })
        }
        if (url.includes('/accounts')) return jsonResponse(ACCOUNTS)
        if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('Juros')
    await user.click(screen.getByRole('button', { name: 'Registrar pagamento' }))
    let dialog = screen.getByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText('Conta de pagamento'), 'acc-bank')
    await user.clear(within(dialog).getByLabelText('Valor (R$)'))
    await user.type(within(dialog).getByLabelText('Valor (R$)'), '40,00')
    await user.click(within(dialog).getByRole('button', { name: 'Registrar pagamento' }))

    expect(await within(dialog).findByText(/Não foi possível confirmar o resultado/)).toBeVisible()
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar novamente' }))

    // 409 em andamento não é rejeição definitiva: a intenção entregue continua recuperável.
    expect(await within(dialog).findByText(/Não foi possível confirmar o resultado/)).toBeVisible()
    expect(within(dialog).getByLabelText('Conta de pagamento')).toBeDisabled()
    expect(within(dialog).getByLabelText('Valor (R$)')).toHaveValue('40,00')
    expect(within(dialog).getByRole('button', { name: 'Confirmar novamente' })).toBeVisible()

    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Registrar pagamento' }))
    dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/Não foi possível confirmar o resultado/)).toBeVisible()
    expect(within(dialog).getByLabelText('Valor (R$)')).toHaveValue('40,00')
    expect(within(dialog).getByLabelText('Conta de pagamento')).toHaveValue('acc-bank')
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar novamente' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(attempts).toBe(3)
    expect(created).toBe(1)
    expect(keys).toHaveLength(3)
    expect(keys[1]).toBe(keys[0])
    expect(keys[2]).toBe(keys[0])
    expect(bodies[1]).toEqual(bodies[0])
    expect(bodies[2]).toEqual(bodies[0])
    expect(screen.getByText(/Pagamento registrado\. Restante: R\$\s*60,00/)).toBeInTheDocument()
  })

  it('repete a carga e a chave entregues quando o formulário é editado durante o envio', async () => {
    let release!: (response: Response) => void
    const firstResponse = new Promise<Response>((resolve) => {
      release = resolve
    })
    let attempts = 0
    let outstanding = '100.00'
    const keys: string[] = []
    const bodies: Array<Record<string, unknown>> = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init: RequestInit = {}) => {
        if (url.includes('/invoices/invoice-1/payments') && init.method === 'POST') {
          attempts++
          keys.push(new Headers(init.headers).get('Idempotency-Key') ?? '')
          bodies.push(JSON.parse(String(init.body)))
          if (attempts === 1) return firstResponse
          outstanding = '70.00'
          return jsonResponse({ ...INVOICE.payments[0], id: 'payment-2', amount: '30.00' }, 201)
        }
        if (url.includes('/invoices/invoice-1')) {
          return jsonResponse({ ...INVOICE, outstanding, paymentsTotal: '50.00' })
        }
        if (url.includes('/accounts')) return jsonResponse(ACCOUNTS)
        if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('Juros')
    await user.click(screen.getByRole('button', { name: 'Registrar pagamento' }))
    let dialog = screen.getByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText('Conta de pagamento'), 'acc-bank')
    await user.clear(within(dialog).getByLabelText('Valor (R$)'))
    await user.type(within(dialog).getByLabelText('Valor (R$)'), '30,00')
    fireEvent.change(within(dialog).getByLabelText('Data do pagamento'), {
      target: { value: '2026-10-20' },
    })
    await user.click(within(dialog).getByRole('button', { name: 'Registrar pagamento' }))
    await waitFor(() => expect(attempts).toBe(1))

    // A pessoa edita valor e data enquanto a resposta está pendente; a intenção entregue não muda.
    fireEvent.change(within(dialog).getByLabelText('Valor (R$)'), { target: { value: '90,00' } })
    fireEvent.change(within(dialog).getByLabelText('Data do pagamento'), {
      target: { value: '2026-10-22' },
    })
    release(jsonResponse({}, 500))

    expect(await within(dialog).findByText(/Não foi possível confirmar o resultado/)).toBeVisible()
    expect(within(dialog).getByLabelText('Valor (R$)')).toHaveValue('30,00')
    expect(within(dialog).getByLabelText('Data do pagamento')).toHaveValue('2026-10-20')
    expect(within(dialog).getByLabelText('Conta de pagamento')).toBeDisabled()

    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Registrar pagamento' }))
    dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/Não foi possível confirmar o resultado/)).toBeVisible()
    expect(within(dialog).queryByText(/Tentativa anterior/)).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar novamente' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(keys).toHaveLength(2)
    expect(keys[1]).toBe(keys[0])
    expect(bodies[1]).toEqual(bodies[0])
    expect(screen.getByText(/Pagamento registrado\. Restante: R\$\s*70,00/)).toBeInTheDocument()
  })

  it('permite corrigir uma rejeição definitiva com uma nova chave', async () => {
    let attempts = 0
    const keys: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init: RequestInit = {}) => {
        if (url.includes('/invoices/invoice-1/payments') && init.method === 'POST') {
          attempts++
          keys.push(new Headers(init.headers).get('Idempotency-Key') ?? '')
          if (attempts === 1) {
            return jsonResponse(
              {
                type: 'urn:delta-finance:error:validation',
                title: 'Unprocessable Entity',
                status: 422,
                detail: 'Valor inválido para a conta.',
                code: 'VALIDATION_ERROR',
              },
              422,
            )
          }
          return jsonResponse({ ...INVOICE.payments[0], id: 'payment-2', amount: '30.00' }, 201)
        }
        if (url.includes('/invoices/invoice-1')) {
          return jsonResponse({ ...INVOICE, outstanding: '70.00', paymentsTotal: '50.00' })
        }
        if (url.includes('/accounts')) return jsonResponse(ACCOUNTS)
        if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('Juros')
    await user.click(screen.getByRole('button', { name: 'Registrar pagamento' }))
    const dialog = screen.getByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText('Conta de pagamento'), 'acc-bank')
    await user.clear(within(dialog).getByLabelText('Valor (R$)'))
    await user.type(within(dialog).getByLabelText('Valor (R$)'), '40,00')
    await user.click(within(dialog).getByRole('button', { name: 'Registrar pagamento' }))

    expect(await within(dialog).findByText('Valor inválido para a conta.')).toBeVisible()
    expect(within(dialog).getByLabelText('Valor (R$)')).not.toBeDisabled()
    await user.clear(within(dialog).getByLabelText('Valor (R$)'))
    await user.type(within(dialog).getByLabelText('Valor (R$)'), '30,00')
    await user.click(within(dialog).getByRole('button', { name: 'Registrar pagamento' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(keys).toHaveLength(2)
    expect(keys[1]).not.toBe(keys[0])
  })

  it('resolve o estorno e a compra original fora da primeira página de movimentos', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/transactions/tx-original')) {
          return jsonResponse({
            id: 'tx-original',
            accountId: 'card-1',
            type: 'DEBIT',
            status: 'POSTED',
            amount: '-80.00',
            currency: 'BRL',
            postedOn: '2026-09-01',
            description: 'Compra Original',
          })
        }
        if (url.includes('/transactions/tx-refund')) {
          return jsonResponse({
            id: 'tx-refund',
            accountId: 'card-1',
            type: 'REFUND',
            status: 'POSTED',
            amount: '80.00',
            currency: 'BRL',
            postedOn: '2026-10-01',
            description: 'Estorno',
            relatedTransactionId: 'tx-original',
          })
        }
        if (url.includes('/invoices/invoice-1')) {
          return jsonResponse({
            ...INVOICE,
            items: [
              {
                id: 'item-refund',
                invoiceId: 'invoice-1',
                transactionId: 'tx-refund',
                kind: 'REFUND',
                reportingEffect: 'NONE',
                source: 'IMPORTED',
                description: 'Estorno',
                amount: '80.00',
                occurredOn: '2026-10-01',
              },
            ],
            payments: [],
          })
        }
        if (url.includes('/transactions')) {
          return jsonResponse({
            items: [
              {
                id: 'tx-other',
                accountId: 'card-1',
                type: 'DEBIT',
                status: 'POSTED',
                amount: '-10.00',
                currency: 'BRL',
                postedOn: '2026-09-20',
                description: 'Outra compra',
              },
            ],
            hasMore: false,
          })
        }
        if (url.includes('/accounts')) return jsonResponse(ACCOUNTS)
        return jsonResponse({}, 404)
      }),
    )
    renderPage()

    expect(await screen.findByText(/Estorno · Reduz a fatura/)).toBeInTheDocument()
    expect(screen.getByText(/−R\$\s*80,00/)).toBeInTheDocument()
    expect(await screen.findByText(/Compra original: Compra Original/)).toBeInTheDocument()
  })

  it('preserva o que o item comprova quando a transação de origem não é encontrada ou falha', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/transactions/tx-refund')) return jsonResponse({}, 404)
        if (url.includes('/transactions/tx-chargeback')) return jsonResponse({}, 500)
        if (url.includes('/invoices/invoice-1')) {
          return jsonResponse({
            ...INVOICE,
            items: [
              {
                id: 'item-refund',
                invoiceId: 'invoice-1',
                transactionId: 'tx-refund',
                kind: 'REFUND',
                reportingEffect: 'NONE',
                source: 'IMPORTED',
                description: 'Estorno sem origem',
                amount: '80.00',
                occurredOn: '2026-10-01',
              },
              {
                id: 'item-chargeback',
                invoiceId: 'invoice-1',
                transactionId: 'tx-chargeback',
                kind: 'CREDIT',
                reportingEffect: 'NONE',
                source: 'IMPORTED',
                description: 'Chargeback sem leitura',
                amount: '20.00',
                occurredOn: '2026-10-02',
              },
            ],
            payments: [],
          })
        }
        if (url.includes('/transactions')) {
          return jsonResponse({ items: [], hasMore: false })
        }
        if (url.includes('/accounts')) return jsonResponse(ACCOUNTS)
        return jsonResponse({}, 404)
      }),
    )
    renderPage()

    expect(
      await screen.findByText(/Transação de origem: vínculo não disponível/),
    ).toBeInTheDocument()
    expect(
      await screen.findByText(/Transação de origem: não foi possível ler o vínculo/),
    ).toBeInTheDocument()
    expect(screen.getAllByText(/Reduz a fatura/)).toHaveLength(2)
    expect(screen.getByText(/Estorno · Reduz a fatura/)).toBeInTheDocument()
    expect(screen.getByText(/Crédito · Reduz a fatura/)).toBeInTheDocument()
  })

  it('distingue vínculo ausente de falha na leitura da compra original', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/transactions/tx-original')) return jsonResponse({}, 500)
        if (url.includes('/invoices/invoice-1')) {
          return jsonResponse({
            ...INVOICE,
            items: [
              {
                id: 'item-refund',
                invoiceId: 'invoice-1',
                transactionId: 'tx-refund',
                kind: 'REFUND',
                reportingEffect: 'NONE',
                source: 'IMPORTED',
                description: 'Estorno',
                amount: '80.00',
                occurredOn: '2026-10-01',
              },
              {
                id: 'item-chargeback',
                invoiceId: 'invoice-1',
                transactionId: 'tx-chargeback',
                kind: 'CREDIT',
                reportingEffect: 'NONE',
                source: 'IMPORTED',
                description: 'Chargeback',
                amount: '20.00',
                occurredOn: '2026-10-02',
              },
            ],
            payments: [],
          })
        }
        if (url.includes('/transactions')) {
          return jsonResponse({
            items: [
              {
                id: 'tx-refund',
                accountId: 'card-1',
                type: 'REFUND',
                status: 'POSTED',
                amount: '80.00',
                currency: 'BRL',
                postedOn: '2026-10-01',
                description: 'Estorno',
                relatedTransactionId: 'tx-original',
              },
              {
                id: 'tx-chargeback',
                accountId: 'card-1',
                type: 'CHARGEBACK',
                status: 'POSTED',
                amount: '20.00',
                currency: 'BRL',
                postedOn: '2026-10-02',
                description: 'Chargeback',
              },
            ],
            hasMore: false,
          })
        }
        if (url.includes('/accounts')) return jsonResponse(ACCOUNTS)
        return jsonResponse({}, 404)
      }),
    )
    renderPage()

    expect(
      await screen.findByText(/não foi possível ler o vínculo; consulte em Transações/),
    ).toBeInTheDocument()
    expect(screen.getByText(/vínculo não disponível/)).toBeInTheDocument()
    expect(screen.getByText(/Chargeback \(contestação\)/)).toBeInTheDocument()
  })

  it('distingue Bill ainda ausente de falha de sincronização e oferece nova tentativa', async () => {
    let connectionStatus = 'ACTION_REQUIRED'
    let bill: Record<string, unknown> | null = null
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/invoices/invoice-1')) {
          return jsonResponse({ ...INVOICE, providerBill: bill })
        }
        if (url.includes('/accounts')) {
          return jsonResponse({
            items: ACCOUNTS.items.map((account) =>
              account.id === 'card-1' ? { ...account, connectionStatus } : account,
            ),
          })
        }
        if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByText('Fatura do banco indisponível')).toBeInTheDocument()
    expect(screen.getByText(/Total, Pago e Restante continuam disponíveis/)).toBeVisible()

    connectionStatus = 'ACTIVE'
    bill = {
      closingDate: '2026-10-05',
      dueDate: '2026-11-15',
      total: '120.00',
      minimumPayment: '12.00',
      localPayments: '20.00',
      paymentsTotal: '20.00',
      financeCharges: '0.00',
      settled: false,
      totalDifference: '0.00',
      paymentsDifference: '0.00',
      reconciled: true,
      ignoredPayments: 0,
      syncedOn: '2026-10-27',
      payments: [],
    }
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(await screen.findByRole('heading', { name: 'Fatura do banco' })).toBeVisible()
  })

  it('preserva a fatura do banco anterior e o histórico quando a consulta oficial seguinte falha', async () => {
    let connectionStatus = 'ACTION_REQUIRED'
    const bill = {
      closingDate: '2026-09-05',
      dueDate: '2026-09-15',
      total: '320.00',
      minimumPayment: '32.00',
      localPayments: '300.00',
      paymentsTotal: '320.00',
      financeCharges: '0.00',
      settled: true,
      totalDifference: '-20.00',
      paymentsDifference: '-20.00',
      reconciled: false,
      ignoredPayments: 0,
      syncedOn: '2026-10-27',
      payments: [],
    }
    const paid = {
      ...INVOICE,
      status: 'PAID',
      total: '300.00',
      paymentsTotal: '300.00',
      outstanding: '0.00',
      providerBill: bill,
      items: [],
      payments: [
        {
          id: 'payment-1',
          invoiceId: 'invoice-1',
          paymentAccountId: 'acc-bank',
          amount: '300.00',
          paidOn: '2026-09-10',
          status: 'CONFIRMED',
          source: 'MANUAL',
        },
      ],
    }
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/invoices/invoice-1')) return jsonResponse(paid)
        if (url.includes('/accounts')) {
          return jsonResponse({
            items: ACCOUNTS.items.map((account) =>
              account.id === 'card-1' ? { ...account, connectionStatus } : account,
            ),
          })
        }
        if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Fatura paga' })).toBeVisible()
    expect(screen.getByText('Conexão indisponível para atualizar a fatura do banco')).toBeVisible()
    expect(screen.queryByText('Última consulta oficial falhou')).not.toBeInTheDocument()
    expect(screen.getByText(/fatura do banco importada em 27\/10\/2026/)).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Fatura do banco' })).toBeVisible()
    expect(screen.getAllByText(/R\$\s*320,00/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/R\$\s*300,00/).length).toBeGreaterThan(0)
    expect(screen.getByText('Restante')).toBeVisible()
    expect(screen.getByText(/Fatura paga é histórica/)).toBeVisible()

    connectionStatus = 'CREDENTIAL_FAILURE'
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(await screen.findByText('Última consulta oficial falhou')).toBeVisible()
    expect(
      screen.queryByText('Conexão indisponível para atualizar a fatura do banco'),
    ).not.toBeInTheDocument()
    expect(screen.getByText(/fatura do banco importada em 27\/10\/2026/)).toBeVisible()

    connectionStatus = 'ACTIVE'
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    await waitFor(() =>
      expect(screen.queryByText('Última consulta oficial falhou')).not.toBeInTheDocument(),
    )
    expect(
      screen.queryByText('Conexão indisponível para atualizar a fatura do banco'),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Fatura do banco' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Fatura paga' })).toBeVisible()
  })

  it('recebe a falha de leitura das Bills com conexão saudável e preserva a fatura do banco anterior', async () => {
    let cardBillImportStatus = 'PARTIAL'
    let cardBillImportError: string | null = 'BILL_READ_FAILED'
    const bill = {
      closingDate: '2026-09-05',
      dueDate: '2026-09-15',
      total: '320.00',
      minimumPayment: '32.00',
      localPayments: '300.00',
      paymentsTotal: '320.00',
      financeCharges: '0.00',
      settled: true,
      totalDifference: '-20.00',
      paymentsDifference: '-20.00',
      reconciled: false,
      ignoredPayments: 0,
      syncedOn: '2026-10-27',
      payments: [],
    }
    const paid = {
      ...INVOICE,
      status: 'PAID',
      total: '300.00',
      paymentsTotal: '300.00',
      outstanding: '0.00',
      providerBill: bill,
      items: [],
      payments: [],
    }
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/invoices/invoice-1')) return jsonResponse(paid)
        if (url.includes('/accounts')) {
          return jsonResponse({
            items: ACCOUNTS.items.map((account) =>
              account.id === 'card-1'
                ? {
                    ...account,
                    connectionStatus: 'SYNCED',
                    cardBillImportStatus,
                    cardBillImportError,
                  }
                : account,
            ),
          })
        }
        if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Fatura paga' })).toBeVisible()
    expect(screen.getByText('Última consulta oficial falhou')).toBeVisible()
    expect(screen.getByText(/fatura do banco importada em 27\/10\/2026/)).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Fatura do banco' })).toBeVisible()
    expect(screen.getAllByText(/R\$\s*320,00/).length).toBeGreaterThan(0)
    expect(screen.getByText('Restante')).toBeVisible()
    expect(screen.getByText(/Fatura paga é histórica/)).toBeVisible()

    cardBillImportStatus = 'IMPORTED'
    cardBillImportError = null
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    await waitFor(() =>
      expect(screen.queryByText('Última consulta oficial falhou')).not.toBeInTheDocument(),
    )
    expect(screen.getByRole('heading', { name: 'Fatura do banco' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Fatura paga' })).toBeVisible()
  })

  it('distingue a primeira leitura das Bills falha da Bill ausente com conexão saudável', async () => {
    let cardBillImportStatus = 'PARTIAL'
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/invoices/invoice-1')) return jsonResponse({ ...INVOICE })
        if (url.includes('/accounts')) {
          return jsonResponse({
            items: ACCOUNTS.items.map((account) =>
              account.id === 'card-1'
                ? {
                    ...account,
                    connectionStatus: 'SYNCED',
                    cardBillImportStatus,
                    cardBillImportError:
                      cardBillImportStatus === 'PARTIAL' ? 'BILL_READ_FAILED' : null,
                  }
                : account,
            ),
          })
        }
        if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByText('Última consulta oficial falhou')).toBeVisible()
    expect(screen.queryByText(/Fatura do banco ainda não informada/)).not.toBeInTheDocument()
    expect(screen.getByText(/Total, Pago e Restante continuam disponíveis/)).toBeVisible()

    cardBillImportStatus = 'IMPORTED'
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(await screen.findByText(/Fatura do banco ainda não informada/)).toBeVisible()
    expect(screen.queryByText('Última consulta oficial falhou')).not.toBeInTheDocument()
  })

  it('trata ausência legítima de Bill como ausência, não como falha', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/invoices/invoice-1')) return jsonResponse({ ...INVOICE })
        if (url.includes('/accounts')) return jsonResponse(ACCOUNTS)
        if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
        return jsonResponse({}, 404)
      }),
    )
    renderPage()
    expect(await screen.findByText(/Fatura do banco ainda não informada/)).toBeInTheDocument()
  })

  it('associa a decisão do par às duas linhas afetadas e preserva o terceiro registro', async () => {
    const manualOne = {
      id: 'p-manual-1',
      invoiceId: 'invoice-1',
      paymentAccountId: 'acc-bank',
      amount: '100.00',
      paidOn: '2026-10-20',
      status: 'CONFIRMED',
      source: 'MANUAL',
    }
    const manualTwo = { ...manualOne, id: 'p-manual-2', paymentAccountId: 'acc-bank-2' }
    const imported = {
      ...manualOne,
      id: 'p-imported',
      paymentAccountId: 'card-1',
      source: 'IMPORTED',
    }
    const pairs = [
      {
        manualPaymentId: 'p-manual-1',
        importedPaymentId: 'p-imported',
        amount: '100.00',
        paidOn: '2026-10-20',
        status: 'POSSIBLE',
      },
      {
        manualPaymentId: 'p-manual-2',
        importedPaymentId: 'p-imported',
        amount: '100.00',
        paidOn: '2026-10-20',
        status: 'POSSIBLE',
      },
    ]
    let current: Record<string, unknown> = {
      ...INVOICE,
      total: '400.00',
      paymentsTotal: '300.00',
      outstanding: '100.00',
      status: 'OPEN',
      items: [],
      payments: [manualOne, manualTwo, imported],
      paymentPairs: pairs,
    }
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init: RequestInit = {}) => {
        if (url.includes('/payment-pairs/decision') && init.method === 'POST') {
          current = {
            ...current,
            paymentPairs: [
              {
                ...pairs[0],
                id: 'decision-1',
                status: 'SAME_PAYMENT',
                decidedAt: '2026-10-21T12:00:00Z',
              },
            ],
          }
          return jsonResponse(current)
        }
        if (url.includes('/invoices/invoice-1')) return jsonResponse(current)
        if (url.includes('/accounts')) {
          return jsonResponse({
            items: [
              ...ACCOUNTS.items,
              {
                id: 'acc-bank-2',
                type: 'BANK',
                origin: 'MANUAL',
                alias: 'Conta Secundária',
                currency: 'BRL',
                currentBalance: '0.00',
                status: 'ACTIVE',
              },
            ],
          })
        }
        if (url.includes('/transactions')) return jsonResponse({ items: [], hasMore: false })
        return jsonResponse({}, 404)
      }),
    )
    const user = userEvent.setup()
    renderPage()

    const buttons = await screen.findAllByRole('button', { name: 'Confirmar mesmo pagamento' })
    expect(buttons).toHaveLength(2)
    expect(buttons[0]).toHaveAttribute(
      'aria-describedby',
      'payment-row-p-manual-1 payment-row-p-imported',
    )
    expect(buttons[1]).toHaveAttribute(
      'aria-describedby',
      'payment-row-p-manual-2 payment-row-p-imported',
    )
    expect(
      screen.getAllByText(/Manual · 20\/10\/2026 · R\$ 100,00 · Conta Casa/).length,
    ).toBeGreaterThan(0)

    await user.click(buttons[0]!)
    expect((await screen.findAllByText(/Mesma liquidação confirmada/)).length).toBeGreaterThan(0)
    expect(screen.getByText(/Conta debitada: Conta Secundária/)).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Confirmar mesmo pagamento' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByText('Possível duplicidade')).not.toBeInTheDocument()
  })
})
