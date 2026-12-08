import { expect, test, type Page, type Route } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const USER = {
  id: '11111111-1111-1111-1111-111111111111',
  username: 'alice.orcamento',
  createdAt: '2026-10-22T12:00:00Z',
}

const USER_B = {
  id: '22222222-2222-2222-2222-222222222222',
  username: 'bob.orcamento',
  createdAt: '2026-10-23T12:00:00Z',
}

const CATEGORIES = {
  items: [
    { id: 'cat-food', name: 'Alimentação', kind: 'EXPENSE', predefined: false, active: true },
    { id: 'cat-transport', name: 'Transporte', kind: 'EXPENSE', predefined: false, active: true },
  ],
}

const QUALITY = {
  coverage: 'COMPLETE',
  freshness: 'NOT_APPLICABLE',
  reason: null,
  sources: [],
}

interface Group {
  scope: 'GENERAL' | 'CATEGORY' | 'UNCATEGORIZED'
  categoryId: string | null
  categoryName: string
  canSetLimit: boolean
  limitVersion: number | null
  limitWriteToken: string | null
  spent: string | null
  limit: string | null
  remaining: string | null
  percentage: string | null
  band: string | null
  excludedCount: number | null
}

interface MonthState {
  revision: string
  general: Group
  categories: Group[]
}

function group(
  scope: Group['scope'],
  categoryId: string | null,
  categoryName: string,
  spent: string,
  limit: string | null,
): Group {
  return {
    scope,
    categoryId,
    categoryName,
    canSetLimit: scope !== 'UNCATEGORIZED',
    limitVersion: limit ? 1 : null,
    limitWriteToken: limit ? `token-${categoryId ?? scope}` : null,
    spent,
    limit,
    remaining: limit ? String(Number(limit) - Number(spent)) : null,
    percentage: limit ? String((Number(spent) / Number(limit)) * 100) : null,
    band: limit
      ? Number(spent) === Number(limit)
        ? 'REACHED'
        : Number(spent) > Number(limit)
          ? 'EXCEEDED'
          : Number(spent) / Number(limit) >= 0.8
            ? 'NEAR'
            : 'NORMAL'
      : null,
    excludedCount: categoryId === 'cat-food' ? 2 : 0,
  }
}

function initialNovember(): MonthState {
  return {
    revision: 'rev-nov-1',
    general: group('GENERAL', null, 'Mês inteiro', '320.00', '400.00'),
    categories: [
      group('CATEGORY', 'cat-food', 'Alimentação', '320.00', '400.00'),
      group('CATEGORY', 'cat-transport', 'Transporte', '0.00', null),
    ],
  }
}

interface StubState {
  months: Record<string, MonthState>
  writes: Array<{ path: string; precondition: string | null; body: unknown }>
}

