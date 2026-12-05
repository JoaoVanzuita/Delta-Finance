import { expect, test, type Page } from '@playwright/test'

/**
 * E2E do dashboard (F03).
 *
 * Prova a primeira dobra com saldo-âncora, um único gráfico, atenção acionável,
 * filtros na URL, drill-down sem refetch do resumo e ocultação de valores.
 */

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
                  : 'O intervalo máximo é de 366 dias.',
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

test('primeira dobra tem saldo-âncora, até quatro blocos e um único gráfico em 390 px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript((userId) => {
    localStorage.setItem('delta.prefs.active', userId)
    localStorage.setItem(`delta.prefs.${userId}`, JSON.stringify({ theme: 'dark', accent: 'blue' }))
  }, USER.id)
  await installStub(page)

  await page.goto('/dashboard')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Saldo em contas' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 3, name: 'Resultado do período' })).toBeVisible()
  await expect(page.getByText(/R\$\s*1\.100,00/).first()).toBeVisible()
  await expect(page.getByText('Aportes no período')).toHaveCount(0)
  await expect(page.getByRole('img', { name: /Evolução de receitas/i })).toHaveAttribute(
    'viewBox',
    '0 0 380 250',
  )
  expect(await page.locator('[data-dashboard-block]').count()).toBeLessThanOrEqual(4)
  await expect(page.getByRole('button', { name: 'Abrir navegação' })).toBeVisible()

  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1)
})

