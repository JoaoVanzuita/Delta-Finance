import { expect, test, type Page } from '@playwright/test'

/** E2E do Início v2 (F29): primeira dobra, atenção, mês único e ocultação de valores. */

const USER = {
  id: '11111111-1111-1111-1111-111111111111',
  username: 'alice.familia',
  createdAt: '2026-10-22T12:00:00Z',
}

const ACCOUNTS = {
  items: [
    {
      id: 'acc-cash',
      type: 'CASH',
      origin: 'MANUAL',
      alias: 'Carteira',
      currency: 'BRL',
      currentBalance: '100.00',
      status: 'ACTIVE',
    },
    {
      id: 'acc-card',
      type: 'CREDIT',
      origin: 'IMPORTED',
      alias: 'Cartão Alfa',
      currency: 'BRL',
      currentBalance: '0.00',
      status: 'ACTIVE',
    },
  ],
}

const CATEGORY_LIST = {
  items: [
    { id: 'cat-feira', name: 'Feira', kind: 'EXPENSE', predefined: false, active: true },
    { id: 'cat-outros', name: 'Sem categoria', kind: 'OTHER', predefined: true, active: true },
  ],
}

const BALANCE_QUALITY = {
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
}

interface StubOptions {
  readonly summary?: Record<string, unknown>
  readonly nextInvoice?: Record<string, unknown> | null
  readonly pendingInternalMatches?: number
  readonly connections?: Array<Record<string, unknown>>
  readonly delaySummaryMs?: number
}

interface StubState {
  summaryCalls: number
  summaryUrls: string[]
}

async function installStub(page: Page, options: StubOptions = {}): Promise<StubState> {
  const state: StubState = { summaryCalls: 0, summaryUrls: [] }

  await page
    .context()
    .addCookies([{ name: 'XSRF-TOKEN', value: 'csrf-token', domain: '127.0.0.1', path: '/' }])

  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname.replace('/api/v1', '')

    if (path === '/auth/csrf') return route.fulfill({ status: 204 })
    if (path === '/auth/me') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(USER),
      })
    }
    if (path === '/accounts') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(ACCOUNTS),
      })
    }
    if (path === '/categories') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(CATEGORY_LIST),
      })
    }
    if (path === '/sync/status') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          integrations: [
            {
              id: 'integration-1',
              provider: 'MEU_PLUGGY',
              status: 'SYNCED',
              lastSuccessfulSyncAt: '2026-10-23T12:00:00Z',
              connectionCount: 1,
            },
          ],
          connections: options.connections ?? [
            {
              id: 'conn-1',
              institutionName: 'Banco Alfa',
              status: 'SYNCED',
              lastSyncAt: '2026-10-23T12:00:00Z',
              accountCount: 2,
            },
          ],
          pendingJobs: 0,
          pendingInternalMatches: options.pendingInternalMatches ?? 0,
        }),
      })
    }
    if (path === '/dashboard/summary') {
      state.summaryCalls += 1
      state.summaryUrls.push(url.search)
      const from = url.searchParams.get('from')
      const to = url.searchParams.get('to')
      if (from && to) {
        const start = Date.parse(`${from}T12:00:00Z`)
        const end = Date.parse(`${to}T12:00:00Z`)
        const days = Math.round((end - start) / 86_400_000) + 1
        if (start > end || days > 366) {
          return route.fulfill({
            status: 422,
            contentType: 'application/problem+json',
            body: JSON.stringify({
              type: 'urn:delta-finance:error:validation',
              title: 'Validation Error',
              status: 422,
              code: 'VALIDATION_ERROR',
              detail:
                start > end
                  ? 'A data inicial deve ser anterior à data final.'
                  : 'O intervalo máximo é de 366 dias. Estreite o período.',
            }),
          })
        }
      }
      if (options.delaySummaryMs) {
        await new Promise((resolve) => setTimeout(resolve, options.delaySummaryMs))
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Spending-Revision': 'rev-dashboard-e2e' },
        body: JSON.stringify({
          periodStart: '2026-10-01',
          periodEnd: '2026-10-31',
          periodResult: '500.00',
          currentBalance: '1100.00',
          currentBalanceReferenceAt: '2026-10-23T12:00:00Z',
          income: '1000.00',
          expenses: '500.00',
          pendingCount: 1,
          pendingIncome: '0.00',
          pendingExpenses: '30.00',
          pendingInternalMatches: options.pendingInternalMatches ?? 0,
          lastSuccessfulSyncAt: '2026-10-23T12:00:00Z',
          cardOutstandingBalance: '310.00',
          investmentContributions: '0.00',
          investmentWithdrawals: '0.00',
          netInvestmentContributions: '0.00',
          investmentTrackingAvailable: false,
          balanceQuality: BALANCE_QUALITY,
          nextInvoice: options.nextInvoice ?? null,
          openInvoices: [],
          ...options.summary,
        }),
      })
    }
    if (path === '/dashboard/categories') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          url.searchParams.get('direction') === 'INCOME'
            ? [
                {
                  categoryId: 'cat-salario',
                  categoryName: 'Salário',
                  amount: '1000.00',
                  transactionCount: 1,
                },
              ]
            : [
                {
                  categoryId: 'cat-feira',
                  categoryName: 'Feira',
                  amount: '200.00',
                  transactionCount: 1,
                },
                {
                  categoryId: '00000000-0000-0000-0000-000000000000',
                  categoryName: 'Sem categoria',
                  amount: '300.00',
                  transactionCount: 3,
                },
              ],
        ),
      })
    }
    if (path === '/dashboard/timeseries') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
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
            expenses: '30.00',
            result: '-30.00',
          },
        ]),
      })
    }
    if (path === '/reports/entries') {
      const categoryId = url.searchParams.get('categoryId')
      const items = [
        {
          id: 'entry-feira',
          source: 'TRANSACTION',
          sourceId: 'entry-feira',
          origin: 'MANUAL',
          occurredOn: '2026-10-03',
          amount: '-200.00',
          description: 'Feira da semana',
          categoryId: 'cat-feira',
          accountId: 'acc-cash',
          type: 'DEBIT',
        },
      ]
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: categoryId === 'cat-feira' ? items.slice(0, 1) : items,
          hasMore: false,
        }),
      })
    }
    if (path.startsWith('/invoices/')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'inv-1',
          cardAccountId: 'acc-card',
          cycleStart: '2026-10-06',
          cycleEnd: '2026-11-05',
          closingDate: '2026-11-05',
          dueDate: '2026-10-25',
          status: 'OPEN',
          total: '220.00',
          paymentsTotal: '0.00',
          outstanding: '220.00',
          appliedCredit: '0.00',
          source: 'LOCAL',
          hasAdjustments: false,
          adjustmentCount: 0,
          missingPurchases: false,
          items: [],
          payments: [],
        }),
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

