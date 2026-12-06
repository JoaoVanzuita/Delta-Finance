import { expect, test, type Page } from '@playwright/test'

/**
 * E2E do fluxo de faturas (stub de API).
 *
 * Prova configuração de ciclo, detalhe, item manual e pagamento parcial sem
 * duplicar compras.
 */

const USER = {
  id: '11111111-1111-1111-1111-111111111111',
  username: 'alice.familia',
  createdAt: '2026-10-22T12:00:00Z',
}

const CARD = {
  id: 'card-1',
  type: 'CREDIT',
  origin: 'IMPORTED',
  alias: 'Cartão Alfa',
  institutionName: 'Banco Alfa',
  currency: 'BRL',
  currentBalance: '0.00',
  status: 'ACTIVE',
}

const BANK = {
  id: 'acc-bank',
  type: 'BANK',
  origin: 'IMPORTED',
  alias: 'Conta Alfa',
  currency: 'BRL',
  currentBalance: '1000.00',
  status: 'ACTIVE',
}

interface State {
  invoice: Record<string, unknown>
  openInvoice: Record<string, unknown>
  paidInvoice: Record<string, unknown>
}

async function installStub(page: Page): Promise<State> {
  const state: State = {
    openInvoice: {
      id: 'invoice-open',
      cardAccountId: 'card-1',
      cycleStart: '2026-10-06',
      cycleEnd: '2026-11-05',
      closingDate: '2026-11-05',
      dueDate: '2026-11-15',
      status: 'OPEN',
      total: '0.00',
      paymentsTotal: '0.00',
      outstanding: '0.00',
      appliedCredit: '0.00',
      source: 'LOCAL',
      hasAdjustments: false,
      adjustmentCount: 0,
      items: [],
      payments: [],
    },
    invoice: {
      id: 'invoice-1',
      cardAccountId: 'card-1',
      cycleStart: '2026-09-06',
      cycleEnd: '2026-10-05',
      closingDate: '2026-10-05',
      dueDate: '2026-11-15',
      status: 'CLOSED',
      total: '100.00',
      paymentsTotal: '0.00',
      outstanding: '100.00',
      appliedCredit: '0.00',
      source: 'LOCAL',
      hasAdjustments: false,
      adjustmentCount: 0,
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
          occurredOn: '2026-10-03',
        },
      ],
      payments: [],
    },
    paidInvoice: {
      id: 'invoice-paid',
      cardAccountId: 'card-1',
      cycleStart: '2026-08-06',
      cycleEnd: '2026-09-05',
      closingDate: '2026-09-05',
      dueDate: '2026-09-15',
      status: 'PAID',
      total: '300.00',
      paymentsTotal: '300.00',
      outstanding: '0.00',
      appliedCredit: '0.00',
      source: 'LOCAL',
      hasAdjustments: false,
      adjustmentCount: 0,
      items: [],
      payments: [],
      providerBill: {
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
      },
    },
  }

  await page
    .context()
    .addCookies([{ name: 'XSRF-TOKEN', value: 'csrf-token', domain: '127.0.0.1', path: '/' }])

  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname.replace('/api/v1', '')
    const method = request.method()

    if (path === '/auth/csrf') return route.fulfill({ status: 204 })
    if (path === '/auth/me') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(USER),
      })
    }
    if (path === '/cards/overview') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          totalOutstanding: '100.00',
          totalLimit: '5000.00',
          totalUsed: '0.00',
          nextDueDate: '2026-11-15',
          items: [
            {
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
              availableCreditLimit: '4650.00',
              brand: 'VISA',
              level: 'PLATINUM',
              last4: '1234',
              usedAmount: '0.00',
              usedAmountEstimated: false,
              creditLimitSource: 'PROVIDER',
              cycleSource: 'PROVIDER',
              outstanding: '100.00',
              invoicedOutstanding: '100.00',
              providerDifference: '0.00',
              utilization: '0.00',
              unallocatedCount: 0,
              unallocatedPurchaseCount: 0,
              unallocatedCreditCount: 0,
              currentInvoice: state.openInvoice,
              latestInvoice: state.invoice,
              nextDueInvoice: state.openInvoice,
            },
          ],
        }),
      })
    }
    if (path.startsWith('/cards/card-1/invoices/by-month/')) {
      const month = path.split('/')[5] ?? ''
      const all = [state.openInvoice, state.invoice, state.paidInvoice]
      const same = all
        .filter((invoice) => String(invoice.dueDate ?? '').slice(0, 7) === month)
        .sort(
          (left, right) =>
            String(left.dueDate).localeCompare(String(right.dueDate)) ||
            String(left.cycleStart).localeCompare(String(right.cycleStart)) ||
            String(left.id).localeCompare(String(right.id)),
        )
      if (same.length === 0) {
        const history = all.filter((invoice) => invoice.dueDate)
        const nearest = [...history].sort((left, right) =>
          String(left.dueDate).localeCompare(String(right.dueDate)),
        )[0]
        return route.fulfill({
          status: 404,
          contentType: 'application/problem+json',
          body: JSON.stringify({
            type: 'urn:delta-finance:error:invoice_month_not_found',
            title: 'Not Found',
            status: 404,
            code: 'INVOICE_MONTH_NOT_FOUND',
            detail: 'Sem fatura neste mês.',
            ...(nearest
              ? {
                  nearestInvoice: {
                    id: nearest.id,
                    dueDate: nearest.dueDate,
                    cycleStart: nearest.cycleStart,
                  },
                }
              : {}),
          }),
        })
      }
      const invoiceId = url.searchParams.get('invoiceId')
      const selected = invoiceId ? same.find((item) => item.id === invoiceId) : same[0]
      if (!selected) {
        return route.fulfill({
          status: 404,
          contentType: 'application/problem+json',
          body: JSON.stringify({ code: 'NOT_FOUND', detail: 'Não encontrado.' }),
        })
      }
      const items = (selected.items as Array<{ kind: string; amount: string }>) ?? []
      const purchasesTotal = items
        .filter((item) => item.kind === 'PURCHASE' || item.kind === 'INSTALLMENT')
        .reduce((total, item) => total + Number(item.amount), 0)
        .toFixed(2)
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...selected,
          items,
          payments: selected.payments ?? [],
          paymentPairs: selected.paymentPairs ?? [],
          sameMonthInvoices: same.map((invoice) => ({
            id: invoice.id,
            dueDate: invoice.dueDate,
            cycleStart: invoice.cycleStart,
          })),
          purchasesTotal: selected.officialOnly ? null : purchasesTotal,
        }),
      })
    }
    if (path === '/accounts') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [
            {
              ...CARD,
              cardProfile: {
                accountId: 'card-1',
                closingDay: 5,
                dueDay: 15,
                creditLimit: '5000.00',
                creditBalance: '0.00',
              },
            },
            BANK,
          ],
        }),
      })
    }
    if (path.startsWith('/accounts/') && method === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...CARD,
          cardProfile: {
            accountId: 'card-1',
            closingDay: 5,
            dueDay: 15,
            creditLimit: '5000.00',
            creditBalance: '0.00',
          },
        }),
      })
    }
    if (path === '/cards/card-1/profile' && method === 'PUT') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          accountId: 'card-1',
          closingDay: 5,
          dueDay: 15,
          creditLimit: '5000.00',
          creditBalance: '0.00',
        }),
      })
    }
    if (path === '/cards/card-1/invoices') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [state.openInvoice, state.invoice], hasMore: false }),
      })
    }
    if (path === '/invoices/invoice-open' && method === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(state.openInvoice),
      })
    }
    if (path === '/invoices/invoice-1' && method === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(state.invoice),
      })
    }
    if (path === '/invoices/invoice-paid' && method === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(state.paidInvoice),
      })
    }
    if (path === '/invoices/invoice-1/payment-pairs/decision' && method === 'POST') {
      const body = JSON.parse(request.postData() ?? '{}') as {
        decision?: string
        manualPaymentId?: string
        importedPaymentId?: string
      }
      const same = body.decision === 'SAME_PAYMENT'
      state.invoice = {
        ...state.invoice,
        paymentsTotal: same ? '100.00' : '200.00',
        outstanding: same ? '200.00' : '100.00',
        paymentPairs: [
          {
            id: 'decision-1',
            manualPaymentId: body.manualPaymentId ?? 'p-manual',
            importedPaymentId: body.importedPaymentId ?? 'p-imported',
            amount: '100.00',
            paidOn: '2026-10-20',
            status: body.decision,
            decidedAt: '2026-10-21T12:00:00Z',
          },
        ],
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(state.invoice),
      })
    }
    if (path === '/invoices/invoice-paid/reconcile-provider' && method === 'POST') {
      state.paidInvoice = {
        ...state.paidInvoice,
        total: '320.00',
        appliedCredit: '20.00',
        providerBill: {
          ...(state.paidInvoice.providerBill as Record<string, unknown>),
          totalDifference: '0.00',
          paymentsDifference: '0.00',
          reconciled: true,
        },
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(state.paidInvoice),
      })
    }
    if (path === '/transactions' && method === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [
            {
              id: 'tx-pendente',
              accountId: 'card-1',
              source: 'IMPORTED',
              type: 'DEBIT',
              status: 'PENDING',
              postedOn: '2026-10-20',
              amount: '-50.00',
              currency: 'BRL',
              description: 'Compra pendente',
              invoiceId: null,
            },
          ],
          hasMore: false,
        }),
      })
    }
    if (path === '/invoices/invoice-1/items' && method === 'POST') {
      const item = {
        id: 'item-2',
        invoiceId: 'invoice-1',
        kind: 'INTEREST',
        reportingEffect: 'EXPENSE_INCREASE',
        source: 'MANUAL',
        description: 'Juros',
        amount: '20.00',
        occurredOn: '2026-10-04',
      }
      state.invoice = {
        ...state.invoice,
        total: '120.00',
        outstanding: '120.00',
        hasAdjustments: true,
        adjustmentCount: 1,
        items: [...(state.invoice.items as unknown[]), item],
      }
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(item),
      })
    }
    if (path === '/invoices/invoice-1/payments' && method === 'POST') {
      const body = JSON.parse(request.postData() ?? '{}') as {
        amount?: string
        paymentAccountId?: string
        paidOn?: string
      }
      const amount = Number(body.amount ?? '0')
      const paymentsTotal = (Number(state.invoice.paymentsTotal) + amount).toFixed(2)
      const outstanding = Math.max(0, Number(state.invoice.outstanding) - amount).toFixed(2)
      const payment = {
        id: `payment-${((state.invoice.payments as unknown[]) ?? []).length + 1}`,
        invoiceId: 'invoice-1',
        paymentAccountId: body.paymentAccountId ?? 'acc-bank',
        amount: body.amount ?? '0.00',
        paidOn: body.paidOn ?? '2026-10-23',
        status: 'CONFIRMED',
        source: 'MANUAL',
      }
      state.invoice = {
        ...state.invoice,
        status: outstanding === '0.00' ? 'PAID' : 'PARTIALLY_PAID',
        paymentsTotal,
        outstanding,
        payments: [...((state.invoice.payments as unknown[]) ?? []), payment],
      }
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(payment),
      })
    }
    return route.fulfill({
      status: 404,
      contentType: 'application/problem+json',
      body: JSON.stringify({ code: 'NOT_FOUND', detail: 'Não encontrado.' }),
    })
  })

  return state
}