async function installStub(
  page: Page,
  user = USER,
  months?: Record<string, MonthState>,
): Promise<StubState> {
  const state: StubState = {
    months: months ?? {
      '2026-11': initialNovember(),
      '2026-12': {
        revision: 'rev-dec-1',
        general: group('GENERAL', null, 'Mês inteiro', '40.00', null),
        categories: [],
      },
      '2027-01': {
        revision: 'rev-jan-1',
        general: group('GENERAL', null, 'Mês inteiro', '90.00', null),
        categories: [],
      },
    },
    writes: [],
  }
  await page
    .context()
    .addCookies([{ name: 'XSRF-TOKEN', value: 'csrf-token', domain: '127.0.0.1', path: '/' }])

  await page.route('**/api/v1/**', async (route: Route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname.replace('/api/v1', '')
    const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        headers,
        body: JSON.stringify(body),
      })

    if (path === '/auth/csrf') return route.fulfill({ status: 204 })
    if (path === '/auth/me') return json(user)
    if (path === '/accounts') return json({ items: [] })
    if (path === '/categories') return json(CATEGORIES)
    if (path === '/transactions') {
      return json({ items: [], hasMore: false, nextCursor: null })
    }
    if (path.startsWith('/transactions/')) {
      return route.fulfill({
        status: 404,
        contentType: 'application/problem+json',
        body: JSON.stringify({
          status: 404,
          code: 'NOT_FOUND',
          title: 'Not Found',
          detail: 'Recurso não encontrado.',
        }),
      })
    }
    if (path === '/sync/status') {
      return json({ integrations: [], connections: [], pendingJobs: 0, pendingInternalMatches: 0 })
    }
    if (path === '/dashboard/summary') {
      return json(
        {
          periodStart: '2026-11-01',
          periodEnd: '2026-11-30',
          periodResult: '-320.00',
          currentBalance: '0.00',
          currentBalanceReferenceAt: null,
          income: '0.00',
          expenses: '320.00',
          pendingCount: 0,
          pendingIncome: '0.00',
          pendingExpenses: '0.00',
          pendingInternalMatches: 0,
          lastSuccessfulSyncAt: null,
          cardOutstandingBalance: '0.00',
          investmentContributions: '0.00',
          investmentWithdrawals: '0.00',
          netInvestmentContributions: '0.00',
          investmentTrackingAvailable: false,
          expenseQuality: {
            coverage: 'COMPLETE',
            freshness: 'NOT_APPLICABLE',
            reason: null,
            sourceCount: 1,
          },
          balanceQuality: {
            coverageState: 'NOT_APPLICABLE',
            coverageReason: 'NO_CONNECTED_ACCOUNTS',
            connectionCount: 0,
            completeCount: 0,
            partialCount: 0,
            unknownCount: 0,
            errorCount: 0,
            actionRequiredCount: 0,
            temporaryErrorCount: 0,
            manualAccountCount: 0,
            freshnessState: 'CURRENT',
            freshnessReason: null,
          },
          nextInvoice: null,
        },
        200,
        { 'Spending-Revision': 'rev-dashboard' },
      )
    }
    if (path === '/dashboard/categories') return json([])
    if (path === '/dashboard/timeseries') return json([])
    if (path === '/reports/entries') {
      return json({
        items: [
          {
            id: 'line-100',
            lineId: 'line-100',
            source: 'TRANSACTION',
            sourceType: 'TRANSACTION',
            sourceId: 'tx-100',
            transactionId: 'tx-100',
            origin: 'MANUAL',
            occurredOn: '2026-11-02',
            amount: '-100.00',
            contribution: '100.00',
            description: 'Compra 100',
            categoryId: 'cat-food',
            allocatedCategoryId: 'cat-food',
            originalAmount: '-100.00',
            originalCurrency: 'BRL',
          },
          {
            id: 'line-60',
            lineId: 'line-60',
            source: 'TRANSACTION',
            sourceType: 'TRANSACTION',
            sourceId: 'tx-60',
            transactionId: 'tx-60',
            origin: 'IMPORTED',
            occurredOn: '2026-11-03',
            amount: '-60.00',
            contribution: '60.00',
            description: 'Compra 60',
            categoryId: 'cat-food',
            allocatedCategoryId: 'cat-food',
            originalAmount: '-60.00',
            originalCurrency: 'BRL',
          },
          {
            id: 'line-20',
            lineId: 'line-20',
            source: 'TRANSACTION',
            sourceType: 'TRANSACTION',
            sourceId: 'tx-20',
            transactionId: 'tx-20',
            origin: 'MANUAL',
            occurredOn: '2026-11-04',
            amount: '20.00',
            contribution: '-20.00',
            description: 'Estorno 20',
            categoryId: 'cat-food',
            allocatedCategoryId: 'cat-food',
            originalAmount: '20.00',
            originalCurrency: 'BRL',
            purchaseId: 'tx-60',
            received: '20.00',
            appliedToMonth: '20.00',
            unappliedAmount: '0.00',
          },
        ],
        hasMore: false,
      })
    }

    const monthMatch = path.match(/^\/budgets\/months\/([^/]+)$/)
    if (monthMatch) {
      const month = monthMatch[1] ?? '2026-11'
      return json(
        {
          month,
          periodStart: `${month}-01`,
          periodEnd: `${month}-28`,
          timeZone: 'America/Sao_Paulo',
          currency: 'BRL',
          general: state.months[month]?.general,
          categories: state.months[month]?.categories ?? [],
          quality: QUALITY,
        },
        200,
        { 'Spending-Revision': state.months[month]?.revision ?? 'rev' },
      )
    }
    const limitsMatch = path.match(/^\/budgets\/months\/([^/]+)\/limits$/)
    if (limitsMatch) {
      const month = limitsMatch[1] ?? '2026-11'
      const monthState = state.months[month]
      return json({ month, currency: 'BRL', items: monthState ? [monthState.general] : [] })
    }
    const putMatch = path.match(/^\/budgets\/months\/([^/]+)\/limits\/categories\/([^/]+)$/)
    if (putMatch && request.method() === 'PUT') {
      const month = putMatch[1] ?? '2026-11'
      const categoryId = putMatch[2] ?? 'cat-food'
      const body = request.postDataJSON() as { limit: string }
      state.writes.push({
        path,
        precondition: request.headers()['budget-precondition'] ?? null,
        body,
      })
      const target = state.months[month]?.categories.find((item) => item.categoryId === categoryId)
      if (target) {
        target.limit = body.limit
        target.remaining = String(Number(body.limit) - Number(target.spent))
        target.percentage = String((Number(target.spent) / Number(body.limit)) * 100)
        target.band = Number(target.spent) > Number(body.limit) ? 'EXCEEDED' : 'NORMAL'
        target.limitVersion = (target.limitVersion ?? 0) + 1
        target.limitWriteToken = 'token-updated'
      }
      return json({
        scope: 'CATEGORY',
        categoryId,
        month,
        currency: 'BRL',
        limit: body.limit,
        version: 2,
        writeToken: 'token-updated',
      })
    }

    return json({ items: [], hasMore: false })
  })
  return state
}

