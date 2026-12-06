import { expect, test, type Page } from '@playwright/test'

const USER = {
  id: '11111111-1111-1111-1111-111111111111',
  username: 'alice.familia',
  createdAt: '2026-10-22T12:00:00Z',
}

async function installEmptyStub(page: Page, pendingInternalMatches = 0): Promise<void> {
  await page
    .context()
    .addCookies([{ name: 'XSRF-TOKEN', value: 'csrf-token', domain: '127.0.0.1', path: '/' }])

  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace('/api/v1', '')
    const json = (body: unknown) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

    if (path === '/auth/csrf') return route.fulfill({ status: 204 })
    if (path === '/auth/me') return json(USER)
    if (path === '/accounts') return json({ items: [] })
    if (path === '/categories') return json({ items: [] })
    if (path === '/cards/overview') {
      return json({
        totalOutstanding: '0.00',
        totalLimit: '0.00',
        totalUsed: '0.00',
        nextDueDate: null,
        items: [],
      })
    }
    if (path === '/sync/status') {
      return json({
        integrations: [],
        connections: [],
        pendingJobs: 0,
        pendingInternalMatches,
      })
    }
    if (path === '/dashboard/summary') {
      return json({
        periodStart: '2026-10-01',
        periodEnd: '2026-10-31',
        periodResult: '0.00',
        currentBalance: '0.00',
        currentBalanceReferenceAt: null,
        income: '0.00',
        expenses: '0.00',
        pendingCount: 0,
        pendingIncome: '0.00',
        pendingExpenses: '0.00',
        pendingInternalMatches,
        lastSuccessfulSyncAt: null,
        cardOutstandingBalance: '0.00',
        investmentContributions: '0.00',
        investmentWithdrawals: '0.00',
        netInvestmentContributions: '0.00',
        investmentTrackingAvailable: false,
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
          freshnessState: 'UNKNOWN',
          freshnessReason: 'REFERENCE_MISSING',
        },
        nextInvoice: null,
      })
    }
    if (path === '/dashboard/timeseries') return json([])
    if (path === '/dashboard/categories') return json([])
    if (path === '/reports/entries') return json({ items: [], hasMore: false })
    return json({ items: [], hasMore: false })
  })
}

const ROUTINE = [
  ['Início', '/dashboard'],
  ['Transações', '/transactions'],
  ['Contas e cartões', '/accounts'],
  ['Planejamento', '/budgets'],
  ['Investimentos', '/investments'],
] as const

test('desktop mostra cinco destinos de rotina e Configurações no avatar', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await installEmptyStub(page, 2)
  await page.goto('/dashboard')

  const nav = page.getByRole('navigation', { name: 'Navegação principal' })
  await expect(nav).toBeVisible()
  await expect(nav.locator('a')).toHaveCount(5)
  for (const [label, href] of ROUTINE) {
    const link = nav.getByRole('link', { name: label })
    await expect(link).toBeVisible()
    await expect(link).toHaveAttribute('href', new RegExp(`^${href}`))
  }
  await expect(nav.getByRole('link', { name: 'Configurações' })).toHaveCount(0)
  await expect(nav.getByRole('link', { name: 'Transações' })).toContainText('2')
  await expect(nav.getByRole('link', { name: 'Início' })).toHaveAttribute('aria-current', 'page')

  const avatar = page.getByRole('button', { name: /Menu da conta/ })
  await avatar.click()
  await page.getByRole('link', { name: 'Configurações' }).click()
  await expect(page).toHaveURL(/\/settings$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Configurações' })).toBeVisible()
})

test('sem pendências o contador de Transações não renderiza badge', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await installEmptyStub(page, 0)
  await page.goto('/dashboard')

  const transactions = page.getByRole('link', { name: 'Transações' })
  await expect(transactions).toBeVisible()
  await expect(page.getByText('Ação necessária:')).toHaveCount(0)
})

test('tablet usa lateral e mantém o destino ativo em subrota', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 800 })
  await installEmptyStub(page)
  await page.goto('/reconciliation')

  const nav = page.getByRole('navigation', { name: 'Navegação principal' })
  await expect(nav).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Transações', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(nav.getByRole('link', { name: 'Contas e cartões', exact: true })).toHaveAttribute(
    'title',
    'Contas e cartões',
  )
  await expect(
    page.getByRole('heading', { level: 1, name: 'Confirmar transferências' }),
  ).toBeVisible()
})

test('mobile usa barra inferior sem acionador de gaveta', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await installEmptyStub(page)
  await page.goto('/dashboard')

  await expect(page.getByRole('button', { name: 'Abrir navegação' })).toHaveCount(0)
  const nav = page.getByRole('navigation', { name: 'Navegação principal' })
  await expect(nav).toBeVisible()
  await expect(nav.locator('a')).toHaveCount(5)
  await nav.getByRole('link', { name: 'Transações', exact: true }).click()
  await expect(page).toHaveURL(/\/transactions/)
  await expect(nav.getByRole('link', { name: 'Transações', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  )
})

test('fatura mantém Contas e cartões ativo no destino global', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await installEmptyStub(page)
  await page.goto('/invoices/inv-open')

  const nav = page.getByRole('navigation', { name: 'Navegação principal' })
  await expect(nav.getByRole('link', { name: 'Contas e cartões', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  )
})

test('/cards redireciona para a seção Cartões preservando a busca', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await installEmptyStub(page)
  await page.goto('/cards?month=2026-11')

  await expect(page).toHaveURL(/\/accounts\?month=2026-11#cartoes$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Contas e cartões' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Cartões' })).toBeVisible()
})