test('mostra compras pendentes na fatura aberta', async ({ page }) => {
  await installStub(page)

  await page.goto('/invoices/invoice-open')
  await expect(page.getByRole('heading', { name: /Fatura/ })).toBeVisible()
  await expect(page.getByText('Compras pendentes neste ciclo')).toBeVisible()
  await expect(page.getByText('Compra pendente')).toBeVisible()
})

test('configura ciclo, adiciona item manual e registra pagamento', async ({ page }) => {
  await installStub(page)

  await page.goto('/cards/card-1?month=2026-11&invoiceId=invoice-open')
  await expect(page.getByRole('heading', { level: 1, name: 'Cartão Alfa' })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Fatura/ })).toBeVisible()
  await expect(page.getByText('Compra pendente')).toBeVisible()

  await page.getByRole('button', { name: 'Ajustes do cartão' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Salvar ciclo' }).click()
  await expect(page.getByText('Ciclo do cartão atualizado.')).toBeVisible()
  await page.getByRole('button', { name: 'Fechar' }).click()

  // Seleciona o ciclo anterior pela referência de vencimento/ciclo.
  await page.getByRole('button', { name: /Vence 15\/11\/2026 · ciclo de 06\/09\/2026/ }).click()
  await expect(page.getByText('Compra importada')).toBeVisible()

  await page.getByRole('button', { name: 'Adicionar item' }).click()
  await page.getByLabel('Descrição').fill('Juros')
  await page.getByLabel('Valor (R$)').fill('20,00')
  await page.getByRole('button', { name: 'Salvar item' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Juros' }).first()).toBeVisible()

  await page.getByRole('button', { name: 'Registrar pagamento' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Conta de pagamento').selectOption('acc-bank')
  await dialog.getByLabel('Valor (R$)').fill('30,00')
  await dialog.getByRole('button', { name: 'Registrar pagamento' }).click()
  await expect(page.getByText('Parcialmente paga')).toBeVisible()
})

test('confirma a mesma liquidação de um par manual/importado e persiste após recarga', async ({
  page,
}) => {
  const state = await installStub(page)
  state.invoice = {
    ...state.invoice,
    total: '300.00',
    paymentsTotal: '200.00',
    outstanding: '100.00',
    payments: [
      {
        id: 'p-manual',
        invoiceId: 'invoice-1',
        paymentAccountId: 'acc-bank',
        amount: '100.00',
        paidOn: '2026-10-20',
        status: 'CONFIRMED',
        source: 'MANUAL',
      },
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
    paymentPairs: [
      {
        manualPaymentId: 'p-manual',
        importedPaymentId: 'p-imported',
        amount: '100.00',
        paidOn: '2026-10-20',
        status: 'POSSIBLE',
      },
    ],
  }

  await page.goto('/invoices/invoice-1')
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('heading', { name: 'Possível duplicidade' })).toBeVisible()
  await expect(page.getByText('R$ 200,00').first()).toBeVisible()

  const same = page.getByRole('button', { name: 'Confirmar mesmo pagamento' })
  await same.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText(/Mesma liquidação confirmada/).first()).toBeVisible()
  await expect(page.getByText('R$ 100,00').first()).toBeVisible()
  await expect(page.getByText('Possível duplicidade')).toHaveCount(0)

  await page.reload()
  await page.waitForLoadState('networkidle')
  await expect(page.getByText(/Mesma liquidação confirmada/).first()).toBeVisible()
})

test('mantém dois pagamentos separados quando o titular recusa a duplicidade', async ({ page }) => {
  const state = await installStub(page)
  state.invoice = {
    ...state.invoice,
    total: '300.00',
    paymentsTotal: '200.00',
    outstanding: '100.00',
    payments: [
      {
        id: 'p-manual',
        invoiceId: 'invoice-1',
        paymentAccountId: 'acc-bank',
        amount: '100.00',
        paidOn: '2026-10-20',
        status: 'CONFIRMED',
        source: 'MANUAL',
      },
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
    paymentPairs: [
      {
        manualPaymentId: 'p-manual',
        importedPaymentId: 'p-imported',
        amount: '100.00',
        paidOn: '2026-10-20',
        status: 'POSSIBLE',
      },
    ],
  }

  await page.goto('/invoices/invoice-1')
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Manter separados' }).click()
  await expect(page.getByText(/Pagamentos mantidos separados/)).toBeVisible()
  await expect(page.getByText('R$ 200,00').first()).toBeVisible()
  await expect(page.getByText('R$ 100,00').last()).toBeVisible()
})

test('pagamento parcial iniciado pelo resumo de faturas atualiza os dois resumos', async ({
  page,
}) => {
  const state = await installStub(page)
  await page.goto('/cards/card-1?month=2026-11&invoiceId=invoice-1')
  await page.waitForLoadState('networkidle')

  await page.getByRole('button', { name: 'Registrar pagamento' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText(/06\/09\/2026 a 05\/10\/2026/)).toBeVisible()
  await dialog.getByLabel('Conta de pagamento').selectOption('acc-bank')
  await dialog.getByLabel('Valor (R$)').fill('40,00')
  await dialog.getByRole('button', { name: 'Registrar pagamento' }).dblclick()

  await expect(dialog).toBeHidden()
  await expect(page.getByText(/Pagamento registrado\. Restante: R\$\s*60,00/)).toBeVisible()
  expect(state.invoice.paymentsTotal).toBe('40.00')
  expect(state.invoice.outstanding).toBe('60.00')

  await page.goto('/cards/card-1?month=2026-11&invoiceId=invoice-1')
  await page.waitForLoadState('networkidle')
  await expect(page.getByText('R$ 40,00').first()).toBeVisible()
  await expect(page.getByText('R$ 60,00').first()).toBeVisible()
})

test('pagamento integral pelo resumo de faturas encerra o compromisso', async ({ page }) => {
  const state = await installStub(page)
  await page.goto('/cards/card-1?month=2026-11&invoiceId=invoice-1')
  await page.waitForLoadState('networkidle')

  await page.getByRole('button', { name: 'Registrar pagamento' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Conta de pagamento').selectOption('acc-bank')
  await dialog.getByRole('button', { name: 'Registrar pagamento' }).click()

  await expect(dialog).toBeHidden()
  await expect(page.getByText(/Pagamento registrado\. Restante: R\$\s*0,00/)).toBeVisible()
  expect(state.invoice.outstanding).toBe('0.00')
  expect(state.invoice.status).toBe('PAID')
  await expect(page.getByRole('button', { name: 'Registrar pagamento' })).toHaveCount(0)
})

test('pagamento parcial pela fatura mantém um registro e os mesmos valores no resumo', async ({
  page,
}) => {
  const state = await installStub(page)
  await page.goto('/invoices/invoice-1')
  await page.waitForLoadState('networkidle')

  await page.getByRole('button', { name: 'Registrar pagamento' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Conta de pagamento').selectOption('acc-bank')
  await dialog.getByLabel('Valor (R$)').fill('40,00')
  await dialog.getByRole('button', { name: 'Registrar pagamento' }).dblclick()

  await expect(dialog).toBeHidden()
  await expect(page.getByText(/Pagamento registrado\. Restante: R\$\s*60,00/)).toBeVisible()
  expect((state.invoice.payments as unknown[]).length).toBe(1)
  expect(state.invoice.paymentsTotal).toBe('40.00')
  expect(state.invoice.outstanding).toBe('60.00')
  await expect(page.getByText('Pago', { exact: true })).toBeVisible()
  await expect(page.getByText('Restante', { exact: true })).toBeVisible()

  await page.goto('/cards/card-1?month=2026-11&invoiceId=invoice-1')
  await page.waitForLoadState('networkidle')
  await expect(page.getByText(/Pagamento registrado|Restante/).first()).toBeVisible()
  await expect(page.getByText('R$ 40,00').first()).toBeVisible()
  await expect(page.getByText('R$ 60,00').first()).toBeVisible()
})

test('recupera a mesma intenção após o servidor gravar e perder a resposta', async ({ page }) => {
  const state = await installStub(page)
  const keys: string[] = []
  const payments: Array<Record<string, unknown>> = []
  let paid = 0
  let recorded = false

  await page.route('**/api/v1/invoices/invoice-1/payments', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    const key = route.request().headers()['idempotency-key'] ?? ''
    keys.push(key)
    const body = JSON.parse(route.request().postData() ?? '{}') as {
      amount?: string
      paymentAccountId?: string
      paidOn?: string
    }

    if (!recorded) {
      // O servidor simulado grava a baixa e só então perde a resposta.
      recorded = true
      paid += Number(body.amount ?? '0')
      const payment = {
        id: 'payment-1',
        invoiceId: 'invoice-1',
        paymentAccountId: body.paymentAccountId ?? 'acc-bank',
        amount: body.amount ?? '0',
        paidOn: body.paidOn ?? '2026-10-20',
        status: 'CONFIRMED',
        source: 'MANUAL',
      }
      payments.push(payment)
      state.invoice = {
        ...state.invoice,
        status: 'PARTIALLY_PAID',
        paymentsTotal: paid.toFixed(2),
        outstanding: (100 - paid).toFixed(2),
        payments: [...payments],
      }
      return route.abort('failed')
    }

    const replay = keys.length > 1 && key === keys[0]
    if (!replay) {
      paid += Number(body.amount ?? '0')
      payments.push({
        id: `payment-${payments.length + 1}`,
        invoiceId: 'invoice-1',
        paymentAccountId: body.paymentAccountId ?? 'acc-bank',
        amount: body.amount ?? '0',
        paidOn: body.paidOn ?? '2026-10-20',
        status: 'CONFIRMED',
        source: 'MANUAL',
      })
      state.invoice = {
        ...state.invoice,
        status: 'PARTIALLY_PAID',
        paymentsTotal: paid.toFixed(2),
        outstanding: (100 - paid).toFixed(2),
        payments: [...payments],
      }
    }
    return route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify(payments[replay ? 0 : payments.length - 1]),
    })
  })

  await page.goto('/invoices/invoice-1')
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Registrar pagamento' }).click()
  let dialog = page.getByRole('dialog')
  await dialog.getByLabel('Conta de pagamento').selectOption('acc-bank')
  await dialog.getByLabel('Valor (R$)').fill('30,00')
  await dialog.getByRole('button', { name: 'Registrar pagamento' }).click()

  await expect(dialog.getByText(/Não foi possível confirmar o resultado/)).toBeVisible()
  await expect(dialog.getByLabel('Valor (R$)')).toBeDisabled()
  await expect(dialog.getByRole('button', { name: 'Confirmar novamente' })).toBeVisible()

  await dialog.getByRole('button', { name: 'Confirmar novamente' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText(/Pagamento registrado\. Restante: R\$\s*70,00/)).toBeVisible()
  expect(keys).toHaveLength(2)
  expect(keys[0]).toBeTruthy()
  expect(keys[1]).toBe(keys[0])
  expect(payments).toHaveLength(1)

  // Uma segunda confirmação deliberada recebe chave própria e cria outra baixa.
  await page.getByRole('button', { name: 'Registrar pagamento' }).click()
  dialog = page.getByRole('dialog')
  await dialog.getByLabel('Conta de pagamento').selectOption('acc-bank')
  await dialog.getByLabel('Valor (R$)').fill('10,00')
  await dialog.getByRole('button', { name: 'Registrar pagamento' }).click()

  await expect(dialog).toBeHidden()
  await expect(page.getByText(/Pagamento registrado\. Restante: R\$\s*60,00/)).toBeVisible()
  expect(keys).toHaveLength(3)
  expect(keys[2]).not.toBe(keys[0])
  expect(payments).toHaveLength(2)
})

test('concilia Bill divergente de fatura paga com motivo e preserva a quitação', async ({
  page,
}) => {
  const state = await installStub(page)
  await page.goto('/invoices/invoice-paid')
  await page.waitForLoadState('networkidle')

  await expect(page.getByText('Total da instituição R$ 20,00 maior.')).toBeVisible()
  await expect(page.getByText('R$ 320,00').first()).toBeVisible()

  const reconcile = page.getByRole('button', { name: 'Conciliar fatura' })
  await reconcile.focus()
  await page.keyboard.press('Enter')
  let dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.getByText('Divergente')).toBeVisible()

  await page.getByRole('button', { name: 'Conciliar fatura' }).click()
  dialog = page.getByRole('dialog')
  await dialog.getByLabel('Motivo do ajuste').fill('Total oficial maior que o local')
  await page.keyboard.press('Tab')
  await dialog.getByRole('button', { name: 'Registrar ajuste' }).click()

  await expect(page.getByText('Conciliada')).toBeVisible()
  await expect(page.getByText('Paga', { exact: true }).first()).toBeVisible()
  expect((state.paidInvoice.providerBill as Record<string, unknown>).reconciled).toBe(true)

  await page.reload()
  await page.waitForLoadState('networkidle')
  await expect(page.getByText('Conciliada')).toBeVisible()
  await expect(page.getByText('Paga', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('R$ 320,00').first()).toBeVisible()
})

async function installPairState(
  state: State,
): Promise<{ manualOne: Record<string, unknown>; manualTwo: Record<string, unknown> }> {
  const manualOne = {
    id: 'p-manual-1',
    invoiceId: 'invoice-1',
    paymentAccountId: 'acc-bank',
    amount: '100.00',
    paidOn: '2026-10-20',
    status: 'CONFIRMED',
    source: 'MANUAL',
  }
  const manualTwo = { ...manualOne, id: 'p-manual-2' }
  const imported = {
    ...manualOne,
    id: 'p-imported',
    paymentAccountId: 'card-1',
    source: 'IMPORTED',
  }
  state.invoice = {
    ...state.invoice,
    total: '400.00',
    paymentsTotal: '300.00',
    outstanding: '100.00',
    status: 'OPEN',
    items: [],
    payments: [manualOne, manualTwo, imported],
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
  }
  return { manualOne, manualTwo }
}

test('associa a decisão ao par escolhido e preserva o terceiro registro', async ({ page }) => {
  const state = await installStub(page)
  await installPairState(state)
  await page.goto('/invoices/invoice-1')
  await page.waitForLoadState('networkidle')

  const decisions = page.getByRole('button', { name: /Confirmar mesmo pagamento/ })
  await expect(decisions).toHaveCount(2)
  await expect(page.locator('#payment-row-p-manual-2')).toContainText('registro 2 de 2')
  const secondPair = page.getByRole('button', {
    name: /Confirmar mesmo pagamento.*registro 2 de 2/,
  })
  await expect(secondPair).toHaveAttribute(
    'aria-describedby',
    'payment-row-p-manual-2 payment-row-p-imported',
  )
  await secondPair.click()

  await expect(page.getByText(/Mesma liquidação confirmada/).first()).toBeVisible()
  await expect(page.getByText('20/10/2026 · Confirmado · Manual')).toHaveCount(2)
  await expect(page.getByRole('button', { name: /Confirmar mesmo pagamento/ })).toHaveCount(0)

  await page.reload()
  await page.waitForLoadState('networkidle')
  await expect(page.getByText(/Mesma liquidação confirmada/).first()).toBeVisible()
  await expect(page.getByText('20/10/2026 · Confirmado · Manual')).toHaveCount(2)
  await expect(
    page.getByText(/Pagamentos mantidos separados|Mesma liquidação confirmada/).last(),
  ).toBeVisible()
  await expect(page.getByText(/registro 2 de 2/).last()).toBeVisible()
})

test('mantém separados os dois registros escolhidos e preserva o terceiro', async ({ page }) => {
  const state = await installStub(page)
  await installPairState(state)
  await page.goto('/invoices/invoice-1')
  await page.waitForLoadState('networkidle')

  const secondPair = page.getByRole('button', {
    name: /Manter separados.*registro 2 de 2/,
  })
  await secondPair.click()
  await expect(page.getByText(/Pagamentos mantidos separados/).first()).toBeVisible()
  await expect(page.getByText('20/10/2026 · Confirmado · Manual')).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Manter separados' })).toHaveCount(0)

  await page.reload()
  await page.waitForLoadState('networkidle')
  await expect(page.getByText(/Pagamentos mantidos separados/).first()).toBeVisible()
  await expect(page.getByText('20/10/2026 · Confirmado · Manual')).toHaveCount(2)
})

test('distingue Bill ausente de falha de sincronização e recupera a evidência', async ({
  page,
}) => {
  const state = await installStub(page)
  const knownBill = state.paidInvoice.providerBill
  state.paidInvoice = { ...state.paidInvoice, providerBill: undefined }
  let connectionStatus = 'ACTION_REQUIRED'
  await page.route('**/api/v1/accounts', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [
          {
            ...CARD,
            connectionStatus,
            cardProfile: {
              accountId: 'card-1',
              closingDay: 5,
              dueDay: 15,
              creditLimit: '5000.00',
              creditBalance: '0.00',
            },
          },
          BANK,
        ],
      }),
    }),
  )

  await page.goto('/invoices/invoice-paid')
  await page.waitForLoadState('networkidle')
  await expect(page.getByText('Fatura do banco indisponível')).toBeVisible()
  await expect(page.getByText('Total', { exact: true }).first()).toBeVisible()
  await expect(page.getByText(/Restante/).first()).toBeVisible()

  connectionStatus = 'ACTIVE'
  state.paidInvoice = { ...state.paidInvoice, providerBill: knownBill }
  await page.getByRole('button', { name: 'Tentar novamente' }).click()
  await expect(page.getByRole('heading', { name: 'Fatura do banco' })).toBeVisible()
  await expect(page.getByText('Divergente')).toBeVisible()
  await expect(page.getByText('Total da instituição R$ 20,00 maior.')).toBeVisible()
})

test('preserva a fatura do banco anterior quando a consulta oficial seguinte falha', async ({
  page,
}) => {
  await installStub(page)
  let connectionStatus = 'SYNCED'
  let cardBillImportStatus = 'PARTIAL'
  await page.route('**/api/v1/accounts', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [
          {
            ...CARD,
            connectionStatus,
            cardBillImportStatus,
            cardBillImportError: cardBillImportStatus === 'PARTIAL' ? 'BILL_READ_FAILED' : null,
            cardProfile: {
              accountId: 'card-1',
              closingDay: 5,
              dueDay: 15,
              creditLimit: '5000.00',
              creditBalance: '0.00',
            },
          },
          BANK,
        ],
      }),
    }),
  )

  await page.goto('/invoices/invoice-paid')
  await page.waitForLoadState('networkidle')
  await expect(page.getByText('Última consulta oficial falhou')).toBeVisible()
  await expect(page.getByText(/fatura do banco importada em/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Fatura do banco' })).toBeVisible()
  await expect(page.getByText('Paga', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Total da instituição R$ 20,00 maior.')).toBeVisible()
  await expect(page.getByText(/Restante/).first()).toBeVisible()

  connectionStatus = 'SYNCED'
  cardBillImportStatus = 'IMPORTED'
  await page.getByRole('button', { name: 'Tentar novamente' }).click()
  await expect(page.getByText('Última consulta oficial falhou')).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Fatura do banco' })).toBeVisible()
  await expect(page.getByText('Paga', { exact: true }).first()).toBeVisible()
})

test('distingue a primeira leitura oficial falha da Bill ausente com conexão saudável', async ({
  page,
}) => {
  const state = await installStub(page)
  state.paidInvoice = { ...state.paidInvoice, providerBill: undefined }
  let cardBillImportStatus = 'PARTIAL'
  await page.route('**/api/v1/accounts', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [
          {
            ...CARD,
            connectionStatus: 'SYNCED',
            cardBillImportStatus,
            cardBillImportError: cardBillImportStatus === 'PARTIAL' ? 'BILL_READ_FAILED' : null,
            cardProfile: {
              accountId: 'card-1',
              closingDay: 5,
              dueDay: 15,
              creditLimit: '5000.00',
              creditBalance: '0.00',
            },
          },
          BANK,
        ],
      }),
    }),
  )

  await page.goto('/invoices/invoice-paid')
  await page.waitForLoadState('networkidle')
  await expect(page.getByText('Última consulta oficial falhou')).toBeVisible()
  await expect(page.getByText(/Fatura do banco ainda não informada/)).toHaveCount(0)
  await expect(page.getByText('Paga', { exact: true }).first()).toBeVisible()
  await expect(page.getByText(/Restante/).first()).toBeVisible()

  cardBillImportStatus = 'IMPORTED'
  await page.getByRole('button', { name: 'Tentar novamente' }).click()
  await expect(page.getByText('Última consulta oficial falhou')).toBeHidden()
  await expect(page.getByText(/Fatura do banco ainda não informada/)).toBeVisible()
})