for (const viewport of [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'celular', width: 390, height: 844 },
] as const) {
  test(`orçamento por categoria, editor e link de lançamentos — ${viewport.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    const state = await installStub(page)
    await page.goto('/budgets?month=2026-11')

    await expect(page.getByRole('heading', { name: 'Orçamento' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Escolher mês, novembro de 2026/ })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Mês inteiro' })).toBeVisible()
    await expect(page.getByText('Gasto', { exact: true })).toBeVisible()
    await expect(page.getByText(/R\$\s*320,00/).first()).toBeVisible()
    await expect(page.getByText('Perto do limite').first()).toBeVisible()
    await expect(page.getByText(/Restante/).first()).toBeVisible()

    const accessibility = await new AxeBuilder({ page: page as never })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(accessibility.violations).toEqual([])

    // A composição é a própria lista de Transações do recorte: um link, sem drawer.
    await expect(
      page.getByRole('link', { name: 'Ver lançamentos do mês inteiro' }),
    ).toHaveAttribute('href', '/transactions?month=2026-11')
    await expect(
      page.getByRole('link', { name: 'Ver lançamentos de Alimentação' }),
    ).toHaveAttribute('href', '/transactions?month=2026-11&categoryId=cat-food')
    await expect(
      page.getByRole('link', { name: '2 lançamentos fora do gasto de Alimentação' }),
    ).toHaveAttribute(
      'href',
      '/transactions?month=2026-11&categoryId=cat-food&excludedFromAnalysis=true',
    )

    await page.getByRole('button', { name: /Editar limite de Alimentação/ }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    const editorA11y = await new AxeBuilder({ page: page as never })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(editorA11y.violations).toEqual([])
    await dialog.getByLabel('Valor em reais').fill('500,00')
    await dialog.getByRole('button', { name: 'Salvar' }).click()
    await expect(page.getByText('Limite salvo.')).toBeVisible()
    expect(state.writes).toHaveLength(1)
    expect(state.writes[0]?.precondition).toBe('token-cat-food')
    await expect(page.getByText(/R\$\s*500,00/).first()).toBeVisible()

    // Clicar no link leva à lista com o mesmo recorte e preserva o mês.
    await page.getByRole('link', { name: 'Ver lançamentos de Alimentação' }).click()
    await expect(page).toHaveURL(/\/transactions\?month=2026-11&categoryId=cat-food/)
    await expect(page.getByRole('heading', { name: 'Transações' })).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
}

for (const viewport of [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'celular', width: 390, height: 844 },
] as const) {
  test(`histórico do mês inteiro não copia configuração nem valores — ${viewport.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    const state = await installStub(page)
    await page.goto('/budgets?month=2026-11')
    await expect(page.getByText(/R\$\s*320,00/).first()).toBeVisible()

    await page.getByRole('button', { name: /Próximo mês/ }).click()
    await expect(page.getByRole('button', { name: /Escolher mês, dezembro de 2026/ })).toBeVisible()
    await expect(page.getByText(/R\$\s*40,00/).first()).toBeVisible()
    await expect(page.getByText(/R\$\s*320,00/)).toHaveCount(0)
    await expect(page.getByText(/0% utilizado/)).toHaveCount(0)

    await page.getByRole('button', { name: /Próximo mês/ }).click()
    await expect(page.getByRole('button', { name: /Escolher mês, janeiro de 2027/ })).toBeVisible()
    await expect(page.getByText(/R\$\s*90,00/).first()).toBeVisible()
    await expect(page.getByText(/R\$\s*40,00/)).toHaveCount(0)

    await page.getByRole('button', { name: /Mês anterior/ }).click()
    await expect(page.getByRole('button', { name: /Escolher mês, dezembro de 2026/ })).toBeVisible()
    expect(state.months['2026-12']?.general.limit).toBeNull()
    expect(state.months['2026-11']?.general.limit).toBe('400.00')
  })
}