test('filtra pela URL, detalha categoria sem refazer o resumo e mantém back/forward', async ({
  page,
}) => {
  const state = await installStub(page)
  await page.setViewportSize({ width: 1440, height: 900 })

  await page.goto('/dashboard')
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Saldo em contas' })).toBeVisible()
  await expect(page.getByText(/R\$\s*1\.100,00/).first()).toBeVisible()
  await expect(page.getByRole('img', { name: /Evolução de receitas/i })).toBeVisible()
  await expect(page.getByText('Feira da semana').first()).toBeVisible()

  const summaryCallsBeforeDrill = state.summaryCalls
  await page.getByRole('tab', { name: 'Despesas' }).click()
  await expect(page.getByRole('img', { name: /Composição de despesas/i })).toBeVisible()
  await expect(page.getByRole('img', { name: /Evolução de receitas/i })).toHaveCount(0)
  await expect(page.getByText(/Total de despesas no período/)).toHaveCount(0)

  await page.getByRole('button', { name: /Feira/ }).first().click()
  await expect(page.getByRole('dialog', { name: 'Categoria: Feira' })).toBeVisible()
  await expect(page.getByText(/R\$\s*200,00 em 1 lançamento/)).toBeVisible()
  expect(state.summaryCalls).toBe(summaryCallsBeforeDrill)
  await page.getByRole('button', { name: 'Fechar' }).click()
  await expect(page.getByRole('dialog', { name: 'Categoria: Feira' })).toBeHidden()

  await page.getByRole('button', { name: 'Ano' }).click()
  await expect(page).toHaveURL(/period=YEAR/)
  await expect
    .poll(() => state.summaryUrls.some((search) => search.includes('period=YEAR')))
    .toBe(true)

  await page.getByRole('button', { name: /Filtros/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Filtros do dashboard' })
  await dialog.getByRole('checkbox', { name: 'Carteira' }).check()
  await dialog.getByRole('button', { name: 'Aplicar filtros' }).click()
  await expect(page).toHaveURL(/accountId=acc-cash/)
  await expect(page.getByText('Conta: Carteira')).toBeVisible()
  await expect(
    page.getByRole('heading', { level: 2, name: 'Saldo em contas selecionadas' }),
  ).toBeVisible()

  await page.goBack()
  await expect(page).not.toHaveURL(/accountId=acc-cash/)
})

test('atenção mostra fatura próxima e ação única, sem “sem categoria”', async ({ page }) => {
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
  await page.goto('/dashboard')

  const attention = page.getByRole('region', { name: 'Precisa de atenção' })
  await expect(attention.getByText('Fatura de Cartão Alfa')).toBeVisible()
  await expect(attention.getByText('Vence em 2 dias.', { exact: false })).toBeVisible()
  await expect(attention.getByRole('link', { name: 'Revisar fatura' })).toHaveAttribute(
    'href',
    '/invoices/inv-1',
  )
  await expect(attention.getByText(/sem categoria/i)).toHaveCount(0)
})

test('fatura aberta aparece fora dos totais, com link e valor mascarável', async ({ page }) => {
  await installStub(page, {
    summary: {
      openInvoices: [
        {
          invoiceId: 'inv-open',
          cardAccountId: 'acc-card',
          cardLabel: 'Cartão Alfa',
          total: '830.00',
          currency: 'BRL',
          dueDate: '2026-11-05',
        },
      ],
    },
  })
  await page.goto('/dashboard')

  const list = page.getByRole('list', { name: 'Faturas abertas' })
  const link = list.getByRole('link', { name: /Fatura aberta do Cartão Alfa/ })
  await expect(link).toHaveText(/Fatura aberta do Cartão Alfa: R\$\s*830,00 · vence 05\/11/)
  await expect(link).toHaveAttribute('href', '/invoices/inv-open')

  await page.getByRole('button', { name: 'Ocultar valores' }).click()
  await expect(list.getByText(/830,00/)).toHaveCount(0)
})

test('ocultar valores mascara texto, acessibilidade e persiste por usuário sem refetch', async ({
  page,
}) => {
  const state = await installStub(page)
  await page.addInitScript((userId) => {
    localStorage.setItem('delta.prefs.active', userId)
  }, USER.id)
  await page.goto('/dashboard')

  await expect(page.getByText(/R\$\s*1\.100,00/).first()).toBeVisible()
  const callsBefore = state.summaryCalls
  await page.getByRole('button', { name: 'Ocultar valores' }).click()

  await expect(page.getByRole('button', { name: 'Mostrar valores' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page.getByText('R$ ••••').first()).toBeVisible()
  await expect(page.getByText(/R\$\s*1\.100,00/)).toHaveCount(0)
  await expect(page.getByText(/R\$\s*500,00/)).toHaveCount(0)

  const scan = () =>
    page.evaluate(
      (needles) => {
        const attributeValues = Array.from(document.querySelectorAll('*')).flatMap((element) =>
          ['aria-label', 'title', 'alt', 'aria-valuetext']
            .map((attribute) => element.getAttribute(attribute))
            .filter((value): value is string => Boolean(value)),
        )
        const text = document.body.textContent ?? ''
        return needles.filter(
          (needle) =>
            text.includes(needle) || attributeValues.some((value) => value.includes(needle)),
        )
      },
      [
        '6.682,10',
        '16.200,00',
        '3.572,10',
        '12.627,90',
        '1.070,00',
        '310,00',
        '99,90',
        '2.500,00',
        '232,10',
        '540,00',
        '300,00',
        '200,00',
        '250,00',
      ],
    )
  expect(await scan()).toEqual([])

  // Tooltip da série aberto por teclado.
  await page
    .getByRole('button', { name: /Ativar detalhamento/i })
    .first()
    .focus()
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: /R\$ ••••/ })
      .first(),
  ).toBeVisible()
  expect(await scan()).toEqual([])

  // Drawer real de categorias aberto.
  await page.getByRole('tab', { name: 'Despesas' }).click()
  await page.getByRole('button', { name: 'Ver todas as categorias' }).click()
  const categoryDrawer = page.getByRole('dialog', { name: 'Despesas por categoria' })
  await expect(categoryDrawer).toBeVisible()
  await expect(categoryDrawer.getByText(/Total de R\$ ••••/)).toBeVisible()
  expect(await scan()).toEqual([])
  await categoryDrawer.getByRole('button', { name: 'Fechar' }).first().click()
  await expect(categoryDrawer).toBeHidden()
  expect(state.summaryCalls).toBe(callsBefore)

  await page.reload()
  await expect(page.getByText('R$ ••••').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Mostrar valores' })).toBeVisible()
  await page.getByRole('button', { name: 'Mostrar valores' }).click()
  await expect(page.getByText(/R\$\s*1\.100,00/).first()).toBeVisible()
})

test('intervalos inválidos produzem erro explicável e preservam a conta válida', async ({
  page,
}) => {
  await installStub(page)
  await page.goto('/dashboard?from=2026-11-20&to=2026-11-01&accountId=acc-cash')

  await expect(
    page.getByRole('heading', { name: 'Não foi possível carregar o dashboard' }),
  ).toBeVisible()
  await expect(
    page
      .getByRole('alert')
      .filter({ hasText: 'A data inicial deve ser anterior à data final.' })
      .first(),
  ).toBeVisible()
  await expect(page).toHaveURL(/accountId=acc-cash/)

  await page.goto('/dashboard?from=2025-01-01&to=2026-12-31')
  await expect(
    page.getByRole('alert').filter({ hasText: 'O intervalo máximo é de 366 dias.' }).first(),
  ).toBeVisible()

  await page.goto('/dashboard?period=INVALID&accountId=acc-cash')
  await expect(
    page.getByRole('heading', { level: 2, name: 'Saldo em contas selecionadas' }),
  ).toBeVisible()
  await expect(page).toHaveURL(/accountId=acc-cash/)
})

test('skeleton e conteúdo final mantêm as mesmas bordas horizontais', async ({ page }) => {
  await installStub(page, { delaySummaryMs: 1500 })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/dashboard')

  const skeletonHero = page.getByTestId('dashboard-skeleton-hero')
  await expect(skeletonHero).toBeVisible()
  const skeletons = {
    hero: skeletonHero,
    attention: page.getByTestId('dashboard-skeleton-attention'),
    chart: page.getByTestId('dashboard-skeleton-chart'),
    movements: page.getByTestId('dashboard-skeleton-movements'),
  }
  const skeletonBoxes = Object.fromEntries(
    await Promise.all(
      Object.entries(skeletons).map(async ([key, locator]) => [key, await locator.boundingBox()]),
    ),
  )

  await expect(page.getByRole('heading', { level: 2, name: 'Saldo em contas' })).toBeVisible()
  for (const key of ['hero', 'attention', 'chart', 'movements'] as const) {
    const finalBox = await page.locator(`[data-dashboard-block="${key}"]`).boundingBox()
    const skeletonBox = skeletonBoxes[key]
    expect(skeletonBox).not.toBeNull()
    expect(finalBox).not.toBeNull()
    expect(Math.abs((skeletonBox?.x ?? 0) - (finalBox?.x ?? 0))).toBeLessThanOrEqual(2)
    expect(Math.abs((skeletonBox?.width ?? 0) - (finalBox?.width ?? 0))).toBeLessThanOrEqual(2)
  }
})