test('trata Bill ausente com conexão saudável como ausência legítima', async ({ page }) => {
  const state = await installStub(page)
  state.paidInvoice = { ...state.paidInvoice, providerBill: undefined }
  await page.route('**/api/v1/accounts', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [
          {
            ...CARD,
            connectionStatus: 'ACTIVE',
            cardProfile: {
              accountId: 'card-1',
              closingDay: 5,
              dueDay: 15,
              creditLimit: '5000.00',
              creditBalance: '0.00',
            },
          },
          BANK,
        ],
      }),
    }),
  )

  await page.goto('/invoices/invoice-paid')
  await page.waitForLoadState('networkidle')
  await expect(page.getByText(/Fatura do banco ainda não informada/)).toBeVisible()
  await expect(page.getByText('Fatura do banco indisponível')).toHaveCount(0)
})

test('favorito antigo de fatura preserva mês, item e retorno ao orçamento', async ({ page }) => {
  await installStub(page)
  await page.goto('/invoices/invoice-1?itemId=item-1&returnTo=/budgets%3Fmonth%3D2026-10')

  await expect(page).toHaveURL(
    /\/cards\/card-1\?month=2026-11&invoiceId=invoice-1&itemId=item-1&returnTo=%2Fbudgets%3Fmonth%3D2026-10/,
  )
  await expect(page.getByRole('heading', { level: 1, name: 'Cartão Alfa' })).toBeVisible()
  const highlighted = page.locator('#invoice-item-item-1')
  await expect(highlighted).toHaveAttribute('aria-current', 'true')
  await expect(highlighted).toBeFocused()
  await expect(page.getByRole('link', { name: 'Voltar à composição' })).toHaveAttribute(
    'href',
    '/budgets?month=2026-10',
  )
})

test('fechar a engrenagem devolve o foco ao acionador', async ({ page }) => {
  await installStub(page)
  await page.goto('/cards/card-1?month=2026-11&invoiceId=invoice-open')

  const gear = page.getByRole('button', { name: 'Ajustes do cartão' })
  await gear.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: 'Fechar' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(gear).toBeFocused()
})