test('duas sessões não compartilham o orçamento', async ({ browser }) => {
  const aliceContext = await browser.newContext()
  const bobContext = await browser.newContext()
  const alicePage = await aliceContext.newPage()
  const bobPage = await bobContext.newPage()
  await installStub(alicePage)
  await installStub(bobPage, USER_B, {
    '2026-11': {
      revision: 'rev-bob-1',
      general: group('GENERAL', null, 'Mês inteiro', '90.00', null),
      categories: [],
    },
  })

  await alicePage.goto('/budgets?month=2026-11')
  await bobPage.goto('/budgets?month=2026-11')

  await expect(alicePage.getByText(/R\$\s*320,00/).first()).toBeVisible()
  await expect(bobPage.getByText(/R\$\s*90,00/).first()).toBeVisible()
  await expect(bobPage.getByText(/R\$\s*320,00/)).toHaveCount(0)
  await expect(bobPage.getByText(/Alimentação/)).toHaveCount(0)

  await aliceContext.close()
  await bobContext.close()
})

test('trocar a competência não carrega filtro de categoria nem drawer', async ({ page }) => {
  await installStub(page)
  await page.goto('/budgets?month=2026-11')
  await expect(page.getByRole('link', { name: 'Ver lançamentos de Alimentação' })).toBeVisible()

  await page.getByRole('button', { name: /Próximo mês/ }).click()
  await expect(page.getByRole('button', { name: /Escolher mês, dezembro de 2026/ })).toBeVisible()
  await expect(page).toHaveURL(/month=2026-12/)
  await expect(page).not.toHaveURL(/drawer=/)

  await page.goBack()
  await expect(page).toHaveURL(/month=2026-11/)
  await expect(page.getByRole('link', { name: 'Ver lançamentos do mês inteiro' })).toBeVisible()
})
