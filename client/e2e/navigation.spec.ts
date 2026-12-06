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

const DESTINATIONS = [
  '/dashboard',
  '/transactions',
  '/reconciliation',
  '/accounts',
  '/cards',
  '/budgets',
  '/recurring',
  '/goals',
  '/investments',
  '/wealth',
  '/settings/integration',
  '/categories',
  '/settings/preferences',
  '/settings/privacy',
  '/account',
]

test('desktop mostra cinco grupos, quinze destinos e Configurações ao final', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await installEmptyStub(page, 2)
  await page.goto('/dashboard')

  const nav = page.getByRole('navigation', { name: 'Navegação principal' })
  await expect(nav).toBeVisible()
  await expect(nav.locator('a')).toHaveCount(15)
  for (const group of [
    'Início',
    'Movimentações',
    'Contas e cartões',
    'Planejamento',
    'Configurações',
  ]) {
    await expect(nav.getByText(group, { exact: true }).first()).toBeVisible()
  }
  const monthly = ['/dashboard', '/transactions', '/budgets', '/recurring', '/cards']
  for (const destination of DESTINATIONS) {
    const selector = monthly.includes(destination)
      ? `a[href^="${destination}?month="]`
      : `a[href="${destination}"]`
    await expect(nav.locator(selector)).toHaveCount(1)
  }
  await expect(nav.getByRole('link', { name: /Reconciliação/ })).toContainText('2')
  await expect(nav.getByRole('link', { name: 'Início' })).toHaveAttribute('aria-current', 'page')

  // Configurações é o último grupo e os itens administrativos vêm depois dos de rotina.
  const labels = await nav.locator('p.overline').allTextContents()
  expect(labels.at(-1)).toBe('Configurações')
})

test('sem pendências o contador de Reconciliação não renderiza badge', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await installEmptyStub(page, 0)
  await page.goto('/dashboard')

  const reconciliation = page.getByRole('link', { name: 'Reconciliação' })
  await expect(reconciliation).toBeVisible()
  await expect(page.getByText('Ação necessária:')).toHaveCount(0)
})

test('tablet usa rail de ícones com tooltip e mantém o destino ativo', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 800 })
  await installEmptyStub(page)
  await page.goto('/reconciliation')

  const nav = page.getByRole('navigation', { name: 'Navegação principal' })
  await expect(nav).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Reconciliação' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  const accountsItem = nav.getByRole('link', { name: 'Contas' })
  await accountsItem.hover()
  const tooltip = accountsItem.locator('xpath=..').locator('[role="tooltip"]')
  await expect(tooltip).toHaveCSS('opacity', '1')
  await expect(tooltip).toHaveText('Contas')
})

test('mobile abre drawer com grupo atual aberto e navega para outro destino', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await installEmptyStub(page)
  await page.goto('/cards')

  await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Abrir navegação' }).click()

  const drawer = page.getByRole('dialog', { name: 'Navegação' })
  await expect(drawer).toBeVisible()
  await expect(drawer.getByRole('link', { name: 'Cartões' })).toBeVisible()
  const movimentacoes = drawer.getByRole('button', { name: 'Movimentações' })
  await expect(movimentacoes).toHaveAttribute('aria-expanded', 'false')
  await movimentacoes.click()
  await drawer.getByRole('link', { name: 'Transações' }).click()
  await expect(page).toHaveURL(/\/transactions/)
  await expect(drawer).toBeHidden()
})

test('fatura mantém o grupo Contas e cartões aberto no drawer mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await installEmptyStub(page)
  await page.goto('/invoices/inv-open')

  await page.getByRole('button', { name: 'Abrir navegação' }).click()
  const drawer = page.getByRole('dialog', { name: 'Navegação' })
  await expect(drawer.getByRole('link', { name: 'Cartões' })).toBeVisible()
  await expect(drawer.getByRole('link', { name: 'Cartões' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(drawer.getByRole('link', { name: 'Contas' })).toBeVisible()
})