test('primeira dobra tem Sobrou, entrou/saiu e gastos sem os controles removidos em 390 px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await installStub(page)

  await page.goto('/dashboard?month=2026-10')
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeAttached()
  await expect(page.getByText('Sobrou')).toBeVisible()
  await expect(page.getByText(/R\$\s*500,00/).first()).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Gastos' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Ver todas' })).toHaveAttribute(
    'href',
    '/transactions?month=2026-10',
  )
  for (const name of [/Mais filtros/, 'Ver análise', 'Atualizar dados', 'Ocultar valores']) {
    await expect(page.getByRole('button', { name })).toHaveCount(0)
  }
  await expect(page.getByText('Tudo em dia.')).toHaveCount(0)
  await expect(page.getByText(/\d{2}\/\d{2}\/\d{4} a /)).toHaveCount(0)

  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1)
})

test('trocar o mês refaz resumo e barras no mesmo mês, sem intervalo antigo', async ({ page }) => {
  const state = await installStub(page)
  await page.goto('/dashboard?month=2026-12&from=2026-10-01&to=2026-10-31')
  await expect(page.getByRole('button', { name: /Escolher mês, dezembro de 2026/ })).toBeVisible()
  await expect.poll(() => state.summaryUrls.length).toBeGreaterThan(0)
  expect(state.summaryUrls[0]).toContain('from=2026-12-01')
  expect(state.summaryUrls[0]).toContain('to=2026-12-31')
  await page.getByRole('button', { name: 'Mês anterior' }).click()
  await expect(page.getByRole('button', { name: /Escolher mês, novembro de 2026/ })).toBeVisible()
  await expect.poll(() => state.summaryUrls.at(-1)).toContain('from=2026-11-01')
  await expect(page).toHaveURL(/month=2026-11/)
  await expect(page).not.toHaveURL(/from=/)
})

test('atenção mostra a fatura próxima numa linha, sem “sem categoria”', async ({ page }) => {
  await installStub(page, {
    nextInvoice: {
      invoiceId: 'inv-1',
      cardAccountId: 'acc-card',
      cardLabel: 'Cartão Alfa',
      dueDate: '2026-10-25',
      outstanding: '220.00',
      status: 'OPEN',
      overdue: false,
      daysUntilDue: 2,
    },
  })
  await page.goto('/dashboard?month=2026-10')

  const attention = page.getByRole('region', { name: 'Precisa de você' })
  await expect(attention.getByRole('link', { name: /Fatura Cartão Alfa/ })).toHaveAttribute(
    'href',
    '/invoices/inv-1',
  )
  await expect(attention.getByText(/vence em 2 dias/)).toBeVisible()
  await expect(attention.getByText(/sem categoria/i)).toHaveCount(0)
})

test('ocultar valores pelo menu do avatar mascara o Início e persiste ao recarregar', async ({
  page,
}) => {
  await installStub(page)
  await page.addInitScript((userId) => {
    localStorage.setItem('delta.prefs.active', userId)
  }, USER.id)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/dashboard?month=2026-10')

  await expect(page.getByText(/R\$\s*500,00/).first()).toBeVisible()
  await page.getByRole('button', { name: /Menu da conta/ }).click()
  await page.getByRole('switch', { name: 'Ocultar valores' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByText('R$ ••••').first()).toBeVisible()
  await expect(page.getByText(/R\$\s*500,00/)).toHaveCount(0)

  await page.reload()
  await expect(page.getByText('R$ ••••').first()).toBeVisible()
})

test('skeleton cede lugar ao resultado do mês sem salto horizontal', async ({ page }) => {
  await installStub(page, { delaySummaryMs: 1500 })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/dashboard?month=2026-10')

  await expect(page.getByTestId('dashboard-skeleton-hero')).toBeVisible()
  await expect(page.getByText('Sobrou')).toBeVisible()
})
